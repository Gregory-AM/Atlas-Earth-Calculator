/**
 * The map's data host (https://tiles.gregoryam.com), as a small Worker over the R2 bucket. No database and no Durable Object.
 *
 *   GET /tiles/14/{x}/{y}.mvt           a parcel tile: stored, or read from Atlas Earth right now if missing; refreshed when over an hour old
 *   GET /boundaries/{3|6|11}/{x}/{y}.mvt  country / state / city outlines, the same way (kept 30 days)
 *   GET /owner/{id}.json                an owner's public name and land, read now if not stored in the last day
 *   GET /leaderboard/{scope}/.../{page}.json   a leaderboard page: stored, or read now if missing (every state and city works)
 *   GET /players/..., /status.json      files from the bucket
 *   POST /_admin/session, GET /_admin/status           the owner's session (Authorization: Bearer ADMIN_TOKEN)
 *
 * A visitor needs no account and sends nothing to Atlas Earth. The Worker reads only map tiles and public profiles, one at a time
 * per tile, with a fixed budget a minute. The Atlas Earth session is kept encrypted in the bucket (AES-GCM, key from SESSION_SECRET)
 * and is never logged or returned. Without a session, or when Atlas Earth refuses it, stored data is still served and a missing
 * tile is an empty 204.
 */

interface R2Object {
  size: number;
  uploaded: Date;
  customMetadata?: Record<string, string>;
  body: ReadableStream;
  arrayBuffer(): Promise<ArrayBuffer>;
  text(): Promise<string>;
}
interface R2Bucket {
  get(key: string): Promise<R2Object | null>;
  put(key: string, value: ArrayBuffer | string, options?: { httpMetadata?: { contentType?: string }; customMetadata?: Record<string, string> }): Promise<unknown>;
  delete(key: string): Promise<void>;
}
interface Env {
  TILES: R2Bucket;
  SESSION_SECRET?: string;
  ADMIN_TOKEN?: string;
  ATLAS_API_BASE: string;
}
interface Ctx {
  waitUntil(work: Promise<unknown>): void;
}

const TILE_TYPE = "application/vnd.mapbox-vector-tile";
const CHECK_PATH = "/places/globalleaderboard/1";
const SESSION_KEY = "_private/session";
const STATUS_KEY = "_private/status";
const PARCEL_TTL = 60 * 60_000;
const BOUNDARY_TTL = 30 * 24 * 60 * 60_000;
const OWNER_TTL = 24 * 60 * 60_000;
const BOARD_TTL = 10 * 60_000;
const PROFILE_TTL = 24 * 60 * 60_000;
const BOARD_PAGE_SIZE = 25;
const BOARD_MAX_PAGE = 20;
const BUDGET_PER_MINUTE = 240;
const BOUNDARY_ZOOMS = [3, 6, 11];
const BOARD_SCOPES = ["global", "country", "state", "city"] as const;
type BoardScope = (typeof BOARD_SCOPES)[number];
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SLUG = /^[a-z0-9-]{1,60}$/;
const FILE = /^(players|leaderboard)\/[a-z0-9\-/]+\.json$|^status\.json$/;
const CORS = { "access-control-allow-origin": "*", "access-control-allow-methods": "GET, HEAD, OPTIONS", "access-control-expose-headers": "etag" };

const reply = (body: unknown, status = 200, extra: Record<string, string> = {}) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...CORS, ...extra } });

// ---- the Atlas Earth session
let cached: { cookie: string; at: number } | null = null;
let badUntil = 0;
let lastSaved = 0;
const spent: number[] = [];

const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const unb64 = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
async function aesKey(secret: string): Promise<CryptoKey> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(secret));
  return crypto.subtle.importKey("raw", digest, "AES-GCM", false, ["encrypt", "decrypt"]);
}
async function seal(env: Env, cookie: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await aesKey(env.SESSION_SECRET ?? ""), new TextEncoder().encode(cookie)));
  return JSON.stringify({ iv: b64(iv), data: b64(data) });
}
async function open(env: Env, text: string): Promise<string | null> {
  try {
    const { iv, data } = JSON.parse(text) as { iv: string; data: string };
    return new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(iv) }, await aesKey(env.SESSION_SECRET ?? ""), unb64(data)));
  } catch {
    return null;
  }
}

