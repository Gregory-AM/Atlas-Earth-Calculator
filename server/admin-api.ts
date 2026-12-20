/**
 * The owner's write routes (Authorization: Bearer ADMIN_TOKEN). Visitors never reach them: there is no CORS header, and
 * without a configured token they do not exist.
 *
 *   POST /api/admin/session   { "cookie": "..." }   hands over the session an authorised sign-in produced (kept only if Atlas Earth accepts it)
 *   POST /api/admin/collect   { "around": [lat, lng], "radius": 1 } | { "bbox": [w, s, e, n] }   queues those areas for the scheduled collector
 *   POST /api/admin/refresh                           renews the session now
 * The cookie is never logged and never returned.
 */
import { checkAdmin } from "./public-api";
import { queueFor, tilesAround, tilesInBox, type Target } from "./collector";
import { RateLimiter } from "./rate-limit";
import type { SessionManager } from "./session-manager";
import type { Store } from "./store";

const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
const MAX_QUEUE = 2000;

const numbers = (value: unknown, length: number): number[] | null =>
  Array.isArray(value) && value.length === length && value.every((n) => typeof n === "number" && Number.isFinite(n)) ? (value as number[]) : null;

export function createAdminApi(context: { store: Store; session: SessionManager; adminToken?: string }) {
  const limit = new RateLimiter(20);
  /** Answers an admin POST, or null when the request is not one. */
  return async function handle(request: Request, caller: string): Promise<Response | null> {
    const path = new URL(request.url).pathname.replace(/\/+$/, "");
    if (request.method !== "POST" || !path.startsWith("/api/admin/")) return null;
    const denied = checkAdmin(request, context.adminToken);
    if (denied) return denied;
    if (limit.take(caller)) return reply({ error: "slow down" }, 429);
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;

    if (path === "/api/admin/session") {
      if (typeof body.cookie !== "string") return reply({ error: "cookie is required" }, 400);
      const accepted = await context.session.establish(body.cookie);
      return reply({ accepted, session: context.session.status() }, accepted ? 200 : 422);
    }
    if (path === "/api/admin/refresh") {
      const ok = await context.session.refresh();
      return reply({ ok, session: context.session.status() });
    }
    if (path === "/api/admin/collect") {
      let tiles: Target[] | null = null;
      const around = numbers(body.around, 2);
      const bbox = numbers(body.bbox, 4);
      if (around) tiles = tilesAround(around[0], around[1], Math.min(Math.max(Math.trunc(Number(body.radius ?? 1)), 0), 20));
      else if (bbox) tiles = tilesInBox(bbox[0], bbox[1], bbox[2], bbox[3]);
      if (!tiles?.length || tiles.length > MAX_QUEUE) return reply({ error: `give "around" [lat, lng] or "bbox" [west, south, east, north], up to ${MAX_QUEUE} tiles` }, 400);
      const queue = queueFor(tiles, body.boundaries !== false);
      context.store.enqueue(queue, true);
      return reply({ queued: queue.length, pending: context.store.taskCounts().pending });
    }
    return reply({ error: "not found" }, 404);
  };
}
