/** The navbar's account control: "Sign in" when nobody is, and who is signed in (with "Sign out") when someone is. */
import { ChevronDown, LogOut } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { disconnect, forgetCookie, loadMe } from "../leaderboard/auth";
import { API_BASE, canSignIn, helperSignIn, isHosted, proxyChosenByPlayer, setLocalProxy, sharedSession } from "../leaderboard/client";
import type { PlayerStats } from "../leaderboard/types";
import { useCredentialStatus } from "./use-credential-status";
import { SignInButton } from "./sign-in";
import { cx } from "./ui";

const base = "inline-flex h-9 items-center gap-2 rounded-[6px] px-3 text-[13px] font-medium transition-colors shadow-[inset_0_0_0_1px_var(--c-line-strong)]";
const quiet = cx(base, "text-fg hover:bg-elevated");

export function AccountButton() {
  const status = useCredentialStatus();
  const [open, setOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  // Hosted proxy: each player signs in as themselves, so ask who that is (null: nobody yet).
  const [me, setMe] = useState<PlayerStats | null | undefined>(undefined);
  const visitor = status !== null && status !== "unreachable" && status.visitor === true;
  const perPlayer = status !== null && status !== "unreachable" && status.mode === "login";
  useEffect(() => {
    if (!perPlayer || visitor) return;
    const controller = new AbortController();
    loadMe(controller.signal).then(setMe, () => setMe(null));
    return () => controller.abort();
  }, [perPlayer, visitor]);

  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const key = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("keydown", key);
    };
  }, [open]);

  if (!canSignIn) return null;
  // A site that serves everyone from one shared session has nothing to sign in to, except for its owner on their own
  // computer: that session (kept by the helper) is what `npm run parcels:collect` uses to save parcels for everyone.
  // No helper connected: signing in starts with connecting to it.
  if (!API_BASE && !helperSignIn) return <SignInButton label="Sign in" shrink className={cx(quiet, "pointer-events-auto")} />;
  if (status === null) return <span className={cx(base, "pointer-events-none text-subtle")} aria-hidden>…</span>;
  if (status === "unreachable") return <SignInButton label="Sign in" shrink className={cx(quiet, "pointer-events-auto")} />;
  if (perPlayer && !visitor && me === undefined) return <span className={cx(base, "pointer-events-none text-subtle")} aria-hidden>…</span>;

  // On a hosted site only the visitor's own session (or a connected account) counts. On the owner's own computer the
  // helper's session counts, which is what saves parcels for the site.
  const ownsServerSession = !isHosted && status.kind !== "none" && status.state !== "expired";
  const signedIn = status.visitor === true || (perPlayer ? Boolean(me) : ownsServerSession);
  if (!signedIn) {
    const expired = !isHosted && status.state === "expired";
    return <SignInButton label={expired ? "Session expired" : "Sign in"} shrink className={cx(quiet, "pointer-events-auto", expired && "text-warn")} />;
  }

  const signOut = async () => {
    setLeaving(true);
    await (status.visitor === true || !perPlayer ? forgetCookie() : disconnect());
    if (proxyChosenByPlayer) setLocalProxy(false); // back to the site's own feed
    location.reload();
  };

  return (
    <div ref={box} className="relative">
      <button type="button" onClick={() => setOpen(!open)} aria-haspopup="menu" aria-expanded={open} className={quiet}>
        <span className="size-2 rounded-full bg-[#3ecf8e]" aria-hidden />
        <span className="hidden max-w-[10rem] truncate sm:inline">{perPlayer && me ? me.name : "Signed in"}</span>
        <ChevronDown className={cx("size-3.5 text-muted transition-transform", open && "rotate-180")} />
      </button>
      {open ? (
        <div role="menu" className="map-glass absolute right-0 top-full z-50 mt-2 w-[230px] p-2 animate-fade-in">
          <p className="px-2.5 pb-2 pt-1.5 text-[12px] leading-relaxed text-muted">
            {sharedSession
              ? "Signed in to Atlas Earth on this computer. npm run parcels:collect uses this session."
              : status.visitor === true
                ? "Signed in with your own Atlas Earth account. The live map and leaderboards use it, and nobody else sees it."
                : "Signed in to Atlas Earth. Live parcels and leaderboards use your session."}
          </p>
          <button type="button" role="menuitem" onClick={signOut} disabled={leaving} className="flex h-9 w-full items-center gap-2 rounded-[6px] px-2.5 text-[13px] font-medium text-fg hover:bg-elevated disabled:opacity-50">
            <LogOut className="size-4 text-muted" /> {leaving ? "Signing out…" : "Sign out"}
          </button>
        </div>
      ) : null}
    </div>
  );
}
