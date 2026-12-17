/** Runs the whole sign-in flow against a pretend Atlas Earth. `npm run verify:auth` */
import { handle } from "../server";
import type { Env } from "../server/http";
import { seal } from "../server/session";

const env: Env = {
  ALLOWED_ORIGIN: "https://site.test",
  PUBLIC_BASE: "https://api.site.test",
  ATLAS_API_BASE: "https://atlas.test/api",
  ATLAS_ME_PATH: "/players/me",
  OAUTH_CLIENT_ID: "client-1",
  OAUTH_CLIENT_SECRET: "shh-secret",
  OAUTH_AUTHORIZE_URL: "https://atlas.test/oauth/authorize",
  OAUTH_TOKEN_URL: "https://atlas.test/oauth/token",
  OAUTH_SCOPE: "leaderboard:read",
  SESSION_SECRET: "x".repeat(40),
  LEADERBOARD_REQUIRES_LOGIN: "true",
};

let failures = 0;
const check = (name: string, ok: boolean, detail = "") => {
  if (!ok) failures++;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${ok ? "" : ` ${detail}`}`);
};

// ---- the pretend Atlas Earth
let tokenCalls: URLSearchParams[] = [];
let accessN = 0;
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input);
  const auth = new Headers(init?.headers).get("authorization");
  if (url === env.OAUTH_TOKEN_URL) {
    const body = new URLSearchParams(String(init?.body));
    tokenCalls.push(body);
    const ok = body.get("grant_type") === "refresh_token" ? body.get("refresh_token") === "refresh-1" : body.get("code") === "good-code" && Boolean(body.get("code_verifier"));
    return ok ? Response.json({ access_token: `access-${++accessN}`, refresh_token: "refresh-1", expires_in: 3600 }) : new Response("{}", { status: 400 });
  }
  if (url === `${env.ATLAS_API_BASE}/players/me`) return auth?.startsWith("Bearer access-") ? Response.json({ id: "p1", displayName: "Tester", parcels: 1234, globalRank: 42 }) : new Response("", { status: 401 });
  if (url.startsWith(`${env.ATLAS_API_BASE}/places/globalleaderboard/`)) return auth?.startsWith("Bearer access-") ? Response.json([{ id: "p9", displayName: "First", parcels: 99 }]) : new Response("", { status: 401 });
  return new Response("", { status: 404 });
}) as typeof fetch;

const call = (path: string, init: RequestInit & { cookie?: string } = {}) =>
  handle(new Request(`https://api.site.test${path}`, { ...init, headers: { ...(init.cookie ? { cookie: init.cookie } : {}), ...((init.headers as Record<string, string>) ?? {}) } }), env);
const cookieOf = (r: Response, name: string) => r.headers.getSetCookie().find((c) => c.startsWith(`${name}=`));
const pair = (c: string) => c.split(";")[0];

// 1. not connected yet
check("me without a session is 401", (await call("/auth/me")).status === 401);
check("leaderboard without a session is 401", (await call("/leaderboard/global")).status === 401);
check("/auth/status says OAuth sign-in is ready", ((await (await call("/auth/status")).json()) as { oauth: boolean }).oauth === true);
const noOauth: Env = { ...env, OAUTH_AUTHORIZE_URL: "" };
check("/auth/status says OAuth sign-in is not configured", ((await (await handle(new Request("https://api.site.test/auth/status"), noOauth)).json()) as { oauth: boolean }).oauth === false);
check("/auth/login without OAuth settings is refused cleanly", (await handle(new Request("https://api.site.test/auth/login"), noOauth)).status === 503);

// 2. login redirects to Atlas Earth with PKCE and state, and sets a sealed, HttpOnly flow cookie
const login = await call("/auth/login?return=%2Fleaderboard%2F");
const to = new URL(login.headers.get("location")!);
check("login redirects to Atlas Earth's authorize URL", to.origin + to.pathname === env.OAUTH_AUTHORIZE_URL);
check("login sends PKCE S256 + state + redirect_uri", to.searchParams.get("code_challenge_method") === "S256" && Boolean(to.searchParams.get("code_challenge")) && Boolean(to.searchParams.get("state")) && to.searchParams.get("redirect_uri") === "https://api.site.test/auth/callback");
check("login never sends the client secret", !to.toString().includes("shh-secret"));
const flow = cookieOf(login, "ae_oauth")!;
check("flow cookie is HttpOnly + Secure + SameSite", /HttpOnly/.test(flow) && /Secure/.test(flow) && /SameSite=Lax/.test(flow));
const state = to.searchParams.get("state")!;

// 3. callback rejects a wrong state / a missing flow cookie / a bad code
check("callback with the wrong state is rejected", (await call(`/auth/callback?code=good-code&state=nope`, { cookie: pair(flow) })).status === 400);
check("callback with no flow cookie is rejected", (await call(`/auth/callback?code=good-code&state=${state}`)).status === 400);
const bad = await call(`/auth/callback?code=bad-code&state=${state}`, { cookie: pair(flow) });
check("a rejected code does not create a session", !cookieOf(bad, "ae_session") && (bad.headers.get("location") ?? "").endsWith("?connect=failed"));

// 4. callback with everything right
tokenCalls = [];
const back = await call(`/auth/callback?code=good-code&state=${state}`, { cookie: pair(flow) });
check("callback returns to our site", back.headers.get("location") === "https://site.test/leaderboard/");
const session = cookieOf(back, "ae_session")!;
check("session cookie is HttpOnly + Secure", /HttpOnly/.test(session) && /Secure/.test(session));
check("tokens are not readable in the cookie", !session.includes("access-1") && !session.includes("refresh-1"));
check("token request carried the PKCE verifier and secret server-side", tokenCalls[0]?.get("code_verifier") !== null && tokenCalls[0]?.get("client_secret") === "shh-secret");

// 5. connected requests
const me = await call("/auth/me", { cookie: pair(session) });
const stats = (await me.json()) as { name: string; parcels: number; globalRank: number };
check("me returns the player's stats", me.status === 200 && stats.name === "Tester" && stats.parcels === 1234 && stats.globalRank === 42);
check("me is never cached and allows only our origin with cookies", me.headers.get("cache-control") === "private, no-store" && me.headers.get("access-control-allow-origin") === "https://site.test" && me.headers.get("access-control-allow-credentials") === "true");
const board = await call("/leaderboard/global", { cookie: pair(session) });
check("leaderboard works with a session, uncached and private", board.status === 200 && board.headers.get("cache-control") === "private, no-store");
check("leaderboard rejects a path that is not a leaderboard", (await call("/leaderboard/global/../../admin", { cookie: pair(session) })).status === 404);

// 6. tampering, expiry, refresh
const tampered = pair(session).slice(0, -3) + "AAA";
check("a changed cookie is rejected", (await call("/auth/me", { cookie: tampered })).status === 401);
const expired = await seal(env.SESSION_SECRET, { access: "access-old", refresh: "refresh-1", expiresAt: Date.now() - 1000 }, 3600);
tokenCalls = [];
const renewed = await call("/auth/me", { cookie: `ae_session=${expired}` });
check("an expired token is renewed with the refresh token", renewed.status === 200 && tokenCalls[0]?.get("grant_type") === "refresh_token" && Boolean(cookieOf(renewed, "ae_session")));
const noRefresh = await seal(env.SESSION_SECRET, { access: "access-old", refresh: null, expiresAt: Date.now() - 1000 }, 3600);
check("an expired token with no refresh signs the player out", (await call("/auth/me", { cookie: `ae_session=${noRefresh}` })).status === 401);
const otherKey = await seal("y".repeat(40), { access: "access-1", refresh: null, expiresAt: Date.now() + 99999 }, 3600);
check("a cookie sealed with another secret is rejected", (await call("/auth/me", { cookie: `ae_session=${otherKey}` })).status === 401);

// 7. redirects and logout
const evil = await call("/auth/login?return=%2F%2Fevil.com");
const evilFlow = cookieOf(evil, "ae_oauth")!;
const evilBack = await call(`/auth/callback?code=good-code&state=${new URL(evil.headers.get("location")!).searchParams.get("state")}`, { cookie: pair(evilFlow) });
check("a '//evil.com' return path falls back to our own page", evilBack.headers.get("location") === "https://site.test/map/");
const full = await call("/auth/login?return=https%3A%2F%2Fevil.com%2F");
const fullBack = await call(`/auth/callback?code=good-code&state=${new URL(full.headers.get("location")!).searchParams.get("state")}`, { cookie: pair(cookieOf(full, "ae_oauth")!) });
check("a full-URL return path falls back to our own page", fullBack.headers.get("location") === "https://site.test/map/");
check("logout by GET is refused", (await call("/auth/logout")).status === 403);
check("logout from another site is refused", (await call("/auth/logout", { method: "POST", headers: { origin: "https://evil.test" } })).status === 403);
const out = await call("/auth/logout", { method: "POST", headers: { origin: "https://site.test" } });
check("logout from our site clears the session", out.status === 200 && /Max-Age=0/.test(cookieOf(out, "ae_session") ?? ""));

if (failures) throw new Error(`${failures} sign-in check(s) FAILED`);
console.log("\nAll sign-in checks passed");