async function loadCookie(env: Env): Promise<string | null> {
  if (!env.SESSION_SECRET) return null;
  if (cached && Date.now() - cached.at < 60_000) return cached.cookie;
  const stored = await env.TILES.get(SESSION_KEY);
  const cookie = stored ? await open(env, await stored.text()) : null;
  cached = cookie ? { cookie, at: Date.now() } : null;
  return cookie;
}

/** The cookie with whatever a response's Set-Cookie headers renewed (the session slides forward while it is used). */
function renewed(cookie: string, response: Response): string {
  const set = (response.headers as unknown as { getSetCookie?: () => string[] }).getSetCookie?.() ?? [];
  if (!set.length) return cookie;
  const pairs = new Map(cookie.split(/;\s*/).filter(Boolean).map((p) => [p.slice(0, p.indexOf("=")), p] as const));
  for (const line of set) {
    const pair = line.split(";")[0];
    const name = pair.slice(0, pair.indexOf("="));
    if (!name) continue;
    if (/max-age\s*=\s*0\b/i.test(line) || pair.endsWith("=")) pairs.delete(name);
    else pairs.set(name, pair);
  }
  return [...pairs.values()].join("; ");
}

async function note(env: Env, state: "active" | "expired", extra: Record<string, unknown> = {}): Promise<void> {
  await env.TILES.put(STATUS_KEY, JSON.stringify({ state, at: new Date().toISOString(), ...extra }), { httpMetadata: { contentType: "application/json" } });
}

/** One read from Atlas Earth with the session: a Response, or null when there is no usable session, no budget, or Atlas Earth cannot be reached. */
async function atlas(env: Env, ctx: Ctx, path: string, accept = "application/json"): Promise<Response | null> {
  if (Date.now() < badUntil) return null;
  const now = Date.now();
  while (spent.length && now - spent[0] > 60_000) spent.shift();
  if (spent.length >= BUDGET_PER_MINUTE) return null;
  const cookie = await loadCookie(env);
  if (!cookie) return null;
  spent.push(now);
  let response: Response;
  try {
    response = await fetch(env.ATLAS_API_BASE + path, { headers: { "x-csrf": "1", accept, cookie, ...(accept === TILE_TYPE ? { "content-type": accept } : {}) }, redirect: "manual" });
  } catch {
    return null;
  }
  // A redirect is Atlas Earth sending us to its sign-in page: the session is gone.
  if ((response.status >= 300 && response.status < 400) || response.status === 401 || response.status === 403) {
    await response.arrayBuffer().catch(() => undefined);
    badUntil = Date.now() + 5 * 60_000;
    ctx.waitUntil(note(env, "expired", { reason: `Atlas Earth answered ${response.status}` }));
    return null;
  }
  const next = renewed(cookie, response);
  if (next !== cookie) {
    cached = { cookie: next, at: Date.now() };
    if (Date.now() - lastSaved > 60_000) {
      lastSaved = Date.now();
      ctx.waitUntil(seal(env, next).then((sealed) => env.TILES.put(SESSION_KEY, sealed)));
    }
  }
  return response;
}

// ---- tiles
const fetchedAt = (o: R2Object) => Number(o.customMetadata?.fetched) || o.uploaded.getTime();

