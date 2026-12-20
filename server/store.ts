/**
 * The map backend's database (SQLite, one file under .data/). It holds everything the public map serves, so a visitor's
 * request never reaches Atlas Earth:
 *
 *   tiles         the vector tiles exactly as Atlas Earth sent them (the tile cache), so geometry is never altered
 *   parcels       x, y, rarity, owner, model for every parcel read from those tiles
 *   players       the public name behind an owner id
 *   session       the one Atlas Earth session, encrypted (see session-manager.ts), plus its health timestamps
 *   session_events  a log of session changes and authentication failures (never a credential)
 *   tasks         the tiles a collection job still has to read, so an interrupted job resumes
 *   meta          small facts: last synchronisation, the collection lock
 */
import type { Db, SqlValue } from "./db";

export type TileKind = "parcels" | "boundaries";

export interface ParcelRow {
  x: number;
  y: number;
  rarity: number;
  owner: string | null;
  model: string | null;
}

export interface PlayerRow {
  id: string;
  name: string | null;
  avatarUrl: string | null;
  parcels: number | null;
  rarities: { common: number; rare: number; epic: number; legendary: number } | null;
  badges: number | null;
  accrued: string | null;
  fetchedAt: number;
}

export interface SessionRow {
  cookieEnc: string | null;
  state: string;
  createdAt: number | null;
  lastOkAt: number | null;
  expiresAt: number | null;
  lastRefreshAt: number | null;
  lastRefreshOk: boolean | null;
  failures: number;
}

