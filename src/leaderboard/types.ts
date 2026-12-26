/**
 * The shape the leaderboard page reads. The proxy (`server/leaderboard-proxy.ts`) converts Atlas Earth's
 * responses into exactly this, so the page never depends on the game's own field names.
 */

export type LeaderboardScope = "global" | "country" | "state" | "city";

/** Which place a leaderboard is for. Global needs none; each narrower scope needs the ones above it. */
export interface LeaderboardPlace {
  country?: string; // "usa"
  state?: string; // "tx"
  city?: string; // "cedar-park"
}

export interface LeaderboardEntry {
  rank: number;
  playerId: string;
  name: string;
  /** In-game title, e.g. "President" or "Governor". */
  title: string | null;
  /** Where the title is held, e.g. "United States". */
  region: string | null;
  /** Parcels in the chosen place (the whole world, country, state or city), which sets the rank. */
  parcels: number;
  /** The player's total parcels everywhere, when known. */
  totalParcels?: number | null;
  avatarUrl: string | null;
}

export interface LeaderboardPage {
  scope: LeaderboardScope;
  place: LeaderboardPlace;
  page: number;
  pageSize: number;
  entries: LeaderboardEntry[];
  /** True when another page follows. */
  hasMore: boolean;
  /** ISO time the data was read from the game. */
  updatedAt: string;
  /** "snapshot" for the dated copy built into the site, "live" once a real proxy is configured. */
  source: "snapshot" | "live";
  /** The proxy could not refresh and sent the last board it had. `staleReason` says why. */
  stale?: boolean;
  staleReason?: "expired" | "upstream";
}

/** The connected player's own numbers. */
export interface PlayerStats {
  playerId: string;
  name: string;
  avatarUrl: string | null;
  parcels: number;
  /** Their place on the Global board, when Atlas Earth reports it. */
  globalRank: number | null;
}

export const SCOPES: { value: LeaderboardScope; label: string }[] = [
  { value: "global", label: "Global" },
  { value: "country", label: "Country" },
  { value: "state", label: "State" },
  { value: "city", label: "City" },
];

/** The places filled in when a narrower board is first opened. */
export const DEFAULT_PLACE: Required<LeaderboardPlace> = { country: "usa", state: "tx", city: "cedar-park" };