/** Reads one tile from Atlas Earth and stores it (an empty tile is stored as an empty object, so it is not asked for again until stale). */
function live(env: Env, ctx: Ctx, kind: "tiles" | "boundaries", z: number, x: number, y: number): Promise<"stored" | "empty" | null> {
  const key = `${kind}/${z}/${x}/${y}.mvt`;
  const path = kind === "tiles" ? `/places/tiles/${z}/${x}/${y}.mvt` : `/earth-places/tiles/${z}/${x}/${y}.mvt`;
  return (async () => {
    const response = await atlas(env, ctx, path, TILE_TYPE);
    if (!response) return null;
    if (response.status === 204 || response.status === 404) {
      await response.arrayBuffer().catch(() => undefined);
      await env.TILES.put(key, new ArrayBuffer(0), { httpMetadata: { contentType: TILE_TYPE }, customMetadata: { fetched: String(Date.now()) } });
      return "empty";
    }
    if (!response.ok) {
      await response.arrayBuffer().catch(() => undefined);
      return null;
    }
    const bytes = await response.arrayBuffer();
    if (bytes.byteLength < 1) return null;
    await env.TILES.put(key, bytes, { httpMetadata: { contentType: TILE_TYPE }, customMetadata: { fetched: String(Date.now()) } });
    return "stored";
  })().catch(() => null);
}

const once = <T>(map: Map<string, Promise<T>>, key: string, make: () => Promise<T>): Promise<T> => {
  const running = map.get(key);
  if (running) return running;
  const job = make().finally(() => map.delete(key));
  map.set(key, job);
  return job;
};
const jobs = new Map<string, Promise<"stored" | "empty" | null>>();

async function tile(env: Env, ctx: Ctx, kind: "tiles" | "boundaries", parts: string[]): Promise<Response> {
  const [z, x, y] = [Number(parts[0]), Number(parts[1]), Number((parts[2] ?? "").replace(/\.mvt$/, ""))];
  const zooms = kind === "tiles" ? [14] : BOUNDARY_ZOOMS;
  const edge = 2 ** z;
  if (parts.length !== 3 || ![z, x, y].every(Number.isInteger) || !zooms.includes(z) || x < 0 || y < 0 || x >= edge || y >= edge) return reply({ error: "not found" }, 404);
  const key = `${kind}/${z}/${x}/${y}.mvt`;
  const ttl = kind === "tiles" ? PARCEL_TTL : BOUNDARY_TTL;
  let object = await env.TILES.get(key);
  const age = object ? Date.now() - fetchedAt(object) : Infinity;
  if (!object) {
    // Never stored: read it now, so the visitor sees it at once.
    const got = await once(jobs, key, () => live(env, ctx, kind, z, x, y));
    if (got === "empty") return new Response(null, { status: 204, headers: { ...CORS, "cache-control": "public, max-age=60" } });
    if (got === "stored") object = await env.TILES.get(key);
  } else if (age > ttl) {
    // Stored but old: serve it now, renew it in the background.
    ctx.waitUntil(once(jobs, key, () => live(env, ctx, kind, z, x, y)));
  }
  if (!object) return new Response(null, { status: 204, headers: { ...CORS, "cache-control": "public, max-age=30" } });
  if (object.size === 0) return new Response(null, { status: 204, headers: { ...CORS, "cache-control": "public, max-age=60" } });
  return new Response(object.body, { status: 200, headers: { "content-type": TILE_TYPE, "cache-control": "public, max-age=60", ...CORS } });
}

// ---- owners
const ownerJobs = new Map<string, Promise<string | null>>();

async function ownerLive(env: Env, ctx: Ctx, id: string): Promise<string | null> {
  const profile = await atlas(env, ctx, `/players/profile/${id}`);
  if (!profile?.ok) return null;
  const info = (await profile.json().catch(() => ({}))) as { username?: string | null; profileImageUrl?: string | null };
  const places = await atlas(env, ctx, `/places/players/${id}`);
  const land = places?.ok ? ((await places.json().catch(() => ({}))) as { parcelCount?: number; rarities?: Record<string, number> }) : {};
  const rent = await atlas(env, ctx, `/players/${id}/rent`);
  // The rent is a long decimal; read as a number it would round, so the digits are taken as text.
  const accrued = rent?.ok ? ((await rent.text()).match(/"totalAccrued"\s*:\s*(\d+(?:\.\d+)?)/)?.[1] ?? null) : null;
  const counts = land.rarities ?? {};
  const parcels = Number(land.parcelCount ?? 0);
  const body = JSON.stringify({
    id,
    name: info.username ?? null,
    avatarUrl: info.profileImageUrl ?? null,
    parcels: parcels > 0 ? parcels : null,
    rarities: parcels > 0 ? { common: Number(counts.Common ?? 0), rare: Number(counts.Rare ?? 0), epic: Number(counts.Epic ?? 0), legendary: Number(counts.Legendary ?? 0) } : null,
    accrued,
    asOf: new Date().toISOString(),
  });
  await env.TILES.put(`owners/${id.toLowerCase()}.json`, body, { httpMetadata: { contentType: "application/json" }, customMetadata: { fetched: String(Date.now()) } });
  return body;
}

