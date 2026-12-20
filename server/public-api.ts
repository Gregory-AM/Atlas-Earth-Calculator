/**
 * The public, read-only map API. It answers from the store alone. It holds no Atlas Earth credential, never calls Atlas Earth,
 * and forwards nothing a visitor sends, so a visitor needs no account, session, cookie or header of Atlas Earth's.
 *
 *   GET /api/public/map/tiles/{z}/{x}/{y}.mvt        a parcel tile (zoom 14), exactly as Atlas Earth sent it when collected
 *   GET /api/public/map/boundaries/{z}/{x}/{y}.mvt   country / state / city outlines (zooms 3, 6, 11)
 *   GET /api/public/parcels/{x}_{y}                  one parcel: rarity, model, owner
 *   GET /api/public/players/{id}                     one player's public name and land
 *   GET /api/public/leaderboard?page=1               the biggest owners among the parcels collected
 *   GET /api/public/map/status                       how fresh the data is
 *   GET /api/admin/status                            session and collection health (Authorization: Bearer ADMIN_TOKEN)
 */
import { timingSafeEqual } from "node:crypto";
import { BOUNDARY_ZOOMS, TILE_ZOOM } from "./collector";
import { SCOPES, boardPath, createBoards } from "./boards";
import { RateLimiter } from "./rate-limit";
import { drawParcelTile } from "./synth";
import type { LeaderboardPage } from "../src/leaderboard/types";
import type { SessionManager } from "./session-manager";
import type { Store } from "./store";

const TILE_TYPE = "application/vnd.mapbox-vector-tile";
const RARITIES = ["Common", "Rare", "Epic", "Legendary"];
const PLAYER_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Data older than this is reported as stale (it is still served). */
const STALE_MS = 48 * 60 * 60_000;
const PAGE_SIZE = 25;
/** Tiles waiting for the collector are capped at this many, so asking for tiles cannot flood it. */
const MAX_PENDING = 3000;

export interface PublicContext {
  store: Store;
  session: SessionManager;
  /** Bearer token for /api/admin/*. Unset: the admin route does not exist. */
  adminToken?: string;
  /** Called with a short line for the log; never with a credential. */
  log?: (line: string) => void;
}

const ALLOW = { "access-control-allow-origin": "*", "access-control-allow-methods": "GET, OPTIONS", vary: "origin" };

function json(body: unknown, status = 200, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...ALLOW, ...extra } });
}

/** Null when the request carries the admin token; otherwise the refusal to send (404 when no admin token is configured at all). */
export function checkAdmin(request: Request, token: string | undefined): Response | null {
  if (!token) return json({ error: "not found" }, 404);
  const a = Buffer.from((request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, ""));
  const b = Buffer.from(token);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return json({ error: "unauthorized" }, 401, { "cache-control": "no-store", "www-authenticate": "Bearer" });
  return null;
}

const iso = (t: number | null) => (t ? new Date(t).toISOString() : null);

