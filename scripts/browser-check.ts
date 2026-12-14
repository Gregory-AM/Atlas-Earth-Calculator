/** Opens a real (hidden) browser against a pretend sign-in page and checks the helper picks the session up. `npm run verify:browser` */
import { createServer } from "node:http";
import { BrowserSignIn, findBrowser } from "./browser-login";
import { pasted } from "../server/atlas";
import type { Env } from "../server/http";

if (!findBrowser()) {
  console.log("skip  no Edge or Chrome found");
  process.exit(0);
}

let failures = 0;
const check = (name: string, ok: boolean, detail = "") => {
  if (!ok) failures++;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${ok ? "" : ` ${detail}`}`);
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const until = async (fn: () => boolean, ms = 25_000) => {
  for (const end = Date.now() + ms; Date.now() < end && !fn(); ) await sleep(200);
  return fn();
};

// A pretend sign-in page: /signed-in sets a (HttpOnly) session cookie; /waiting sets nothing.
const site = createServer((req, res) => {
  const headers: Record<string, string> = { "content-type": "text/html" };
  if (req.url === "/signed-in" || req.url === "/late") headers["set-cookie"] = "sid=good-session; HttpOnly; Path=/";
  // The real sign-in page sets cookies the moment it loads (before anyone has signed in); the session comes later.
  if (req.url === "/two-step") {
    headers["set-cookie"] = "pre=1; Path=/";
    return void res.writeHead(200, headers).end("<p>pretend sign-in</p><script>setTimeout(() => fetch('/late'), 4000)</script>");
  }
  res.writeHead(200, headers).end("<p>pretend Atlas Earth</p>");
});
await new Promise<void>((resolve) => site.listen(0, "127.0.0.1", resolve));
const base = `http://localhost:${(site.address() as { port: number }).port}`;

// The pretend Atlas Earth API accepts only that session. Everything else (the browser's own debugging socket) passes through.
const realFetch = globalThis.fetch;
const seen: string[] = [];
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input);
  if (!url.startsWith("https://atlas.test")) return realFetch(input, init);
  const cookie = new Headers(init?.headers).get("cookie") ?? "";
  seen.push(cookie);
  // Like Atlas Earth: a signed-in session gets JSON, anything else is sent to the login page.
  return cookie.includes("sid=good-session") ? Response.json({ id: "p1" }) : new Response(null, { status: 302, headers: { location: "https://identity.atlas.test/authorize" } });
}) as typeof fetch;

const saved: string[] = [];
const env = { ATLAS_API_BASE: "https://atlas.test/api", ATLAS_ME_PATH: "/players/me", persistCookie: (c: string) => void saved.push(c) } as Env;
const options = { domain: "localhost", headless: true, pollMs: 300 };

// 1. The player signs in: the cookie is read from the window, checked, kept, and the window closes.
const ok = new BrowserSignIn(env, { ...options, url: `${base}/signed-in` });
check("start opens the window and waits", ok.start() === "waiting");
check("a signed-in window ends as done", await until(() => ok.state !== "waiting") && ok.state === "done", ok.state + " " + ok.detail);
check("the cookie, including the HttpOnly one, went to Atlas Earth", seen.includes("sid=good-session"));
check("it was kept for the proxy and saved", pasted.cookie === "sid=good-session" && saved[0] === "sid=good-session");
await sleep(1500); // let the window finish closing before the next one reuses the profile

// 2. The player gives up: closing the window ends the wait.
delete pasted.cookie;
const quit = new BrowserSignIn(env, { ...options, url: `${base}/waiting` });
quit.start();
await sleep(3000);
check("a window with no session keeps waiting", quit.state === "waiting");
quit.close();
check("closing the window without signing in ends as closed", await until(() => quit.state !== "waiting", 10_000) && quit.state === "closed", quit.state);
check("nothing was kept", !pasted.cookie);

// 3. The sign-in page sets cookies on load, before anyone has signed in: the helper must not stop at those.
delete pasted.cookie;
saved.length = 0;
seen.length = 0;
await sleep(1500);
const late = new BrowserSignIn(env, { ...options, url: `${base}/two-step` });
late.start();
await sleep(2500);
check("cookies set before sign-in were tried, refused, and it kept waiting", seen.some((c) => c === "pre=1") && late.state === "waiting" && !pasted.cookie, `${late.state} ${JSON.stringify(seen)}`);
check("once the real session appears it finishes", await until(() => late.state !== "waiting") && late.state === "done" && (pasted.cookie ?? "").includes("sid=good-session"), late.state);

// 4. The sign-in page inside the dialog: a picture of it, and a click plus typing reach it (a button that signs in once the typed code is right).
delete pasted.cookie;
saved.length = 0;
await sleep(3000);
const typed: string[] = [];
const form = createServer((req, res) => {
  if (req.url?.startsWith("/code")) {
    typed.push(decodeURIComponent(String(req.url).slice(6)));
    return void res.writeHead(200, { "content-type": "text/plain", "set-cookie": typed.at(-1) === "123456" ? "sid=good-session; HttpOnly; Path=/" : "x=1; Path=/" }).end("ok");
  }
  res.writeHead(200, { "content-type": "text/html" }).end(`<body style="margin:0"><input id=pin style="position:absolute;left:20px;top:20px;width:200px;height:40px" autofocus><button style="position:absolute;left:20px;top:100px;width:200px;height:50px" onclick="fetch('/code?'+encodeURIComponent(document.getElementById('pin').value))">Send</button></body>`);
});
await new Promise<void>((resolve) => form.listen(0, "127.0.0.1", resolve));
const formUrl = `http://localhost:${(form.address() as { port: number }).port}/`;
const shown = new BrowserSignIn(env, { ...options, headless: false, url: formUrl, timeoutMs: 60_000 });
check("an embedded start waits", shown.start(true) === "waiting");
let picture: Buffer | null = null;
for (let i = 0; i < 40 && !picture; i++) {
  picture = await shown.frame();
  if (!picture) await sleep(300);
}
check("the page can be seen as a JPEG", !!picture && picture[0] === 0xff && picture[1] === 0xd8);
await shown.input({ t: "mouse", type: "down", x: 100, y: 40 });
await shown.input({ t: "mouse", type: "up", x: 100, y: 40 });
for (const key of "123456") await shown.input({ t: "key", key });
await shown.input({ t: "mouse", type: "down", x: 100, y: 120 });
await shown.input({ t: "mouse", type: "up", x: 100, y: 120 });
check("typing and a click reached the page", await until(() => typed.includes("123456"), 10_000), JSON.stringify(typed));
check("signing in through the dialog finishes", await until(() => shown.state !== "waiting") && shown.state === "done", shown.state + " " + shown.detail);
check("a window that is not shown in the dialog gives no picture", (await shown.frame()) === null);
form.close();

site.close();
globalThis.fetch = realFetch;
if (failures) throw new Error(`${failures} browser check(s) FAILED`);
console.log("\nAll browser sign-in checks passed");
process.exit(0);
