/** The live data routes against a pretend Atlas Earth: leaderboard mapping, caching, and map tiles. `npm run verify:api` */
import { handle } from "../server";
import type { Env } from "../server/http";
import { open } from "../server/session";

const env: Env = {
  ALLOWED_ORIGIN: "https://site.test",
  PUBLIC_BASE: "https://api.site.test",
  ATLAS_API_BASE: "https://atlas.test/api",
  ATLAS_ME_PATH: "/players/me",
  OAUTH_CLIENT_ID: "client-1",
  OAUTH_CLIENT_SECRET: "shh-secret",
  OAUTH_AUTHORIZE_URL: "https://atlas.test/oauth/authorize",
  OAUTH_TOKEN_URL: "https://atlas.test/oauth/token",
  OAUTH_SCOPE: "leaderboard:read",
  SESSION_SECRET: "x".repeat(40),
  ATLAS_API_TOKEN: "server-key",
};

const bare: Env = { ...env, ATLAS_API_TOKEN: undefined, LEADERBOARD_REQUIRES_LOGIN: "true" };
const noKey: Env = { ...env, ATLAS_API_TOKEN: undefined, ATLAS_COOKIE: undefined };

let failures = 0;
const check = (name: string, ok: boolean, detail = "") => {
  if (!ok) failures++;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${ok ? "" : ` ${detail}`}`);
};

// ---- the pretend Atlas Earth
const FOLLOWED_ID = "11111111-1111-1111-1111-111111111111";
let followedParcels = 3;
const calls: { url: string; csrf: string | null; auth: string | null; cookie: string | null }[] = [];
// A real-shaped tile: layer "parcels" with two parcels carrying x, owner and rarity.
const text = (s: string) => [...new TextEncoder().encode(s)];
const field = (num: number, bytes: number[]) => [num * 8 + 2, bytes.length, ...bytes];
const feature = (tags: number[], geometry: number[]) => field(2, [...field(2, tags), 24, 3, ...field(4, geometry)]);
const stringValue = (s: string) => field(4, field(1, text(s)));
const intValue = (n: number) => field(4, [32, n]);
const layer = [
  ...field(1, text("parcels")),
  ...feature([0, 0, 1, 1, 2, 3], [9, 2, 2]),
  ...feature([0, 0, 1, 2, 2, 3], [9, 4, 4]),
  ...field(3, text("x")), ...field(3, text("owner")), ...field(3, text("rarity")),
  ...intValue(5), ...stringValue("player-one"), ...stringValue("player-two"), ...intValue(2),
  40, 64, // extent 64
];
const tileBytes = Uint8Array.from(field(3, layer));
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input);
  const headers = new Headers(init?.headers);
  calls.push({ url, csrf: headers.get("x-csrf"), auth: headers.get("authorization"), cookie: headers.get("cookie") });
  if (headers.get("x-csrf") !== "1") return new Response("", { status: 403 });
  // Cookies from a half-finished sign-in: Atlas Earth redirects to its login page, which answers 200 HTML.
  if (headers.get("cookie") === "nonce=mid-login-cookie-value-1" && url.endsWith("/places/globalleaderboard/1")) return new Response(null, { status: 302, headers: { location: "https://identity.atlas.test/authorize" } });
  if (headers.get("cookie") === "html=login-page-cookie-value-1" && url.endsWith("/places/globalleaderboard/1")) return new Response("<!DOCTYPE html><html></html>", { status: 200, headers: { "content-type": "text/html" } });
  // A signed-in player's own session reads anything; without one, only the server key works.
  const signedIn = (headers.get("cookie") ?? "").split(";").some((part) => part.trim() === "session=good-cookie-value-123");
  if (!signedIn && headers.get("authorization") !== "Bearer server-key" && url.includes("atlas.test")) return new Response("", { status: 401 });

  if (url === "https://atlas.test/api/places/globalleaderboard/1") return Response.json([{ rank: 1, playerId: "p1", parcelCount: 900, lastPurchaseAt: "2026-12-14T00:00:00Z" }, { rank: 2, playerId: "p2", parcelCount: 800 }]);
  if (url === "https://atlas.test/api/places/globalleaderboard/20") return new Response(null, { status: 204 });
  if (url === "https://atlas.test/api/places/countryleaderboard/usa/1") return Response.json([{ rank: 1, playerId: "p3", parcelCount: 10 }]);
  if (url === "https://atlas.test/api/places/countryleaderboard/usa/20") return Response.json([]);
  if (url === "https://atlas.test/api/places/stateleaderboard/usa/tx/1") return Response.json([{ rank: 1, playerId: "p3", parcelCount: 10 }]);
  if (url === "https://atlas.test/api/players/profile/p1") return Response.json({ id: "p1", username: "First", profileImageUrl: "https://img/p1.jpg", highestTitle: { name: "United States", titleName: "President" } });
  if (url === "https://atlas.test/api/players/profile/p2") return new Response("", { status: 500 });
  if (url === "https://atlas.test/api/players/profile/p3") return Response.json({ id: "p3", username: "Third" });
  if (url === `https://atlas.test/api/players/profile/${FOLLOWED_ID}`) return Response.json({ id: FOLLOWED_ID, username: "Follower" });
  if (url === `https://atlas.test/api/places/players/${FOLLOWED_ID}`) return Response.json({ parcelCount: followedParcels, rarities: { Common: followedParcels - 1, Rare: 1, Epic: 0, Legendary: 0 }, titles: { city: [{}] } });
  if (url === `https://atlas.test/api/players/${FOLLOWED_ID}/rent`) return new Response('{"totalAccrued": 1.2345}', { headers: { "content-type": "application/json" } });
  if (url === "https://atlas.test/api/places/tiles/14/3743/6742.mvt") return new Response(tileBytes, { headers: { "content-type": "application/vnd.mapbox-vector-tile" } });
  if (url === "https://atlas.test/api/places/tiles/14/3744/6742.mvt") return new Response(null, { status: 204 });
  if (url === "https://atlas.test/api/places/tiles/14/3746/6742.mvt") return new Response("", { status: 403 });
  if (url === "https://atlas.test/api/places/tiles/14/3745/6742.mvt") return new Response(new Uint8Array([26, 40, 10, 7, 112]), { headers: { "content-type": "application/vnd.mapbox-vector-tile" } });
  if (url === "https://atlas.test/api/places/tiles/14/3747/6742.mvt") return new Response(tileBytes, { headers: { "content-type": "application/vnd.mapbox-vector-tile", "set-cookie": "__AE-Web=fresh-cookie-1; Path=/; HttpOnly; Secure; SameSite=Lax" } });
  if (url === "https://atlas.test/api/places/tiles/14/3748/6742.mvt") return new Response(tileBytes, { headers: { "content-type": "application/vnd.mapbox-vector-tile" } });
  if (url === "https://atlas.test/api/places/tiles/14/3749/6742.mvt") return new Response(tileBytes, { headers: { "content-type": "application/vnd.mapbox-vector-tile", "set-cookie": "__AE-Web=fresh-cookie-2; Path=/; HttpOnly; Secure" } });
  if (url === "https://atlas.test/api/places/tiles/14/3750/6742.mvt") return new Response(tileBytes, { headers: { "content-type": "application/vnd.mapbox-vector-tile", "set-cookie": "__AE-Web=visitor-renewed-1; Path=/; HttpOnly; Secure; SameSite=Lax" } });
  if (url === "https://atlas.test/api/earth-places/tiles/3/1/1.mvt") return new Response(tileBytes, { headers: { "content-type": "application/vnd.mapbox-vector-tile" } });
  if (url === "https://atlas.test/bff/user") return Response.json([{ type: "sub", value: FOLLOWED_ID }, { type: "name", value: "Tester" }]);
  return new Response("", { status: 404 });
}) as typeof fetch;

