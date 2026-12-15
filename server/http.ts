/** Settings and response helpers shared by the proxy's routes. Every secret comes from the host's environment. */
export interface Env {
  /** The one site allowed to call this from a browser, e.g. "https://yoursite.com" (no trailing slash). */
  ALLOWED_ORIGIN: string;
  /** This proxy's own public URL, e.g. "https://api.yoursite.com". Atlas Earth sends players back to `${PUBLIC_BASE}/auth/callback`. */
  PUBLIC_BASE: string;
  /** Base URL of the Atlas Earth API, e.g. "https://app.atlasearth.com/api". */
  ATLAS_API_BASE: string;
  /** Path of the "who am I" call on that API, e.g. "/players/me". */
  ATLAS_ME_PATH: string;
  /** Atlas Earth's OAuth settings. They issue these when they approve the integration. */
  OAUTH_CLIENT_ID: string;
  OAUTH_CLIENT_SECRET: string;
  OAUTH_AUTHORIZE_URL: string;
  OAUTH_TOKEN_URL: string;
  OAUTH_SCOPE: string;
  /** A long random string (32+ characters) used to seal cookies. Rotating it signs everyone out. */
  SESSION_SECRET: string;
  /** Optional: a server-to-server key (a signed-in session token). Used when "LEADERBOARD_REQUIRES_LOGIN" is not "true". */
  ATLAS_API_TOKEN?: string;
  /** Optional: a copied browser Cookie header from app.atlasearth.com, used instead of ATLAS_API_TOKEN. It expires. */
  ATLAS_COOKIE?: string;
  /** "true": let the page hand the proxy a pasted Atlas Earth cookie (POST /auth/cookie). Only for a proxy on your own machine: the cookie is one shared login. */
  ALLOW_COOKIE_PASTE?: string;
  /** "true": a hosted site may take a visitor's own Atlas Earth session (POST /auth/cookie) and keep it on that visitor's browser only (see visitor.ts). */
  VISITOR_SIGN_IN?: string;
  /** Called with a verified pasted cookie (or "" when cleared), so a local proxy can keep it across restarts. */
  persistCookie?: (cookie: string) => void | Promise<void>;
  /** "true": the leaderboard is only fetched with a signed-in player's own token, never shared or cached across visitors. */
  LEADERBOARD_REQUIRES_LOGIN?: string;
  /** Optional KV-like store for the rotating server cookie (a Cloudflare KV binding named ATLAS_KV). */
  ATLAS_KV?: {
    get(key: string): Promise<string | null>;
    put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
  };
  /** Optional shared key for a scheduled job calling /auth/keepalive (header x-keepalive-key). */
  KEEPALIVE_KEY?: string;
}

/** Headers for a reply to our own site: exact origin (never "*"), and cookies allowed. */
export function corsHeaders(env: Env): Record<string, string> {
  return { "access-control-allow-origin": env.ALLOWED_ORIGIN, "access-control-allow-credentials": "true", vary: "origin" };
}

export function json(env: Env, body: unknown, status = 200, extra: Record<string, string> = {}): Response {
  const text = typeof body === "string" ? body : JSON.stringify(body);
  return new Response(text, { status, headers: { "content-type": "application/json", ...corsHeaders(env), ...extra } });
}

/** A reply that is not JSON, such as a map tile. A 204 reply carries no body. */
export function binary(env: Env, body: ArrayBuffer | null, contentType: string, status = 200, extra: Record<string, string> = {}): Response {
  return new Response(body, { status, headers: { "content-type": contentType, ...corsHeaders(env), ...extra } });
}

export function redirect(location: string, cookies: string[] = []): Response {
  const headers = new Headers({ location, "cache-control": "no-store" });
  for (const c of cookies) headers.append("set-cookie", c);
  return new Response(null, { status: 302, headers });
}

/** Only a path on our own site; anything else (a full URL, "//evil.com", a backslash trick) becomes the default. */
export function safeReturnPath(value: string | null, fallback = "/map/"): string {
  return value && /^\/[A-Za-z0-9\-._~/%?=&#]*$/.test(value) && !value.startsWith("//") ? value : fallback;
}
