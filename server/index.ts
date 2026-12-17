/**
 * The proxy's single entry point: `handle(request, env)`. The Cloudflare Worker wrapper is worker/index.ts.
 */
import { credentialHealth, credentialKind, loadServerCookie } from "./atlas";
import { handleCookie } from "./cookie";
import { handleCallback, handleLogin, handleLogout, handleMe, oauthConfigured } from "./auth";
import { corsHeaders, json, type Env } from "./http";
import { handleKeepAlive } from "./keepalive";
import { handleLeaderboard } from "./leaderboard-proxy";
import { handleMapBoundaryTile, handleMapMe, handleMapPlayer, handleMapTile } from "./map-proxy";
import { visitorCookie } from "./visitor";

export async function handle(request: Request, env: Env): Promise<Response> {
  const { pathname } = new URL(request.url);

  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: { ...corsHeaders(env), "access-control-allow-methods": "GET, POST", "access-control-allow-headers": "content-type" } });
  }
  await loadServerCookie(env);
  if (pathname === "/auth/status") {
    const kind = credentialKind(env);
    const state = kind === "none" ? "missing" : credentialHealth.state;
    const visitor = Boolean(await visitorCookie(request, env));
    return json(env, { mode: env.LEADERBOARD_REQUIRES_LOGIN === "true" ? "login" : "server", kind, state, visitor, oauth: oauthConfigured(env), checkedAt: credentialHealth.at ? new Date(credentialHealth.at).toISOString() : null }, 200, { "cache-control": "private, no-store", vary: "cookie" });
  }
  if (pathname === "/auth/cookie" || pathname === "/auth/cookie/clear") return handleCookie(request, env);
  if (pathname === "/auth/login") return handleLogin(request, env);
  if (pathname === "/auth/callback") return handleCallback(request, env);
  if (pathname === "/auth/me") return handleMe(request, env);
  if (pathname === "/auth/logout") return handleLogout(request, env);
  if (pathname === "/auth/keepalive") return handleKeepAlive(request, env);
  if (pathname.startsWith("/leaderboard/")) return handleLeaderboard(request, env);
  if (pathname.startsWith("/map/tiles/")) return handleMapTile(request, env);
  if (pathname.startsWith("/map/boundaries/")) return handleMapBoundaryTile(request, env);
  if (pathname === "/map/me") return handleMapMe(request, env);
  if (pathname.startsWith("/map/players/")) return handleMapPlayer(request, env);
  return json(env, { error: "not found" }, 404);
}

export type { Env } from "./http";