export interface TaskRow {
  kind: TileKind;
  z: number;
  x: number;
  y: number;
  attempts: number;
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS parcels (
  x INTEGER NOT NULL, y INTEGER NOT NULL,
  tile_z INTEGER NOT NULL, tile_x INTEGER NOT NULL, tile_y INTEGER NOT NULL,
  rarity INTEGER NOT NULL, owner_id TEXT, model TEXT, city_id TEXT,
  first_seen INTEGER NOT NULL, last_seen INTEGER NOT NULL, updated_at INTEGER NOT NULL,
  source TEXT NOT NULL DEFAULT 'atlas-earth:tiles',
  PRIMARY KEY (x, y)
);
CREATE INDEX IF NOT EXISTS parcels_owner ON parcels (owner_id);
CREATE INDEX IF NOT EXISTS parcels_tile ON parcels (tile_z, tile_x, tile_y);
CREATE TABLE IF NOT EXISTS players (
  id TEXT PRIMARY KEY, username TEXT, avatar_url TEXT, parcels INTEGER, rarities TEXT,
  badges INTEGER, accrued TEXT, fetched_at INTEGER NOT NULL, source TEXT
);
CREATE TABLE IF NOT EXISTS tiles (
  kind TEXT NOT NULL, z INTEGER NOT NULL, x INTEGER NOT NULL, y INTEGER NOT NULL,
  body BLOB, parcel_count INTEGER NOT NULL DEFAULT 0, fetched_at INTEGER NOT NULL,
  PRIMARY KEY (kind, z, x, y)
);
CREATE TABLE IF NOT EXISTS session (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  cookie_enc TEXT, state TEXT NOT NULL DEFAULT 'none',
  created_at INTEGER, last_ok_at INTEGER, expires_at INTEGER,
  last_refresh_at INTEGER, last_refresh_ok INTEGER, failures INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS session_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, kind TEXT NOT NULL, detail TEXT
);
CREATE TABLE IF NOT EXISTS tasks (
  kind TEXT NOT NULL, z INTEGER NOT NULL, x INTEGER NOT NULL, y INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending', attempts INTEGER NOT NULL DEFAULT 0, error TEXT, updated_at INTEGER NOT NULL,
  PRIMARY KEY (kind, z, x, y)
);
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS boards (key TEXT PRIMARY KEY, body TEXT NOT NULL, fetched_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS profiles (id TEXT PRIMARY KEY, body TEXT NOT NULL, fetched_at INTEGER NOT NULL);
INSERT OR IGNORE INTO session (id) VALUES (1);
`;

const num = (value: unknown): number | null => (typeof value === "number" || typeof value === "bigint" ? Number(value) : null);
const text = (value: unknown): string | null => (typeof value === "string" ? value : null);

export class Store {
  constructor(readonly db: Db) {
    this.db.exec(SCHEMA);
  }

  close(): void {
    this.db.close();
  }

  private run(sql: string, ...params: SqlValue[]): void {
    this.db.prepare(sql).run(...params);
  }

  private depth = 0;

  /** Runs `work` as one transaction. Nested calls join the outer one. */
  transaction<T>(work: () => T): T {
    if (this.depth > 0) return work();
    this.depth++;
    try {
      if (this.db.transactionSync) return this.db.transactionSync(work);
      this.db.exec("BEGIN IMMEDIATE");
      try {
        const result = work();
        this.db.exec("COMMIT");
        return result;
      } catch (error) {
        this.db.exec("ROLLBACK");
        throw error;
      }
    } finally {
      this.depth--;
    }
  }

  // ---- meta
  getMeta(key: string): string | null {
    return text(this.db.prepare("SELECT value FROM meta WHERE key = ?").get(key)?.value);
  }
  setMeta(key: string, value: string): void {
    this.run("INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value", key, value);
  }
  deleteMeta(key: string): void {
    this.run("DELETE FROM meta WHERE key = ?", key);
  }

  // ---- session
  getSession(): SessionRow {
    const r = this.db.prepare("SELECT * FROM session WHERE id = 1").get()!;
    return {
      cookieEnc: text(r.cookie_enc),
      state: text(r.state) ?? "none",
      createdAt: num(r.created_at),
      lastOkAt: num(r.last_ok_at),
      expiresAt: num(r.expires_at),
      lastRefreshAt: num(r.last_refresh_at),
      lastRefreshOk: r.last_refresh_ok === null || r.last_refresh_ok === undefined ? null : Number(r.last_refresh_ok) === 1,
      failures: num(r.failures) ?? 0,
    };
  }
  updateSession(fields: Partial<Record<"cookie_enc" | "state" | "created_at" | "last_ok_at" | "expires_at" | "last_refresh_at" | "last_refresh_ok" | "failures", string | number | null>>): void {
    const keys = Object.keys(fields);
    if (!keys.length) return;
    this.run(`UPDATE session SET ${keys.map((k) => `${k} = ?`).join(", ")} WHERE id = 1`, ...keys.map((k) => fields[k as keyof typeof fields] as SqlValue));
  }
  logEvent(kind: string, detail = ""): void {
    this.run("INSERT INTO session_events (at, kind, detail) VALUES (?, ?, ?)", Date.now(), kind, detail.slice(0, 300));
    this.run("DELETE FROM session_events WHERE id <= (SELECT MAX(id) FROM session_events) - 500");
  }
  recentEvents(limit = 20, kind?: string): { at: number; kind: string; detail: string }[] {
    const rows = kind
      ? this.db.prepare("SELECT at, kind, detail FROM session_events WHERE kind = ? ORDER BY id DESC LIMIT ?").all(kind, limit)
      : this.db.prepare("SELECT at, kind, detail FROM session_events ORDER BY id DESC LIMIT ?").all(limit);
    return rows.map((r) => ({ at: Number(r.at), kind: String(r.kind), detail: String(r.detail ?? "") }));
  }

  // ---- tiles
  putTile(kind: TileKind, z: number, x: number, y: number, body: Uint8Array | null, parcelCount: number): void {
    this.run(
      "INSERT INTO tiles (kind, z, x, y, body, parcel_count, fetched_at) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT (kind, z, x, y) DO UPDATE SET body = excluded.body, parcel_count = excluded.parcel_count, fetched_at = excluded.fetched_at",
      kind, z, x, y, body, parcelCount, Date.now(),
    );
  }
  /** The stored tile: `body` is null for a tile Atlas Earth reported as empty; the whole result is null if the tile was never collected. */
  getTile(kind: TileKind, z: number, x: number, y: number): { body: Uint8Array | null; fetchedAt: number } | null {
    const r = this.db.prepare("SELECT body, fetched_at FROM tiles WHERE kind = ? AND z = ? AND x = ? AND y = ?").get(kind, z, x, y);
    return r ? { body: r.body instanceof Uint8Array ? r.body : null, fetchedAt: Number(r.fetched_at) } : null;
  }

  /** Every stored tile of one kind, with its bytes (null for a tile Atlas Earth reported as empty). Used to write the static map. */
  allTiles(kind: TileKind): { z: number; x: number; y: number; body: Uint8Array | null; fetchedAt: number }[] {
    return this.db
      .prepare("SELECT z, x, y, body, fetched_at FROM tiles WHERE kind = ? ORDER BY z, x, y")
      .all(kind)
      .map((r) => ({ z: Number(r.z), x: Number(r.x), y: Number(r.y), body: r.body instanceof Uint8Array ? r.body : null, fetchedAt: Number(r.fetched_at) }));
  }
  /** Ids of the owners of stored parcels whose name is known. */
  namedOwners(): string[] {
    return this.db
      .prepare("SELECT DISTINCT pl.id AS id FROM players pl WHERE pl.username IS NOT NULL AND pl.username <> '' AND EXISTS (SELECT 1 FROM parcels p WHERE p.owner_id = pl.id)")
      .all()
      .map((r) => String(r.id));
  }
  /** Every saved leaderboard page: key is `scope/slug/.../page`. */
  allBoards(): { key: string; body: string }[] {
    return this.db.prepare("SELECT key, body FROM boards").all().map((r) => ({ key: String(r.key), body: String(r.body) }));
  }

  // ---- parcels
  /** Saves the parcels of one tile. Parcels that left the tile since the last read are removed. */
  replaceTileParcels(z: number, tx: number, ty: number, parcels: ParcelRow[]): void {
    const now = Date.now();
    this.transaction(() => {
      const upsert = this.db.prepare(
        `INSERT INTO parcels (x, y, tile_z, tile_x, tile_y, rarity, owner_id, model, first_seen, last_seen, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (x, y) DO UPDATE SET tile_z = excluded.tile_z, tile_x = excluded.tile_x, tile_y = excluded.tile_y, rarity = excluded.rarity,
           owner_id = excluded.owner_id, model = excluded.model, last_seen = excluded.last_seen,
           updated_at = CASE WHEN parcels.owner_id IS excluded.owner_id AND parcels.rarity = excluded.rarity THEN parcels.updated_at ELSE excluded.updated_at END`,
      );
      for (const p of parcels) upsert.run(p.x, p.y, z, tx, ty, p.rarity, p.owner, p.model, now, now, now);
      this.run("DELETE FROM parcels WHERE tile_z = ? AND tile_x = ? AND tile_y = ? AND last_seen < ?", z, tx, ty, now);
    });
  }
  /** Every stored parcel of one zoom-14 tile. */
  parcelsInTile(z: number, tx: number, ty: number): ParcelRow[] {
    return this.db
      .prepare("SELECT x, y, rarity, owner_id, model FROM parcels WHERE tile_z = ? AND tile_x = ? AND tile_y = ?")
      .all(z, tx, ty)
      .map((r) => ({ x: Number(r.x), y: Number(r.y), rarity: Number(r.rarity), owner: text(r.owner_id) || null, model: text(r.model) || null }));
  }
  /**
   * Copies parcels and owner names from an older database (attributes only, no raw tiles) as fallback data. Parcels and players
   * already here are kept; the freshness date is the date the old data was collected.
   */
  importLegacy(path: string): { parcels: number; players: number } {
    this.db.exec(`ATTACH DATABASE '${path.replace(/'/g, "''")}' AS legacy`);
    try {
      return this.transaction(() => {
        const before = this.counts();
        this.db.exec(`INSERT OR IGNORE INTO parcels (x, y, tile_z, tile_x, tile_y, rarity, owner_id, model, city_id, first_seen, last_seen, updated_at, source)
          SELECT x, y, tile_z, tile_x, tile_y, rarity, NULLIF(owner_id, ''), model, city_id, first_seen, last_seen, updated_at, 'legacy-import' FROM legacy.parcels`);
        this.db.exec(`INSERT OR IGNORE INTO players (id, username, avatar_url, parcels, rarities, badges, accrued, fetched_at, source)
          SELECT id, username, avatar_url, parcels, rarities, badges, accrued, fetched_at, 'legacy-import' FROM legacy.players`);
        const newest = this.db.prepare("SELECT MAX(fetched_at) AS at FROM legacy.tiles").get()?.at;
        if (newest && !this.getMeta("last_partial_sync")) this.setMeta("last_partial_sync", new Date(Number(newest)).toISOString());
        const after = this.counts();
        return { parcels: after.parcels - before.parcels, players: after.players - before.players };
      });
    } finally {
      this.db.exec("DETACH DATABASE legacy");
    }
  }
  getParcel(x: number, y: number): (ParcelRow & { firstSeen: number; updatedAt: number }) | null {
    const r = this.db.prepare("SELECT x, y, rarity, owner_id, model, first_seen, updated_at FROM parcels WHERE x = ? AND y = ?").get(x, y);
    return r ? { x: Number(r.x), y: Number(r.y), rarity: Number(r.rarity), owner: text(r.owner_id), model: text(r.model), firstSeen: Number(r.first_seen), updatedAt: Number(r.updated_at) } : null;
  }
  /** Owners with no saved name yet, most parcels first. */
  ownersWithoutNames(limit: number, maxAgeMs: number): string[] {
    const stale = Date.now() - maxAgeMs;
    return this.db
      .prepare(
        `SELECT p.owner_id AS id, COUNT(*) AS n FROM parcels p LEFT JOIN players pl ON pl.id = p.owner_id
         WHERE p.owner_id IS NOT NULL AND p.owner_id <> '' AND (pl.id IS NULL OR pl.fetched_at < ?)
         GROUP BY p.owner_id ORDER BY n DESC LIMIT ?`,
      )
      .all(stale, limit)
      .map((r) => String(r.id));
  }
  /** The biggest owners among the parcels collected, with their saved names. */
  topOwners(limit: number, offset: number): { playerId: string; name: string | null; avatarUrl: string | null; parcels: number }[] {
    return this.db
      .prepare(
        `SELECT p.owner_id AS id, COUNT(*) AS n, pl.username AS name, pl.avatar_url AS avatar FROM parcels p LEFT JOIN players pl ON pl.id = p.owner_id
         WHERE p.owner_id IS NOT NULL AND p.owner_id <> '' GROUP BY p.owner_id ORDER BY n DESC, p.owner_id LIMIT ? OFFSET ?`,
      )
      .all(limit, offset)
      .map((r) => ({ playerId: String(r.id), name: text(r.name), avatarUrl: text(r.avatar), parcels: Number(r.n) }));
  }
  counts(): { parcels: number; owners: number; players: number; tiles: number } {
    const one = (sql: string) => Number(this.db.prepare(sql).get()?.n ?? 0);
    return {
      parcels: one("SELECT COUNT(*) AS n FROM parcels"),
      owners: one("SELECT COUNT(DISTINCT owner_id) AS n FROM parcels WHERE owner_id <> ''"),
      players: one("SELECT COUNT(*) AS n FROM players"),
      tiles: one("SELECT COUNT(*) AS n FROM tiles WHERE kind = 'parcels'"),
    };
  }

  // ---- leaderboards and profiles (kept so a visitor is served from here)
  getBoard(key: string): { body: string; fetchedAt: number } | null {
    const r = this.db.prepare("SELECT body, fetched_at FROM boards WHERE key = ?").get(key);
    return r ? { body: String(r.body), fetchedAt: Number(r.fetched_at) } : null;
  }
  putBoard(key: string, body: string): void {
    this.run("INSERT INTO boards (key, body, fetched_at) VALUES (?, ?, ?) ON CONFLICT (key) DO UPDATE SET body = excluded.body, fetched_at = excluded.fetched_at", key, body, Date.now());
  }
  getProfile(id: string): { body: unknown; fetchedAt: number } | null {
    const r = this.db.prepare("SELECT body, fetched_at FROM profiles WHERE id = ?").get(id);
    if (!r) return null;
    try {
      return { body: JSON.parse(String(r.body)), fetchedAt: Number(r.fetched_at) };
    } catch {
      return null;
    }
  }
  putProfile(id: string, body: unknown): void {
    this.run("INSERT INTO profiles (id, body, fetched_at) VALUES (?, ?, ?) ON CONFLICT (id) DO UPDATE SET body = excluded.body, fetched_at = excluded.fetched_at", id, JSON.stringify(body), Date.now());
  }

  // ---- players
  getPlayer(id: string): PlayerRow | null {
    const r = this.db.prepare("SELECT * FROM players WHERE id = ?").get(id);
    if (!r) return null;
    let rarities: PlayerRow["rarities"] = null;
    try {
      rarities = r.rarities ? (JSON.parse(String(r.rarities)) as PlayerRow["rarities"]) : null;
    } catch {
      rarities = null;
    }
    return { id: String(r.id), name: text(r.username), avatarUrl: text(r.avatar_url), parcels: num(r.parcels), rarities, badges: num(r.badges), accrued: text(r.accrued), fetchedAt: Number(r.fetched_at) };
  }
  putPlayer(p: PlayerRow): void {
    this.run(
      `INSERT INTO players (id, username, avatar_url, parcels, rarities, badges, accrued, fetched_at, source) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'atlas-earth:api')
       ON CONFLICT (id) DO UPDATE SET username = excluded.username, avatar_url = excluded.avatar_url, parcels = excluded.parcels, rarities = excluded.rarities,
         badges = excluded.badges, accrued = excluded.accrued, fetched_at = excluded.fetched_at`,
      p.id, p.name, p.avatarUrl, p.parcels, p.rarities ? JSON.stringify(p.rarities) : null, p.badges, p.accrued, p.fetchedAt,
    );
  }

  // ---- collection tasks (so an interrupted job resumes)
  enqueue(tasks: { kind: TileKind; z: number; x: number; y: number }[], reset: boolean): void {
    this.transaction(() => {
      const insert = this.db.prepare("INSERT INTO tasks (kind, z, x, y, status, updated_at) VALUES (?, ?, ?, ?, 'pending', ?) ON CONFLICT (kind, z, x, y) DO UPDATE SET status = CASE WHEN ? THEN 'pending' ELSE tasks.status END, attempts = CASE WHEN ? THEN 0 ELSE tasks.attempts END");
      for (const t of tasks) insert.run(t.kind, t.z, t.x, t.y, Date.now(), reset ? 1 : 0, reset ? 1 : 0);
    });
  }
  nextTasks(limit: number, maxAttempts: number): TaskRow[] {
    return this.db
      .prepare("SELECT kind, z, x, y, attempts FROM tasks WHERE status = 'pending' AND attempts < ? ORDER BY kind DESC, z, x, y LIMIT ?")
      .all(maxAttempts, limit)
      .map((r) => ({ kind: String(r.kind) as TileKind, z: Number(r.z), x: Number(r.x), y: Number(r.y), attempts: Number(r.attempts) }));
  }
  finishTask(t: { kind: TileKind; z: number; x: number; y: number }, status: "done" | "pending" | "failed", error: string | null): void {
    this.run(
      "UPDATE tasks SET status = ?, attempts = attempts + ?, error = ?, updated_at = ? WHERE kind = ? AND z = ? AND x = ? AND y = ?",
      status, status === "done" ? 0 : 1, error, Date.now(), t.kind, t.z, t.x, t.y,
    );
  }
  taskCounts(): Record<string, number> {
    const out: Record<string, number> = { pending: 0, done: 0, failed: 0 };
    for (const r of this.db.prepare("SELECT status, COUNT(*) AS n FROM tasks GROUP BY status").all()) out[String(r.status)] = Number(r.n);
    return out;
  }

  /** Takes the collection lock, or returns false when another job holds a fresh one. The holder keeps it with `touchLock`. */
  acquireLock(owner: string, staleMs = 120_000): boolean {
    return this.transaction(() => {
      const held = this.getMeta("collect_lock");
      if (held) {
        const [, at] = held.split("|");
        if (Date.now() - Number(at) < staleMs) return false;
      }
      this.setMeta("collect_lock", `${owner}|${Date.now()}`);
      return true;
    });
  }
  touchLock(owner: string): void {
    this.setMeta("collect_lock", `${owner}|${Date.now()}`);
  }
  releaseLock(owner: string): void {
    if (this.getMeta("collect_lock")?.startsWith(`${owner}|`)) this.deleteMeta("collect_lock");
  }
}

export const DEFAULT_DB_PATH = ".data/map.db";