const call = (path: string, target: Env = env) => handle(new Request(`https://api.site.test${path}`), target);
const hits = (fragment: string) => calls.filter((c) => c.url.includes(fragment)).length;

// 1. the global board is mapped, with names from the public profiles
const board = await call("/leaderboard/global?page=1");
const page1 = (await board.json()) as { entries: { rank: number; name: string; title: string | null; region: string | null; parcels: number; avatarUrl: string | null }[]; hasMore: boolean; source: string };
check("global board answers 200 with the page shape", board.status === 200 && page1.source === "live" && page1.entries.length === 2);
check("a row keeps rank and parcels, and gains the player's name", page1.entries[0].rank === 1 && page1.entries[0].parcels === 900 && page1.entries[0].name === "First");
check("a row gains the title, its region and the avatar", page1.entries[0].title === "President" && page1.entries[0].region === "United States" && page1.entries[0].avatarUrl === "https://img/p1.jpg");
check("a player with no readable profile still gets a row", page1.entries[1].name === "Unknown player" && page1.entries[1].parcels === 800);
check("the call carries X-CSRF and the server key", calls.some((c) => c.url.endsWith("/places/globalleaderboard/1") && c.csrf === "1" && c.auth === "Bearer server-key"));

// 2. the same board is served from memory for a minute
const before = hits("/places/globalleaderboard/1");
await call("/leaderboard/global?page=1");
check("a second read of the same page does not call Atlas Earth", hits("/places/globalleaderboard/1") === before);
check("a cached board is public for 60 seconds", (board.headers.get("cache-control") ?? "").includes("max-age=60"));

