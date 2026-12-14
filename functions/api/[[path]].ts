/**
 * The proxy as a Cloudflare Pages Function, served from the same site under /api (so /api/leaderboard/global, /api/auth/login,
 * /api/map/tiles/…). Same site means no CORS and the sign-in cookie always comes along. It runs the same `handle()` as the local
 * helper, minus what needs your own computer (the sign-in browser window and pasted cookies). See docs/DEPLOY_PROXY.md.
 */
import { handle } from "../../server";
import type { Env } from "../../server";

export const onRequest = ({ request, env }: { request: Request; env: Env }): Promise<Response> => {
  const url = new URL(request.url);
  url.pathname = url.pathname.replace(/^\/api(?=\/|$)/, "") || "/";
  // Never let a hosted proxy take a pasted cookie: that would be one shared login for every visitor.
  return handle(new Request(url, request), { ...env, ALLOW_COOKIE_PASTE: "false" });
};
