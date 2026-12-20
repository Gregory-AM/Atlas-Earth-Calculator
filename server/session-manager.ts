/**
 * The one Atlas Earth session the backend uses, and the only code that ever holds it.
 *
 * HOW A SESSION IS ESTABLISHED. Atlas Earth signs players in on its own identity server (OpenID Connect) and its web app
 * then keeps a short cookie, `__AE-Web`, that slides forward (a Set-Cookie on each call) while it is used. There is no
 * way to create that cookie without a real sign-in, and Atlas Earth has not approved OAuth for third parties yet. So the
 * supported way to get a session is an authorised one-off sign-in by the site's owner on Atlas Earth's own page:
 * `npm run session:login` (scripts/session-login.ts), which opens that page, lets the owner sign in, and hands the resulting
 * session here through `establish()`. Nothing here creates, guesses or forges a session.
 *
 * HOW IT IS MAINTAINED. Every call renews the cookie (merged from Set-Cookie and stored again), and a light signed-in read
 * runs every few minutes (`keepAlive`) so an idle backend does not lapse. If Atlas Earth refuses the session it is marked
 * `expired`, the collector pauses and the public map keeps serving what was collected, until the owner signs in again.
 *
 * SAFETY. The cookie is stored AES-256-GCM encrypted (key from SESSION_SECRET, or a generated key file next to the database),
 * is never logged, never included in `status()`, and never leaves this process except in requests to Atlas Earth.
 * Refreshes are single-flight, and calls are spaced out and retried with backoff.
 */
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { mergeCookieHeader, responseSetCookies } from "./atlas";
import type { Store } from "./store";

export type SessionState = "none" | "active" | "expired";

export interface SessionStatus {
  state: SessionState;
  /** True while a refresh is running. */
  refreshing: boolean;
  createdAt: string | null;
  lastSuccessfulRequestAt: string | null;
  /** From Atlas Earth's own Set-Cookie, when it sent one. Null when unknown (the cookie slides, so there is no fixed date). */
  expiresAt: string | null;
  lastRefreshAttemptAt: string | null;
  lastRefreshSucceeded: boolean | null;
  /** Authentication failures since the last success. */
  consecutiveFailures: number;
  recentAuthFailures: { at: string; detail: string }[];
}

export class SessionUnavailableError extends Error {
  constructor(readonly state: SessionState) {
    super(state === "none" ? "No Atlas Earth session. Sign in once with npm run session:login." : "The Atlas Earth session expired. Sign in again with npm run session:login.");
  }
}

export interface Options {
  apiBase?: string;
  /** Secret the cookie encryption key comes from. Without it a key file is generated beside the database. */
  secret?: string;
  keyFile?: string;
  fetch?: typeof fetch;
  /** Minimum gap between two calls to Atlas Earth. */
  minIntervalMs?: number;
  keepAliveMs?: number;
  retries?: number;
  backoffMs?: number;
  sleep?: (ms: number) => Promise<void>;
}

