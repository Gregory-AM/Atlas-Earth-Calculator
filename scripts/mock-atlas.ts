/**
 * A pretend Atlas Earth on localhost, to try the map Worker end to end without touching the real service:
 * `npx tsx`-style run via `npm run mock:atlas`, then `ATLAS_API_BASE=http://localhost:8790/api`.
 * Any cookie that starts with "mock" is a signed-in session; every zoom-14 tile holds three parcels.
 */
import { createServer } from "node:http";

// ---- vector tile builder (just enough protobuf)
const varint = (n: number): number[] => {
  const out: number[] = [];
  while (n > 127) {
    out.push((n & 127) | 128);
    n = Math.floor(n / 128);
  }
  return [...out, n];
};
const ld = (num: number, bytes: number[]) => [num * 8 + 2, ...varint(bytes.length), ...bytes];
const text = (s: string) => [...new TextEncoder().encode(s)];
type P = { x: number; y: number; rarity: number; owner: string; model: string };
function buildTile(layerName: string, parcels: P[]): Uint8Array {
  const keys = ["x", "y", "rarity", "owner", "model"];
  const values: number[][] = [];
  const valueIndex = (v: number | string) => {
    const bytes = typeof v === "number" ? ld(4, [40, ...varint(v)]) : ld(4, ld(1, text(v)));
    const found = values.findIndex((existing) => existing.join() === bytes.join());
    if (found >= 0) return found;
    values.push(bytes);
    return values.length - 1;
  };
  const features = parcels.map((p) => ld(2, [...ld(2, [0, valueIndex(p.x), 1, valueIndex(p.y), 2, valueIndex(p.rarity), 3, valueIndex(p.owner), 4, valueIndex(p.model)]), 24, 3, ...ld(4, [9, 2, 2])]));
  const layer = [...ld(1, text(layerName)), ...features.flat(), ...keys.flatMap((k) => ld(3, text(k))), ...values.flat(), 40, 64];
  return Uint8Array.from(ld(3, layer));
}

const ALICE = "11111111-1111-1111-1111-111111111111";
createServer((req, res) => {
  const path = (req.url ?? "").replace(/^\/api/, "");
  console.log(req.method, path);
  const signedIn = /__AE-Web=mock/.test(String(req.headers.cookie ?? "")) && req.headers["x-csrf"] === "1";
  const send = (status: number, body: Uint8Array | string | null, type = "application/json") => {
    res.writeHead(status, { "content-type": type, "set-cookie": "__AE-Web=mock-renewed-" + Date.now() + "; Path=/; Max-Age=3600; HttpOnly" });
    res.end(body === null ? undefined : Buffer.from(body));
  };
  if (!signedIn) return void (res.writeHead(302, { location: "http://identity.invalid/login" }), res.end());
  if (path === "/places/globalleaderboard/1") return send(200, JSON.stringify([{ rank: 1 }]));
  const tile = /^\/places\/tiles\/14\/(\d+)\/(\d+)\.mvt$/.exec(path);
  if (tile) {
    const [tx, ty] = [Number(tile[1]), Number(tile[2])];
    const parcels: P[] = [0, 1, 2].map((i) => ({ x: tx * 256 + i, y: ty * 256 + 1, rarity: i, owner: ALICE, model: "house" }));
    return send(200, buildTile("parcels", parcels), "application/vnd.mapbox-vector-tile");
  }
  if (path.startsWith("/earth-places/tiles/")) return send(200, buildTile("countries-boundary", []), "application/vnd.mapbox-vector-tile");
  if (path === `/players/profile/${ALICE}`) return send(200, JSON.stringify({ username: "Alice (mock)" }));
  if (path.startsWith("/places/players/")) return send(200, JSON.stringify({ parcelCount: 3, rarities: { Common: 1, Rare: 1, Epic: 1 }, titles: {} }));
  if (path.endsWith("/rent")) return send(200, '{"totalAccrued": 1.25}');
  send(404, null);
}).listen(8790, "127.0.0.1", () => console.log("Pretend Atlas Earth on http://localhost:8790/api"));
