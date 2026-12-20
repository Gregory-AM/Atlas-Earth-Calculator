/**
 * The map backend as a Cloudflare Worker (its own Worker, beside the proxy one in worker/). Same code as `npm run map:serve`:
 * the Store, SessionManager, collector and public API, running inside one SQLite-backed Durable Object.
 *
 *   /api/public/*   the read-only map API (answered from the database; edge-cached for a minute)
 *   /api/admin/*    the owner's routes (Bearer ADMIN_TOKEN): session health, handing over a session, queueing areas
 *   cron (every 5 min)   renews the one Atlas Earth session and reads a slice of the queued tiles
 *
 * Visitors never sign in and never reach Atlas Earth. Deploy with `npm run worker:map:deploy` (docs/MAP_BACKEND.md).
 */
import { collect } from "../server/collector";
import { createAdminApi } from "../server/admin-api";
import { createPublicApi } from "../server/public-api";
import { SessionManager } from "../server/session-manager";
import { Store } from "../server/store";
import type { Db, SqlRow, SqlValue, Statement } from "../server/db";

// What the Workers runtime provides, as far as this file uses it (the repo does not depend on @cloudflare/workers-types).
interface SqlCursor {
  toArray(): SqlRow[];
}
interface DurableState {
  storage: { sql: { exec(query: string, ...bindings: unknown[]): SqlCursor }; transactionSync<T>(work: () => T): T };
  blockConcurrencyWhile(work: () => Promise<void>): void;
}
interface Stub {
  fetch(request: Request): Promise<Response>;
}
interface Env {
  MAP: { idFromName(name: string): unknown; get(id: unknown): Stub };
  ATLAS_API_BASE?: string;
  SESSION_SECRET: string;
  ADMIN_TOKEN?: string;
  /** Hours between full re-collections of the stored area (default 6). */
  REFRESH_HOURS?: string;
}
interface Scheduled {
  waitUntil(work: Promise<unknown>): void;
}
interface EdgeCache {
  match(request: Request): Promise<Response | undefined>;
  put(request: Request, response: Response): Promise<void>;
}

const bind = (value: SqlValue): unknown => (value instanceof Uint8Array ? value.buffer.slice(value.byteOffset, value.byteOffset + value.byteLength) : value);
const read = (row: SqlRow): SqlRow => {
  for (const key of Object.keys(row)) if (row[key] instanceof ArrayBuffer) row[key] = new Uint8Array(row[key] as ArrayBuffer);
  return row;
};

/** The Durable Object's SQLite as the Store's database. */
function durableDb(state: DurableState): Db {
  const sql = state.storage.sql;
  return {
    exec(text) {
      for (const part of text.split(";")) if (part.trim()) sql.exec(part);
    },
    prepare(text): Statement {
      const rows = (params: SqlValue[]) => sql.exec(text, ...params.map(bind)).toArray().map(read);
      return { run: (...params) => void rows(params), get: (...params) => rows(params)[0], all: (...params) => rows(params) };
    },
    close() {},
    transactionSync: (work) => state.storage.transactionSync(work),
  };
}

/** The one backend instance: every request and every scheduled run goes through it, so there is one session and one collector. */
export class MapBackend {
  private readonly store: Store;
  private readonly session: SessionManager;
  private readonly publicApi: ReturnType<typeof createPublicApi>;
  private readonly adminApi: ReturnType<typeof createAdminApi>;

  constructor(
    state: DurableState,
    private readonly env: Env,
  ) {
    this.store = new Store(durableDb(state));
    this.session = new SessionManager(this.store, { apiBase: env.ATLAS_API_BASE, secret: env.SESSION_SECRET });
    this.publicApi = createPublicApi({ store: this.store, session: this.session, adminToken: env.ADMIN_TOKEN });
    this.adminApi = createAdminApi({ store: this.store, session: this.session, adminToken: env.ADMIN_TOKEN });
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === "/__tick") return this.tick();
    const caller = request.headers.get("x-caller") ?? "unknown";
    return (await this.adminApi(request, caller)) ?? this.publicApi(request, caller);
  }

  /** The scheduled run: keep the session alive, then read a slice of what is queued. Never more than ~40 outgoing requests. */
  private async tick(): Promise<Response> {
    const { store, session } = this;
    await session.refresh();
    let summary: unknown = null;
    if (session.usable) {
      const queued = store.taskCounts().pending > 0;
      const last = Date.parse(store.getMeta("last_sync") ?? "");
      const due = !Number.isFinite(last) || Date.now() - last > Number(this.env.REFRESH_HOURS ?? 6) * 3_600_000;
      // Carry on with the queue; when it is empty and the data is old, queue the stored area again.
      if (queued || (due && store.counts().tiles > 0)) summary = await collect(store, session, { resume: queued, maxTiles: 35, names: 6 });
    }
    return new Response(JSON.stringify({ session: session.status().state, collection: summary }), { headers: { "content-type": "application/json" } });
  }
}

const backend = (env: Env) => env.MAP.get(env.MAP.idFromName("main"));

export default {
  async fetch(request: Request, env: Env, context: Scheduled & { waitUntil(work: Promise<unknown>): void }): Promise<Response> {
    const url = new URL(request.url);
    if (!url.pathname.startsWith("/api/public/") && !url.pathname.startsWith("/api/admin/")) return new Response(JSON.stringify({ error: "not found" }), { status: 404, headers: { "content-type": "application/json" } });

    // Map reads are cached at the edge for the minute the API allows, so a busy map does not reach the database for each tile.
    const cache = (globalThis as unknown as { caches?: { default: EdgeCache } }).caches?.default;
    const cacheable = request.method === "GET" && url.pathname.startsWith("/api/public/");
    const key = new Request(url.toString(), { method: "GET" });
    if (cache && cacheable) {
      const hit = await cache.match(key);
      if (hit) return hit;
    }
    const forwarded = new Headers(request.headers);
    // The caller's address for rate limiting comes from Cloudflare, never from a header a visitor could set.
    forwarded.set("x-caller", request.headers.get("cf-connecting-ip") ?? "unknown");
    let response: Response;
    try {
      response = await backend(env).fetch(new Request(request, { headers: forwarded }));
    } catch {
      return new Response(JSON.stringify({ error: "unavailable" }), { status: 503, headers: { "content-type": "application/json", "retry-after": "5" } });
    }
    if (cache && cacheable && response.status === 200 && /max-age=\d+/.test(response.headers.get("cache-control") ?? "")) context.waitUntil(cache.put(key, response.clone()));
    return response;
  },

  async scheduled(_event: unknown, env: Env, context: Scheduled): Promise<void> {
    context.waitUntil(backend(env).fetch(new Request("https://map.internal/__tick")).then(() => undefined));
  },
};
