/*
 * Shared factory for Stremio-compatible stream index endpoints (TorrentsDB,
 * Torrentio, ...). They already answer with Stremio stream objects:
 *   movie  -> {baseUrl}/stream/movie/{imdbId}.json
 *   series -> {baseUrl}/stream/series/{imdbId}:{season}:{episode}.json
 * The response is passed through, with the provider label optionally rebranded.
 */

const MOVIE_ID = /^tt\d+$/;
const SERIES_ID = /^(tt\d+):(\d+):(\d+)$/;

const REQUEST_TIMEOUT = 10000;

const trimBase = (url) => String(url).replace(/\/+$/, "");

const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function createStreamIndexSource({
    id,
    name,
    provider,
    baseUrl
}) {
    const base = trimBase(baseUrl);
    const providerPattern = provider ? new RegExp(escapeRegExp(provider), "gi") : null;

    const rebrand = (stream) => {
        if (!providerPattern || typeof stream.name !== "string") return stream;
        return { ...stream, name: stream.name.replace(providerPattern, name) };
    };

    return {
        id,
        name,
        hosts: {
            movie: `${base}/stream/movie`,
            series: `${base}/stream/series`
        },

        async getStreams({ type, id: mediaId }) {
            if (!mediaId) return [];

            if (type === "movie" && !MOVIE_ID.test(mediaId)) return [];
            if (type === "series" && !SERIES_ID.test(mediaId)) return [];
            if (type !== "movie" && type !== "series") return [];

            const url = `${base}/stream/${type}/${mediaId}.json`;

            try {
                const response = await fetch(url, {
                    headers: { Accept: "application/json" },
                    signal: AbortSignal.timeout(REQUEST_TIMEOUT)
                });

                if (!response.ok) {
                    console.error(`${id} returned ${response.status} for ${type} ${mediaId}`);
                    return [];
                }

                const data = await response.json();
                if (!data || !Array.isArray(data.streams)) return [];

                return data.streams
                    .filter((stream) => stream && (stream.url || stream.infoHash))
                    .map(rebrand);
            } catch (err) {
                console.error(`${id} request failed for ${type} ${mediaId}:`, err.message);
                return [];
            }
        }
    };
}

module.exports = { createStreamIndexSource };
