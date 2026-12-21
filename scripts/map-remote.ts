/**
 * Drives the deployed tiles Worker (tiles.gregoryam.com) from this computer. `npm run map:remote -- <command>`
 *
 *   login     sign in to Atlas Earth in a real browser window (you type your own credentials there), then hand that session
 *             to the Worker, which keeps it alive. Run again if it ever expires.
 *   status    whether the Worker has a session and when it last worked
 *
 * MAP_URL (default https://tiles.gregoryam.com) and ADMIN_TOKEN come from the environment or .env.server.
 */
import { BrowserSignIn } from "./browser-login";
import { loadEnvFile } from "../server/backend";
import type { Env } from "../server/http";

loadEnvFile();
const base = (process.env.MAP_URL ?? "https://tiles.gregoryam.com").replace(/\/+$/, "");
const token = process.env.ADMIN_TOKEN;
if (!token) {
  console.error("Set ADMIN_TOKEN (the same value as the Worker's secret) in the environment or in .env.server.");
  process.exit(1);
}

async function call(method: "GET" | "POST", path: string, body?: unknown): Promise<{ status: number; json: unknown }> {
  const response = await fetch(base + path, { method, headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: response.status, json: await response.json().catch(() => null) };
}
const show = (value: unknown) => console.log(JSON.stringify(value, null, 2));
const command = process.argv[2];
if (command === "status") {
  const r = await call("GET", "/_admin/status");
  show(r.json);
  process.exit(r.status === 200 ? 0 : 1);
} else if (command === "login") {
  let handed: boolean | null = null;
  const env = {
    ALLOWED_ORIGIN: "",
    PUBLIC_BASE: "",
    ATLAS_API_BASE: "https://app.atlasearth.com/api",
    ATLAS_ME_PATH: "/players/me",
    OAUTH_CLIENT_ID: "",
    OAUTH_CLIENT_SECRET: "",
    OAUTH_AUTHORIZE_URL: "",
    OAUTH_TOKEN_URL: "",
    OAUTH_SCOPE: "",
    SESSION_SECRET: "x".repeat(32),
    // The session goes straight to the Worker (over HTTPS, with your admin token) and is not written anywhere here.
    persistCookie: async (cookie: string) => {
      if (!cookie) return;
      handed = (await call("POST", "/_admin/session", { cookie })).status === 200;
    },
  } as Env;
  const signIn = new BrowserSignIn(env, { timeoutMs: 10 * 60_000 });
  signIn.start();
  console.log("Sign in to Atlas Earth in the window that just opened. This waits for you.");
  for (;;) {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    if (signIn.state === "waiting") continue;
    if (signIn.state === "done" && handed) {
      console.log("Signed in. The Worker accepted the session and will keep it alive.");
      process.exit(0);
    }
    console.error(`Did not finish (${signIn.state}${signIn.detail ? `: ${signIn.detail}` : ""}${handed === false ? "; the Worker refused the session" : ""}). Run it again.`);
    process.exit(1);
  }
} else {
  console.error("Commands: login | status");
  process.exit(1);
}
