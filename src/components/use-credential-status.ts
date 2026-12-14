/** The proxy's Atlas Earth credential status, kept fresh while the tab is visible. `null` until the first answer. */
import { useEffect, useState } from "react";
import { loadStatus, type CredentialStatus } from "../leaderboard/auth";
import { API_BASE, helperSignIn } from "../leaderboard/client";

const CHECK_MS = 30_000;

export function useCredentialStatus(): CredentialStatus | "unreachable" | null {
  const [status, setStatus] = useState<CredentialStatus | "unreachable" | null>(null);

  useEffect(() => {
    if (!API_BASE && !helperSignIn) return;
    const controller = new AbortController();
    const check = () => void loadStatus(controller.signal).then((s) => !controller.signal.aborted && setStatus(s));
    check();
    const id = window.setInterval(() => document.visibilityState === "visible" && check(), CHECK_MS);
    document.addEventListener("visibilitychange", check);
    return () => {
      controller.abort();
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", check);
    };
  }, []);

  return status;
}
