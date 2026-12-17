/**
 * One place for calls to the Atlas Earth API: the base URL, the header its own web client sends, and
 * which credential to use. Every route that reads the game goes through here.
 *
 * Atlas Earth's web app signs in through its own server (an ASP.NET BFF). Its session cookie,
 * `__AE-Web`, lasts about an hour and slides forward while it is used; the app's calls also carry
 * `Set-Cookie` when the session is renewed. A fixed copied Cookie header therefore stops working after
 * a short time. This module keeps the whole cookie jar, merges every `Set-Cookie` Atlas Earth sends
 * back, and can store the latest value (KV on Cloudflare, `.env.proxy.local` locally).
 */
import type { Env } from "./http";

/** A signed-in player's token, or a copied browser session, or nothing. */
export type AtlasAuth = { token: string } | { cookie: string } | null;

/** A cookie handed over by the page (see cookie.ts). Kept for the sign-in helper; the live value is in runtime(). */
export const pasted: { cookie?: string } = {};

interface Runtime {
  cookie?: string;
  kvReadAt?: number;
}
const runtimes = new Map<string, Runtime>();

/** One runtime per configured Atlas Earth credential, so separate setups do not share a session. */
function runtime(env: Env): Runtime {
  const key = `${env.ATLAS_API_BASE}|${env.ATLAS_API_TOKEN ? "token" : "cookie"}`;
  let state = runtimes.get(key);
  if (!state) runtimes.set(key, (state = {}));
  return state;
}

const KV_KEY = "atlas-cookie";
const KV_READ_MS = 5 * 60_000;

/** A short, non-secret fingerprint of the configured cookie seed, so a fresh deploy beats an old KV value. */
function fingerprint(value: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16);
}

/** Merge Set-Cookie values into a Cookie header: update or add each cookie, and drop deleted ones. */
export function mergeCookieHeader(base: string, setCookies: string[]): string {
  const jar = new Map<string, string>();
  for (const part of base.split(";")) {
    const item = part.trim();
    if (!item) continue;
    const eq = item.indexOf("=");
    if (eq > 0) jar.set(item.slice(0, eq), item.slice(eq + 1));
  }
  for (const raw of setCookies) {
    const [pair, ...attributes] = raw.split(";").map((part) => part.trim());
    const eq = pair.indexOf("=");
    if (eq <= 0) continue;
    const name = pair.slice(0, eq);
    const value = pair.slice(eq + 1);
    const expired = attributes.some((attr) => /^max-age\s*=\s*(0|-\d+)$/i.test(attr));
    if (expired || !value) jar.delete(name);
    else jar.set(name, value);
  }
  return [...jar].map(([name, value]) => `${name}=${value}`).join("; ");
}

/** Set-Cookie values of a response (Workers and recent Node expose getSetCookie). */
export function responseSetCookies(response: Response): string[] {
  const headers = response.headers as Headers & { getSetCookie?: () => string[] };
  if (typeof headers.getSetCookie === "function") return headers.getSetCookie();
  const raw = response.headers.get("set-cookie");
  return raw ? raw.split(/,(?=\s*[A-Za-z0-9_.-]+=)/) : [];
}

/** The cookie that belongs to the site itself (not a visitor's or a test cookie). */
function sharedCookie(env: Env): string | undefined {
  return runtime(env).cookie ?? env.ATLAS_COOKIE ?? pasted.cookie;
}

/** Load the latest rotated cookie from Cloudflare KV when one is bound. Cheap after the first read. */
export async function loadServerCookie(env: Env): Promise<void> {
  const kv = env.ATLAS_KV;
  if (!kv) return;
  const state = runtime(env);
  if (state.kvReadAt && Date.now() - state.kvReadAt < KV_READ_MS) return;
  state.kvReadAt = Date.now();
  try {
    const raw = await kv.get(KV_KEY);
    if (!raw) return;
    const record = JSON.parse(raw) as { seed?: string; cookie?: string };
    // A new configured cookie (a fresh deploy) wins over an old stored value.
    if (record?.cookie && record.seed === fingerprint(env.ATLAS_COOKIE ?? "")) state.cookie = record.cookie;
  } catch {
    // A KV that cannot be read only means the configured cookie is used.
  }
}

async function rememberServerCookie(env: Env, cookie: string): Promise<void> {
  const state = runtime(env);
  state.cookie = cookie;
  if (pasted.cookie !== undefined) pasted.cookie = cookie;
  try {
    await env.persistCookie?.(cookie);
  } catch {
    // Saving is best effort; the cookie is still kept for this process.
  }
  if (env.ATLAS_KV) {
    try {
      await env.ATLAS_KV.put(KV_KEY, JSON.stringify({ seed: fingerprint(env.ATLAS_COOKIE ?? ""), cookie }), { expirationTtl: 60 * 60 * 24 * 30 });
    } catch {
      // The next refresh writes it again.
    }
  }
}

