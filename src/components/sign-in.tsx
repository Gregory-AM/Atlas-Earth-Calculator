/**
 * Signing in. There is no dialog: "Sign in" asks the helper (on the player's own computer) to pop out a browser window
 * on Atlas Earth's own sign-in page. The player signs in there however they normally do (password, the PIN from their
 * phone, Google, Facebook or Apple); the helper picks the session up from that window, checks it with Atlas Earth,
 * keeps it, and closes the window. A small note at the bottom of the page says how it is going.
 */
import { Info, LoaderCircle, LogIn, X } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { connectUrl, proxyAnswers, signInProgress, startSignIn, submitCookie, type SignInState } from "../leaderboard/auth";
import { API_BASE, LOCAL_PROXY, canSignIn, helperSignIn, isHosted, isMobile, setLocalProxy, sharedSession } from "../leaderboard/client";
import { useCredentialStatus } from "./use-credential-status";
import { cx } from "./ui";

/** Set before a reload so the window opens by itself once the page is talking to the helper. */
const REOPEN_KEY = "ae-open-signin";
const POLL_MS = 1500;

const PROBLEMS: Partial<Record<SignInState, string>> = {
  closed: "The sign-in window was closed before you finished.",
  timeout: "Sign-in took too long, so the window was closed.",
  "no-browser": "No Edge or Chrome could be found on this computer. Set ATLAS_BROWSER to its path and restart the helper.",
  unsupported: "The helper running on this computer is an older copy. Close it, run npm run proxy again, then try again.",
  unreachable: "The helper could not be reached. Is `npm run proxy` running?",
};

/** What the page shows about signing in. One flow for the whole page, however many Sign in buttons there are. */
type Flow = { kind: "idle" } | { kind: "connect" } | { kind: "waiting" } | { kind: "problem"; text: string } | { kind: "info"; text: string };