// 3. past the end of the global board
const empty = (await (await call("/leaderboard/global?page=20")).json()) as { entries: unknown[]; hasMore: boolean };
check("a page past the end of the board is an empty page, not an error", empty.entries.length === 0 && empty.hasMore === false);

// 4. narrower boards and path checks
const country = await call("/leaderboard/country/usa?page=1");
check("a country board is read from the country endpoint", country.status === 200 && hits("/places/countryleaderboard/usa/1") === 1);
check("a state board is read from the state endpoint", (await call("/leaderboard/state/usa/tx?page=1")).status === 200 && hits("/places/stateleaderboard/usa/tx/1") === 1);
check("a scope with a missing place is 404", (await call("/leaderboard/state/usa?page=1")).status === 404);
check("an unknown scope is 404", (await call("/leaderboard/planet/earth?page=1")).status === 404);
check("an unsafe slug is 404", (await call("/leaderboard/country/../../admin?page=1")).status === 404);
check("page 99 is clamped to the last page", (await call("/leaderboard/country/usa?page=99")).status === 200 && hits("/places/countryleaderboard/usa/20") === 1);

// 5. credentials
check("no credentials at all is 503 with a reason", (await call("/leaderboard/country/usa?page=2", noKey)).status === 503);
check("per-player mode without a session is 401", (await call("/leaderboard/global?page=2", bare)).status === 401);

// 6. map tiles
const tile = await call("/map/tiles/14/3743/6742.mvt");
const bytes = new Uint8Array(await tile.arrayBuffer());
const bytesText = new TextDecoder("latin1").decode(bytes);
check("a tile is passed through with its type", tile.status === 200 && tile.headers.get("content-type") === "application/vnd.mapbox-vector-tile" && bytes.length > 0);
check("a tile loses its owner key and owner ids", !bytesText.includes("owner") && !bytesText.includes("player-") && bytes.length < tileBytes.length);
check("a tile keeps its other properties and geometry", bytesText.includes("parcels") && bytesText.includes("rarity") && bytesText.includes("x") && bytes.length > 20);
check("a tile allows the site's origin and is cached for half a minute", tile.headers.get("access-control-allow-origin") === "https://site.test" && (tile.headers.get("cache-control") ?? "").includes("max-age=30"));
check("a tile sends X-CSRF and the server key", calls.some((c) => c.url.endsWith("/places/tiles/14/3743/6742.mvt") && c.csrf === "1" && c.auth === "Bearer server-key"));
const tileHits = hits("/places/tiles/14/3743/6742.mvt");
await call("/map/tiles/14/3743/6742.mvt");
check("a second request for a tile does not call Atlas Earth", hits("/places/tiles/14/3743/6742.mvt") === tileHits);
check("an empty tile stays empty", (await call("/map/tiles/14/3744/6742.mvt")).status === 204);
const broken = await call("/map/tiles/14/3745/6742.mvt");
check("a tile that can't be read is 502, never passed on", broken.status === 502 && (await broken.text()).length < 100);
check("a tile Atlas Earth refuses with 403 is 403, not a generic error", (await call("/map/tiles/14/3746/6742.mvt")).status === 403);
check("a tile outside the world is 404", (await call("/map/tiles/14/99999/6742.mvt")).status === 404);
check("a tile with too high a zoom is 404", (await call("/map/tiles/25/1/1.mvt")).status === 404);
check("a tile with a bad number is 404", (await call("/map/tiles/14/abc/6742.mvt")).status === 404);
const noCred = await call("/map/tiles/10/1/1.mvt", noKey);
check("a tile without credentials is 503", noCred.status === 503);
check("a failed tile is cached for 10 seconds, not retried at once", (noCred.headers.get("cache-control") ?? "") === "private, max-age=10");