export function createPublicApi(context: PublicContext) {
  const { store, session } = context;
  const publicLimit = new RateLimiter(900); // a map pans through many tiles
  const adminLimit = new RateLimiter(20);
  const boards = createBoards(store, session);

  const meta = (key: string) => store.getMeta(key);
  const freshness = () => {
    const last = meta("last_sync") ?? meta("last_partial_sync");
    const at = last ? Date.parse(last) : NaN;
    return { lastSync: meta("last_sync"), lastPartialSync: meta("last_partial_sync"), stale: !Number.isFinite(at) || Date.now() - at > STALE_MS };
  };

  /**
   * A tile nobody has collected yet is queued for the collector (never fetched for the visitor): the visitor gets an empty tile now,
   * and the map picks the real one up on its next refresh. Bounded, so a crawler cannot fill the queue.
   */
  const asked = new Set<string>();
  function wantTile(kind: "parcels" | "boundaries", z: number, x: number, y: number): void {
    const id = `${kind}/${z}/${x}/${y}`;
    if (asked.has(id) || store.taskCounts().pending >= MAX_PENDING) return;
    if (asked.size > 20_000) asked.clear();
    asked.add(id);
    store.enqueue([{ kind, z, x, y }], false);
  }

  function tile(kind: "parcels" | "boundaries", parts: string[]): Response {
    const [z, x, y] = [Number(parts[0]), Number(parts[1]), Number((parts[2] ?? "").replace(/\.mvt$/, ""))];
    const zooms: readonly number[] = kind === "parcels" ? [TILE_ZOOM] : BOUNDARY_ZOOMS;
    const edge = 2 ** z;
    if (parts.length !== 3 || ![z, x, y].every(Number.isInteger) || !zooms.includes(z) || x < 0 || y < 0 || x >= edge || y >= edge) return json({ error: "not found" }, 404);
    const row = store.getTile(kind, z, x, y);
    if (!row) wantTile(kind, z, x, y);
    if (!row && kind === "parcels") {
      // Parcels kept from an older save, whose original tile was not kept: drawn on the exact parcel grid until a real tile is collected.
      const kept = store.parcelsInTile(z, x, y);
      if (kept.length) return new Response(drawParcelTile(x, y, kept) as BodyInit, { status: 200, headers: { "content-type": TILE_TYPE, "cache-control": "public, max-age=60", "x-tile-source": "drawn-from-stored-parcels", ...ALLOW } });
    }
    // Not collected (or empty): an empty tile, which the map draws as nothing. Never an error, never a call to Atlas Earth.
    if (!row || !row.body) return new Response(null, { status: 204, headers: { ...ALLOW, "cache-control": "public, max-age=60" } });
    const etag = `"${row.fetchedAt}"`;
    return new Response(row.body as BodyInit, { status: 200, headers: { "content-type": TILE_TYPE, "cache-control": "public, max-age=60", etag, ...ALLOW } });
  }

  function parcel(id: string): Response {
    const m = /^(\d{1,9})_(\d{1,9})$/.exec(id);
    if (!m) return json({ error: "not found" }, 404);
    const p = store.getParcel(Number(m[1]), Number(m[2]));
    if (!p) return json({ error: "not found" }, 404);
    const owner = p.owner ? store.getPlayer(p.owner) : null;
    return json(
      { id, x: p.x, y: p.y, rarity: p.rarity, rarityName: RARITIES[p.rarity] ?? "Common", model: p.model, owner: p.owner ? { id: p.owner, name: owner?.name ?? null, avatarUrl: owner?.avatarUrl ?? null } : null, firstSeen: iso(p.firstSeen), updatedAt: iso(p.updatedAt) },
      200,
      { "cache-control": "public, max-age=60" },
    );
  }

  function player(id: string): Response {
    if (!PLAYER_ID.test(id)) return json({ error: "not found" }, 404);
    const row = store.getPlayer(id);
    if (!row) return json({ error: "not found" }, 404);
    return json({ id: row.id, name: row.name, avatarUrl: row.avatarUrl, parcels: row.parcels, rarities: row.rarities, badges: row.badges, accrued: row.accrued, asOf: iso(row.fetchedAt) }, 200, { "cache-control": "public, max-age=300" });
  }

  /** The biggest owners among the parcels collected: the Global board when Atlas Earth's own cannot be read. */
  function collectedBoard(page: number): LeaderboardPage {
    const p = Number.isInteger(page) && page >= 1 && page <= 20 ? page : 1;
    const rows = store.topOwners(PAGE_SIZE + 1, (p - 1) * PAGE_SIZE);
    const entries = rows.slice(0, PAGE_SIZE).map((r, i) => ({ rank: (p - 1) * PAGE_SIZE + i + 1, playerId: r.playerId, name: r.name ?? "Unknown player", title: null, region: null, parcels: r.parcels, avatarUrl: r.avatarUrl }));
    return { scope: "global", place: {}, page: p, pageSize: PAGE_SIZE, entries, hasMore: rows.length > PAGE_SIZE && p < 20, updatedAt: meta("last_partial_sync") ?? new Date().toISOString(), source: "snapshot" };
  }

  async function leaderboard(parts: string[], page: number): Promise<Response> {
    const scope = SCOPES.find((s) => s === (parts[0] ?? "global"));
    if (!scope) return json({ error: "not found" }, 404);
    if (!boardPath(scope, parts.slice(1), 1)) return json({ error: "not found" }, 404);
    const p = Number.isInteger(page) && page >= 1 && page <= 20 ? page : 1;
    const board = await boards.get(scope, parts.slice(1), p);
    if (board) return json(board, 200, { "cache-control": "public, max-age=60" });
    if (scope === "global") {
      const collected = collectedBoard(p);
      if (collected.entries.length) return json(collected, 200, { "cache-control": "public, max-age=60" });
    }
    return json({ error: "unavailable" }, 503, { "cache-control": "no-store" });
  }

  function publicStatus(): Response {
    return json({ ...freshness(), ...store.counts() }, 200, { "cache-control": "public, max-age=30" });
  }

  function adminStatus(request: Request): Response {
    const denied = checkAdmin(request, context.adminToken);
    if (denied) return denied;
    let collection: unknown = null;
    try {
      collection = JSON.parse(meta("collect_status") ?? "null");
    } catch {
      collection = null;
    }
    // Session health and collection state. Never a token, cookie or credential.
    return json({ session: session.status(), collection, tasks: store.taskCounts(), data: { ...freshness(), ...store.counts() } }, 200, { "cache-control": "no-store" });
  }

  return function handle(request: Request, caller: string): Response | Promise<Response> {
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: { ...ALLOW, "access-control-max-age": "86400" } });
    if (request.method !== "GET" && request.method !== "HEAD") return json({ error: "method" }, 405);
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, "");
    const admin = path === "/api/admin/status";
    const wait = (admin ? adminLimit : publicLimit).take(caller);
    if (wait) return json({ error: "slow down" }, 429, { "retry-after": String(wait) });

    if (admin) return adminStatus(request);
    const parts = path.split("/").filter(Boolean); // ["api", "public", ...]
    if (parts[0] !== "api" || parts[1] !== "public") return json({ error: "not found" }, 404);
    const rest = parts.slice(2);
    if (rest[0] === "map" && rest[1] === "tiles") return tile("parcels", rest.slice(2));
    if (rest[0] === "map" && rest[1] === "boundaries") return tile("boundaries", rest.slice(2));
    if (rest[0] === "map" && rest[1] === "status" && rest.length === 2) return publicStatus();
    if (rest[0] === "parcels" && rest.length === 2) return parcel(rest[1]);
    if (rest[0] === "players" && rest.length === 2) return player(rest[1]);
    if (rest[0] === "leaderboard") return leaderboard(rest.slice(1), Number(url.searchParams.get("page") ?? 1));
    return json({ error: "not found" }, 404);
  };
}
