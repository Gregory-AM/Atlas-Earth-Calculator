/**
 * One place for calls to the Atlas Earth API: the base URL, the header its own web client sends, and
 * which credential to use. Every route that reads the game goes through here.
 */
import type { Env } from "./http";

/** A signed-in player's token, or a copied browser session, or nothing. */
export type AtlasAuth = { token: string } | { cookie: string } | null;

/**
 * Atlas Earth's web client sends `X-CSRF: 1` with every API call; a call without it is refused,
 * even with a valid token.
 */
function headers(auth: AtlasAuth, accept: string): Record<string, string> {
  const out: Record<string, string> = { "x-csrf": "1", accept };
  if (auth && "token" in auth) out.authorization = `Bearer ${auth.token}`;
  if (auth && "cookie" in auth) out.cookie = auth.cookie;
  return out;
}

/** The credential for calls that are not made on behalf of one player: the token, else the saved cookie. */
export function serverAuth(env: Env): AtlasAuth {
  if (env.ATLAS_API_TOKEN) return { token: env.ATLAS_API_TOKEN };
  if (env.ATLAS_COOKIE) return { cookie: env.ATLAS_COOKIE };
  if (pasted.cookie) return { cookie: pasted.cookie };
  return null;
}

/** A cookie handed over by the page (see cookie.ts). Memory only; a local proxy also keeps it via `persistCookie`. */
export const pasted: { cookie?: string } = {};

export function atlasUrl(env: Env, path: string): string {
  return env.ATLAS_API_BASE.replace(/\/+$/, "") + path;
}

/** How the server credential last fared, so the page can say "expired" instead of a vague error. Per process, not shared between hosts. */
export const credentialHealth: { state: "unknown" | "ok" | "expired"; status?: number; at?: number } = { state: "unknown" };

export async function atlasGet(env: Env, path: string, auth: AtlasAuth, accept = "application/json"): Promise<Response> {
  // Without a valid session Atlas Earth redirects to its sign-in page. Following that would end on a 200 HTML page that
  // looks like success, so a redirect is treated as "not signed in" (401).
  let response = await fetch(atlasUrl(env, path), { headers: headers(auth, accept), redirect: "manual" });
  if (response.status >= 300 && response.status < 400) response = new Response(null, { status: 401 });
  // Only a copied cookie or key can "expire" on us; a player's own token is refreshed in auth.ts.
  if (auth && !("token" in auth && !env.ATLAS_API_TOKEN)) {
    if (response.status === 401 || response.status === 403) Object.assign(credentialHealth, { state: "expired", status: response.status, at: Date.now() });
    else if (response.ok || response.status === 204) Object.assign(credentialHealth, { state: "ok", status: response.status, at: Date.now() });
  }
  return response;
}

/** Which kind of server credential is configured. */
export function credentialKind(env: Env): "token" | "cookie" | "none" {
  return env.ATLAS_API_TOKEN ? "token" : env.ATLAS_COOKIE || pasted.cookie ? "cookie" : "none";
}
