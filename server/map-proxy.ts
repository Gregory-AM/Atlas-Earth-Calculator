/**
 * Map data: Atlas Earth's parcel tiles, and the public name behind a parcel's owner.
 *
 *   GET /map/tiles/{z}/{x}/{y}.mvt   Atlas Earth's parcel tiles.
 *   GET /map/players/{id}            One player's public name, avatar, parcel count and rarities.
 *
 * A parcel carries `x`, `y`, `rarity` (0 common, 1 rare, 2 epic, 3 legendary), `owner` (player id, or
 * empty) and a `model`. The page shows the public name of a parcel's owner, so `owner` travels with the
 * tile and is turned into a name only when a parcel is opened. Tiles change as players buy land, so they
 * are kept half a minute at most; names hardly change, so they are kept for five. The calculator asks for
 * `?fresh=1` while it follows a player, so a parcel set down since the last read shows up.
 */
import { atlasGet, serverAuth, type AtlasAuth } from "./atlas";
import { binary, json, type Env } from "./http";
import { sessionToken } from "./auth";
import { visitorCookie } from "./visitor";

const CACHE_SECONDS = 30;
const MAX_CACHED = 512;
const MAX_ZOOM = 18;
/** A failed tile is kept for a few seconds, so a map that keeps asking does not hammer the proxy (or Atlas Earth) while a credential is broken. */
const FAILURE_HEADERS = { "cache-control": "private, max-age=10" };
const TILE_TYPE = "application/vnd.mapbox-vector-tile";

const NAME_SECONDS = 300;
/** A fresh read (?fresh=1) may reuse an answer this recent, so bursts from open calculator pages stay light. */
const FRESH_SECONDS = 10;
const MAX_NAMES = 5_000;
/** Atlas Earth player ids are UUIDs. */
const PLAYER_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const cache = new Map<string, { at: number; body: ArrayBuffer; type: string }>();
const names = new Map<string, { at: number; body: string }>();

/** What the public player profile says: only the fields the page uses. */
interface Profile {
  username?: string;
  profileImageUrl?: string;
}

/** What the game says about a player's land: a total and a count for each rarity, plus the titles they hold (one badge each). */
interface PlayerPlaces {
  parcelCount?: number;
  rarities?: Record<string, number>;
  titles?: Record<string, unknown[]>;
}

/** The Atlas Earth credential for this request, and whether the answer belongs to that one visitor only. */
type Gate = { auth: AtlasAuth; cookie: string | null; own: boolean } | { error: Response };

async function authFor(request: Request, env: Env): Promise<Gate> {
  // A visitor who signed in reads the game with their own account: live parcels anywhere, and nothing shared.
  const visitor = await visitorCookie(request, env);
  if (visitor) return { auth: { cookie: visitor }, cookie: null, own: true };

  const perPlayer = env.LEADERBOARD_REQUIRES_LOGIN === "true";
  const session = perPlayer ? await sessionToken(request, env) : null;
  if (perPlayer && !session) return { error: json(env, { error: "not connected" }, 401, { "cache-control": "private, no-store", vary: "cookie" }) };
  const auth = session ? { token: session.token } : serverAuth(env);
  if (!auth) return { error: json(env, { error: "no Atlas Earth credentials" }, 503, FAILURE_HEADERS) };
  return { auth, cookie: session?.cookie ?? null, own: Boolean(session) };
}

