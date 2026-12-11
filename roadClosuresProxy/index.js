const { timingSafeEqual } = require("node:crypto");
const { getAllowedProxyUrl } = require("./roadClosuresProxyTargets");

const MAX_BYTES = 5 * 1024 * 1024;

function isAuthorized(req, token) {
    const supplied = Buffer.from(req.get("authorization") || "");
    const expected = Buffer.from(`Bearer ${token}`);
    return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

async function roadClosuresProxy(req, res) {
    const token = process.env.ROAD_CLOSURES_PROXY_TOKEN;
    res.set("Cache-Control", "no-store");
    if (!token) return res.status(503).json({ error: "Proxy not configured" });
    if (!isAuthorized(req, token)) return res.status(401).json({ error: "Unauthorized" });

    const target = getAllowedProxyUrl(req.query.url);
    if (!target) return res.status(400).json({ error: "URL is not allowed" });

    try {
        const upstream = await fetch(target, {
            method: "GET",
            headers: { Accept: "application/json" },
            redirect: "manual",
            signal: AbortSignal.timeout(30000)
        });
        if (upstream.status >= 300 && upstream.status < 400) {
            await upstream.body?.cancel();
            return res.status(502).json({ error: "Upstream redirect not allowed" });
        }
        if (!upstream.ok) {
            await upstream.body?.cancel();
            return res.status(upstream.status).json({ error: `Upstream HTTP ${upstream.status}` });
        }
        const chunks = [];
        let bytes = 0;
        if (upstream.body) {
            for await (const chunk of upstream.body) {
                bytes += chunk.byteLength;
                if (bytes > MAX_BYTES) {
                    return res.status(502).json({ error: "Upstream response too large" });
                }
                chunks.push(Buffer.from(chunk));
            }
        }
        const contentType = upstream.headers.get("content-type") || "";
        res.type(contentType.includes("json") ? "application/json" : "text/plain");
        return res.status(upstream.status).send(Buffer.concat(chunks));
    } catch (error) {
        console.warn(`[road-closures-proxy] ${target.hostname}: ${error.name}`);
        const status = ["TimeoutError", "AbortError"].includes(error.name) ? 504 : 502;
        return res.status(status).json({ error: "Upstream request failed" });
    }
}

module.exports = { roadClosuresProxy };
