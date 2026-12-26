/**
 * Leaderboard routes, backed by the same endpoints the game's own web map uses.
 *
 *   GET /leaderboard/global?page=1
 *   GET /leaderboard/country/usa?page=1
 *   GET /leaderboard/state/usa/tx?page=1
 *   GET /leaderboard/city/usa/tx/cedar-park?page=1
 *
 * Atlas Earth answers with 25 rows a page: `[{ rank, playerId, parcelCount, lastPurchaseAt }]`.
 * Names, avatars and titles are not in that reply, so each row is filled in from the public player
 * profile. The Global board stops at page 20 (top 500); later pages answer 204 with no body.
 *
 * Two ways to authorise the call, chosen by LEADERBOARD_REQUIRES_LOGIN:
 *   "true"     the signed-in player's own token (see auth.ts). Nothing is shared or cached between visitors.
 *   otherwise  the server credential (ATLAS_API_TOKEN, or ATLAS_COOKIE). The same board is cached for 60 seconds.
 */
import type { LeaderboardEntry, LeaderboardPage, LeaderboardScope } from "../src/leaderboard/types";
import { atlasGet, serverAuth, type AtlasAuth } from "./atlas";
import { sessionToken } from "./auth";
import { json, type Env } from "./http";
import { renewVisitorCookie, visitorCookie } from "./visitor";

const CACHE_SECONDS = 60;
const PAGE_SIZE = 25;
const MAX_PAGE = 20;
const SCOPES: LeaderboardScope[] = ["global", "country", "state", "city"];
const SLUG = /^[a-z0-9-]{1,60}$/;

const cache = new Map<string, { at: number; body: string }>();

/** One row of Atlas Earth's leaderboard reply. */
interface Row {
  rank?: number;
  playerId?: string;
  parcelCount?: number;
}

/** What the public player profile adds to a row. */
interface Profile {
  username?: string;
  profileImageUrl?: string;
  /** The player's total parcels everywhere (the board row is only for the chosen place). */
  parcelCount?: number | null;
  highestTitle?: { name?: string; titleName?: string } | null;
}

/** The upstream path for a scope, validated so a visitor can only ask for leaderboard URLs. */
function upstreamPath(scope: LeaderboardScope, slugs: string[], page: number): string | null {
  const need = { global: 0, country: 1, state: 2, city: 3 }[scope];
  if (slugs.length !== need || !slugs.every((s) => SLUG.test(s))) return null;
  return `/places/${scope}leaderboard/${[...slugs, page].join("/")}`;
}

/** The public profile of each player on a page, keyed by player id. A failed lookup leaves the name unknown. */
async function profiles(env: Env, ids: string[], auth: AtlasAuth): Promise<Map<string, Profile>> {
  const found = new Map<string, Profile>();
  await Promise.all(
    ids.map(async (id) => {
      try {
        const response = await atlasGet(env, `/players/profile/${encodeURIComponent(id)}`, auth);
        if (response.ok) found.set(id, (await response.json()) as Profile);
      } catch {
        // A profile that cannot be read only means a row without a name; the board still shows.
      }
    }),
  );
  return found;
}

function toEntries(rows: Row[], people: Map<string, Profile>, page: number): LeaderboardEntry[] {
  return rows.map((row, i): LeaderboardEntry => {
    const profile = row.playerId ? people.get(row.playerId) : undefined;
    const title = profile?.highestTitle;
    return {
      rank: typeof row.rank === "number" ? row.rank : (page - 1) * PAGE_SIZE + i + 1,
      playerId: row.playerId ?? "",
      name: profile?.username || "Unknown player",
      title: title?.titleName || null,
      region: title?.name || null,
      parcels: Number(row.parcelCount ?? 0),
      totalParcels: typeof profile?.parcelCount === "number" ? profile.parcelCount : null,
      avatarUrl: profile?.profileImageUrl || null,
    };
  });
}

