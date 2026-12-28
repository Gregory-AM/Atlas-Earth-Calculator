/** The player's profile: a display name and a month-by-month log of their parcels, badges and Atlas Bucks, kept in this browser only. */
import { PARCEL_IDS, type ParcelId } from "../config/game";

export interface MonthEntry {
  /** "YYYY-MM". One entry per month; saving again in the same month replaces it. */
  month: string;
  parcels: number;
  counts: Record<ParcelId, number>;
  badges: number;
  bucks: number;
  /** Rent for the month, as an exact decimal string in whole atto-dollars. */
  rentMonth: string;
  savedAt: number;
  /** True when the entry was written by the month-end rollover, not by the Log button. */
  auto?: boolean;
}

export interface Profile {
  name: string;
  entries: MonthEntry[];
}

const KEY = "ae-profile-v1";
const LIVE_KEY = "ae-profile-live-v1";

export const monthKey = (date = new Date()): string => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;

export const monthLabel = (key: string, short = false): string => {
  const [year, month] = key.split("-").map(Number);
  if (!year || !month) return key;
  return new Date(year, month - 1, 1).toLocaleDateString("en-US", short ? { month: "short" } : { month: "long", year: "numeric" });
};

const readCounts = (value: unknown): Record<ParcelId, number> => {
  const raw = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  const counts = {} as Record<ParcelId, number>;
  for (const id of PARCEL_IDS) {
    const n = Number(raw[id]);
    counts[id] = Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  }
  return counts;
};

const readEntry = (value: unknown): MonthEntry | null => {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  if (typeof raw.month !== "string" || !/^\d{4}-\d{2}$/.test(raw.month)) return null;
  const parcels = Number(raw.parcels);
  return {
    month: raw.month,
    parcels: Number.isFinite(parcels) && parcels > 0 ? Math.floor(parcels) : 0,
    counts: readCounts(raw.counts),
    badges: Number.isFinite(Number(raw.badges)) && Number(raw.badges) > 0 ? Math.floor(Number(raw.badges)) : 0,
    bucks: Number.isFinite(Number(raw.bucks)) && Number(raw.bucks) > 0 ? Math.floor(Number(raw.bucks)) : 0,
    rentMonth: typeof raw.rentMonth === "string" && /^\d+$/.test(raw.rentMonth) ? raw.rentMonth : "0",
    savedAt: typeof raw.savedAt === "number" && Number.isFinite(raw.savedAt) ? raw.savedAt : 0,
    ...(raw.auto === true ? { auto: true } : {}),
  };
};

/** Turns unreadable data into a valid profile, oldest entry first, one entry per month. */
export function sanitizeProfile(input: unknown): Profile {
  const raw = input && typeof input === "object" ? (input as { name?: unknown; entries?: unknown }) : {};
  const entries = Array.isArray(raw.entries)
    ? raw.entries.map(readEntry).filter((entry): entry is MonthEntry => entry !== null).sort((a, b) => a.month.localeCompare(b.month))
    : [];
  const byMonth = new Map<string, MonthEntry>();
  for (const entry of entries) byMonth.set(entry.month, entry);
  return { name: typeof raw.name === "string" ? raw.name.slice(0, 40) : "", entries: [...byMonth.values()] };
}

/** Reads the saved profile from this browser. Bad values fall back to an empty profile. */
export function loadProfile(): Profile {
  try {
    const text = localStorage.getItem(KEY);
    return text ? sanitizeProfile(JSON.parse(text)) : { name: "", entries: [] };
  } catch {
    return { name: "", entries: [] };
  }
}

/** Joins this browser's copy with the cloud copy: the newer entry wins for each month. */
export function mergeProfiles(local: Profile, cloud: Profile): Profile {
  const byMonth = new Map<string, MonthEntry>();
  for (const entry of cloud.entries) byMonth.set(entry.month, entry);
  for (const entry of local.entries) {
    const old = byMonth.get(entry.month);
    if (!old || entry.savedAt >= old.savedAt) byMonth.set(entry.month, entry);
  }
  return {
    name: local.name.trim() ? local.name : cloud.name,
    entries: [...byMonth.values()].sort((a, b) => a.month.localeCompare(b.month)),
  };
}

export function saveProfile(profile: Profile): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(profile));
  } catch {
    // Private browsing or full storage: the profile still shows for this visit.
  }
}

/** Adds or replaces the entry for the entry's month, keeping months in order. */
export function upsertEntry(entries: MonthEntry[], entry: MonthEntry): MonthEntry[] {
  const next = entries.filter((e) => e.month !== entry.month);
  next.push(entry);
  return next.sort((a, b) => a.month.localeCompare(b.month));
}

/** The latest numbers this browser saw, kept so the old month can be logged when the new month starts. */
export interface LiveNumbers {
  month: string;
  entry: MonthEntry;
}

export function readLiveNumbers(): LiveNumbers | null {
  try {
    const text = localStorage.getItem(LIVE_KEY);
    if (!text) return null;
    const raw = JSON.parse(text) as { month?: unknown; entry?: unknown };
    const entry = readEntry(raw.entry);
    if (!entry || typeof raw.month !== "string" || !/^\d{4}-\d{2}$/.test(raw.month)) return null;
    return { month: raw.month, entry };
  } catch {
    return null;
  }
}

/**
 * Automatic month-end log. Keeps a rolling copy of the current numbers in this browser. When the browser opens in a
 * new month, the last copy from the old month becomes that month's entry (unless a newer entry already exists).
 * Runs on every app page, so a visit in the last days of a month is enough.
 */
export function captureMonth(numbers: Omit<MonthEntry, "month" | "savedAt" | "auto">): void {
  try {
    const now = monthKey();
    const profile = loadProfile();
    const live = readLiveNumbers();
    if (live && live.month < now) {
      const existing = profile.entries.find((e) => e.month === live.month);
      if ((!existing || existing.savedAt < live.entry.savedAt) && live.entry.parcels > 0) {
        saveProfile({ ...profile, entries: upsertEntry(profile.entries, { ...live.entry, month: live.month, auto: true }) });
      }
      localStorage.removeItem(LIVE_KEY);
    }
    if (numbers.parcels > 0 || numbers.bucks > 0 || numbers.badges > 0) {
      const entry: MonthEntry = { month: now, ...numbers, savedAt: Date.now(), auto: true };
      localStorage.setItem(LIVE_KEY, JSON.stringify({ month: now, entry }));
    }
  } catch {
    // Storage blocked: automatic logging silently does nothing.
  }
}
