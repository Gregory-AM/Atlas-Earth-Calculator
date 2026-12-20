/**
 * The map backend against a pretend Atlas Earth: the session lifecycle, collection, and the public API. `npm run verify:map`
 * Uses an in-memory database and no network.
 */
import { collect } from "../server/collector";
import { parcelsOfTile } from "../server/mvt";
import { createPublicApi } from "../server/public-api";
import { RateLimiter } from "../server/rate-limit";
import { SessionManager, SessionUnavailableError } from "../server/session-manager";
import { openNodeDb } from "../server/db-node";
import { Store } from "../server/store";

let failures = 0;
const check = (name: string, ok: boolean, detail = "") => {
  if (!ok) failures++;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${ok ? "" : ` ${detail}`}`);
};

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

// ---- the pretend Atlas Earth
const TX = 3820;
const TY = 6560;
const ALICE = "11111111-1111-1111-1111-111111111111";
const BOB = "22222222-2222-2222-2222-222222222222";
const parcelsInTile: P[] = [
  { x: TX * 256 + 1, y: TY * 256 + 1, rarity: 0, owner: ALICE, model: "house" },
  { x: TX * 256 + 2, y: TY * 256 + 1, rarity: 3, owner: ALICE, model: "castle" },
  { x: TX * 256 + 3, y: TY * 256 + 2, rarity: 1, owner: BOB, model: "" },
  { x: (TX + 1) * 256 + 1, y: TY * 256 + 1, rarity: 0, owner: BOB, model: "" }, // belongs to the neighbouring tile (the buffer)
];
const tileBytes = buildTile("parcels", parcelsInTile);
const boundaryBytes = buildTile("countries-boundary", []);

const state = { good: new Set(["good1"]), upstream: [] as { path: string; csrf: string | null; cookie: string | null }[], fail503: 0, expired: false };
let renewals = 0;
const fakeFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input);
  const path = url.replace("https://atlas.test/api", "");
  const headers = (init?.headers ?? {}) as Record<string, string>;
  state.upstream.push({ path, csrf: headers["x-csrf"] ?? null, cookie: headers.cookie ?? null });
  if (headers["x-csrf"] !== "1") return new Response(null, { status: 403 });
  const value = /__AE-Web=([^;]+)/.exec(headers.cookie ?? "")?.[1];
  if (state.expired || !value || !state.good.has(value)) return new Response(null, { status: 302, headers: { location: "https://identity.test/login" } });
  if (state.fail503 > 0) {
    state.fail503--;
    return new Response(null, { status: 503 });
  }
  // Every accepted call slides the session: a fresh cookie comes back.
  const next = `good${++renewals + 1}`;
  state.good.add(next);
  const renew = { "set-cookie": `__AE-Web=${next}; Path=/; Max-Age=3600; HttpOnly` };
  if (path === "/places/globalleaderboard/1") return Response.json([{ rank: 1, playerId: ALICE, parcelCount: 30 }, { rank: 2, playerId: BOB, parcelCount: 20 }], { headers: renew });
  if (path === "/places/countryleaderboard/usa/1") return Response.json([{ rank: 1, playerId: BOB, parcelCount: 11 }], { headers: renew });
  if (path === `/places/tiles/14/${TX}/${TY}.mvt`) return new Response(tileBytes as BodyInit, { headers: { "content-type": "application/vnd.mapbox-vector-tile", ...renew } });
  if (path.startsWith("/places/tiles/")) return new Response(null, { status: 204, headers: renew });
  if (path === "/earth-places/tiles/11/477/820.mvt") return new Response(boundaryBytes as BodyInit, { headers: { "content-type": "application/vnd.mapbox-vector-tile", ...renew } });
  if (path.startsWith("/earth-places/tiles/")) return new Response(null, { status: 204, headers: renew });
  if (path === `/players/profile/${ALICE}`) return Response.json({ username: "Alice", profileImageUrl: "https://img/a.png" }, { headers: renew });
  if (path === `/players/profile/${BOB}`) return Response.json({ username: "Bob" }, { headers: renew });
  if (path.startsWith("/places/players/")) return Response.json({ parcelCount: 2, rarities: { Common: 1, Legendary: 1 }, titles: { city: [{}] } }, { headers: renew });
  if (path.endsWith("/rent")) return new Response('{"totalAccrued": 1.25}', { headers: { "content-type": "application/json", ...renew } });
  return new Response(null, { status: 404 });
}) as typeof fetch;

const store = new Store(openNodeDb(":memory:"));
const session = new SessionManager(store, { apiBase: "https://atlas.test/api", secret: "a-test-secret-of-sixteen-plus", fetch: fakeFetch, minIntervalMs: 0, sleep: async () => undefined, backoffMs: 1 });
const api = createPublicApi({ store, session, adminToken: "admin-secret-token" });
const call = (path: string, init: RequestInit = {}, caller = "1.2.3.4") => api(new Request(`https://site.test${path}`, init), caller);
const GOOD = "__AE-Web=good1; other=1";
const upstreamCalls = () => state.upstream.length;

// 1. no session yet
check("status starts as 'none'", session.status().state === "none");
const nothing = await collect(store, session, { tiles: [{ x: TX, y: TY }] });
check("a job with no session pauses instead of failing or calling Atlas Earth", nothing.state === "paused" && upstreamCalls() === 0, JSON.stringify(nothing));
check("the public tile is an empty 204 before anything is collected, never an error", (await call(`/api/public/map/tiles/14/${TX}/${TY}.mvt`)).status === 204);

// 2. establishing
check("a session Atlas Earth refuses is not kept", (await session.establish("__AE-Web=bogus-cookie-value-here")) === false && session.status().state === "none");
check("a session Atlas Earth accepts is kept", (await session.establish(GOOD)) === true && session.status().state === "active");
const rowEnc = store.getSession().cookieEnc ?? "";
check("the stored session is encrypted at rest", rowEnc.startsWith("v1.") && !rowEnc.includes("good") && !rowEnc.includes("__AE-Web"));
check("the session is created with a timestamp and an expiry from Atlas Earth's own Set-Cookie", Boolean(session.status().createdAt) && Boolean(session.status().expiresAt));
const reopened = new SessionManager(store, { apiBase: "https://atlas.test/api", secret: "a-test-secret-of-sixteen-plus", fetch: fakeFetch, minIntervalMs: 0, sleep: async () => undefined });
check("a restart restores the session from the encrypted store", reopened.usable);
const wrongKey = new SessionManager(store, { apiBase: "https://atlas.test/api", secret: "a-different-secret-sixteen-plus", fetch: fakeFetch });
check("with a different key the session cannot be read (and is dropped, not trusted)", !wrongKey.usable);
await session.establish(GOOD).catch(() => undefined); // the wrong-key manager cleared the shared row; put the session back
if (!session.usable) await session.establish("__AE-Web=good1; other=1");

// 3. collection
state.upstream.length = 0;
const first = await collect(store, session, { tiles: [{ x: TX, y: TY }], names: 10 });
check("collection completes", first.state === "complete" && first.failed === 0, JSON.stringify([first, store.db.prepare("SELECT kind, z, error FROM tasks WHERE status <> 'done'").all()]));
check("every upstream call carries X-CSRF: 1 and the session cookie", state.upstream.every((c) => c.csrf === "1" && (c.cookie ?? "").includes("__AE-Web=")));
check("the session slides: later calls use the renewed cookie", new Set(state.upstream.map((c) => /__AE-Web=([^;]+)/.exec(c.cookie ?? "")?.[1])).size > 1);
check("parcels of the tile are stored, the neighbour's buffer parcel is left out", store.counts().parcels === 3, JSON.stringify(store.counts()));
const stored = store.getTile("parcels", 14, TX, TY);
check("the tile is stored byte for byte as Atlas Earth sent it", Boolean(stored?.body) && Buffer.compare(Buffer.from(stored!.body!), Buffer.from(tileBytes)) === 0);
check("owner names are looked up and saved", store.getPlayer(ALICE)?.name === "Alice" && store.getPlayer(BOB)?.name === "Bob" && store.getPlayer(ALICE)?.rarities?.legendary === 1);
check("outline tiles are collected too", store.getTile("boundaries", 11, 477, 820)?.body !== null && store.getTile("boundaries", 3, 0, 0) !== null);
check("a sync time is recorded", Boolean(store.getMeta("last_sync")));

// 4. the public API works from the store alone
const before = upstreamCalls();
const tile = await call(`/api/public/map/tiles/14/${TX}/${TY}.mvt`, { headers: { cookie: "__AE-Web=visitor", authorization: "Bearer visitor", "x-csrf": "1" } });
const body = Buffer.from(await tile.arrayBuffer());
check("a visitor gets the tile exactly as collected", tile.status === 200 && Buffer.compare(body, Buffer.from(tileBytes)) === 0 && (tile.headers.get("content-type") ?? "").includes("mapbox-vector-tile"));
const parcel = (await (await call(`/api/public/parcels/${TX * 256 + 2}_${TY * 256 + 1}`)).json()) as { rarityName: string; model: string; owner: { id: string; name: string } };
check("a parcel answers with rarity, model and the owner's name", parcel.rarityName === "Legendary" && parcel.model === "castle" && parcel.owner.name === "Alice");
const person = (await (await call(`/api/public/players/${ALICE}`)).json()) as { name: string; parcels: number };
check("a player answers with a name and land", person.name === "Alice" && person.parcels === 2);
const board = (await (await call("/api/public/leaderboard/global")).json()) as { source: string; entries: { rank: number; name: string; parcels: number }[] };
check("the global leaderboard is Atlas Earth's own board, with names from the public profiles", board.source === "live" && board.entries[0].name === "Alice" && board.entries[0].parcels === 30 && board.entries[1].name === "Bob");
const usa = (await (await call("/api/public/leaderboard/country/usa")).json()) as { scope: string; entries: { name: string; parcels: number }[] };
check("a country board is served the same way", usa.scope === "country" && usa.entries[0].name === "Bob" && usa.entries[0].parcels === 11);
check("only leaderboard addresses are ever asked of Atlas Earth", (await call("/api/public/leaderboard/country/..%2Fplayers")).status === 404 && (await call("/api/public/leaderboard/planet")).status === 404 && !state.upstream.some((u) => u.path.includes("..")));
const afterBoards = upstreamCalls();
const status = (await (await call("/api/public/map/status")).json()) as { parcels: number; stale: boolean; lastSync: string | null };
check("the public status says how fresh the data is", status.parcels === 3 && status.stale === false && Boolean(status.lastSync));
check("map, parcel, player and status requests never reach Atlas Earth", upstreamCalls() === afterBoards);
check("the only calls a visitor can cause are leaderboard pages and profiles, with the backend's own session", state.upstream.slice(before).every((u) => /^\/(places\/(global|country)leaderboard\/|players\/profile\/)/.test(u.path) && /__AE-Web=good/.test(u.cookie ?? "")));
check("an uncollected tile and an unknown parcel are handled quietly", (await call("/api/public/map/tiles/14/1/1.mvt")).status === 204 && (await call("/api/public/parcels/1_1")).status === 404);
check("a tile nobody collected yet is queued for the collector, not fetched for the visitor", store.db.prepare("SELECT COUNT(*) AS n FROM tasks WHERE kind = 'parcels' AND z = 14 AND x = 1 AND y = 1 AND status = 'pending'").get()?.n === 1);
const upstreamBefore = state.upstream.length;
await call("/api/public/map/tiles/14/1/1.mvt");
check("asking again neither queues it twice nor calls Atlas Earth", state.upstream.length === upstreamBefore && store.taskCounts().pending >= 1);
check("tiles outside the published zooms are 404", (await call(`/api/public/map/tiles/10/1/1.mvt`)).status === 404);
const everything = JSON.stringify([...[tile, await call("/api/public/map/status")].map((r) => [...r.headers])]);
check("no public response carries a cookie or set-cookie header", !/set-cookie/i.test(everything));
check("the public API accepts only reads", (await call("/api/public/map/status", { method: "POST" })).status === 405);

// 4b. parcels kept without their original tile are drawn on the exact grid
store.replaceTileParcels(14, TX + 5, TY, [{ x: (TX + 5) * 256 + 9, y: TY * 256 + 200, rarity: 2, owner: ALICE, model: "villa" }]);
const drawn = await call(`/api/public/map/tiles/14/${TX + 5}/${TY}.mvt`);
const drawnParcels = parcelsOfTile(new Uint8Array(await drawn.arrayBuffer()), TX + 5, TY);
check("a tile with no original is drawn from the stored parcels, and says so", drawn.status === 200 && drawn.headers.get("x-tile-source") === "drawn-from-stored-parcels" && drawnParcels.length === 1 && drawnParcels[0].y === TY * 256 + 200 && drawnParcels[0].rarity === 2 && drawnParcels[0].owner === ALICE && drawnParcels[0].model === "villa");

// 5. administration: health without secrets
check("the admin route does not answer without the token", (await call("/api/admin/status")).status === 401);
check("a wrong token is refused", (await call("/api/admin/status", { headers: { authorization: "Bearer nope" } })).status === 401);
const admin = await call("/api/admin/status", { headers: { authorization: "Bearer admin-secret-token" } });
const adminText = await admin.text();
check("the admin route shows session and collection health", admin.status === 200 && adminText.includes('"state":"active"') && adminText.includes("lastSuccessfulRequestAt") && adminText.includes("lastRefreshAttemptAt") && adminText.includes('"collection"'));
check("health never contains a token or cookie", !/good\d|__AE-Web|admin-secret|a-test-secret/.test(adminText));
check("with no admin token configured the route does not exist", (await createPublicApi({ store, session })(new Request("https://site.test/api/admin/status"), "x")).status === 404);

// 6. one refresh at a time
state.upstream.length = 0;
const [r1, r2] = await Promise.all([session.refresh(), session.refresh()]);
check("two refreshes at once make one call", r1 && r2 && state.upstream.length === 1);
check("the refresh is recorded", session.status().lastRefreshSucceeded === true);

// 7. retries and backoff
state.fail503 = 2;
const tiny = await session.request("/places/globalleaderboard/1");
check("a 503 is retried and then succeeds", tiny.status === 200);

// 8. only one collection job at a time
check("a second job is refused while the first holds the lock", store.acquireLock("someone-else") && (await collect(store, session, { tiles: [{ x: TX, y: TY }] })).state === "busy");
store.releaseLock("someone-else");

// 9. expiry: pause, keep serving, resume
state.expired = true;
const expired = await collect(store, session, { tiles: [{ x: TX, y: TY }] });
check("an expired session pauses the job", expired.state === "paused", JSON.stringify(expired));
check("the session is reported expired with the failure logged", session.status().state === "expired" && session.status().recentAuthFailures.length > 0 && session.status().consecutiveFailures > 0);
let refused = false;
await session.request("/places/globalleaderboard/1").catch((e: unknown) => (refused = e instanceof SessionUnavailableError));
check("requests are refused locally once expired, not sent over and over", refused);
check("the public map keeps serving the collected data", (await call(`/api/public/map/tiles/14/${TX}/${TY}.mvt`)).status === 200 && (await call(`/api/public/parcels/${TX * 256 + 1}_${TY * 256 + 1}`)).status === 200);
check("queued tiles stay queued for the next run", store.taskCounts().pending > 0);
state.expired = false;
state.good.add("fresh1");
check("signing in again restores the session", (await session.establish("__AE-Web=fresh1; other=1234567")) === true && session.status().state === "active");
const resumed = await collect(store, session, { tiles: [] });
check("the next run resumes the interrupted job", resumed.state === "complete" && store.taskCounts().pending === 0, JSON.stringify(resumed));

// 10. a damaged tile is rejected, not stored
const stale = store.getTile("parcels", 14, TX, TY)!.fetchedAt;
const original = tileBytes.slice();
tileBytes.fill(0xff, 5, 20);
const damaged = await collect(store, session, { tiles: [{ x: TX, y: TY }], boundaries: false, names: 0 });
// (The drawn legacy parcel's tile was queued when it was asked for; the collector then read it as empty, so its parcel is gone: Atlas Earth is the truth.)
check("a tile that cannot be read is rejected after retries and the old copy stays", damaged.failed === 1 && store.getTile("parcels", 14, TX, TY)!.fetchedAt === stale && store.counts().parcels === 3, JSON.stringify([damaged, store.getTile("parcels", 14, TX, TY)!.fetchedAt === stale, store.counts()]));
tileBytes.set(original);

// 11. throttling
const limiter = new RateLimiter(3, 1000, () => 0);
check("the limiter lets 3 through and then asks callers to wait", [1, 2, 3].every(() => limiter.take("a") === 0) && limiter.take("a") > 0 && limiter.take("b") === 0);
const strict = createPublicApi({ store, session, adminToken: "t" });
let limited = 0;
for (let i = 0; i < 25; i++) if ((await strict(new Request("https://site.test/api/admin/status"), "same")).status === 429) limited++;
check("the admin route is rate limited", limited > 0);

store.close();
if (failures) {
  console.error(`${failures} check(s) failed`);
  process.exit(1);
}
console.log("All map backend checks passed");
