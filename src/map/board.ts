/** Loads one leaderboard page from the site's own map API (Global, Country, State or City). If the API cannot answer, the dated snapshot stands in. */
import { snapshotLeaderboard } from "../leaderboard/snapshot";
import type { LeaderboardPage, LeaderboardPlace, LeaderboardScope } from "../leaderboard/types";
import { REFRESH_MS, apiBase } from "./config";

export { REFRESH_MS };

export function boardUrl(scope: LeaderboardScope, place: LeaderboardPlace, page: number): string {
  const parts: string[] = [scope];
  if (scope !== "global") parts.push(place.country ?? "");
  if (scope === "state" || scope === "city") parts.push(place.state ?? "");
  if (scope === "city") parts.push(place.city ?? "");
  return `${apiBase()}/leaderboard/${parts.map(encodeURIComponent).join("/")}/${page}.json`;
}

export async function loadBoard(scope: LeaderboardScope, place: LeaderboardPlace, page: number, signal?: AbortSignal): Promise<LeaderboardPage> {
  try {
    const response = await fetch(boardUrl(scope, place, page), { signal, headers: { accept: "application/json" } });
    if (response.ok) return (await response.json()) as LeaderboardPage;
  } catch (error) {
    if (signal?.aborted) throw error;
  }
  // The map API could not answer for a moment: the saved copy (Global, United States, Texas, Cedar Park) stands in.
  return snapshotLeaderboard(scope, place, page);
}
