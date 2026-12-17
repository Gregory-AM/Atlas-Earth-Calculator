/**
 * "Connect your Atlas Earth account", as a standard OAuth 2.0 authorization-code flow with PKCE.
 *
 *   /auth/login     sends the player to Atlas Earth's own sign-in page (their password never reaches us)
 *   /auth/callback  Atlas Earth sends them back with a one-time code; we swap it for tokens, server to server
 *   /auth/me        who is connected, with their stats (read live from Atlas Earth)
 *   /auth/logout    forget the connection
 *
 * The tokens live only in a sealed, HttpOnly cookie: the page's scripts cannot read them.
 * This needs OAuth to be enabled for your site by Atlas Earth; the endpoints below come from them.
 */
import type { PlayerStats } from "../src/leaderboard/types";
import { json, redirect, safeReturnPath, type Env } from "./http";
import { clearCookie, open, pkceChallenge, randomToken, readCookie, seal, setCookie } from "./session";

const SESSION_COOKIE = "ae_session";
const FLOW_COOKIE = "ae_oauth";
const SESSION_SECONDS = 60 * 60 * 24 * 30;
const FLOW_SECONDS = 600;

/** True when Atlas Earth has given this site its OAuth settings, so the "Sign in with Atlas Earth" button can work. */
export function oauthConfigured(env: Env): boolean {
  return Boolean(env.OAUTH_AUTHORIZE_URL && env.OAUTH_TOKEN_URL && env.OAUTH_CLIENT_ID && env.OAUTH_CLIENT_SECRET);
}

interface Flow {
  state: string;
  verifier: string;
  returnTo: string;
}
interface Session {
  access: string;
  refresh: string | null;
  /** When the access token stops working (ms since epoch). */
  expiresAt: number;
}
interface TokenReply {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
}

async function requestTokens(env: Env, params: Record<string, string>): Promise<Session | null> {
  const response = await fetch(env.OAUTH_TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" },
    body: new URLSearchParams({ client_id: env.OAUTH_CLIENT_ID, client_secret: env.OAUTH_CLIENT_SECRET, ...params }),
  });
  if (!response.ok) return null;
  const reply = (await response.json()) as TokenReply;
  if (!reply.access_token) return null;
  return { access: reply.access_token, refresh: reply.refresh_token ?? null, expiresAt: Date.now() + (reply.expires_in ?? 3600) * 1000 };
}

export async function handleLogin(request: Request, env: Env): Promise<Response> {
  if (!oauthConfigured(env)) return json(env, { error: "Atlas Earth sign-in is not enabled yet." }, 503, { "cache-control": "no-store" });
  const url = new URL(request.url);
  const flow: Flow = { state: randomToken(), verifier: randomToken(48), returnTo: safeReturnPath(url.searchParams.get("return")) };
  const authorize = new URL(env.OAUTH_AUTHORIZE_URL);
  authorize.search = new URLSearchParams({
    response_type: "code",
    client_id: env.OAUTH_CLIENT_ID,
    redirect_uri: `${env.PUBLIC_BASE}/auth/callback`,
    scope: env.OAUTH_SCOPE,
    state: flow.state,
    code_challenge: await pkceChallenge(flow.verifier),
    code_challenge_method: "S256",
  }).toString();
  return redirect(authorize.toString(), [setCookie(FLOW_COOKIE, await seal(env.SESSION_SECRET, flow, FLOW_SECONDS), FLOW_SECONDS)]);
}

export async function handleCallback(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const flow = await open<Flow>(env.SESSION_SECRET, readCookie(request, FLOW_COOKIE));
  const code = url.searchParams.get("code");
  // The state we sent must come back unchanged; this is what stops a forged sign-in being pushed onto someone.
  if (!flow || !code || url.searchParams.get("state") !== flow.state) return json(env, { error: "invalid sign-in" }, 400, { "set-cookie": clearCookie(FLOW_COOKIE) });

  const session = await requestTokens(env, { grant_type: "authorization_code", code, redirect_uri: `${env.PUBLIC_BASE}/auth/callback`, code_verifier: flow.verifier });
  if (!session) return redirect(`${env.ALLOWED_ORIGIN}${flow.returnTo}?connect=failed`, [clearCookie(FLOW_COOKIE)]);
  return redirect(`${env.ALLOWED_ORIGIN}${flow.returnTo}`, [clearCookie(FLOW_COOKIE), setCookie(SESSION_COOKIE, await seal(env.SESSION_SECRET, session, SESSION_SECONDS), SESSION_SECONDS)]);
}

/** The signed-in player's access token, renewed when close to expiry. `cookie` is set when it was renewed. */
export async function sessionToken(request: Request, env: Env): Promise<{ token: string; cookie?: string } | null> {
  const session = await open<Session>(env.SESSION_SECRET, readCookie(request, SESSION_COOKIE));
  if (!session) return null;
  if (Date.now() < session.expiresAt - 60_000) return { token: session.access };
  if (!session.refresh) return null;
  const renewed = await requestTokens(env, { grant_type: "refresh_token", refresh_token: session.refresh });
  if (!renewed) return null;
  renewed.refresh ??= session.refresh;
  return { token: renewed.access, cookie: setCookie(SESSION_COOKIE, await seal(env.SESSION_SECRET, renewed, SESSION_SECONDS), SESSION_SECONDS) };
}

/** TODO: map Atlas Earth's "me" reply to ours once a real response is available. Reads defensively until then. */
function toPlayerStats(raw: unknown): PlayerStats {
  const r = (raw ?? {}) as Record<string, unknown>;
  return {
    playerId: String(r.playerId ?? r.id ?? ""),
    name: String(r.displayName ?? r.name ?? "Player"),
    avatarUrl: typeof r.avatarUrl === "string" ? r.avatarUrl : null,
    parcels: Number(r.parcels ?? r.parcelsOwned ?? 0),
    globalRank: typeof r.globalRank === "number" ? r.globalRank : null,
  };
}

export async function handleMe(request: Request, env: Env): Promise<Response> {
  const auth = await sessionToken(request, env);
  if (!auth) return json(env, { error: "not connected" }, 401, { "cache-control": "no-store" });
  const upstream = await fetch(env.ATLAS_API_BASE + env.ATLAS_ME_PATH, { headers: { authorization: `Bearer ${auth.token}`, accept: "application/json" } });
  const extra: Record<string, string> = { "cache-control": "private, no-store" };
  if (!upstream.ok) return json(env, { error: "upstream" }, upstream.status === 401 ? 401 : 502, extra);
  const headers = new Headers({ "content-type": "application/json", ...extra });
  headers.set("access-control-allow-origin", env.ALLOWED_ORIGIN);
  headers.set("access-control-allow-credentials", "true");
  headers.set("vary", "origin");
  if (auth.cookie) headers.append("set-cookie", auth.cookie);
  return new Response(JSON.stringify(toPlayerStats(await upstream.json())), { status: 200, headers });
}

export function handleLogout(request: Request, env: Env): Response {
  // POST from our own site only, so another site cannot sign a player out by embedding a link.
  if (request.method !== "POST" || request.headers.get("origin") !== env.ALLOWED_ORIGIN) return json(env, { error: "forbidden" }, 403);
  return json(env, { ok: true }, 200, { "set-cookie": clearCookie(SESSION_COOKIE), "cache-control": "no-store" });
}
