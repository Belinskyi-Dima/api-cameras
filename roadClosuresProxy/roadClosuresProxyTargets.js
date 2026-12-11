// Allow only public road-closure endpoints explicitly configured here.
const ALLOWED_ORIGINS = new Set([
    "https://hotline.gov.sk.ca",
    "https://511.novascotia.ca",
    "https://fl511.com"
]);

function getAllowedProxyUrl(value) {
    if (typeof value !== "string" || value.length > 2048) return null;
    try {
        const url = new URL(value);
        if (!ALLOWED_ORIGINS.has(url.origin) || url.username ||
            url.password || url.search || url.hash) return null;
        if (url.pathname === "/map/mapIcons/Closures" ||
            /^\/map\/data\/Closures\/[a-zA-Z0-9_-]{1,128}$/.test(url.pathname)) {
            return url;
        }
    } catch {}
    return null;
}

module.exports = { getAllowedProxyUrl };