async function owner(env: Env, ctx: Ctx, id: string): Promise<Response> {
  if (!ID.test(id)) return reply({ error: "not found" }, 404);
  const key = `owners/${id.toLowerCase()}.json`;
  const stored = await env.TILES.get(key);
  const fresh = stored && Date.now() - fetchedAt(stored) < OWNER_TTL;
  if (stored && fresh) return new Response(await stored.text(), { headers: { "content-type": "application/json", "cache-control": "public, max-age=300", ...CORS } });
  const body = await once(ownerJobs, key, () => ownerLive(env, ctx, id).catch(() => null));
  if (body) return new Response(body, { headers: { "content-type": "application/json", "cache-control": "public, max-age=300", ...CORS } });
  if (stored) return new Response(await stored.text(), { headers: { "content-type": "application/json", "cache-control": "public, max-age=60", ...CORS } });
  return reply({ error: "not found" }, 404, { "cache-control": "public, max-age=30" });
}

// ---- leaderboards
interface BoardRow {
  rank?: number;
  playerId?: string;
  parcelCount?: number;
}
interface BoardProfile {
  username?: string | null;
  profileImageUrl?: string | null;
  /** The player's total parcels everywhere (the board's own count is only for the chosen place). */
  parcelCount?: number | null;
  highestTitle?: { name?: string | null; titleName?: string | null } | null;
}

const profileJobs = new Map<string, Promise<string | null>>();

/** One player's public profile (name, avatar, title), kept for a day so naming a page of 25 costs one read each. */
async function boardProfile(env: Env, ctx: Ctx, id: string): Promise<BoardProfile | null> {
  if (!ID.test(id)) return null;
  const key = `profiles/${id.toLowerCase()}.json`;
  const stored = await env.TILES.get(key);
  if (stored && Date.now() - fetchedAt(stored) < PROFILE_TTL) {
    try {
      return JSON.parse(await stored.text()) as BoardProfile;
    } catch {
      return null;
    }
  }
  const body = await once(profileJobs, key, async (): Promise<string | null> => {
    const response = await atlas(env, ctx, `/players/profile/${id}`);
    if (!response) return null;
    if (!response.ok) {
      await response.arrayBuffer().catch(() => undefined);
      return null;
    }
    const text = await response.text();
    try {
      JSON.parse(text);
    } catch {
      return null;
    }
    await env.TILES.put(key, text, { httpMetadata: { contentType: "application/json" }, customMetadata: { fetched: String(Date.now()) } });
    return text;
  });
  if (body) {
    try {
      return JSON.parse(body) as BoardProfile;
    } catch {
      return null;
    }
  }
  if (!stored) return null;
  try {
    return JSON.parse(await stored.text()) as BoardProfile;
  } catch {
    return null;
  }
}

/** The upstream path for a board, validated so a visitor can only ask for leaderboard URLs. */
function boardPath(scope: BoardScope, slugs: string[], page: number): string | null {
  const need = { global: 0, country: 1, state: 2, city: 3 }[scope];
  if (slugs.length !== need || !slugs.every((s) => SLUG.test(s))) return null;
  return `/places/${scope}leaderboard/${[...slugs, page].join("/")}`;
}

const boardJobs = new Map<string, Promise<string | null>>();

