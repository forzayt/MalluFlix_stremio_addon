const express = require("express");
const { getRouter } = require("stremio-addon-sdk");
const addonInterface = require("./addon");
const { buildManifest } = require("./addon");
const streamSources = require("./sources");
const path = require("path");
const fs = require("fs");

const app = express();
const port = process.env.PORT || 11713;
const URLS_PATH = path.join(__dirname, "urls.json");
const CATALOG_NAMES = addonInterface.CATALOG_NAMES;
const CATALOG_BY_LOWER = new Map(CATALOG_NAMES.map((name) => [name.toLowerCase(), name]));
const LANGUAGES = addonInterface.LANGUAGES;
const DEFAULT_LANGUAGES = addonInterface.DEFAULT_LANGUAGES;
const LANGUAGE_CODES = new Set(Object.values(LANGUAGES));
const LANGUAGE_CODE_BY_LOWER = new Map(
    Object.entries(LANGUAGES).flatMap(([name, code]) => [
        [code.toLowerCase(), code],
        [name.toLowerCase(), code]
    ])
);

app.use(express.json({ limit: "16kb" }));

// Maps names loosely (any casing, unknown ones dropped) while keeping the given order
function toCatalogSelection(values) {
    const names = [];

    for (const value of values) {
        if (typeof value !== "string") continue;
        const name = CATALOG_BY_LOWER.get(value.trim().toLowerCase());
        if (name && !names.includes(name)) names.push(name);
    }

    return names;
}

// Maps language codes or names loosely while keeping the given order
function toLanguageSelection(values) {
    const codes = [];

    for (const value of values) {
        if (typeof value !== "string") continue;
        const code = LANGUAGE_CODE_BY_LOWER.get(value.trim().toLowerCase());
        if (code && !codes.includes(code)) codes.push(code);
    }

    return codes;
}

function readConfig() {
    try {
        const parsed = JSON.parse(fs.readFileSync(URLS_PATH, "utf8"));
        const savedLanguages = Array.isArray(parsed.languages)
            ? toLanguageSelection(parsed.languages)
            : [];
        return {
            url: typeof parsed.url === "string" ? parsed.url : "",
            genres: Array.isArray(parsed.genres) ? toCatalogSelection(parsed.genres) : [],
            languages: savedLanguages.length ? savedLanguages : [...DEFAULT_LANGUAGES]
        };
    } catch (err) {
        return { url: "", genres: [], languages: [...DEFAULT_LANGUAGES] };
    }
}

function writeConfig(config) {
    fs.writeFileSync(URLS_PATH, JSON.stringify(config, null, 4) + "\n", "utf8");
}

// Returns the trimmed URL, "" to clear it, or null when it is not a valid http(s) URL
function normalizeUrl(value) {
    if (typeof value !== "string") return null;
    const trimmed = value.trim();
    if (!trimmed) return "";

    try {
        const parsed = new URL(trimmed);
        if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    } catch (err) {
        return null;
    }

    return trimmed;
}

// Catalog selection from the query string, falling back to the saved configuration
function resolveCatalogSelection(param) {
    if (param === undefined) {
        const saved = readConfig().genres;
        return saved.length ? saved : null;
    }

    const names = toCatalogSelection(String(param).split(","));
    return names.length ? names : null;
}

// Language selection from the query string, falling back to the saved configuration
function resolveLanguageSelection(param) {
    if (param === undefined) {
        return readConfig().languages;
    }

    const codes = toLanguageSelection(String(param).split(","));
    return codes.length ? codes : [...DEFAULT_LANGUAGES];
}

// Manifest route that exposes only the selected catalogs for each selected language
app.get("/manifest.json", (req, res) => {
    res.set("Access-Control-Allow-Origin", "*");
    res.set("Cache-Control", "no-store");

    const selection = resolveCatalogSelection(req.query.genres);
    const languages = resolveLanguageSelection(req.query.languages);

    res.json(buildManifest(selection, languages));
});

// Configuration page for catalogs and the direct stream URL
app.get("/configure", (req, res) => {
    res.sendFile(path.join(__dirname, "configure.html"));
});

app.get("/api/catalogs", (req, res) => {
    res.json(CATALOG_NAMES);
});

app.get("/api/languages", (req, res) => {
    res.json(Object.entries(LANGUAGES).map(([name, code]) => ({ code, name })));
});

// Every stream source that answers for all titles, not just the catalogs
app.get("/api/sources", (req, res) => {
    res.json(streamSources.map((source) => ({
        id: source.id,
        name: source.name,
        movie: source.hosts.movie,
        series: source.hosts.series
    })));
});

app.get("/api/config", (req, res) => {
    res.json(readConfig());
});

app.post("/api/config", (req, res) => {
    const body = req.body || {};
    const current = readConfig();

    let url = current.url;
    if (body.url !== undefined) {
        const normalized = normalizeUrl(body.url);
        if (normalized === null) {
            return res.status(400).json({ error: "Enter a valid http:// or https:// stream URL." });
        }
        url = normalized;
    }

    if (body.genres !== undefined && !Array.isArray(body.genres)) {
        return res.status(400).json({ error: "Genres must be a list of supported catalog names." });
    }

    if (body.languages !== undefined && !Array.isArray(body.languages)) {
        return res.status(400).json({ error: "Languages must be a list of supported language codes." });
    }

    const genres = body.genres === undefined ? current.genres : toCatalogSelection(body.genres);
    const languages = body.languages === undefined
        ? current.languages
        : toLanguageSelection(body.languages);

    if (!languages.length) {
        return res.status(400).json({ error: "Select at least one language." });
    }

    try {
        writeConfig({ url, genres, languages });
        res.json({ url, genres, languages });
    } catch (err) {
        console.error("Error writing urls.json", err);
        res.status(500).json({ error: "Could not save the configuration on the server." });
    }
});

// List the loader animations so the landing page can loop through them dynamically
app.get("/loaders/index.json", (req, res) => {
    fs.readdir(path.join(__dirname, "loaders"), (err, files) => {
        if (err) {
            return res.json([]);
        }
        res.json(files.filter((file) => file.toLowerCase().endsWith(".json")).sort());
    });
});

// Serve static files (like bg.jpg) from the current directory
app.use(express.static(path.join(__dirname)));

// Use the Stremio Addon SDK router
app.use("/", getRouter(addonInterface));

// Landing page for the root URL
app.get("/", (req, res) => {
    res.sendFile(path.join(__dirname, "index.html"));
});

app.listen(port, () => {
    console.log(`Addon active on port ${port}`);
    console.log(`http://127.0.0.1:${port}/manifest.json`);
    console.log(`http://127.0.0.1:${port}/configure`);
});
