/** A player's real numbers, handed from the map page to the calculator. */
import { PARCEL_IDS, type ParcelId } from "../config/game";

const KEY = "ae-player-load";

export interface PlayerLoad {
  /** The player id, so the next visit can read their numbers again. */
  id: string | null;
  /** The public name, or null when the player has none. */
  name: string | null;
  /** Their avatar picture, when the game has one. */
  avatar: string | null;
  /** Parcels in total; the sum of the four counts. */
  parcels: number;
  counts: Record<ParcelId, number>;
  /** Titles held, which is the passport badge count. Null when the server did not send one. */
  badges: number | null;
  /** Rent the game has recorded, as the exact decimal text. Null when the server did not send it. */
  accrued: string | null;
  /** When the game held that rent figure (ms since epoch), so a live counter can start from it. */
  readAt: number;
}

export function savePlayerLoad(load: PlayerLoad): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(load));
  } catch {
    // Private browsing or full storage: the calculator still opens, it just starts from the saved inputs.
  }
}

const SAVED_KEY = "ae-player-saved";

/** The numbers the server last sent, so the next visit can tell them from numbers typed by hand. */
export interface ServerNumbers {
  counts: Record<ParcelId, number>;
  badges: number | null;
}

export interface SavedPlayer {
  id: string;
  name: string | null;
  /** The server numbers from the last visit. Null when an older save did not record them. */
  numbers: ServerNumbers | null;
}

const readCounts = (value: unknown): Record<ParcelId, number> | null => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  const counts = {} as Record<ParcelId, number>;
  for (const id of PARCEL_IDS) {
    const n = raw[id];
    if (typeof n !== "number" || !Number.isFinite(n) || n < 0) return null;
    counts[id] = Math.floor(n);
  }
  return counts;
};

/** The player this browser follows, so the next visit reads their numbers again. */
export function rememberPlayer(id: string, name: string | null, numbers?: ServerNumbers): void {
  try {
    localStorage.setItem(SAVED_KEY, JSON.stringify(numbers ? { id, name, counts: numbers.counts, badges: numbers.badges } : { id, name }));
  } catch {
    // Storage blocked: the page just does not remember the player.
  }
}

export function savedPlayer(): SavedPlayer | null {
  try {
    const raw = JSON.parse(localStorage.getItem(SAVED_KEY) ?? "null") as { id?: unknown; name?: unknown; counts?: unknown; badges?: unknown } | null;
    if (!raw || typeof raw.id !== "string" || !raw.id) return null;
    const counts = readCounts(raw.counts);
    const badges = typeof raw.badges === "number" && Number.isFinite(raw.badges) ? Math.max(0, Math.floor(raw.badges)) : null;
    return {
      id: raw.id,
      name: typeof raw.name === "string" ? raw.name : null,
      numbers: counts ? { counts, badges } : null,
    };
  } catch {
    return null;
  }
}

export function forgetPlayer(): void {
  try {
    localStorage.removeItem(SAVED_KEY);
  } catch {
    // Storage blocked: nothing to forget.
  }
}

/** The handover, read once and then removed, so a later reload starts from the saved inputs. */
export function takePlayerLoad(): PlayerLoad | null {
  try {
    const text = localStorage.getItem(KEY);
    if (!text) return null;
    localStorage.removeItem(KEY);
    const raw = JSON.parse(text) as { id?: unknown; name?: unknown; avatar?: unknown; counts?: Record<string, unknown>; badges?: unknown; accrued?: unknown; readAt?: unknown };
    const counts = Object.fromEntries(
      PARCEL_IDS.map((id) => [id, Math.max(0, Math.floor(Number(raw.counts?.[id] ?? 0)))]),
    ) as Record<ParcelId, number>;
    const parcels = PARCEL_IDS.reduce((sum, id) => sum + counts[id], 0);
    if (!parcels) return null;
    const badges = typeof raw.badges === "number" && Number.isFinite(raw.badges) ? Math.max(0, Math.floor(raw.badges)) : null;
    const accrued = typeof raw.accrued === "string" && /^\d+(\.\d+)?$/.test(raw.accrued) ? raw.accrued : null;
    const readAt = typeof raw.readAt === "number" && Number.isFinite(raw.readAt) ? raw.readAt : Date.now();
    return {
      id: typeof raw.id === "string" ? raw.id : null,
      name: typeof raw.name === "string" ? raw.name : null,
      avatar: typeof raw.avatar === "string" ? raw.avatar : null,
      parcels,
      counts,
      badges,
      accrued,
      readAt,
    };
  } catch {
    return null;
  }
}
