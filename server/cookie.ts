/**
 * Hands the proxy the player's own Atlas Earth session, from the page's sign-in popout.
 *
 *   POST /auth/cookie        { "cookie": "<the Cookie header of an app.atlasearth.com /api request>" }
 *   POST /auth/cookie/clear  forget it
 *
 * A page cannot read another site's cookies, so the player signs in on Atlas Earth's own page and pastes the
 * Cookie header here. It is checked against Atlas Earth before it is kept, never echoed back or logged, and
 * only accepted when ALLOW_COOKIE_PASTE is "true" (a proxy on the player's own machine) and the request comes
 * from the allowed site.
 */
import { atlasGet, credentialHealth, pasted } from "./atlas";
import { json, type Env } from "./http";

/** A read that needs a signed-in session and returns JSON, used to test a cookie. (Atlas Earth answers 400 to "/players/me" for a web session, so that is not used.) */
const CHECK_PATH = "/places/globalleaderboard/1";
const MIN_LENGTH = 20;
const MAX_LENGTH = 16_000;

/** A pasted value, tidied: a leading "Cookie:" and surrounding quotes or spaces dropped. Null if it cannot be a Cookie header. */
export function cleanCookie(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const value = raw.trim().replace(/^cookie:\s*/i, "").replace(/^(["'])(.*)\1$/s, "$2").trim();
  // Header values cannot hold line breaks or control characters, and a cookie header is "name=value; name=value".
  if (value.length < MIN_LENGTH || value.length > MAX_LENGTH || /[\u0000-\u001f\u007f]/.test(value) || !value.includes("=")) return null;
  return value;
}

/** Checks a session cookie with Atlas Earth (a read that needs a session) and, only if it is accepted, keeps it (memory, and `persistCookie` when set). */
export async function acceptCookie(env: Env, cookie: string): Promise<"ok" | "rejected" | "upstream" | "unreachable"> {
  let check: Response;
  try {
    check = await atlasGet(env, CHECK_PATH, { cookie });
  } catch {
    return "unreachable";
  }
  if (check.status === 401 || check.status === 403) return "rejected";
  if (!check.ok) return "upstream";
  // A signed-in read is JSON. An HTML page is Atlas Earth's sign-in screen, which only looks like success.
  if (!(check.headers.get("content-type") ?? "").includes("json")) return "rejected";
  pasted.cookie = cookie;
  Object.assign(credentialHealth, { state: "ok", status: check.status, at: Date.now() });
  await env.persistCookie?.(cookie);
  return "ok";
}

export async function handleCookie(request: Request, env: Env): Promise<Response> {
  const none = { "cache-control": "no-store" };
  if (request.method !== "POST") return json(env, { error: "method" }, 405, none);
  if (env.ALLOW_COOKIE_PASTE !== "true") return json(env, { error: "disabled" }, 403, none);
  if (request.headers.get("origin") !== env.ALLOWED_ORIGIN) return json(env, { error: "origin" }, 403, none);

  if (new URL(request.url).pathname.endsWith("/clear")) {
    delete pasted.cookie;
    Object.assign(credentialHealth, { state: "unknown", status: undefined, at: undefined });
    await env.persistCookie?.("");
    return json(env, { ok: true }, 200, none);
  }

  const body = (await request.json().catch(() => null)) as { cookie?: unknown } | null;
  const cookie = cleanCookie(body?.cookie);
  if (!cookie) return json(env, { error: "invalid" }, 400, none);

  // Keep it only if Atlas Earth accepts it for a read that needs a signed-in session.
  const result = await acceptCookie(env, cookie);
  if (result === "rejected") return json(env, { error: "rejected" }, 401, none);
  if (result !== "ok") return json(env, { error: result }, 502, none);
  return json(env, { ok: true }, 200, none);
}