// 7. the calculator follows a player: a fresh read skips the cache so a parcel set down since shows up.
const first = await call(`/map/players/${FOLLOWED_ID}`);
const firstBody = (await first.json()) as { parcels: number | null; rarities: Record<string, number> | null; badges: number | null };
check("a player's land comes with counts, badges and a five-minute cache", first.status === 200 && firstBody.parcels === 3 && firstBody.rarities?.common === 2 && firstBody.badges === 1 && (first.headers.get("cache-control") ?? "").includes("max-age=300"), JSON.stringify(firstBody));
const profileHits = () => hits(`/places/players/${FOLLOWED_ID}`);
const seen = profileHits();
const sudden = await call(`/map/players/${FOLLOWED_ID}?fresh=1`);
check("a fresh read right after is served from the proxy and never cached by the browser", sudden.status === 200 && sudden.headers.get("cache-control") === "private, no-store" && profileHits() === seen);
followedParcels = 4;
const realNow2 = Date.now;
Date.now = () => realNow2() + 11_000;
const next = await call(`/map/players/${FOLLOWED_ID}?fresh=1`);
Date.now = realNow2;
const nextBody = (await next.json()) as { parcels: number | null };
check("a fresh read after ten seconds calls Atlas Earth again and sees the new parcel", nextBody.parcels === 4 && profileHits() > seen, JSON.stringify(nextBody));

// An expired cookie or key: the board says "expired" (not a vague 502), or keeps the last board marked stale.
const revoked: Env = { ...env, ATLAS_API_TOKEN: "revoked" };
const fresh = await call("/leaderboard/country/usa?page=2", revoked);
check("a refused credential on a board never seen is 401 'expired'", fresh.status === 401 && ((await fresh.json()) as { error: string }).error === "expired");
const status = (await (await call("/auth/status", revoked)).json()) as { kind: string; state: string };
check("/auth/status reports the credential as expired", status.kind === "token" && status.state === "expired");
const realNow = Date.now;
Date.now = () => realNow() + 120_000;
const old = (await (await call("/leaderboard/global?page=1", revoked)).json()) as { stale?: boolean; staleReason?: string; entries: unknown[] };
Date.now = realNow;
check("a refused credential still shows the last board, marked stale", old.stale === true && old.staleReason === "expired" && old.entries.length === 2);
check("/auth/status with no credential is 'missing'", ((await (await call("/auth/status", noKey)).json()) as { state: string }).state === "missing");

// The sign-in popout hands the proxy a cookie. It is checked first, and only taken from the allowed site on a local proxy.
const local: Env = { ...noKey, ALLOW_COOKIE_PASTE: "true" };
const paste = (cookie: unknown, target: Env, origin: string | null = target.ALLOWED_ORIGIN, path = "/auth/cookie") =>
  handle(new Request(`https://api.site.test${path}`, { method: "POST", headers: { "content-type": "application/json", ...(origin ? { origin } : {}) }, body: JSON.stringify({ cookie }) }), target);
