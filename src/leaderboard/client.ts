/**
 * Loads one page of a leaderboard. With no feed configured it returns the dated snapshot; set
 * `VITE_LEADERBOARD_API` (the base URL of the proxy, e.g. "https://leaderboard.example.com") to go live.
 */
import { snapshotLeaderboard } from "./snapshot";
import type { LeaderboardPage, LeaderboardPlace, LeaderboardScope } from "./types";

/** Where a player's own helper proxy runs. The sign-in popout can switch the page to it, so nothing needs rebuilding. */
export const LOCAL_PROXY = "http://localhost:8787";
const PROXY_KEY = "ae-proxy";

function storedProxy(): string | undefined {
  try {
    const value = localStorage.getItem(PROXY_KEY);
    return value && /^http:\/\/(localhost|127\.0\.0\.1):\d{2,5}$/.test(value) ? value : undefined;
  } catch {
    return undefined;
  }
}

const BUILT_IN = (import.meta.env.VITE_LEADERBOARD_API as string | undefined)?.replace(/\/+$/, "");

/**
 * A phone. The helper that signs in and reads live data runs on the player's own computer, which a phone cannot reach
 * (on a phone, "localhost" is the phone), so phones get the saved snapshots and no sign-in.
 */
export const isMobile = typeof navigator !== "undefined" && (Boolean((navigator as Navigator & { userAgentData?: { mobile?: boolean } }).userAgentData?.mobile) || /Android|iPhone|iPad|iPod|Mobi/i.test(navigator.userAgent));

const onThisComputer = (url: string | undefined) => !url || /^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(url);

// On a phone only a real hosted feed counts; one pointing at the player's own computer would never answer.
// A helper the player connected on their own computer wins over the built-in feed: that is how the owner signs in on the live site.
// A site that serves everyone from the owner's session always uses its own feed, so a helper link left in this browser cannot break it.
const SHARED = import.meta.env.VITE_SHARED_SESSION === "true" && !onThisComputer(BUILT_IN);
// A hosted per-visitor site always uses its own feed: an old local-helper pointer saved in this browser must not replace it.
const PER_VISITOR_HOSTED = Boolean(BUILT_IN) && !onThisComputer(BUILT_IN) && !SHARED;
export const API_BASE = isMobile || SHARED ? (onThisComputer(BUILT_IN) ? undefined : BUILT_IN) : PER_VISITOR_HOSTED ? BUILT_IN : storedProxy() || BUILT_IN;

/** The page itself is open on this computer (a dev server). A published site cannot reach the helper that runs here, so it has no local sign-in. */
export const onThisComputerPage = typeof location !== "undefined" && /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);

const OWNER_KEY = "ae-owner";

/**
 * Owner mode on the published site: visit /map/?owner=1 once in this browser to get Sign in / Sign out there, and ?owner=0 to hide
 * them again. Visitors never see them (they have no helper), and the buttons only ever talk to the helper on this computer.
 */
function ownerMode(): boolean {
  if (typeof location === "undefined") return false;
  try {
    const asked = new URLSearchParams(location.search).get("owner");
    if (asked === "1") localStorage.setItem(OWNER_KEY, "1");
    else if (asked === "0") localStorage.removeItem(OWNER_KEY);
    return localStorage.getItem(OWNER_KEY) === "1";
  } catch {
    return false;
  }
}

/** The feed is a hosted proxy, not the helper on the player's own computer. There each player signs in with their own Atlas Earth account. */
export const isHosted = Boolean(API_BASE) && !onThisComputer(API_BASE);

/** The hosted feed reads with the site owner's own session, so visitors do not sign in (build flag VITE_SHARED_SESSION=true). */
export const sharedSession = isHosted && import.meta.env.VITE_SHARED_SESSION === "true";

/**
 * The site owner signs in through the helper (`npm run proxy`) from a page on their own computer, or from a shared-session
 * published site in owner mode. On a hosted site where each player signs in with their own session, the helper is never
 * used: every player, the owner included, signs in on the site itself. Never on a phone.
 */
export const helperSignIn = !isMobile && (onThisComputerPage || ownerMode()) && !(isHosted && !sharedSession);

/**
 * Whether this device can sign in to Atlas Earth for live data. A hosted feed that asks each player for their own
 * login has a sign-in page, and so does any page open on this computer (the owner's sign-in, via the helper). The published shared-session site shows none.
 */
export const canSignIn = (isHosted && !sharedSession) || helperSignIn;

export const isLive = Boolean(API_BASE);

/** True when the live feed was switched on from the popout (not built in), so the popout can offer to switch it off. */
export const proxyChosenByPlayer = !isMobile && !SHARED && !PER_VISITOR_HOSTED && Boolean(storedProxy());

export function setLocalProxy(on: boolean): void {
  try {
    if (on) localStorage.setItem(PROXY_KEY, LOCAL_PROXY);
    else localStorage.removeItem(PROXY_KEY);
  } catch {
    // Storage blocked: the page just stays as it is.
  }
}

/** The proxy says this board needs a connected Atlas Earth account. */
export class NotConnectedError extends Error {
  constructor() {
    super("Connect your Atlas Earth account to see the leaderboard.");
  }
}

/** The proxy's Atlas Earth cookie or key was refused: it has expired and needs replacing. */
export class SessionExpiredError extends Error {
  constructor() {
    super("The Atlas Earth cookie has expired. Copy a fresh one, then run `npm run proxy:cookie`.");
  }
}

/** How often an open page asks for fresh numbers. The proxy caches too, so this stays cheap. */
export const REFRESH_MS = 60_000;

export function leaderboardPath(scope: LeaderboardScope, place: LeaderboardPlace, page: number): string {
  const parts: string[] = [scope];
  if (scope !== "global") parts.push(place.country ?? "");
  if (scope === "state" || scope === "city") parts.push(place.state ?? "");
  if (scope === "city") parts.push(place.city ?? "");
  return `/leaderboard/${parts.map(encodeURIComponent).join("/")}?page=${page}`;
}

export async function loadLeaderboard(scope: LeaderboardScope, place: LeaderboardPlace, page: number, signal?: AbortSignal): Promise<LeaderboardPage> {
  if (!API_BASE) {
    return snapshotLeaderboard(scope, place, page);
  }
  // No browser cache: a reload asks the proxy again. The proxy keeps its own 60-second copy of the board.
  const response = await fetch(API_BASE + leaderboardPath(scope, place, page), {
    signal,
    credentials: "include",
    cache: "no-store",
    headers: { accept: "application/json" },
  });
  // A shared session that ran out (or is not set yet): show the saved board instead of asking visitors to sign in, which they cannot.
  if (sharedSession && (response.status === 401 || response.status === 503 || response.status >= 500)) return snapshotLeaderboard(scope, place, page);
  if (response.status === 401) {
    const body = (await response.json().catch(() => null)) as { error?: string } | null;
    throw body?.error === "expired" ? new SessionExpiredError() : new NotConnectedError();
  }
  // The proxy has no Atlas Earth session at all (nobody has signed in yet): that is "not connected", not a failure.
  if (response.status === 503) throw new NotConnectedError();
  if (!response.ok) throw new Error(`The leaderboard could not be loaded (${response.status}).`);
  return { ...((await response.json()) as LeaderboardPage), source: "live" };
}

/** One player's public name and land, by id (proxy route for the calculator's follow-a-player mode). `fresh` skips the proxy cache. */
export function playerUrl(id: string, fresh = false): string {
  if (!API_BASE) return "";
  return `${API_BASE.replace(/\/$/, "")}/map/players/${encodeURIComponent(id)}${fresh ? "?fresh=1" : ""}`;
}
