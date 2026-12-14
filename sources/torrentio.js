const { createStreamIndexSource } = require("./streamIndex");

module.exports = createStreamIndexSource({
    id: "torrentio",
    name: "MalluFlix",
    provider: "Torrentio",
    baseUrl: process.env.TORRENTIO_BASE_URL || "https://torrentio.strem.fun"
});