const saved: string[] = [];
local.persistCookie = (c) => void saved.push(c);
check("a pasted cookie is refused unless the proxy allows it", (await paste("session=good-cookie-value-123", noKey)).status === 403);
check("a pasted cookie from another site is refused", (await paste("session=good-cookie-value-123", local, "https://evil.test")).status === 403);
check("a pasted cookie with no origin is refused", (await paste("session=good-cookie-value-123", local, null)).status === 403);
check("something that is not a cookie is 400", (await paste("nope", local)).status === 400);
check("a cookie with a line break is 400", (await paste("session=good-cookie-value\r\nx-evil: 1", local)).status === 400);
check("a cookie Atlas Earth refuses is 401 and not kept", (await paste("session=wrong-cookie-value-9999", local)).status === 401 && saved.length === 0);
check("cookies from a half-finished sign-in (a redirect to the login page) are 401 and not kept", (await paste("nonce=mid-login-cookie-value-1", local)).status === 401 && saved.length === 0);
check("an HTML page answering 200 is not a signed-in session", (await paste("html=login-page-cookie-value-1", local)).status === 401 && saved.length === 0);
check("before a good paste there is no credential", (await call("/map/tiles/10/1/1.mvt", local)).status === 503);
const accepted = await paste("Cookie: session=good-cookie-value-123", local);
check("a good cookie is accepted (and a leading 'Cookie:' is dropped)", accepted.status === 200 && saved[0] === "session=good-cookie-value-123");
check("the answer never echoes the cookie", !(await accepted.text()).includes("good-cookie"));
check("afterwards the proxy has a credential", ((await (await call("/auth/status", local)).json()) as { kind: string; state: string }).kind === "cookie");
await paste("", local, local.ALLOWED_ORIGIN, "/auth/cookie/clear");
check("forgetting the cookie clears it", saved[1] === "" && ((await (await call("/auth/status", local)).json()) as { kind: string }).kind === "none");

// A hosted site takes each visitor's own session, and keeps it on that visitor's browser only (server/visitor.ts).
const hosted: Env = { ...noKey, VISITOR_SIGN_IN: "true", LEADERBOARD_REQUIRES_LOGIN: "true" };
const hostedPaste = (cookie: string) =>
  handle(new Request("https://api.site.test/auth/cookie", { method: "POST", headers: { "content-type": "application/json", origin: hosted.ALLOWED_ORIGIN }, body: JSON.stringify({ cookie }) }), hosted);
const member = await hostedPaste("session=good-cookie-value-123");
const jar = (member.headers.get("set-cookie") ?? "").split(";")[0];
const asVisitor = (path: string) => handle(new Request(`https://api.site.test${path}`, { headers: { cookie: jar } }), hosted);
check("a hosted site takes a visitor's session and seals it in their own cookie", member.status === 200 && jar.startsWith("ae_atlas=") && jar.length > 40);
check("the sealed cookie is HttpOnly and holds no readable session", /HttpOnly/i.test(member.headers.get("set-cookie") ?? "") && !(member.headers.get("set-cookie") ?? "").includes("good-cookie"));
check("/auth/status says this browser is signed in", ((await (await asVisitor("/auth/status")).json()) as { visitor: boolean }).visitor === true);
check("a signed-out visitor is refused the map", (await handle(new Request("https://api.site.test/map/tiles/14/3744/6742.mvt"), hosted)).status === 401);
const visitTile = await asVisitor("/map/tiles/14/3744/6742.mvt");
check("a signed-in visitor reads the map", visitTile.status === 204, `${visitTile.status} ${await visitTile.text()}`);
const boundary = await asVisitor("/map/boundaries/3/1/1.mvt");
check("a signed-in visitor reads boundary tiles from earth-places", boundary.status === 200 && boundary.headers.get("content-type") === "application/vnd.mapbox-vector-tile", `${boundary.status}`);
const me = await asVisitor("/map/me");
check("the map can learn the signed-in visitor's player id", me.status === 200 && ((await me.json()) as { playerId: string | null }).playerId === FOLLOWED_ID);
const renewTile = await asVisitor("/map/tiles/14/3750/6742.mvt");
const renewJar = (renewTile.headers.get("set-cookie") ?? "").split(";")[0];
const renewKept = await open<{ cookie: string }>(hosted.SESSION_SECRET, renewJar.replace(/^ae_atlas=/, ""));
check(
  "a visitor's renewed Atlas Earth cookie is sealed back into their own cookie",
  renewTile.status === 200 && renewJar.startsWith("ae_atlas=") && renewJar !== jar && Boolean(renewKept?.cookie.includes("session=good-cookie-value-123")) && Boolean(renewKept?.cookie.includes("__AE-Web=visitor-renewed-1")),
  `${renewTile.status} ${renewJar.slice(0, 24)}`,
);
const ownBoard = await asVisitor("/leaderboard/global?page=1");
check("a signed-in visitor reads the board, privately", ownBoard.status === 200 && (ownBoard.headers.get("cache-control") ?? "") === "private, no-store", `${ownBoard.status} ${ownBoard.headers.get("cache-control")} ${await ownBoard.text()}`);