const CHECK_PATH = "/places/globalleaderboard/1";
const COOKIE_NAME = "__AE-Web";
const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export class SessionManager {
  private cookie: string | null = null;
  private refreshing: Promise<boolean> | null = null;
  private gate: Promise<void> = Promise.resolve();
  private timer: ReturnType<typeof setInterval> | null = null;
  private readonly apiBase: string;
  private readonly key: Buffer;
  private readonly fetchImpl: typeof fetch;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly minInterval: number;
  private readonly retries: number;
  private readonly backoff: number;

  constructor(
    private readonly store: Store,
    private readonly options: Options = {},
  ) {
    this.apiBase = (options.apiBase ?? "https://app.atlasearth.com/api").replace(/\/+$/, "");
    this.key = this.loadKey();
    // A wrapper, not the bare global: Workers refuse to call `fetch` through another object ("Illegal invocation").
    this.fetchImpl = options.fetch ?? ((input, init) => fetch(input, init));
    this.sleep = options.sleep ?? defaultSleep;
    this.minInterval = options.minIntervalMs ?? 250;
    this.retries = options.retries ?? 3;
    this.backoff = options.backoffMs ?? 1_000;
    this.restore();
  }

  // ---- encryption at rest
  private loadKey(): Buffer {
    if (this.options.secret && this.options.secret.length >= 16) return createHash("sha256").update(this.options.secret).digest();
    const file = this.options.keyFile ?? ".data/session.key";
    if (!existsSync(file)) {
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, randomBytes(32).toString("base64"), { mode: 0o600 });
    }
    return Buffer.from(readFileSync(file, "utf8").trim(), "base64");
  }
  private encrypt(plain: string): string {
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", this.key, iv);
    const body = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
    return ["v1", iv.toString("base64"), cipher.getAuthTag().toString("base64"), body.toString("base64")].join(".");
  }
  private decrypt(sealed: string): string | null {
    try {
      const [version, iv, tag, body] = sealed.split(".");
      if (version !== "v1") return null;
      const decipher = createDecipheriv("aes-256-gcm", this.key, Buffer.from(iv, "base64"));
      decipher.setAuthTag(Buffer.from(tag, "base64"));
      return Buffer.concat([decipher.update(Buffer.from(body, "base64")), decipher.final()]).toString("utf8");
    } catch {
      return null;
    }
  }

  private restore(): void {
    const row = this.store.getSession();
    if (!row.cookieEnc) return;
    const plain = this.decrypt(row.cookieEnc);
    if (plain) this.cookie = plain;
    else {
      // A changed key (or damaged value) cannot be read: the session is lost, not silently trusted.
      this.store.updateSession({ cookie_enc: null, state: "none" });
      this.store.logEvent("session-unreadable", "The stored session could not be decrypted (SESSION_SECRET changed?).");
    }
  }

  private persist(cookie: string): void {
    this.cookie = cookie;
    this.store.updateSession({ cookie_enc: this.encrypt(cookie) });
  }

  // ---- status (never any credential)
  status(): SessionStatus {
    const row = this.store.getSession();
    const iso = (t: number | null) => (t ? new Date(t).toISOString() : null);
    return {
      state: this.cookie ? ((row.state === "expired" ? "expired" : "active") as SessionState) : row.state === "expired" ? "expired" : "none",
      refreshing: this.refreshing !== null,
      createdAt: iso(row.createdAt),
      lastSuccessfulRequestAt: iso(row.lastOkAt),
      expiresAt: iso(row.expiresAt),
      lastRefreshAttemptAt: iso(row.lastRefreshAt),
      lastRefreshSucceeded: row.lastRefreshOk,
      consecutiveFailures: row.failures,
      recentAuthFailures: this.store.recentEvents(10, "auth-failure").map((e) => ({ at: new Date(e.at).toISOString(), detail: e.detail })),
    };
  }

  /** True when a request can be made now. */
  get usable(): boolean {
    return this.cookie !== null && this.store.getSession().state !== "expired";
  }

  // ---- establishing
  /**
   * Takes the session an authorised sign-in produced. It is kept only if Atlas Earth accepts it: a signed-in read must answer
   * JSON (an HTML page is Atlas Earth's sign-in screen, which only looks like success).
   */
  async establish(rawCookie: string): Promise<boolean> {
    const cookie = rawCookie.trim().replace(/^cookie:\s*/i, "");
    if (cookie.length < 20 || cookie.length > 16_000 || /[\u0000-\u001f\u007f]/.test(cookie) || !cookie.includes("=")) return false;
    const response = await this.rawGet(CHECK_PATH, "application/json", cookie).catch(() => null);
    if (!response) return false;
    const accepted = response.ok && (response.headers.get("content-type") ?? "").includes("json");
    await response.arrayBuffer().catch(() => undefined);
    if (!accepted) {
      this.store.logEvent("auth-failure", `A new session was refused by Atlas Earth (status ${response.status}).`);
      return false;
    }
    const merged = this.renewed(cookie, response);
    this.persist(merged);
    const now = Date.now();
    this.store.updateSession({ state: "active", created_at: now, last_ok_at: now, failures: 0, expires_at: this.expiryOf(response) });
    this.store.logEvent("established", "A new session was accepted.");
    return true;
  }

  /** Forgets the session (sign out). */
  clear(): void {
    this.cookie = null;
    this.store.updateSession({ cookie_enc: null, state: "none", created_at: null, expires_at: null });
    this.store.logEvent("cleared", "The session was removed.");
  }

  // ---- requests
  /** One call to Atlas Earth with the session. Serialised, spaced, retried; refuses (SessionUnavailableError) when there is no usable session. */
  async request(path: string, accept = "application/json"): Promise<Response> {
    for (let attempt = 0; ; attempt++) {
      if (!this.cookie) throw new SessionUnavailableError("none");
      if (this.store.getSession().state === "expired") throw new SessionUnavailableError("expired");
      // A refresh in flight finishes first, so nothing runs on a half-renewed session.
      if (this.refreshing) await this.refreshing;
      let response: Response;
      try {
        response = await this.spaced(() => this.rawGet(path, accept, this.cookie!));
      } catch {
        if (attempt >= this.retries) throw new Error("Atlas Earth could not be reached.");
        await this.sleep(this.delay(attempt));
        continue;
      }
      if (response.status === 401 || response.status === 403) {
        await response.arrayBuffer().catch(() => undefined);
        // Is it the session, or only this request? Ask with a light read.
        if (!(await this.confirmSession(`${path} answered ${response.status}`))) throw new SessionUnavailableError("expired");
        return new Response(null, { status: response.status });
      }
      if (response.status === 429 || response.status >= 500) {
        const wait = Number(response.headers.get("retry-after")) * 1000;
        await response.arrayBuffer().catch(() => undefined);
        if (attempt >= this.retries) return new Response(null, { status: response.status });
        await this.sleep(Number.isFinite(wait) && wait > 0 ? Math.min(wait, 30_000) : this.delay(attempt));
        continue;
      }
      this.noteSuccess(response);
      return response;
    }
  }

  private delay(attempt: number): number {
    return this.backoff * 2 ** attempt + Math.floor(Math.random() * this.backoff * 0.25);
  }

  /** Spaces calls out: one starts at least `minInterval` after the one before. */
  private spaced<T>(work: () => Promise<T>): Promise<T> {
    const run = this.gate.then(work);
    this.gate = run.then(
      () => this.sleep(this.minInterval),
      () => this.sleep(this.minInterval),
    );
    return run;
  }

  private async rawGet(path: string, accept: string, cookie: string): Promise<Response> {
    const headers: Record<string, string> = { "x-csrf": "1", accept, cookie };
    if (accept === "application/vnd.mapbox-vector-tile") headers["content-type"] = accept;
    const response = await this.fetchImpl(this.apiBase + path, { headers, redirect: "manual" });
    // A redirect is Atlas Earth sending us to its sign-in page: "not signed in", never a success.
    return response.status >= 300 && response.status < 400 ? new Response(null, { status: 401 }) : response;
  }

  private renewed(cookie: string, response: Response): string {
    const updates = responseSetCookies(response);
    return updates.length ? mergeCookieHeader(cookie, updates) : cookie;
  }

  private expiryOf(response: Response): number | null {
    for (const raw of responseSetCookies(response)) {
      if (!raw.startsWith(`${COOKIE_NAME}=`)) continue;
      const age = /max-age\s*=\s*(\d+)/i.exec(raw);
      if (age) return Date.now() + Number(age[1]) * 1000;
      const date = /expires\s*=\s*([^;]+)/i.exec(raw);
      const at = date ? Date.parse(date[1]) : NaN;
      if (Number.isFinite(at)) return at;
    }
    return null;
  }

  private noteSuccess(response: Response): void {
    const merged = this.renewed(this.cookie!, response);
    if (merged !== this.cookie) this.persist(merged);
    const fields: Parameters<Store["updateSession"]>[0] = { state: "active", last_ok_at: Date.now(), failures: 0 };
    const expiry = this.expiryOf(response);
    if (expiry) fields.expires_at = expiry;
    this.store.updateSession(fields);
  }

  /** After a refusal: one light read decides whether the whole session is gone. Marks it expired if so. */
  private async confirmSession(reason: string): Promise<boolean> {
    const response = await this.spaced(() => this.rawGet(CHECK_PATH, "application/json", this.cookie!)).catch(() => null);
    if (response?.ok && (response.headers.get("content-type") ?? "").includes("json")) {
      this.noteSuccess(response);
      await response.arrayBuffer().catch(() => undefined);
      return true;
    }
    await response?.arrayBuffer().catch(() => undefined);
    // An unreachable Atlas Earth says nothing about the session; only a refusal does.
    if (response && (response.status === 401 || response.status === 403 || response.ok)) {
      const failures = this.store.getSession().failures + 1;
      this.store.updateSession({ state: "expired", failures });
      this.store.logEvent("auth-failure", `Atlas Earth refused the session (${reason}).`);
      return false;
    }
    return true;
  }

  // ---- keeping it alive
  /** A light signed-in read that slides the session forward. One at a time: callers share the refresh already running. */
  refresh(): Promise<boolean> {
    if (this.refreshing) return this.refreshing;
    this.refreshing = (async () => {
      const at = Date.now();
      this.store.updateSession({ last_refresh_at: at });
      let ok = false;
      try {
        if (this.usable) {
          const response = await this.spaced(() => this.rawGet(CHECK_PATH, "application/json", this.cookie!));
          const json = response.ok && (response.headers.get("content-type") ?? "").includes("json");
          await response.arrayBuffer().catch(() => undefined);
          if (json) {
            this.noteSuccess(response);
            ok = true;
          } else if (response.status === 401 || response.status === 403 || response.ok) {
            this.store.updateSession({ state: "expired", failures: this.store.getSession().failures + 1 });
            this.store.logEvent("auth-failure", `Atlas Earth refused the session during a refresh (status ${response.status}).`);
          }
        }
      } catch {
        this.store.logEvent("refresh-error", "Atlas Earth could not be reached during a refresh.");
      }
      this.store.updateSession({ last_refresh_ok: ok ? 1 : 0 });
      return ok;
    })().finally(() => {
      this.refreshing = null;
    });
    return this.refreshing;
  }

  /** Starts the periodic refresh. */
  startKeepAlive(): void {
    if (this.timer) return;
    this.timer = setInterval(() => void this.refresh(), this.options.keepAliveMs ?? 10 * 60_000);
    this.timer.unref?.();
  }
  stopKeepAlive(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }
}