export async function handleMapTile(request: Request, env: Env): Promise<Response> {
  if (request.method !== "GET") return json(env, { error: "method" }, 405);

  // ["map", "tiles", z, x, "y.mvt"]
  const parts = new URL(request.url).pathname.split("/").filter(Boolean);
  const z = Number(parts[2]);
  const x = Number(parts[3]);
  const y = Number((parts[4] ?? "").replace(/\.mvt$/, ""));
  const edge = Number.isInteger(z) ? 2 ** z : 0;
  const valid = parts.length === 5 && [z, x, y].every(Number.isInteger) && z >= 0 && z <= MAX_ZOOM && x >= 0 && y >= 0 && x < edge && y < edge;
  if (!valid) return json(env, { error: "not found" }, 404);

  const gate = await authFor(request, env);
  if ("error" in gate) return gate.error;
  const { auth, cookie, own } = gate;
  // A tile read with a visitor's own account is for that browser only; a shared one may sit in a cache for a minute.
  const store = own ? "private" : "public";

  const key = `${z}/${x}/${y}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_SECONDS * 1000) return binary(env, hit.body, hit.type, 200, { "cache-control": `${store}, max-age=${CACHE_SECONDS}`, ...(own ? { vary: "cookie" } : {}) });

  const upstream = await atlasGet(env, `/places/tiles/${z}/${x}/${y}.mvt`, auth, TILE_TYPE);
  // Outside a covered area Atlas Earth answers 204 (no parcels) or 404.
  if (upstream.status === 204 || upstream.status === 404) return binary(env, null, TILE_TYPE, 204, { "cache-control": `${store}, max-age=${CACHE_SECONDS}`, ...(own ? { vary: "cookie" } : {}) });
  if (!upstream.ok) return json(env, { error: "upstream", status: upstream.status }, upstream.status === 401 || upstream.status === 403 ? upstream.status : 502, FAILURE_HEADERS);

  const body = await upstream.arrayBuffer();
  const type = upstream.headers.get("content-type") ?? TILE_TYPE;
  if (cache.size >= MAX_CACHED) cache.delete(cache.keys().next().value as string);
  cache.set(key, { at: Date.now(), body, type });
  const response = binary(env, body, type, 200, { "cache-control": `${store}, max-age=${CACHE_SECONDS}`, ...(own ? { vary: "cookie" } : {}) });
  if (cookie) response.headers.append("set-cookie", cookie);
  return response;
}

/** One player's public name and their land, so a parcel can say whose it is and how much they own. `name` is null when Atlas Earth has none. */
export async function handleMapPlayer(request: Request, env: Env): Promise<Response> {
  if (request.method !== "GET") return json(env, { error: "method" }, 405);

  // ["map", "players", id]
  const url = new URL(request.url);
  const id = url.pathname.split("/").filter(Boolean)[2] ?? "";
  if (!PLAYER_ID.test(id)) return json(env, { error: "not found" }, 404);
  // The calculator follows a player: it asks for a fresh read, skipping the five-minute cache.
  const fresh = url.searchParams.get("fresh") === "1";

  const gate = await authFor(request, env);
  if ("error" in gate) return gate.error;
  const { auth, cookie, own } = gate;
  const freshHeaders = { "cache-control": "private, no-store" };

  const hit = names.get(id);
  if (hit && Date.now() - hit.at < (fresh ? FRESH_SECONDS : NAME_SECONDS) * 1000) {
    return json(env, hit.body, 200, fresh ? freshHeaders : { "cache-control": `${own ? "private" : "public"}, max-age=${NAME_SECONDS}`, ...(own ? { vary: "cookie" } : {}) });
  }

  // The name comes from the public profile, the land from the player's places and the rent from their rent record.
  // Each can fail on its own.
  const [profileReply, placesReply, rentReply] = await Promise.all([
    atlasGet(env, `/players/profile/${encodeURIComponent(id)}`, auth),
    atlasGet(env, `/places/players/${encodeURIComponent(id)}`, auth),
    atlasGet(env, `/players/${encodeURIComponent(id)}/rent`, auth),
  ]);
  const profile = profileReply.ok ? ((await profileReply.json().catch(() => ({}))) as Profile) : {};
  const places = placesReply.ok ? ((await placesReply.json().catch(() => ({}))) as PlayerPlaces) : {};
  // The rent is a long decimal. Reading it as a number would round it, so the digits are taken as text.
  const accrued = rentReply.ok ? ((await rentReply.text()).match(/"totalAccrued"\s*:\s*(\d+(?:\.\d+)?)/)?.[1] ?? null) : null;
  const counts = places.rarities ?? {};
  const parcels = Number(places.parcelCount ?? 0);
  // A badge is a title held (mayor of a city, governor of a state, president of a country).
  let badges = 0;
  for (const list of Object.values(places.titles ?? {})) if (Array.isArray(list)) badges += list.length;
  const body = JSON.stringify({
    name: profile.username ?? null,
    avatarUrl: profile.profileImageUrl ?? null,
    parcels: parcels > 0 ? parcels : null,
    badges: parcels > 0 ? badges : null,
    accrued,
    /** When the game was read, so a live counter starts from the right moment. */
    at: Date.now(),
    rarities:
      parcels > 0
        ? { common: Number(counts.Common ?? 0), rare: Number(counts.Rare ?? 0), epic: Number(counts.Epic ?? 0), legendary: Number(counts.Legendary ?? 0) }
        : null,
  });
  if (names.size >= MAX_NAMES) names.delete(names.keys().next().value as string);
  names.set(id, { at: Date.now(), body });
  const response = json(env, body, 200, fresh ? freshHeaders : { "cache-control": `${own ? "private" : "public"}, max-age=${NAME_SECONDS}`, ...(own ? { vary: "cookie" } : {}) });
  if (cookie) response.headers.append("set-cookie", cookie);
  return response;
}