/** Reads one leaderboard page from Atlas Earth, fills in the names and titles, and keeps it in the bucket. */
async function boardLive(env: Env, ctx: Ctx, scope: BoardScope, slugs: string[], page: number, key: string): Promise<string | null> {
  const path = boardPath(scope, slugs, page);
  if (!path) return null;
  const response = await atlas(env, ctx, path);
  if (!response) return null;
  let rows: BoardRow[];
  if (response.status === 204) {
    // A page past the end of the board has no rows.
    await response.arrayBuffer().catch(() => undefined);
    rows = [];
  } else if (response.ok) {
    const raw = (await response.json().catch(() => null)) as unknown;
    if (!Array.isArray(raw)) return null;
    rows = raw as BoardRow[];
  } else {
    await response.arrayBuffer().catch(() => undefined);
    return null;
  }
  const people = new Map<string, BoardProfile | null>();
  for (const row of rows) {
    const id = typeof row?.playerId === "string" ? row.playerId : "";
    if (id && !people.has(id)) people.set(id, await boardProfile(env, ctx, id));
  }
  const entries = rows.map((row, i) => {
    const id = typeof row?.playerId === "string" ? row.playerId : "";
    const p = (id ? people.get(id) : null) ?? null;
    return {
      rank: typeof row?.rank === "number" ? row.rank : (page - 1) * BOARD_PAGE_SIZE + i + 1,
      playerId: id,
      name: p?.username || "Unknown player",
      title: p?.highestTitle?.titleName || null,
      region: p?.highestTitle?.name || null,
      parcels: Number(row?.parcelCount ?? 0),
      totalParcels: typeof p?.parcelCount === "number" ? p.parcelCount : null,
      avatarUrl: p?.profileImageUrl || null,
    };
  });
  const body = JSON.stringify({
    scope,
    place: { country: slugs[0], state: slugs[1], city: slugs[2] },
    page,
    pageSize: BOARD_PAGE_SIZE,
    entries,
    hasMore: rows.length === BOARD_PAGE_SIZE && page < BOARD_MAX_PAGE,
    updatedAt: new Date().toISOString(),
    source: "live",
  });
  await env.TILES.put(key, body, { httpMetadata: { contentType: "application/json" }, customMetadata: { fetched: String(Date.now()) } });
  return body;
}

/** A stored leaderboard page, or a fresh one from Atlas Earth when it is missing; a stale one is served while it renews. */
async function board(env: Env, ctx: Ctx, parts: string[]): Promise<Response> {
  const scope = BOARD_SCOPES.find((s) => s === parts[0]);
  const page = Number((parts[parts.length - 1] ?? "").replace(/\.json$/, ""));
  const slugs = parts.slice(1, -1);
  if (!scope || !Number.isInteger(page) || page < 1 || page > BOARD_MAX_PAGE || !boardPath(scope, slugs, page)) {
    return reply({ error: "not found" }, 404, { "cache-control": "public, max-age=30" });
  }
  const key = `leaderboard/${[scope, ...slugs, page].join("/")}.json`;
  const object = await env.TILES.get(key);
  if (object) {
    const stored = await object.text();
    if (stored.includes('"totalParcels"')) {
      if (Date.now() - fetchedAt(object) >= BOARD_TTL) {
        // Stored but old: serve it now, renew it in the background.
        ctx.waitUntil(once(boardJobs, key, () => boardLive(env, ctx, scope, slugs, page, key).catch(() => null)));
      }
      return boardResponse(stored);
    }
    // A page saved before player totals were added: fill it in now, and fall back to it if Atlas Earth cannot answer.
    const body = await once(boardJobs, key, () => boardLive(env, ctx, scope, slugs, page, key).catch(() => null));
    return boardResponse(body ?? stored);
  }
  // Never stored: read it now, so every state and city board opens at once.
  const body = await once(boardJobs, key, () => boardLive(env, ctx, scope, slugs, page, key).catch(() => null));
  if (body) return boardResponse(body);
  return reply({ error: "unavailable" }, 503, { "cache-control": "public, max-age=30" });
}

const boardResponse = (body: string) => new Response(body, { headers: { "content-type": "application/json", "cache-control": "public, max-age=60", ...CORS } });

