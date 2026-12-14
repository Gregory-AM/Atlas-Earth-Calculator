/**
 * "Sign in with Atlas Earth" without pasting anything. The helper opens Atlas Earth's own sign-in page in a normal
 * browser window (Edge or Chrome already on this computer, with its own small profile), the player signs in there as
 * usual, and the helper reads the session cookies of atlasearth.com from that window through the browser's debugging
 * port. It keeps them only if Atlas Earth accepts them, then closes the window.
 *
 * Node only and for a helper on the player's own machine: the cookies are one shared login. Passwords are typed into
 * Atlas Earth's page and never reach this code.
 */
import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, mkdirSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { resolve } from "node:path";
import { acceptCookie } from "../server/cookie";
import type { Env } from "../server/http";

export type SignInState = "idle" | "waiting" | "done" | "closed" | "timeout" | "no-browser" | "error";

export interface Options {
  /** Where the window opens. */
  url?: string;
  /** Cookie domain to read. */
  domain?: string;
  /** Run without a visible window (tests only). */
  headless?: boolean;
  /** Give up after this long. */
  timeoutMs?: number;
  /** Poll interval. */
  pollMs?: number;
}

const START_URL = "https://app.atlasearth.com/";
const DOMAIN = "atlasearth.com";
/** The browser needs an absolute path; this small profile keeps the player signed in to Atlas Earth between sign-ins. */
const PROFILE = resolve("node_modules", ".cache", "atlas-sign-in-profile");

const CANDIDATES: string[] = [
  process.env.ATLAS_BROWSER ?? "",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
  `${process.env.LOCALAPPDATA ?? ""}\\Google\\Chrome\\Application\\chrome.exe`,
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/usr/bin/microsoft-edge",
];

export const findBrowser = (): string | null => CANDIDATES.find((p) => p && existsSync(p)) ?? null;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address() as { port: number };
      server.close(() => resolve(port));
    });
  });
}

/** One request to the browser's debugging socket. */
async function cdp<T>(socketUrl: string, method: string): Promise<T> {
  const socket = new WebSocket(socketUrl);
  return await new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.close();
      reject(new Error("browser did not answer"));
    }, 5000);
    socket.onopen = () => socket.send(JSON.stringify({ id: 1, method }));
    socket.onerror = () => {
      clearTimeout(timer);
      reject(new Error("browser socket error"));
    };
    socket.onmessage = (event) => {
      const message = JSON.parse(String(event.data)) as { id?: number; result?: T; error?: { message: string } };
      if (message.id !== 1) return;
      clearTimeout(timer);
      socket.close();
      message.error ? reject(new Error(message.error.message)) : resolve(message.result as T);
    };
  });
}

/** The size of the page the player sees inside the sign-in dialog. */
export const VIEW = { width: 400, height: 560 } as const;

/** What the dialog may send to the sign-in page: a click, a scroll, a key, or pasted text. Anything else is ignored. */
export type RemoteInput = { t: "mouse"; type: "down" | "up" | "wheel"; x: number; y: number; deltaY?: number } | { t: "key"; key: string } | { t: "text"; text: string };

const SPECIAL: Record<string, [number, string]> = {
  Enter: [13, "Enter"],
  Tab: [9, "Tab"],
  Backspace: [8, "Backspace"],
  Delete: [46, "Delete"],
  Escape: [27, "Escape"],
  ArrowLeft: [37, "ArrowLeft"],
  ArrowUp: [38, "ArrowUp"],
  ArrowRight: [39, "ArrowRight"],
  ArrowDown: [40, "ArrowDown"],
  Home: [36, "Home"],
  End: [35, "End"],
};

/** A live connection to the sign-in page itself, for the screenshot and the input of the dialog. */
interface PageLink {
  id: string;
  socket: WebSocket;
  next: number;
  waiting: Map<number, (message: { result?: unknown; error?: { message: string } }) => void>;
}

interface BrowserCookie {
  name: string;
  value: string;
  domain: string;
}

export class BrowserSignIn {
  state: SignInState = "idle";
  detail = "";
  private child: ChildProcess | null = null;
  private socketUrl = "";
  private runId = 0;
  private port = 0;
  private link: PageLink | null = null;
  /** True when the sign-in page is shown inside the site's own dialog instead of a window. */
  embedded = false;

  constructor(
    private readonly env: Env,
    private readonly options: Options = {},
  ) {}