let flow: Flow = { kind: "idle" };
const listeners = new Set<() => void>();
const set = (next: Flow) => {
  flow = next;
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
const useFlow = () => useSyncExternalStore(subscribe, () => flow);

let timer: number | undefined;

function stopWatching() {
  window.clearInterval(timer);
  timer = undefined;
}

function apply(next: { state: SignInState; detail: string }) {
  if (next.state === "done") {
    stopWatching();
    // A shared-session page reads saved parcels, so nothing there changes; the session is for collecting more of them.
    if (sharedSession && helperSignIn) set({ kind: "info", text: "Signed in. The session is saved on this computer. Run npm run parcels:collect to save parcels for the site, then npm run pages:deploy." });
    else location.reload(); // so the map and board ask again with the new session
  } else if (next.state === "waiting") {
    set({ kind: "waiting" });
  } else if (next.state === "idle") {
    stopWatching();
    set({ kind: "idle" });
  } else {
    stopWatching();
    set({ kind: "problem", text: PROBLEMS[next.state] ?? (next.detail || "The sign-in window could not be opened.") });
  }
}

/** Pops out Atlas Earth's sign-in window and watches it until the player is signed in. */
async function signIn() {
  // The owner, on a page open on this computer: the helper opens Atlas Earth's sign-in, whatever feed the page reads from.
  if (helperSignIn && (sharedSession || isHosted)) {
    set({ kind: "waiting" });
    stopWatching();
    apply(await startSignIn(false));
    if (flow.kind === "waiting") timer = window.setInterval(() => void signInProgress().then(apply), POLL_MS);
    return;
  }
  // A hosted site: the player signs in on Atlas Earth's own page, then gives this site their session, which is kept
  // encrypted on their browser only (see server/visitor.ts). No password or PIN ever reaches this site.
  if (isHosted && !sharedSession) {
    set({ kind: "connect" });
    return;
  }
  if (sharedSession) {
    set({ kind: "info", text: "Live data is already on for everyone, so there is nothing to sign in to. Signing in as yourself, for your own parcels, will come with Atlas Earth's sign-in." });
    return;
  }
  // Otherwise signing in is the helper on this computer, which pops out a browser window on Atlas Earth's own page.
  if (isMobile) {
    set({ kind: "info", text: sharedSession ? "Live data is already on for everyone, so there is nothing to sign in to. Signing in as yourself, for your own parcels, will come with Atlas Earth's sign-in." : "Sign-in on a phone isn't available yet. The saved leaderboard and parcels are shown." });
    return;
  }
  if (!API_BASE || isHosted) {
    // Not connected to the helper yet: switch the page to the one on this computer, then come back here after the reload.
    set({ kind: "waiting" });
    const found = await proxyAnswers(LOCAL_PROXY);
    if (found !== "ok") {
      set({
        kind: sharedSession ? "info" : "problem",
        text:
          found === "old"
            ? `Something is running at ${LOCAL_PROXY}, but it is an older copy of the helper. Close it, run npm run proxy again, then try again.`
            : `${sharedSession ? "This site already shows live data to everyone. To sign in with your own Atlas Earth account, start " : "Start "}the helper first: in a terminal in the project folder run npm run proxy, then try again.`,
      });
      return;
    }
    setLocalProxy(true);
    try {
      sessionStorage.setItem(REOPEN_KEY, "1");
    } catch {
      // Without storage the player just clicks Sign in again after the reload.
    }
    location.reload();
    return;
  }
  set({ kind: "waiting" });
  stopWatching();
  apply(await startSignIn(false));
  if (flow.kind === "waiting") timer = window.setInterval(() => void signInProgress().then(apply), POLL_MS);
}

/** A dialog that takes the visitor's own Atlas Earth session. Rendered once, by the map page. */
function ConnectDialog({ onClose, oauth }: { onClose: () => void; oauth: boolean }) {
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    const key = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [onClose]);

  const connect = async () => {
    const cookie = value.trim();
    if (!cookie || busy) return;
    setBusy(true);
    setProblem(null);
    const result = await submitCookie(cookie);
    if (result === "ok") {
      location.reload(); // so the map and the board ask again with this session
      return;
    }
    setBusy(false);
    setProblem(
      result === "rejected"
        ? "Atlas Earth refused this session. Sign in again, then copy a new Cookie value."
        : result === "invalid"
          ? "That does not look like a cookie. Copy the whole value, with its equals signs."
          : result === "disabled"
            ? "Sign-in is turned off on this server."
            : "The sign-in service could not be reached. Try again in a moment.",
    );
  };

  return (
    <div className="fixed inset-0 z-[110] grid place-items-center bg-black/55 p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="connect-title"
        onClick={(event) => event.stopPropagation()}
        className="map-glass w-[min(94vw,520px)] p-4 animate-fade-in"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 id="connect-title" className="text-[15px] font-semibold tracking-[-0.02em] text-fg">
              Sign in with Atlas Earth
            </h2>
            <p className="mt-1 text-[12px] leading-relaxed text-muted">Your own account reads the live map, anywhere in the world.</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="-mr-1 -mt-1 grid size-8 shrink-0 place-items-center rounded-[6px] text-muted hover:bg-elevated hover:text-fg"
          >
            <X className="size-4" />
          </button>
        </div>

        {oauth ? (
          <>
            <a href={connectUrl()} className={cx(primary, "mt-3 w-full px-4 text-[13.5px]")}>
              <LogIn className="size-4" /> Sign in with Atlas Earth
            </a>
            <p className="mt-2 text-[11px] leading-snug text-subtle">You sign in on Atlas Earth's own page. Your password and phone PIN never reach this site.</p>
          </>
        ) : (
          <p className="mt-3 rounded-[6px] bg-inset p-2.5 text-[12px] leading-relaxed text-muted shadow-[inset_0_0_0_1px_var(--c-line)]">
            Atlas Earth has not approved sign-in for this site yet. Until it does, connect with a copied session below.
          </p>
        )}

        <details open={!oauth} className={oauth ? "mt-3 rounded-[6px] bg-inset px-2.5 py-2 shadow-[inset_0_0_0_1px_var(--c-line)]" : undefined}>
          <summary className={oauth ? "cursor-pointer select-none text-[12px] text-muted hover:text-fg" : "hidden"}>Use a copied session instead</summary>

        {isMobile ? (
          <p className="mt-2 text-[12px] leading-snug text-warn">A phone has no browser developer tools, so these steps need a computer. On a phone the saved parcels are shown.</p>
        ) : null}

        <ol className="mt-3 space-y-1.5 text-[12px] leading-relaxed text-muted">
          <li>
            <span className="font-mono text-fg">1.</span> Open{" "}
            <a href="https://app.atlasearth.com/" target="_blank" rel="noreferrer" className="text-fg underline decoration-line-strong underline-offset-2">
              app.atlasearth.com
            </a>{" "}
            and sign in.
          </li>
          <li>
            <span className="font-mono text-fg">2.</span> Press <kbd className="font-mono text-fg">F12</kbd>, open the Network tab, then reload that page.
          </li>
          <li>
            <span className="font-mono text-fg">3.</span> Click a request whose name starts with <code className="font-mono text-fg">api</code>, then under Request Headers copy the whole <code className="font-mono text-fg">Cookie</code> value.
          </li>
          <li>
            <span className="font-mono text-fg">4.</span> Paste it here and press Connect.
          </li>
        </ol>

        <textarea
          value={value}
          onChange={(event) => setValue(event.target.value)}
          rows={4}
          spellCheck={false}
          autoComplete="off"
          aria-label="Atlas Earth Cookie value"
          placeholder="Cookie: ..."
          className="mt-3 w-full resize-none rounded-[6px] bg-inset p-2.5 font-mono text-[11px] leading-relaxed text-fg shadow-[inset_0_0_0_1px_var(--c-line)] placeholder:text-subtle focus:shadow-[inset_0_0_0_1px_var(--c-accent)] focus:outline-none"
        />
        {problem ? (
          <p role="alert" className="mt-2 text-[12px] leading-snug text-warn">
            {problem}
          </p>
        ) : null}
        <p className="mt-2 text-[11px] leading-snug text-subtle">
          The session is stored encrypted on this site, in a cookie that only this browser sends. Sign out deletes it. Your password and phone PIN stay on Atlas Earth's page.
        </p>

        <div className="mt-3 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 items-center justify-center rounded-[6px] px-3 text-[12.5px] font-medium text-muted transition-colors hover:bg-elevated hover:text-fg"
          >
            Cancel
          </button>
          <button type="button" onClick={() => void connect()} disabled={busy || !value.trim()} className={cx(primary, "h-9 px-3.5 text-[12.5px]")}>
            {busy ? <LoaderCircle className="size-3.5 animate-spin" /> : <LogIn className="size-3.5" />} {busy ? "Checking…" : "Connect"}
          </button>
        </div>
        </details>
      </div>
    </div>
  );
}

