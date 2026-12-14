/**
 * Signing in. There is no dialog: "Sign in" asks the helper (on the player's own computer) to pop out a browser window
 * on Atlas Earth's own sign-in page. The player signs in there however they normally do (password, the PIN from their
 * phone, Google, Facebook or Apple); the helper picks the session up from that window, checks it with Atlas Earth,
 * keeps it, and closes the window. A small note at the bottom of the page says how it is going.
 */
import { Info, LoaderCircle, LogIn, X } from "lucide-react";
import { useEffect, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { proxyAnswers, signInProgress, startSignIn, type SignInState } from "../leaderboard/auth";
import { connectUrl } from "../leaderboard/auth";
import { API_BASE, LOCAL_PROXY, canSignIn, helperSignIn, isHosted, isMobile, setLocalProxy, sharedSession } from "../leaderboard/client";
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

/** What the page shows about the sign-in window. One flow for the whole page, however many Sign in buttons there are. */
type Flow = { kind: "idle" } | { kind: "waiting" } | { kind: "problem"; text: string } | { kind: "info"; text: string };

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
  // A hosted proxy with per-player sign-in: off to Atlas Earth, and back here signed in.
  if (isHosted && !sharedSession) {
    location.href = connectUrl();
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

/** The note about the sign-in window. Rendered once, by the map page. */
export function SignInNote() {
  const current = useFlow();
  useEffect(() => stopWatching, []);
  if (current.kind === "idle") return null;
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