  /** Opens the window (once) and watches it until the player is signed in, closes it, or time runs out. */
  start(embedded = false): SignInState {
    if (this.state === "waiting") {
      if (this.embedded === embedded) return this.state;
      // Switching between the dialog and a separate window: close the one that is open first.
      this.runId++;
      this.close();
    }
    this.embedded = embedded;
    const browser = findBrowser();
    if (!browser) {
      this.state = "no-browser";
      this.detail = "No Edge or Chrome was found. Set ATLAS_BROWSER to its path, or paste a cookie instead.";
      return this.state;
    }
    this.state = "waiting";
    this.detail = "";
    void this.run(browser, ++this.runId).catch((error: unknown) => {
      if (this.state === "waiting") {
        this.state = "error";
        this.detail = error instanceof Error ? error.message : "The sign-in window failed.";
      }
      this.close();
    });
    return this.state;
  }

  /** Signing out: stop waiting, close the window, and delete its profile, so the next sign-in asks for a password again. */
  async forgetProfile(): Promise<void> {
    this.runId++;
    this.state = "idle";
    this.detail = "";
    this.close();
    // The browser holds its files for a moment after it closes.
    for (let i = 0; i < 12; i++) {
      await sleep(400);
      try {
        rmSync(PROFILE, { recursive: true, force: true });
        return;
      } catch {
        // Still locked; try again.
      }
    }
  }

  /** Closes the window. (On Windows the program we started hands over to the real browser and exits, so ask the browser itself.) */
  close(): void {
    const child = this.child;
    const socketUrl = this.socketUrl;
    this.child = null;
    this.socketUrl = "";
    this.link?.socket.close();
    this.link = null;
    if (socketUrl) void cdp(socketUrl, "Browser.close").catch(() => undefined);
    else if (child && child.exitCode === null) child.kill();
  }

  /** Talks to the sign-in page, (re)connecting when the page changes (a sign-in that opens a pop-up moves to it). */
  private async pageCall<T>(method: string, params: object = {}): Promise<T> {
    if (!this.port || !this.socketUrl) throw new Error("no window");
    const list = (await (await fetch(`http://127.0.0.1:${this.port}/json/list`)).json()) as { id: string; type: string; webSocketDebuggerUrl: string }[];
    const page = list.find((t) => t.type === "page");
    if (!page) throw new Error("no page");
    if (this.link?.id !== page.id || this.link.socket.readyState !== WebSocket.OPEN) {
      this.link?.socket.close();
      const socket = new WebSocket(page.webSocketDebuggerUrl);
      const link: PageLink = { id: page.id, socket, next: 1, waiting: new Map() };
      socket.onmessage = (event) => {
        const message = JSON.parse(String(event.data)) as { id?: number; result?: unknown; error?: { message: string } };
        if (message.id !== undefined) link.waiting.get(message.id)?.(message);
      };
      await new Promise<void>((ok, fail) => {
        socket.onopen = () => ok();
        socket.onerror = () => fail(new Error("page socket error"));
      });
      this.link = link;
      await this.send<unknown>("Emulation.setDeviceMetricsOverride", { ...VIEW, deviceScaleFactor: 1, mobile: false });
    }
    return this.send<T>(method, params);
  }

