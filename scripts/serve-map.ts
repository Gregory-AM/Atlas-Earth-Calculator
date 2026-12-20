/**
 * The map backend: serves the public, read-only map API from the database, keeps the one Atlas Earth session alive,
 * and (optionally) re-collects on a schedule. `npm run map:serve`
 *
 *   PORT=8788  MAP_DB=.data/parcels.db  ADMIN_TOKEN=...  SESSION_SECRET=...(16+ chars)  COLLECT_EVERY_MIN=60  TRUST_PROXY=true
 * (read from the environment or from .env.server)
 */
import { createServer } from "node:http";
import { openBackend } from "../server/backend";
import { collect } from "../server/collector";
import { createPublicApi } from "../server/public-api";

const { store, session } = openBackend();
const api = createPublicApi({ store, session, adminToken: process.env.ADMIN_TOKEN });
const trustProxy = process.env.TRUST_PROXY === "true";
const port = Number(process.env.PORT ?? 8788);

const server = createServer((req, res) => {
  const forwarded = trustProxy ? String(req.headers["x-forwarded-for"] ?? "").split(",")[0].trim() : "";
  const caller = forwarded || req.socket.remoteAddress || "unknown";
  void Promise.resolve(api(new Request(`http://${req.headers.host ?? "localhost"}${req.url ?? "/"}`, { method: req.method, headers: Object.fromEntries(Object.entries(req.headers).filter(([, v]) => typeof v === "string")) as Record<string, string> }), caller)).then((response) => {
    const headers: Record<string, string> = {};
    response.headers.forEach((value, name) => (headers[name] = value));
    res.writeHead(response.status, headers);
    if (req.method === "HEAD") return void res.end();
    void response.arrayBuffer().then((body) => res.end(Buffer.from(body)));
  }).catch(() => {
    res.writeHead(500, { "content-type": "application/json" });
    res.end('{"error":"server"}');
  });
});

session.startKeepAlive();
// Tiles visitors looked at that were not collected yet are queued; read them in small slices, as the Worker's schedule does.
setInterval(() => {
  if (store.taskCounts().pending > 0 && session.usable) void collect(store, session, { resume: true, maxTiles: 40, names: 10 }).catch(() => undefined);
}, 30_000).unref();
const everyMin = Number(process.env.COLLECT_EVERY_MIN ?? 0);
if (everyMin > 0) {
  const run = () => void collect(store, session, { log: (line) => console.log(`[collect] ${line}`) }).then((s) => console.log(`[collect] ${s.state}${s.reason ? `: ${s.reason}` : ""}`));
  setInterval(run, everyMin * 60_000).unref();
}
server.listen(port, () => console.log(`Map API on http://localhost:${port}/api/public/map/status  (session: ${session.status().state})`));
