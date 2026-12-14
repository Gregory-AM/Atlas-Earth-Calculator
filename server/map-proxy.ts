/**
 * Map tiles: `GET /map/tiles/{z}/{x}/{y}.mvt` → Atlas Earth's parcel tiles.
 *
 * Each tile is a vector tile (Mapbox Vector Tile format) with one layer, "parcels". A parcel carries
 * `x`, `y`, `rarity` (0 common, 1 rare, 2 epic, 3 legendary), `owner` (player id, or empty) and a
 * `model`. The proxy removes `owner` (see ./mvt.ts) so the public map shows where parcels are, not whose they
 * are. Tiles change as players buy land, so they are kept for a minute at most.
 */
import { atlasGet, serverAuth } from "./atlas";
import { binary, json, type Env } from "./http";
import { sessionToken } from "./auth";
import { stripProperties } from "./mvt";

const CACHE_SECONDS = 60;
const MAX_CACHED = 512;
const MAX_ZOOM = 18;
const STRIPPED = ["owner"];
/** A failed tile is kept for a few seconds, so a map that keeps asking does not hammer the proxy (or Atlas Earth) while a credential is broken. */
const FAILURE_HEADERS = { "cache-control": "private, max-age=10" };
const TILE_TYPE = "application/vnd.mapbox-vector-tile";

const cache = new Map<string, { at: number; body: ArrayBuffer; type: string }>();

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

  const perPlayer = env.LEADERBOARD_REQUIRES_LOGIN === "true";
  const session = perPlayer ? await sessionToken(request, env) : null;
  if (perPlayer && !session) return json(env, { error: "not connected" }, 401, { "cache-control": "no-store" });
  const auth = session ? { token: session.token } : serverAuth(env);
  if (!auth) return json(env, { error: "no Atlas Earth credentials" }, 503, FAILURE_HEADERS);

  const key = `${z}/${x}/${y}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_SECONDS * 1000) return binary(env, hit.body, hit.type, 200, { "cache-control": `public, max-age=${CACHE_SECONDS}` });

  const upstream = await atlasGet(env, `/places/tiles/${z}/${x}/${y}.mvt`, auth, TILE_TYPE);
  // Outside a covered area Atlas Earth answers 204 (no parcels) or 404.
  if (upstream.status === 204 || upstream.status === 404) return binary(env, null, TILE_TYPE, 204, { "cache-control": `public, max-age=${CACHE_SECONDS}` });
  if (!upstream.ok) return json(env, { error: "upstream", status: upstream.status }, upstream.status === 401 || upstream.status === 403 ? upstream.status : 502, FAILURE_HEADERS);

  // Fail closed: if a tile can't be cleaned, send nothing rather than the original with its owners.
  let body: ArrayBuffer;
  try {
    const clean = stripProperties(new Uint8Array(await upstream.arrayBuffer()), STRIPPED);
    body = clean.buffer.slice(clean.byteOffset, clean.byteOffset + clean.byteLength) as ArrayBuffer;
  } catch {
    return json(env, { error: "tile could not be read" }, 502, { "cache-control": "no-store" });
  }
  const type = upstream.headers.get("content-type") ?? TILE_TYPE;
  if (cache.size >= MAX_CACHED) cache.delete(cache.keys().next().value as string);
  cache.set(key, { at: Date.now(), body, type });
  const response = binary(env, body, type, 200, { "cache-control": `public, max-age=${CACHE_SECONDS}` });
  if (session?.cookie) response.headers.append("set-cookie", session.cookie);
  return response;
}
