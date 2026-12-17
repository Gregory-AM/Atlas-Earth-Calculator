/**
 * A visitor's own Atlas Earth session, kept in a sealed cookie on their browser (see cookie.ts).
 *
 * Atlas Earth has no sign-in for other sites, so a player signs in on Atlas Earth's own page and hands the proxy
 * their session. On a hosted site that session must belong to that one visitor: it is sealed into `ae_atlas`, which
 * the page's scripts cannot read and no other visitor receives. The map and the leaderboard then read the game with
 * it, so each visitor sees live parcels anywhere, with their own account.
 */
import { mergeCookieHeader, responseSetCookies } from "./atlas";
import type { Env } from "./http";
import { clearCookie, open, readCookie, seal, setCookie } from "./session";

const NAME = "ae_atlas";
const SECONDS = 60 * 60 * 24 * 30;
/** Browsers drop a cookie over about 4 KB, and sealing adds about a third. A larger session cannot be kept this way. */
const MAX_LENGTH = 3_800;

/** The visitor's Atlas Earth Cookie header, or null when this browser has not signed in. */
export async function visitorCookie(request: Request, env: Env): Promise<string | null> {
  const kept = await open<{ cookie: string }>(env.SESSION_SECRET, readCookie(request, NAME));
  return kept?.cookie || null;
}

/** The Set-Cookie that keeps a visitor's session on their browser. Null when the session is too large for a cookie. */
export async function visitorSetCookie(env: Env, cookie: string): Promise<string | null> {
  const value = await seal(env.SESSION_SECRET, { cookie }, SECONDS);
  return value.length > MAX_LENGTH ? null : setCookie(NAME, value, SECONDS);
}

/**
 * Atlas Earth slides its session cookie with Set-Cookie on each call. Merge any renewals into the visitor's
 * cookie and seal a fresh one, so the visitor's own session stays alive. Null when nothing changed or it no longer fits.
 */
export async function renewVisitorCookie(env: Env, current: string, responses: Response[]): Promise<string | null> {
  let merged = current;
  for (const response of responses) {
    const updates = responseSetCookies(response);
    if (updates.length) merged = mergeCookieHeader(merged, updates);
  }
  if (!merged || merged === current) return null;
  return visitorSetCookie(env, merged);
}

export const visitorClearCookie = (): string => clearCookie(NAME);
