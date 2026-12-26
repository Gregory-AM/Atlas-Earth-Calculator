/**
 * Leaderboards (global, country, state, city) for the public map, read with the backend's one Atlas Earth session and kept in the
 * database. A visitor is served the saved board; when it is older than a minute the backend renews it once (one request at a time per
 * board, a fixed budget a minute across all boards), and if it cannot, the last saved board goes out marked stale.
 *
 * Atlas Earth answers 25 rows a page: `[{ rank, playerId, parcelCount }]`. Names, avatars and titles come from each player's public
 * profile, which is kept for a day. The Global board stops at page 20 (the top 500).
 */
import type { LeaderboardEntry, LeaderboardPage, LeaderboardScope } from "../src/leaderboard/types";
import { SessionUnavailableError, type SessionManager } from "./session-manager";
import type { Store } from "./store";

const PAGE_SIZE = 25;
const MAX_PAGE = 20;
const FRESH_MS = 60_000;
const PROFILE_MS = 24 * 60 * 60_000;
const BUDGET_PER_MINUTE = 20;
const SLUG = /^[a-z0-9-]{1,60}$/;
export const SCOPES: LeaderboardScope[] = ["global", "country", "state", "city"];

interface Row {
  rank?: number;
  playerId?: string;
  parcelCount?: number;
}
interface Profile {
  username?: string;
  profileImageUrl?: string;
  /** The player's total parcels everywhere (the board row is only for the chosen place). */
  parcelCount?: number | null;
  highestTitle?: { name?: string; titleName?: string } | null;
}

/** The upstream path for a scope, only ever a leaderboard URL. */
export function boardPath(scope: LeaderboardScope, slugs: string[], page: number): string | null {
  const need = { global: 0, country: 1, state: 2, city: 3 }[scope];
  if (slugs.length !== need || !slugs.every((s) => SLUG.test(s))) return null;
  return `/places/${scope}leaderboard/${[...slugs, page].join("/")}`;
}

export function createBoards(store: Store, session: SessionManager) {
  const inFlight = new Map<string, Promise<LeaderboardPage | null>>();
  const spent: number[] = [];

  const withinBudget = () => {
    const now = Date.now();
    while (spent.length && now - spent[0] > 60_000) spent.shift();
    if (spent.length >= BUDGET_PER_MINUTE) return false;
    spent.push(now);
    return true;
  };

  async function profile(id: string): Promise<Profile | null> {
    const saved = store.getProfile(id);
    if (saved && Date.now() - saved.fetchedAt < PROFILE_MS) return saved.body as Profile;
    try {
      const response = await session.request(`/players/profile/${encodeURIComponent(id)}`);
      if (!response.ok) return (saved?.body as Profile | undefined) ?? null;
      const body = (await response.json()) as Profile;
      store.putProfile(id, body);
      return body;
    } catch (error) {
      if (error instanceof SessionUnavailableError) throw error;
      return (saved?.body as Profile | undefined) ?? null;
    }
  }

  async function renew(scope: LeaderboardScope, slugs: string[], page: number, path: string): Promise<LeaderboardPage | null> {
    const response = await session.request(path);
    // A page past the end of the board is 204 with no body.
    const rows = response.status === 204 ? [] : response.ok ? ((await response.json().catch(() => null)) as Row[] | null) : null;
    if (!Array.isArray(rows)) return null;
    const people = new Map<string, Profile | null>();
    for (const row of rows) if (row.playerId && !people.has(row.playerId)) people.set(row.playerId, await profile(row.playerId));
    const entries = rows.map((row, i): LeaderboardEntry => {
      const p = row.playerId ? people.get(row.playerId) : null;
      return {
        rank: typeof row.rank === "number" ? row.rank : (page - 1) * PAGE_SIZE + i + 1,
        playerId: row.playerId ?? "",
        name: p?.username || store.getPlayer(row.playerId ?? "")?.name || "Unknown player",
        title: p?.highestTitle?.titleName || null,
        region: p?.highestTitle?.name || null,
        parcels: Number(row.parcelCount ?? 0),
        totalParcels: typeof p?.parcelCount === "number" ? p.parcelCount : null,
        avatarUrl: p?.profileImageUrl || null,
      };
    });
    const board: LeaderboardPage = {
      scope,
      place: { country: slugs[0], state: slugs[1], city: slugs[2] },
      page,
      pageSize: PAGE_SIZE,
      entries,
      hasMore: rows.length === PAGE_SIZE && page < MAX_PAGE,
      updatedAt: new Date().toISOString(),
      source: "live",
    };
    store.putBoard(`${scope}/${slugs.join("/")}/${page}`, JSON.stringify(board));
    return board;
  }

  /** The board, or null when there is none (never fetched and cannot be now). A stale one is returned with `stale` set. */
  async function get(scope: LeaderboardScope, slugs: string[], page: number): Promise<LeaderboardPage | null> {
    const path = boardPath(scope, slugs, Math.min(Math.max(page, 1), MAX_PAGE));
    if (!path) return null;
    const p = Math.min(Math.max(page, 1), MAX_PAGE);
    const key = `${scope}/${slugs.join("/")}/${p}`;
    const saved = store.getBoard(key);
    const parsed = saved ? (JSON.parse(saved.body) as LeaderboardPage) : null;
    if (parsed && Date.now() - saved!.fetchedAt < FRESH_MS) return parsed;

    const stale = (reason: "expired" | "upstream"): LeaderboardPage | null => (parsed ? { ...parsed, stale: true, staleReason: reason } : null);
    if (!session.usable) return stale("expired");
    let job = inFlight.get(key);
    if (!job) {
      if (!withinBudget()) return stale("upstream");
      job = renew(scope, slugs, p, path)
        .catch((error): null => {
          if (!(error instanceof SessionUnavailableError)) store.logEvent("board-error", `${key}: ${error instanceof Error ? error.message : "failed"}`);
          return null;
        })
        .finally(() => inFlight.delete(key));
      inFlight.set(key, job);
    }
    return (await job) ?? stale(session.usable ? "upstream" : "expired");
  }

  return { get };
}
