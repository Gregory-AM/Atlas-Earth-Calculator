/**
 * The proxy as a Cloudflare Worker. A Worker route sends only the site's /api/* requests here,
 * while Cloudflare Pages keeps serving the static pages on the same address. Same site means
 * the visitor's sign-in cookie always comes along and no CORS is needed.
 *
 * Deploy with `npm run worker:deploy` (config: worker/wrangler.toml). See docs/DEPLOY_PROXY.md.
 */
import { handle, type Env } from "../server";

export default {
  fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    // The route is /api/*; the shared router expects paths without the /api prefix.
    url.pathname = url.pathname.replace(/^\/api(?=\/|$)/, "") || "/";
    // Never let a hosted proxy take a pasted cookie: that would be one shared login for every visitor.
    return handle(new Request(url, request), { ...env, ALLOW_COOKIE_PASTE: "false" });
  },
};
