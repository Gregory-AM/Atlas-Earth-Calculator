/**
 * Collects Atlas Earth's map data into the store, using the one session the SessionManager holds.
 *
 * A job: take the collection lock (so two jobs never run, refresh or sign in at once), make sure the session is usable
 * (one refresh if not), queue the tiles, read them one at a time, validate each, store the tile exactly as received plus
 * the parcels in it, retry what can be retried, and finally look up the names of owners the store has not met.
 * Queued tiles live in the database, so a job that stops (a crash, an expired session) is picked up where it left off.
 */
import { randomBytes } from "node:crypto";
import { PARCELS_PER_TILE, parcelsOfTile, readLayer } from "./mvt";
import { SessionManager, SessionUnavailableError } from "./session-manager";
import type { PlayerRow, Store, TaskRow, TileKind } from "./store";

export const TILE_ZOOM = 14;
/** Boundary tiles are read at these zooms (countries, states, cities), the levels the game's own map uses. */
export const BOUNDARY_ZOOMS = [3, 6, 11] as const;
const MAX_ATTEMPTS = 4;
const NAME_MAX_AGE_MS = 24 * 60 * 60_000;

export interface Target {
  x: number;
  y: number;
}

export interface Summary {
  state: "complete" | "partial" | "paused" | "failed" | "busy";
  reason?: string;
  requested: number;
  stored: number;
  empty: number;
  failed: number;
  retried: number;
  parcels: number;
  namesFetched: number;
}

export interface Options {
  /** Zoom-14 tiles to (re)collect. Omitted: every parcel tile already stored plus anything still queued. */
  tiles?: Target[];
  /** Also collect country/state/city outlines for the areas covered. */
  boundaries?: boolean;
  /** Stop after this many tiles (the work left stays queued for the next run). A Worker has a limit on outgoing requests per run. */
  maxTiles?: number;
  /** Only read what is already queued; queue nothing new. */
  resume?: boolean;
  /** How many owner names to look up this run. */
  names?: number;
  /** Tiles read at the same time (default 1). Keep it small: it is one session making the requests. */
  concurrency?: number;
  log?: (line: string) => void;
}

