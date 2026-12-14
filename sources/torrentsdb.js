const { createStreamIndexSource } = require("./streamIndex");

module.exports = createStreamIndexSource({
    id: "torrentsdb",
    name: "MalluFlix",
    provider: "TorrentsDB",
    baseUrl: process.env.TORRENTSDB_BASE_URL || "https://torrentsdb.com"
});
