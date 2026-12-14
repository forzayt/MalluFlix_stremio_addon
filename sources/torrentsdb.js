/*
 * TorrentsDB (https://torrentsdb.com). Returns torrent streams (infoHash +
 * trackers) for any title:
 *   movie  -> {baseUrl}/stream/movie/{imdbId}.json
 *   series -> {baseUrl}/stream/series/{imdbId}:{season}:{episode}.json
 * The response already uses the Stremio stream format, so it is passed through.
 */

const MOVIE_ID = /^tt\d+$/;
const SERIES_ID = /^(tt\d+):(\d+):(\d+)$/;

const BASE_URL = (process.env.TORRENTSDB_BASE_URL || "https://torrentsdb.com").replace(/\/+$/, "");
const REQUEST_TIMEOUT = 10000;

module.exports = {
    id: "torrentsdb",
    name: "MalluFlix",
    hosts: {
        movie: `${BASE_URL}/stream/movie`,
        series: `${BASE_URL}/stream/series`
    },

    async getStreams({ type, id }) {
        if (!id) return [];

        if (type === "movie" && !MOVIE_ID.test(id)) return [];
        if (type === "series" && !SERIES_ID.test(id)) return [];
        if (type !== "movie" && type !== "series") return [];

        const url = `${BASE_URL}/stream/${type}/${id}.json`;

        try {
            const response = await fetch(url, {
                headers: { Accept: "application/json" },
                signal: AbortSignal.timeout(REQUEST_TIMEOUT)
            });

            if (!response.ok) {
                console.error(`TorrentsDB returned ${response.status} for ${type} ${id}`);
                return [];
            }

            const data = await response.json();
            if (!data || !Array.isArray(data.streams)) return [];

            return data.streams
                .filter((stream) => stream && (stream.url || stream.infoHash))
                .map((stream) => (
                    typeof stream.name === "string"
                        ? { ...stream, name: stream.name.replace(/TorrentsDB/gi, "MalluFlix") }
                        : stream
                ));
        } catch (err) {
            console.error(`TorrentsDB request failed for ${type} ${id}:`, err.message);
            return [];
        }
    }
};
