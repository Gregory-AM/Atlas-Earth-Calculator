/**
 * Hands the proxy the player's own Atlas Earth session, from the page's sign-in dialog.
 *
 *   POST /auth/cookie        { "cookie": "<the Cookie header of an app.atlasearth.com /api request>" }
 *   POST /auth/cookie/clear  forget it
 *
 * A page cannot read another site's cookies, so the player signs in on Atlas Earth's own page and pastes the
 * Cookie header here. It is checked against Atlas Earth before it is kept, never echoed back or logged, and
 * only accepted from the allowed site, in one of two ways:
 *   VISITOR_SIGN_IN="true"     a hosted site: the session is sealed into that visitor's own browser cookie (visitor.ts),
 *                              so each visitor reads the map with their own account and nobody shares one.
 *   ALLOW_COOKIE_PASTE="true"  a helper on the player's own computer: one session for that computer, used to save parcels.
 */
import { acceptServerCookie, atlasGet, credentialHealth, forgetServerCookie, mergeCookieHeader, responseSetCookies } from "./atlas";
import { json, type Env } from "./http";
import { visitorClearCookie, visitorSetCookie } from "./visitor";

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

type Check = { result: "ok" | "rejected" | "upstream" | "unreachable"; status?: number; cookie?: string };

/** Asks Atlas Earth whether this session works, with a read that needs one. Nothing is kept. */
async function checkCookie(env: Env, cookie: string): Promise<Check> {
  let check: Response;
  try {
    check = await atlasGet(env, CHECK_PATH, { cookie });
  } catch {
    return { result: "unreachable" };
  }
  if (check.status === 401 || check.status === 403) return { result: "rejected", status: check.status };
  if (!check.ok) return { result: "upstream", status: check.status };
  // A signed-in read is JSON. An HTML page is Atlas Earth's sign-in screen, which only looks like success.
  if (!(check.headers.get("content-type") ?? "").includes("json")) return { result: "rejected", status: check.status };
  // The check itself can renew the session cookie; keep that renewed value instead of the older one.
  const updates = responseSetCookies(check);
  return { result: "ok", status: check.status, cookie: updates.length ? mergeCookieHeader(cookie, updates) : cookie };
}

/** Checks a session cookie with Atlas Earth and, only if it is accepted, keeps it for this computer (memory, and `persistCookie` when set). */
export async function acceptCookie(env: Env, cookie: string): Promise<Check["result"]> {
  const { result, status, cookie: renewed } = await checkCookie(env, cookie);
  if (result !== "ok") return result;
  await acceptServerCookie(env, renewed ?? cookie);
  Object.assign(credentialHealth, { state: "ok", status, at: Date.now() });
  return "ok";
}

export async function handleCookie(request: Request, env: Env): Promise<Response> {
  const none = { "cache-control": "no-store" };
  if (request.method !== "POST") return json(env, { error: "method" }, 405, none);
  const local = env.ALLOW_COOKIE_PASTE === "true";
  const perVisitor = env.VISITOR_SIGN_IN === "true";
  if (!local && !perVisitor) return json(env, { error: "disabled" }, 403, none);
  if (request.headers.get("origin") !== env.ALLOWED_ORIGIN) return json(env, { error: "origin" }, 403, none);

  if (new URL(request.url).pathname.endsWith("/clear")) {
    if (local) {
      forgetServerCookie(env);
      Object.assign(credentialHealth, { state: "unknown", status: undefined, at: undefined });
      await env.persistCookie?.("");
    }
    // A visitor's session is on their own browser, so clearing it is just dropping that cookie.
    return json(env, { ok: true }, 200, { ...none, "set-cookie": visitorClearCookie() });
  }

  const body = (await request.json().catch(() => null)) as { cookie?: unknown } | null;
  const cookie = cleanCookie(body?.cookie);
  if (!cookie) return json(env, { error: "invalid" }, 400, none);

  // Keep it only if Atlas Earth accepts it for a read that needs a signed-in session.
  const { result, status, cookie: renewed } = await checkCookie(env, cookie);
  if (result === "rejected") return json(env, { error: "rejected" }, 401, none);
  if (result !== "ok") return json(env, { error: result }, 502, none);
  const kept = renewed ?? cookie;

  // A helper on this computer uses it for the whole computer (saving parcels).
  if (local) {
    await acceptServerCookie(env, kept);
    Object.assign(credentialHealth, { state: "ok", status, at: Date.now() });
  }

  // A hosted site keeps it only on the visitor's own browser.
  const sealed = perVisitor ? await visitorSetCookie(env, kept) : null;
  if (perVisitor && !sealed) return json(env, { error: "invalid" }, 400, none);
  return json(env, { ok: true }, 200, { ...none, ...(sealed ? { "set-cookie": sealed } : {}) });
}