  private send<T>(method: string, params: object): Promise<T> {
    const link = this.link;
    if (!link) return Promise.reject(new Error("no page"));
    const id = link.next++;
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        link.waiting.delete(id);
        reject(new Error("page did not answer"));
      }, 5000);
      link.waiting.set(id, (message) => {
        clearTimeout(timer);
        link.waiting.delete(id);
        message.error ? reject(new Error(message.error.message)) : resolve(message.result as T);
      });
      link.socket.send(JSON.stringify({ id, method, params }));
    });
  }

  /** A picture of the sign-in page (JPEG), or null when there is no window. */
  async frame(): Promise<Buffer | null> {
    if (this.state !== "waiting" || !this.embedded) return null;
    try {
      const { data } = await this.pageCall<{ data: string }>("Page.captureScreenshot", { format: "jpeg", quality: 60 });
      return Buffer.from(data, "base64");
    } catch {
      return null;
    }
  }

  /** Passes one click, scroll, key or paste from the dialog to the sign-in page. */
  async input(event: RemoteInput): Promise<void> {
    if (this.state !== "waiting" || !this.embedded) return;
    const num = (n: unknown, max: number) => Math.min(Math.max(Number.isFinite(Number(n)) ? Number(n) : 0, 0), max);
    try {
      if (event.t === "mouse") {
        const x = num(event.x, VIEW.width);
        const y = num(event.y, VIEW.height);
        if (event.type === "wheel") await this.pageCall("Input.dispatchMouseEvent", { type: "mouseWheel", x, y, deltaX: 0, deltaY: Math.min(Math.max(Number(event.deltaY) || 0, -800), 800) });
        else {
          await this.pageCall("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
          await this.pageCall("Input.dispatchMouseEvent", { type: event.type === "down" ? "mousePressed" : "mouseReleased", x, y, button: "left", clickCount: 1 });
        }
      } else if (event.t === "text") {
        await this.pageCall("Input.insertText", { text: String(event.text).slice(0, 500) });
      } else if (event.t === "key") {
        const key = String(event.key);
        const special = SPECIAL[key];
        if (special) {
          const [code, name] = special;
          await this.pageCall("Input.dispatchKeyEvent", { type: "rawKeyDown", key: name, code: name, windowsVirtualKeyCode: code, ...(key === "Enter" ? { text: "\r" } : {}) });
          await this.pageCall("Input.dispatchKeyEvent", { type: "keyUp", key: name, code: name, windowsVirtualKeyCode: code });
        } else if (key.length === 1) {
          await this.pageCall("Input.dispatchKeyEvent", { type: "keyDown", key, text: key, unmodifiedText: key });
          await this.pageCall("Input.dispatchKeyEvent", { type: "keyUp", key });
        }
      }
    } catch {
      // The page is changing; the next screenshot shows where it got to.
    }
  }

  private async run(browser: string, id: number): Promise<void> {
    const { url = START_URL, domain = DOMAIN, timeoutMs = 10 * 60_000, pollMs = 2000 } = this.options;
    const headless = this.embedded || (this.options.headless ?? false);
    const port = await freePort();
    this.port = port;
    mkdirSync(PROFILE, { recursive: true });
    const args = [`--remote-debugging-port=${port}`, "--remote-debugging-address=127.0.0.1", `--user-data-dir=${PROFILE}`, "--no-first-run", "--no-default-browser-check", `--window-size=${VIEW.width},${VIEW.height}`, "--disable-blink-features=AutomationControlled", ...(headless ? ["--headless=new"] : ["--new-window"]), url];
    const child = spawn(browser, args, { stdio: "ignore" });
    this.child = child;
    child.once("error", () => undefined);
    const version = async (): Promise<string> => {
      try {
        return ((await (await fetch(`http://127.0.0.1:${port}/json/version`)).json()) as { webSocketDebuggerUrl: string }).webSocketDebuggerUrl;
      } catch {
        return "";
      }
    };

    // The debugging socket takes a moment to appear.
    let socketUrl = "";
    for (let i = 0; i < 60 && !socketUrl; i++) {
      socketUrl = await version();
      if (!socketUrl) await sleep(250);
    }
    if (!socketUrl) throw new Error("The browser window did not start.");
    this.socketUrl = socketUrl;

    const deadline = Date.now() + timeoutMs;
    let tried = "";
    let gone = 0;
    while (id === this.runId && this.state === "waiting") {
      // The window is gone when the browser stops answering on its debugging port.
      gone = (await version()) ? 0 : gone + 1;
      if (gone >= 2) {
        this.state = "closed";
        this.detail = "The sign-in window was closed before you finished.";
        this.socketUrl = "";
        return;
      }
      if (Date.now() > deadline) {
        this.state = "timeout";
        this.detail = "Sign-in took too long, so the window was closed.";
        this.close();
        return;
      }
      try {
        const { cookies } = await cdp<{ cookies: BrowserCookie[] }>(socketUrl, "Storage.getCookies");
        const header = cookies
          .filter((c) => c.domain === domain || c.domain.endsWith(`.${domain}`))
          .map((c) => `${c.name}=${c.value}`)
          .join("; ");
        // Ask Atlas Earth only when the cookies changed, so a page that is still loading is not hammered.
        if (header && header !== tried) {
          tried = header;
          if ((await acceptCookie(this.env, header)) === "ok") {
            this.state = "done";
            this.detail = "";
            this.close();
            return;
          }
        }
      } catch {
        // The window is closing or still loading; the next pass decides.
      }
      await sleep(pollMs);
    }
  }
}
