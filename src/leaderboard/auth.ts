/**
 * The page's side of "Connect your Atlas Earth account". The sign-in itself happens on Atlas Earth's own page
 * and the tokens stay on the proxy, so there is nothing secret in the browser: only these three calls.
 */
import { API_BASE, LOCAL_PROXY, helperSignIn } from "./client";
import type { PlayerStats } from "./types";

/** Sign-in needs the live proxy; with the built-in snapshot there is nothing to connect to. */
export const canConnect = Boolean(API_BASE);

export function connectUrl(): string {
  return `${API_BASE}/auth/login?return=${encodeURIComponent(location.pathname)}`;
}

/** The connected player's stats, or null when nobody is connected. */
export async function loadMe(signal?: AbortSignal): Promise<PlayerStats | null> {
  if (!API_BASE) return null;
  const response = await fetch(`${API_BASE}/auth/me`, { credentials: "include", signal, headers: { accept: "application/json" } });
  if (response.status === 401) return null;
  if (!response.ok) throw new Error(`Your Atlas Earth stats could not be loaded (${response.status}).`);
  return (await response.json()) as PlayerStats;
}

/** How the proxy's own Atlas Earth credential is doing. `mode: "login"` means each player signs in, so there is no shared cookie to watch. */
export interface CredentialStatus {
  mode: "login" | "server";
  kind: "token" | "cookie" | "none";
  state: "unknown" | "ok" | "expired" | "missing";
  /** This browser has signed in with its own Atlas Earth session (see server/visitor.ts). */
  visitor: boolean;
  /** Atlas Earth has given this site OAuth settings, so "Sign in with Atlas Earth" can start the real login. */
  oauth: boolean;
  checkedAt: string | null;
}

/** Where the session is kept: the helper on this computer when the page is open here (the owner), else the page's own proxy. */
const sessionBase = () => (helperSignIn ? LOCAL_PROXY : API_BASE);

/** The proxy's credential status, or "unreachable" when the proxy itself does not answer. */
export async function loadStatus(signal?: AbortSignal): Promise<CredentialStatus | "unreachable"> {
  const base = sessionBase();
  if (!base) return "unreachable";
  try {
    const response = await fetch(`${base}/auth/status`, { signal, cache: "no-store", headers: { accept: "application/json" } });
    return response.ok ? ((await response.json()) as CredentialStatus) : "unreachable";
  } catch {
    return "unreachable";
  }
}

export type CookieResult = "ok" | "rejected" | "invalid" | "disabled" | "unreachable";

async function post(base: string, path: string, body?: unknown): Promise<Response> {
  return fetch(base + path, { method: "POST", cache: "no-store", headers: { "content-type": "application/json" }, body: JSON.stringify(body ?? {}) });
}

/** Whether a helper proxy answers at `base` (the live one, or the local one the popout offers to switch to). */
export async function proxyAnswers(base: string = API_BASE ?? LOCAL_PROXY): Promise<"ok" | "old" | "none"> {
  try {
    const response = await fetch(`${base}/auth/status`, { cache: "no-store" });
    // A helper started before sign-in existed answers everything it does not know with 404.
    return response.ok ? "ok" : response.status === 404 ? "old" : "none";
  } catch {
    return "none";
  }
}

/** How the helper's sign-in window is going. "unsupported" is a helper from before this existed; "unreachable" is no helper at all. */
export type SignInState = "idle" | "waiting" | "done" | "closed" | "timeout" | "no-browser" | "error" | "unsupported" | "unreachable";
export interface SignInProgress {
  state: SignInState;
  detail: string;
}

export const EMBED_VIEW = { width: 400, height: 560 } as const;

/** The helper the sign-in window runs in: always the one on this computer when the page is open here, even if the page reads parcels from elsewhere. */
const signInBase = () => (helperSignIn ? LOCAL_PROXY : (API_BASE ?? LOCAL_PROXY));

async function signInCall(path: string, method: "GET" | "POST"): Promise<SignInProgress> {
  try {
    const response = await fetch(`${signInBase()}${path}`, { method, cache: "no-store", ...(method === "POST" ? { headers: { "content-type": "application/json" }, body: "{}" } : {}) });
    if (response.status === 404) return { state: "unsupported", detail: "" };
    if (!response.ok) return { state: "error", detail: "The helper refused to open the sign-in window." };
    return (await response.json()) as SignInProgress;
  } catch {
    return { state: "unreachable", detail: "" };
  }
}

/** Asks the helper to open Atlas Earth's sign-in in a browser window on this computer. */
export const startSignIn = (embedded = false) => signInCall(`/auth/browser/start${embedded ? "?embed=1" : ""}`, "POST");

const EMBED = { "x-ae-embed": "1" };
/** A picture of the sign-in page the helper is showing in the dialog, or null when there is none. */
export async function signInFrame(): Promise<Blob | null> {
  try {
    const response = await fetch(`${signInBase()}/auth/browser/frame`, { cache: "no-store", headers: EMBED });
    return response.ok ? await response.blob() : null;
  } catch {
    return null;
  }
}
/** A click, scroll, key or paste for that page. */
export function signInInput(event: object): void {
  void fetch(`${signInBase()}/auth/browser/input`, { method: "POST", cache: "no-store", headers: { ...EMBED, "content-type": "application/json" }, body: JSON.stringify(event) }).catch(() => undefined);
}
/** Where that window has got to: waiting for the player, done (the session is saved), closed, or timed out. */
export const signInProgress = () => signInCall("/auth/browser/status", "GET");

/** Hands the pasted Cookie header to the proxy, which checks it with Atlas Earth before keeping it. */
export async function submitCookie(cookie: string): Promise<CookieResult> {
  try {
    const response = await post(sessionBase() ?? LOCAL_PROXY, "/auth/cookie", { cookie });
    if (response.ok) return "ok";
    if (response.status === 401) return "rejected";
    if (response.status === 400) return "invalid";
    if (response.status === 403) return "disabled";
    return "unreachable";
  } catch {
    return "unreachable";
  }
}

export async function forgetCookie(): Promise<void> {
  const base = sessionBase();
  if (base) await post(base, "/auth/cookie/clear").catch(() => undefined);
}

export async function disconnect(): Promise<void> {
  if (API_BASE) await fetch(`${API_BASE}/auth/logout`, { method: "POST", credentials: "include" });
}