/** The sign-in window's note, and the dialog that takes a session. Rendered once, by the map page. */
export function SignInNote() {
  const current = useFlow();
  const status = useCredentialStatus();
  useEffect(() => stopWatching, []);
  if (current.kind === "idle") return null;
  if (current.kind === "connect") {
    const oauth = status !== null && status !== "unreachable" && status.oauth === true;
    return createPortal(<ConnectDialog onClose={() => set({ kind: "idle" })} oauth={oauth} />, document.body);
  }
  return createPortal(
    <div role={current.kind === "problem" ? "alert" : "status"} className="map-glass fixed bottom-[6rem] left-1/2 sm:bottom-16 z-[100] flex w-[min(92vw,460px)] -translate-x-1/2 items-start gap-3 px-4 py-3 text-[12.5px] leading-relaxed text-fg animate-fade-in">
      {current.kind === "waiting" ? <LoaderCircle className="mt-0.5 size-4 shrink-0 animate-spin text-muted" /> : current.kind === "info" ? <Info className="mt-0.5 size-4 shrink-0 text-muted" /> : <LogIn className="mt-0.5 size-4 shrink-0 text-gold" />}
      <p className="min-w-0 flex-1">{current.kind === "waiting" ? "Sign in on Atlas Earth in the window that just opened. Password, phone PIN, Google, Facebook or Apple all work. This page carries on by itself." : current.text}</p>
      <button
        type="button"
        aria-label={current.kind === "waiting" ? "Stop waiting" : "Dismiss"}
        onClick={() => {
          stopWatching();
          set({ kind: "idle" });
        }}
        className="-mr-1.5 -mt-1 grid size-8 shrink-0 place-items-center rounded-[6px] text-muted hover:bg-elevated hover:text-fg"
      >
        <X className="size-4" />
      </button>
    </div>,
    document.body,
  );
}

const button = "inline-flex h-10 items-center justify-center gap-2 rounded-[6px] px-4 text-[13.5px] font-semibold transition-transform disabled:cursor-not-allowed disabled:opacity-50";
const primary = cx(button, "tone-normal bg-gradient-to-r from-[var(--tone)] to-[var(--tone-2)] text-on-tone hover:-translate-y-px");

export function SignInButton({ label = "Sign in", className, shrink = false }: { label?: string; className?: string; shrink?: boolean }) {
  const current = useFlow();
  // After the page switched to the helper, open the window without another click.
  useEffect(() => {
    try {
      if (sessionStorage.getItem(REOPEN_KEY)) {
        sessionStorage.removeItem(REOPEN_KEY);
        void signIn();
      }
    } catch {
      // No storage, no auto-open.
    }
  }, []);
  const waiting = current.kind === "waiting";
  if (!canSignIn) return null; // the published shared-session site has nothing to sign in to
  return (
    <button type="button" onClick={() => void signIn()} disabled={waiting} className={className ?? cx(primary, "pointer-events-auto h-8 px-3 text-[12px]")}>
      {waiting ? <LoaderCircle className="size-3.5 animate-spin" /> : <LogIn className="size-3.5" />} <span className={shrink ? "hidden sm:inline" : undefined}>{waiting ? "Signing in…" : label}</span>
    </button>
  );
}