/** The zoom-14 tile numbers for a longitude and latitude. */
export function tileAt(lat: number, lng: number): Target {
  const n = 2 ** TILE_ZOOM;
  const s = Math.sin((Math.min(Math.max(lat, -85.0511), 85.0511) * Math.PI) / 180);
  return {
    x: Math.min(n - 1, Math.max(0, Math.floor(((lng + 180) / 360) * n))),
    y: Math.min(n - 1, Math.max(0, Math.floor((0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n))),
  };
}

export function tilesAround(lat: number, lng: number, radius: number): Target[] {
  const c = tileAt(lat, lng);
  const out: Target[] = [];
  for (let x = c.x - radius; x <= c.x + radius; x++) for (let y = c.y - radius; y <= c.y + radius; y++) out.push({ x, y });
  return out;
}

export function tilesInBox(west: number, south: number, east: number, north: number): Target[] {
  const a = tileAt(north, west);
  const b = tileAt(south, east);
  const out: Target[] = [];
  for (let x = a.x; x <= b.x; x++) for (let y = a.y; y <= b.y; y++) out.push({ x, y });
  return out;
}

/** The tiles to read for these parcel tiles, plus (optionally) the outlines that cover them. */
export function queueFor(parcelTiles: Target[], boundaries: boolean): { kind: TileKind; z: number; x: number; y: number }[] {
  const queue = parcelTiles.map((t) => ({ kind: "parcels" as TileKind, z: TILE_ZOOM, x: t.x, y: t.y }));
  if (boundaries) {
    const wanted = new Map<string, { kind: TileKind; z: number; x: number; y: number }>();
    for (let x = 0; x < 8; x++) for (let y = 0; y < 8; y++) wanted.set(`b3/${x}/${y}`, { kind: "boundaries", z: 3, x, y });
    for (const t of parcelTiles) {
      wanted.set(`b6/${t.x >> 8}/${t.y >> 8}`, { kind: "boundaries", z: 6, x: t.x >> 8, y: t.y >> 8 });
      wanted.set(`b11/${t.x >> 3}/${t.y >> 3}`, { kind: "boundaries", z: 11, x: t.x >> 3, y: t.y >> 3 });
    }
    queue.push(...wanted.values());
  }
  return queue;
}

export async function collect(store: Store, session: SessionManager, options: Options = {}): Promise<Summary> {
  const log = options.log ?? (() => undefined);
  const owner = `job-${randomBytes(4).toString("hex")}`;
  const summary: Summary = { state: "complete", requested: 0, stored: 0, empty: 0, failed: 0, retried: 0, parcels: 0, namesFetched: 0 };

  if (!store.acquireLock(owner)) return { ...summary, state: "busy", reason: "Another collection job is already running." };
  store.setMeta("collect_status", JSON.stringify({ state: "running", startedAt: new Date().toISOString() }));
  try {
    // One refresh at most, and only through the manager, so jobs never race each other for the session.
    if (!session.usable) await session.refresh();
    if (!session.usable) throw new SessionUnavailableError(session.status().state);

    let parcelTiles: Target[] = [];
    if (!options.resume) parcelTiles = options.tiles ?? store.db.prepare("SELECT x, y FROM tiles WHERE kind = 'parcels' AND z = ?").all(TILE_ZOOM).map((r) => ({ x: Number(r.x), y: Number(r.y) }));
    const queue = queueFor(parcelTiles, options.boundaries !== false);
    // Queued work from an interrupted job stays queued; the tiles asked for now are queued again from scratch.
    if (queue.length) store.enqueue(queue, true);
    log(`Queued ${queue.length} tiles (${store.taskCounts().pending} waiting in total).`);

    const limit = options.maxTiles ?? Infinity;
    for (;;) {
      const batch = store.nextTasks(Math.min(20, limit - summary.requested), MAX_ATTEMPTS);
      if (!batch.length) break;
      const width = Math.max(1, Math.min(options.concurrency ?? 1, 8));
      for (let i = 0; i < batch.length; i += width) {
        const group = batch.slice(i, i + width);
        store.touchLock(owner);
        summary.requested += group.length;
        const outcomes = await Promise.all(group.map((task) => readTile(store, session, task)));
        for (const [n, outcome] of outcomes.entries()) {
          const task = group[n];
          if (outcome.kind === "paused") {
            summary.state = "paused";
            summary.reason = outcome.reason;
            log(`Paused: ${outcome.reason}`);
            return finish(store, summary);
          }
          if (outcome.kind === "stored") {
            summary.stored++;
            summary.parcels += outcome.parcels;
          } else if (outcome.kind === "empty") summary.empty++;
          else if (outcome.kind === "retry") {
            summary.retried++;
            if (task.attempts + 1 >= MAX_ATTEMPTS) summary.failed++;
          }
        }
        if (summary.requested % 25 < group.length) log(`${summary.requested} tiles read, ${summary.parcels} parcels so far.`);
      }
    }

    // Tiles still queued after hitting the limit: the next run carries on, and this one is not a finished synchronisation.
    if (Number.isFinite(limit) && store.nextTasks(1, MAX_ATTEMPTS).length) summary.state = "partial";
    summary.namesFetched = await fetchNames(store, session, options.names ?? 150, log);
    return finish(store, summary);
  } catch (error) {
    summary.state = error instanceof SessionUnavailableError ? "paused" : "failed";
    summary.reason = error instanceof Error ? error.message : "The job failed.";
    return finish(store, summary);
  } finally {
    store.releaseLock(owner);
  }
}

function finish(store: Store, summary: Summary): Summary {
  store.setMeta("collect_status", JSON.stringify({ ...summary, finishedAt: new Date().toISOString() }));
  if (summary.state === "complete" && summary.failed === 0) store.setMeta("last_sync", new Date().toISOString());
  if (summary.stored > 0 || summary.empty > 0) store.setMeta("last_partial_sync", new Date().toISOString());
  return summary;
}

type Outcome = { kind: "stored"; parcels: number } | { kind: "empty" } | { kind: "retry" } | { kind: "paused"; reason: string };

/** Reads one queued tile, validates it and stores it. */
async function readTile(store: Store, session: SessionManager, task: TaskRow): Promise<Outcome> {
  const path = task.kind === "parcels" ? `/places/tiles/${task.z}/${task.x}/${task.y}.mvt` : `/earth-places/tiles/${task.z}/${task.x}/${task.y}.mvt`;
  let response: Response;
  try {
    response = await session.request(path, "application/vnd.mapbox-vector-tile");
  } catch (error) {
    if (error instanceof SessionUnavailableError) return { kind: "paused", reason: error.message };
    return fail(store, task, "Atlas Earth could not be reached.");
  }
  // Outside a covered area Atlas Earth answers 204 or 404: an empty tile, remembered as such.
  if (response.status === 204 || response.status === 404) {
    await response.arrayBuffer().catch(() => undefined);
    store.transaction(() => {
      store.putTile(task.kind, task.z, task.x, task.y, null, 0);
      if (task.kind === "parcels") store.replaceTileParcels(task.z, task.x, task.y, []);
    });
    store.finishTask(task, "done", null);
    return { kind: "empty" };
  }
  if (!response.ok) return fail(store, task, `Atlas Earth answered ${response.status}.`);

  const bytes = new Uint8Array(await response.arrayBuffer());
  try {
    if (task.kind === "parcels") {
      const parcels = parcelsOfTile(bytes, task.x, task.y);
      store.transaction(() => {
        store.putTile("parcels", task.z, task.x, task.y, bytes, parcels.length);
        store.replaceTileParcels(task.z, task.x, task.y, parcels);
      });
      store.finishTask(task, "done", null);
      return { kind: "stored", parcels: parcels.length };
    }
    readLayer(bytes, "countries-boundary"); // throws if the bytes are not a readable tile
    store.putTile("boundaries", task.z, task.x, task.y, bytes, 0);
    store.finishTask(task, "done", null);
    return { kind: "stored", parcels: 0 };
  } catch (error) {
    return fail(store, task, error instanceof Error ? error.message : "The tile could not be read.");
  }
}

function fail(store: Store, task: TaskRow, reason: string): Outcome {
  store.finishTask(task, task.attempts + 1 >= MAX_ATTEMPTS ? "failed" : "pending", reason);
  return { kind: "retry" };
}

const PLAYER_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Public names for owners the store has not met (or met long ago): username, avatar, land and rent. */
async function fetchNames(store: Store, session: SessionManager, limit: number, log: (line: string) => void): Promise<number> {
  return fetchOwners(store, session, store.ownersWithoutNames(limit, NAME_MAX_AGE_MS), log);
}

/** Reads these owners' public profiles again now (name, parcel counts by rarity, badges, rent) and saves them. */
export async function fetchOwners(store: Store, session: SessionManager, ids: string[], log: (line: string) => void = () => undefined): Promise<number> {
  let done = 0;
  for (const id of ids) {
    if (!PLAYER_ID.test(id)) continue;
    try {
      const profile = await session.request(`/players/profile/${id}`);
      if (!profile.ok) continue;
      const info = (await profile.json().catch(() => ({}))) as { username?: string; profileImageUrl?: string };
      const places = await session.request(`/places/players/${id}`);
      const land = places.ok ? ((await places.json().catch(() => ({}))) as { parcelCount?: number; rarities?: Record<string, number>; titles?: Record<string, unknown[]> }) : {};
      const rent = await session.request(`/players/${id}/rent`);
      // The rent is a long decimal; read as a number it would round, so the digits are taken as text.
      const accrued = rent.ok ? ((await rent.text()).match(/"totalAccrued"\s*:\s*(\d+(?:\.\d+)?)/)?.[1] ?? null) : null;
      const counts = land.rarities ?? {};
      const parcels = Number(land.parcelCount ?? 0);
      let badges = 0;
      for (const list of Object.values(land.titles ?? {})) if (Array.isArray(list)) badges += list.length;
      // Never lose a name already known (the same player can be saved under another spelling of the id).
      const known = store.db.prepare("SELECT username, avatar_url FROM players WHERE lower(id) = lower(?) AND username IS NOT NULL AND username <> '' LIMIT 1").get(id);
      const row: PlayerRow = {
        id,
        name: info.username ?? (known ? String(known.username) : null),
        avatarUrl: info.profileImageUrl ?? (known?.avatar_url ? String(known.avatar_url) : null),
        parcels: parcels > 0 ? parcels : null,
        rarities: parcels > 0 ? { common: Number(counts.Common ?? 0), rare: Number(counts.Rare ?? 0), epic: Number(counts.Epic ?? 0), legendary: Number(counts.Legendary ?? 0) } : null,
        badges: parcels > 0 ? badges : null,
        accrued,
        fetchedAt: Date.now(),
      };
      store.putPlayer(row);
      done++;
    } catch (error) {
      if (error instanceof SessionUnavailableError) break;
    }
  }
  if (done) log(`Looked up ${done} owner names.`);
  return done;
}

export { PARCELS_PER_TILE };