export async function handleLeaderboard(request: Request, env: Env): Promise<Response> {
  if (request.method !== "GET") return json(env, { error: "method" }, 405);

  const url = new URL(request.url);
  const [, scopeRaw, ...slugs] = url.pathname.split("/").filter(Boolean); // ["leaderboard", scope, ...places]
  const scope = SCOPES.find((s) => s === scopeRaw);
  const page = Math.min(Math.max(Number.parseInt(url.searchParams.get("page") ?? "1", 10) || 1, 1), MAX_PAGE);
  const path = scope ? upstreamPath(scope, slugs, page) : null;
  if (!scope || !path) return json(env, { error: "not found" }, 404);

  // A visitor who signed in reads the board with their own account: nothing shared, nothing cached.
  const visitor = await visitorCookie(request, env);
  const perPlayer = Boolean(visitor) || env.LEADERBOARD_REQUIRES_LOGIN === "true";
  const session = !visitor && env.LEADERBOARD_REQUIRES_LOGIN === "true" ? await sessionToken(request, env) : null;
  if (perPlayer && !visitor && !session) return json(env, { error: "not connected" }, 401, { "cache-control": "private, no-store", vary: "cookie" });
  const auth: AtlasAuth = visitor ? { cookie: visitor } : session ? { token: session.token } : serverAuth(env);
  if (!auth) return json(env, { error: "no Atlas Earth credentials" }, 503, { "cache-control": "no-store" });

  const key = `${scope}/${slugs.join("/")}/${page}`;
  if (!perPlayer) {
    const hit = cache.get(key);
    if (hit && Date.now() - hit.at < CACHE_SECONDS * 1000) return json(env, hit.body, 200, { "cache-control": `public, max-age=${CACHE_SECONDS}` });
  }

  const upstream = await atlasGet(env, path, auth);
  // Keep the visitor's own session alive: Atlas Earth slides its cookie with Set-Cookie.
  const renewed = visitor ? await renewVisitorCookie(env, visitor, [upstream]) : null;
  // A page past the end of the board is 204 with no body.
  const rows = upstream.status === 204 ? [] : upstream.ok ? ((await upstream.json()) as Row[] | null) : null;
  if (!Array.isArray(rows)) {
    const rejected = upstream.status === 401 || upstream.status === 403;
    // A copied cookie or key that Atlas Earth no longer accepts: keep showing the last board we had, marked stale.
    const old = !perPlayer ? cache.get(key) : undefined;
    if (old && (rejected || upstream.status >= 500)) return json(env, { ...(JSON.parse(old.body) as LeaderboardPage), stale: true, staleReason: rejected ? "expired" : "upstream" }, 200, { "cache-control": "no-store" });
    if (rejected && !perPlayer) return json(env, { error: "expired", status: upstream.status }, 401, { "cache-control": "no-store" });
    return json(env, { error: "upstream", status: upstream.status }, upstream.status === 401 ? 401 : 502, { "cache-control": "no-store" });
  }

  const people = await profiles(
    env,
    rows.map((r) => r.playerId).filter((id): id is string => Boolean(id)),
    auth,
  );
  const body: LeaderboardPage = {
    scope,
    place: { country: slugs[0], state: slugs[1], city: slugs[2] },
    page,
    pageSize: PAGE_SIZE,
    entries: toEntries(rows, people, page),
    hasMore: rows.length === PAGE_SIZE && page < MAX_PAGE,
    updatedAt: new Date().toISOString(),
    source: "live",
  };
  const text = JSON.stringify(body);
  if (!perPlayer) cache.set(key, { at: Date.now(), body: text });
  const response = json(env, text, 200, { "cache-control": perPlayer ? "private, no-store" : `public, max-age=${CACHE_SECONDS}`, ...(perPlayer ? { vary: "cookie" } : {}) });
  if (session?.cookie) response.headers.append("set-cookie", session.cookie);
  if (renewed) response.headers.append("set-cookie", renewed);
  return response;
}
