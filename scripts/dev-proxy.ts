/**
 * Runs the proxy on your own machine so the map can show Atlas Earth's parcels while you build.
 * `npm run proxy`, then start the site with VITE_LEADERBOARD_API=http://localhost:8787 (see .env.proxy.local below).
 *
 * It reads the credential from `.env.proxy.local` (git-ignored by the *.local rule), one line:
 *   ATLAS_COOKIE=<the whole Cookie header of any /api request from app.atlasearth.com, copied from DevTools → Network>
 * That cookie is your own login session: keep it on your machine, never commit it or deploy it, and expect it to expire.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { handle } from "../server";
import type { Env } from "../server";
import { keepAliveServer } from "../server/atlas";
import { json } from "../server/http";
import { BrowserSignIn, type RemoteInput } from "./browser-login";

const PORT = Number(process.env.PROXY_PORT ?? 8787);

function readEnvFile(): Record<string, string> {
  try {
    return Object.fromEntries(
      readFileSync(".env.proxy.local", "utf8")
        .split(/\r?\n/)
        .filter((line) => line.includes("=") && !line.startsWith("#"))
        .map((line) => [line.slice(0, line.indexOf("=")).trim(), line.slice(line.indexOf("=") + 1).trim()]),
    );
  } catch {
    return {};
  }
}

function writeEnvFile(values: Record<string, string>): void {
  const lines = Object.entries(values)
    .filter(([, v]) => v)
    .map(([k, v]) => `${k}=${v}`);
  writeFileSync(".env.proxy.local", lines.join("\n") + "\n", "utf8");
}

const signIn = new BrowserSignIn(
  // The helper's own settings: the same Atlas Earth API the proxy reads, and the same file it keeps the session in.
  {
    ALLOWED_ORIGIN: "",
    PUBLIC_BASE: "",
    ATLAS_API_BASE: "https://app.atlasearth.com/api",
    ATLAS_ME_PATH: "/players/me",
    OAUTH_CLIENT_ID: "",
    OAUTH_CLIENT_SECRET: "",
    OAUTH_AUTHORIZE_URL: "",
    OAUTH_TOKEN_URL: "",
    OAUTH_SCOPE: "",
    SESSION_SECRET: "local-dev-only-local-dev-only-local-dev",
    persistCookie: (cookie: string) => writeEnvFile({ ...readEnvFile(), ATLAS_COOKIE: cookie }),
  } as Env,
);

let lastLine = "";
let repeats = 0;

function makeEnv(origin: string, file: Record<string, string>): Env {
  return {
    ALLOWED_ORIGIN: origin,
    PUBLIC_BASE: `http://localhost:${PORT}`,
    ATLAS_API_BASE: "https://app.atlasearth.com/api",
    ATLAS_ME_PATH: "/players/me",
    OAUTH_CLIENT_ID: "",
    OAUTH_CLIENT_SECRET: "",
    OAUTH_AUTHORIZE_URL: "",
    OAUTH_TOKEN_URL: "",
    OAUTH_SCOPE: "",
    SESSION_SECRET: "local-dev-only-local-dev-only-local-dev",
    ATLAS_COOKIE: file.ATLAS_COOKIE || undefined,
    ATLAS_API_TOKEN: file.ATLAS_API_TOKEN || undefined,
    ALLOW_COOKIE_PASTE: "true", // this proxy only listens on your own machine
    persistCookie: (cookie: string) => writeEnvFile({ ...readEnvFile(), ATLAS_COOKIE: cookie }),
  } as Env;
}

createServer(async (req, res) => {
  const file = readEnvFile(); // re-read every request, so a fresh cookie needs no restart
  const origin = String(req.headers.origin ?? "");
  // Pages on this computer, and the live site (so its Sign in button can use this helper, as it does in development).
  const SITE = process.env.PROXY_SITE ?? "https://atlasearthcalc.gregoryam.com";
  const local = /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin) || origin === SITE ? origin : `http://localhost:5173`;
  // Chrome and Edge ask before a public site talks to a program on this computer, and look for this answer.
  res.setHeader("access-control-allow-private-network", "true");
  const env = makeEnv(local, file);
  const path = String(req.url).split("?")[0];
  // The sign-in page shown inside the dialog: a screenshot to look at, and clicks and keys to send back. The custom
  // header means only a page that passed the browser's origin check can ask (an <img> or form on another site cannot).
  if ((path === "/auth/browser/frame" || path === "/auth/browser/input") && req.method !== "OPTIONS") {
    const cors = { "access-control-allow-origin": env.ALLOWED_ORIGIN, vary: "origin", "cache-control": "no-store" };
    if (origin !== env.ALLOWED_ORIGIN || req.headers["x-ae-embed"] !== "1") {
      res.writeHead(403, cors).end();
      return;
    }
    if (path === "/auth/browser/frame") {
      const picture = await signIn.frame();
      if (!picture) res.writeHead(404, cors).end();
      else res.writeHead(200, { ...cors, "content-type": "image/jpeg" }).end(picture);
      return;
    }
    const body: Buffer[] = [];
    for await (const chunk of req) body.push(chunk as Buffer);
    try {
      await signIn.input(JSON.parse(Buffer.concat(body).toString("utf8")) as RemoteInput);
      res.writeHead(204, cors).end();
    } catch {
      res.writeHead(400, cors).end();
    }
    return;
  }
  if (path === "/auth/browser/frame" || path === "/auth/browser/input") {
    res.writeHead(204, { "access-control-allow-origin": env.ALLOWED_ORIGIN, "access-control-allow-methods": "GET, POST", "access-control-allow-headers": "content-type, x-ae-embed", "access-control-max-age": "600", vary: "origin" }).end();
    return;
  }
  // The sign-in window: POST /auth/browser/start opens it, GET /auth/browser/status says how it is going.
  if ((path === "/auth/browser/start" || path === "/auth/browser/status") && req.method !== "OPTIONS") {
    const none = { "cache-control": "no-store" };
    let reply: Response;
    if (path === "/auth/browser/start") {
      reply = req.method !== "POST" ? json(env, { error: "method" }, 405, none) : origin !== env.ALLOWED_ORIGIN ? json(env, { error: "origin" }, 403, none) : json(env, { state: signIn.start(String(req.url).includes("embed=1")), detail: signIn.detail }, 200, none);
    } else {
      reply = json(env, { state: signIn.state, detail: signIn.detail }, 200, none);
    }
    res.writeHead(reply.status, Object.fromEntries(reply.headers));
    res.end(Buffer.from(await reply.arrayBuffer()));
    return;
  }
  const chunks: Buffer[] = [];
  if (req.method === "POST") for await (const chunk of req) chunks.push(chunk as Buffer);
  const reply = await handle(
    new Request(`http://localhost:${PORT}${req.url}`, { method: req.method, headers: { origin }, ...(chunks.length ? { body: Buffer.concat(chunks) } : {}) }),
    env,
  );
  res.writeHead(reply.status, Object.fromEntries(reply.headers));
  res.end(Buffer.from(await reply.arrayBuffer()));
  // Signing out also ends the Atlas Earth session kept in the sign-in window's own profile.
  if (path === "/auth/cookie/clear" && reply.status === 200) void signIn.forgetProfile();
  const line = `${req.method} ${req.url} → ${reply.status}`;
  if (line === lastLine) {
    repeats++;
    if (repeats === 1 || repeats % 50 === 0) console.log(`  … same again (${repeats} times)`);
  } else {
    lastLine = line;
    repeats = 0;
    console.log(line);
  }
}).listen(PORT, () => {
  const has = Boolean(readEnvFile().ATLAS_COOKIE || readEnvFile().ATLAS_API_TOKEN);
  console.log(`proxy on http://localhost:${PORT} — ${has ? "credential found" : "NO credential: put ATLAS_COOKIE=… in .env.proxy.local"}`);
});

// Atlas Earth's web session slides forward while it is used. A light read every ten minutes keeps it alive,
// and whatever renewed cookie Atlas Earth sends is saved to .env.proxy.local by the proxy.
const KEEPALIVE_MS = 10 * 60_000;
let keepingAlive = false;
const keepAlive = async () => {
  if (keepingAlive) return;
  const file = readEnvFile();
  if (!file.ATLAS_COOKIE && !file.ATLAS_API_TOKEN) return;
  keepingAlive = true;
  try {
    const env = makeEnv(process.env.PROXY_SITE ?? "https://atlasearthcalc.gregoryam.com", file);
    const reply = await keepAliveServer(env);
    if (!reply.ok) console.log(`keepalive failed: Atlas Earth answered ${reply.status || "no answer"}`);
  } catch {
    // The next tick tries again.
  } finally {
    keepingAlive = false;
  }
};
setTimeout(() => void keepAlive(), 5_000);
setInterval(() => void keepAlive(), KEEPALIVE_MS);