// 8. Atlas Earth renews its session cookie with Set-Cookie: the proxy keeps the renewed cookie for the next call.
const savedCookies: string[] = [];
const rotating: Env = { ...noKey, ATLAS_COOKIE: "session=good-cookie-value-123", persistCookie: (c) => void savedCookies.push(c) };
const renewed = await call("/map/tiles/14/3747/6742.mvt", rotating);
check("a renewed Set-Cookie from Atlas Earth is kept", renewed.status === 200 && savedCookies.some((c) => c.includes("__AE-Web=fresh-cookie-1")), `${renewed.status} ${JSON.stringify(savedCookies)}`);
await call("/map/tiles/14/3748/6742.mvt", rotating);
check("the next Atlas Earth call carries the renewed cookie", (calls.at(-1)?.cookie ?? "").includes("__AE-Web=fresh-cookie-1"), calls.at(-1)?.cookie ?? "");

// The keep-alive route refreshes the session, and only our own page or a caller with the shared key may use it.
check("keepalive without our origin or key is refused", (await call("/auth/keepalive", rotating)).status === 403);
const kept = await handle(new Request("https://api.site.test/auth/keepalive", { method: "POST", headers: { origin: rotating.ALLOWED_ORIGIN } }), rotating);
const keptBody = (await kept.json()) as { ok: boolean; kind: string };
check("our own page can keep the session alive", kept.status === 200 && keptBody.ok && keptBody.kind === "cookie", `${kept.status} ${JSON.stringify(keptBody)}`);
const keyedEnv: Env = { ...rotating, KEEPALIVE_KEY: "cron-key-123" };
check("a scheduled job with the keepalive key can refresh the session", (await handle(new Request("https://api.site.test/auth/keepalive", { headers: { "x-keepalive-key": "cron-key-123" } }), keyedEnv)).status === 200);
check("a wrong keepalive key is refused", (await handle(new Request("https://api.site.test/auth/keepalive", { headers: { "x-keepalive-key": "wrong" } }), keyedEnv)).status === 403);

// The renewed cookie is also written to the bound KV namespace, so every proxy instance can use it.
const kvStore = new Map<string, string>();
const kvEnv: Env = { ...noKey, ATLAS_KV: { get: async (k) => kvStore.get(k) ?? null, put: async (k, v) => void kvStore.set(k, v) }, ATLAS_COOKIE: "session=good-cookie-value-123", persistCookie: () => undefined };
await call("/map/tiles/14/3749/6742.mvt", kvEnv);
check("the renewed cookie is saved to KV", [...kvStore.values()].some((v) => v.includes("fresh-cookie-2")), JSON.stringify([...kvStore.keys()]));

if (failures) throw new Error(`${failures} live-data check(s) FAILED`);
console.log("\nAll live-data checks passed");