// ---- the owner's session
function authorised(request: Request, env: Env): boolean {
  const given = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  const token = env.ADMIN_TOKEN ?? "";
  if (!token || given.length !== token.length) return false;
  let diff = 0;
  for (let i = 0; i < token.length; i++) diff |= given.charCodeAt(i) ^ token.charCodeAt(i);
  return diff === 0;
}

async function admin(request: Request, env: Env, ctx: Ctx, path: string): Promise<Response> {
  if (!env.ADMIN_TOKEN || !env.SESSION_SECRET || env.SESSION_SECRET.length < 16) return reply({ error: "not found" }, 404);
  if (!authorised(request, env)) return new Response(JSON.stringify({ error: "unauthorized" }), { status: 401, headers: { "content-type": "application/json", "cache-control": "no-store" } });
  if (path === "/_admin/status" && request.method === "GET") {
    const status = await env.TILES.get(STATUS_KEY);
    const session = await env.TILES.get(SESSION_KEY);
    return reply({ hasSession: Boolean(session), status: status ? JSON.parse(await status.text()) : null, budgetUsed: spent.length }, 200, { "cache-control": "no-store" });
  }
  if (path === "/_admin/session" && request.method === "POST") {
    const body = (await request.json().catch(() => ({}))) as { cookie?: unknown };
    const cookie = typeof body.cookie === "string" ? body.cookie.trim().replace(/^cookie:\s*/i, "") : "";
    if (cookie.length < 20 || cookie.length > 16_000 || /[\u0000-\u001f\u007f]/.test(cookie) || !cookie.includes("=")) return reply({ accepted: false }, 400, { "cache-control": "no-store" });
    // Kept only if Atlas Earth accepts it: a signed-in read must answer JSON (an HTML page is the sign-in screen).
    const check = await fetch(env.ATLAS_API_BASE + CHECK_PATH, { headers: { "x-csrf": "1", accept: "application/json", cookie }, redirect: "manual" }).catch(() => null);
    const accepted = Boolean(check?.ok && (check.headers.get("content-type") ?? "").includes("json"));
    await check?.arrayBuffer().catch(() => undefined);
    if (!accepted || !check) return reply({ accepted: false }, 422, { "cache-control": "no-store" });
    const next = renewed(cookie, check);
    await env.TILES.put(SESSION_KEY, await seal(env, next));
    cached = { cookie: next, at: Date.now() };
    badUntil = 0;
    ctx.waitUntil(note(env, "active", { reason: "A new session was accepted." }));
    return reply({ accepted: true }, 200, { "cache-control": "no-store" });
  }
  return reply({ error: "not found" }, 404);
}

export default {
  async fetch(request: Request, env: Env, ctx: Ctx): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: { ...CORS, "access-control-max-age": "86400" } });
    if (path.startsWith("/_admin/")) return admin(request, env, ctx, path.replace(/\/+$/, ""));
    if (request.method !== "GET" && request.method !== "HEAD") return reply({ error: "method" }, 405);
    const parts = path.split("/").filter(Boolean);
    if (parts[0] === "tiles") return tile(env, ctx, "tiles", parts.slice(1));
    if (parts[0] === "boundaries") return tile(env, ctx, "boundaries", parts.slice(1));
    if (parts[0] === "owner" && parts.length === 2) return owner(env, ctx, parts[1].replace(/\.json$/, ""));
    if (parts[0] === "leaderboard") return board(env, ctx, parts.slice(1));
    const key = parts.join("/");
    if (FILE.test(key)) {
      const object = await env.TILES.get(key);
      if (!object) return reply({ error: "not found" }, 404, { "cache-control": "public, max-age=30" });
      return new Response(object.body, { headers: { "content-type": "application/json", "cache-control": "public, max-age=300", ...CORS } });
    }
    return reply({ error: "not found" }, 404);
  },

  /** Keeps the session alive: a light signed-in read slides it forward. */
  async scheduled(_event: unknown, env: Env, ctx: Ctx): Promise<void> {
    badUntil = 0;
    const response = await atlas(env, ctx, CHECK_PATH);
    if (response) {
      await response.arrayBuffer().catch(() => undefined);
      await note(env, "active");
    }
  },
};
