/**
 * Keeps Atlas Earth's BFF session alive so the map stays live 24/7.
 *
 *   GET/POST /auth/keepalive
 *
 * Calls a light signed-in Atlas Earth read (see keepAliveServer), which slides the session cookie and
 * refreshes its tokens. The renewed cookie is stored by atlasGet (KV on Cloudflare, `.env.proxy.local`
 * locally). Our own page may call this, and a scheduled Worker may call it with `x-keepalive-key`.
 */
import { credentialHealth, keepAliveServer } from "./atlas";
import { json, type Env } from "./http";

export async function handleKeepAlive(request: Request, env: Env): Promise<Response> {
  if (request.method !== "GET" && request.method !== "POST") return json(env, { error: "method" }, 405);
  const key = env.KEEPALIVE_KEY;
  const byOrigin = request.headers.get("origin") === env.ALLOWED_ORIGIN;
  const byKey = Boolean(key) && request.headers.get("x-keepalive-key") === key;
  // A server-side scheduler sends no Origin, so it uses the shared key; without one only our own page may ask.
  if (!byOrigin && !byKey) return json(env, { error: "forbidden" }, 403, { "cache-control": "private, no-store" });

  const result = await keepAliveServer(env);
  const status = result.ok ? 200 : result.status === 503 ? 503 : result.status === 401 || result.status === 403 ? 401 : 502;
  return json(env, { ...result, state: credentialHealth.state }, status, { "cache-control": "private, no-store" });
}