/** Store a freshly verified cookie (sign-in or cookie check). */
export async function acceptServerCookie(env: Env, cookie: string): Promise<void> {
  pasted.cookie = cookie;
  await rememberServerCookie(env, cookie);
}

/** Forget the shared cookie (sign-out on a local helper). */
export function forgetServerCookie(env: Env): void {
  delete runtime(env).cookie;
  delete pasted.cookie;
}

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
  const cookie = sharedCookie(env);
  if (cookie) return { cookie };
  return null;
}

export function atlasUrl(env: Env, path: string): string {
  return env.ATLAS_API_BASE.replace(/\/+$/, "") + path;
}

/** How the server credential last fared, so the page can say "expired" instead of a vague error. Per process, not shared between hosts. */
export const credentialHealth: { state: "unknown" | "ok" | "expired"; status?: number; at?: number } = { state: "unknown" };

export async function atlasGet(env: Env, path: string, auth: AtlasAuth, accept = "application/json"): Promise<Response> {
  const shared = sharedCookie(env);
  const mine = Boolean(shared && auth && "cookie" in auth && auth.cookie === shared);
  // A configured server bearer key is also the site's own credential, so its health belongs in /auth/status too.
  const serverToken = Boolean(env.ATLAS_API_TOKEN && auth && "token" in auth && auth.token === env.ATLAS_API_TOKEN);
  // Without a valid session Atlas Earth redirects to its sign-in page. Following that would end on a 200 HTML page that
  // looks like success, so a redirect is treated as "not signed in" (401).
  const requestHeaders = headers(auth, accept);
  // The game's tile reads send this content type too; match it so Atlas Earth answers the same way.
  if (accept === "application/vnd.mapbox-vector-tile") requestHeaders["content-type"] = accept;
  let response = await fetch(atlasUrl(env, path), { headers: requestHeaders, redirect: "manual" });
  if (response.status >= 300 && response.status < 400) response = new Response(null, { status: 401 });
  // Atlas Earth's BFF renews its session cookie with Set-Cookie. Keep that renewed cookie for the next call.
  if (mine && auth && "cookie" in auth && (response.ok || response.status === 204)) {
    const updates = responseSetCookies(response);
    if (updates.length) {
      const base = runtime(env).cookie ?? auth.cookie;
      const merged = mergeCookieHeader(base, updates);
      if (merged && merged !== base) await rememberServerCookie(env, merged);
    }
  }
  // Only the site's own credential can "expire" on us; a player's own token is refreshed in auth.ts, and a visitor's cookie is theirs.
  if (mine || serverToken) {
    if (response.status === 401 || response.status === 403) Object.assign(credentialHealth, { state: "expired", status: response.status, at: Date.now() });
    else if (response.ok || response.status === 204) Object.assign(credentialHealth, { state: "ok", status: response.status, at: Date.now() });
  }
  return response;
}

/** Which kind of server credential is configured. */
export function credentialKind(env: Env): "token" | "cookie" | "none" {
  return env.ATLAS_API_TOKEN ? "token" : sharedCookie(env) ? "cookie" : "none";
}

export interface KeepAliveResult {
  ok: boolean;
  status: number;
  kind: "token" | "cookie" | "none";
  /** The renewed session cookie was stored for the next call. */
  updated: boolean;
  at: number;
}

/**
 * A light signed-in read that keeps Atlas Earth's BFF session alive: the call slides the session cookie
 * (and lets the BFF use its refresh token), and any Set-Cookie it returns is kept by atlasGet.
 */
export async function keepAliveServer(env: Env): Promise<KeepAliveResult> {
  const kind = credentialKind(env);
  if (kind === "none") return { ok: false, status: 503, kind, updated: false, at: Date.now() };
  if (kind === "token") return { ok: true, status: 200, kind, updated: false, at: Date.now() };
  await loadServerCookie(env);
  const auth = serverAuth(env);
  if (!auth || !("cookie" in auth)) return { ok: false, status: 503, kind, updated: false, at: Date.now() };
  try {
    const response = await atlasGet(env, "/places/globalleaderboard/1", auth);
    const type = response.headers.get("content-type") ?? "";
    await response.arrayBuffer().catch(() => undefined);
    const ok = response.ok && type.includes("json");
    const after = sharedCookie(env);
    return { ok, status: ok ? 200 : response.status || 502, kind, updated: Boolean(after && after !== auth.cookie), at: Date.now() };
  } catch {
    return { ok: false, status: 0, kind, updated: false, at: Date.now() };
  }
}
