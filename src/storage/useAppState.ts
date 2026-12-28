/** The player's saved inputs, shared by every page: loaded once, saved on change, theme applied, synced to the account. */
import type { User } from "firebase/auth";
import { useEffect, useMemo, useRef, useState } from "react";
import { subscribeAuth } from "../backend/auth";
import { calculate } from "../engine";
import type { AppState } from "../models/types";
import { CLOUD_READY, loadCloudProfile, saveCloudState } from "./cloud-profile";
import { loadState, loadStateUpdatedAt, saveState, saveStateUpdatedAt } from "./persist";
import { captureMonth } from "./profile";
import { detectBoostRegion, sanitizeState } from "./state";

/** True when the saved inputs hold something the player typed. */
const hasData = (state: AppState) =>
  state.badges > 0 || state.bucksOwned > 0 || Object.values(state.counts).some((n) => n > 0);

export function useAppState() {
  const [state, setState] = useState<AppState>(loadState);
  // When these inputs last changed here (epoch ms). Sent with the cloud copy so the newer copy wins.
  const updatedAt = useRef<number>(typeof window === "undefined" ? 0 : loadStateUpdatedAt());
  const set = (changes: Partial<AppState>) => {
    updatedAt.current = Date.now();
    saveStateUpdatedAt(updatedAt.current);
    setState((s) => ({ ...s, ...changes }));
  };
  const r = useMemo(() => calculate(state), [state]);
  const dark = state.theme !== "light";

  useEffect(() => saveState(state), [state]);

  /* ------------------------------------------------------------- cloud sync of the saved inputs */

  const [user, setUser] = useState<User | null>(null);
  const stateRef = useRef(state);
  stateRef.current = state;
  const remoteReady = useRef(false);
  const pushedJson = useRef("");

  // Watch the signed-in account. Anonymous sessions from the first cloud version count as signed out.
  useEffect(() => {
    if (!CLOUD_READY) return;
    return subscribeAuth((next) => setUser(next && !next.isAnonymous ? next : null));
  }, []);

  // On sign-in: take the cloud copy when it is newer (or this device has nothing typed yet); otherwise send this one.
  useEffect(() => {
    if (!CLOUD_READY || !user) return;
    let alive = true;
    remoteReady.current = false;
    loadCloudProfile(user.uid)
      .then((cloud) => {
        if (!alive) return;
        const remoteAt = cloud?.stateUpdatedAt ?? 0;
        const localJson = JSON.stringify(stateRef.current);
        if (cloud?.state && (remoteAt > updatedAt.current || !hasData(stateRef.current))) {
          const adopted = sanitizeState(cloud.state);
          // Cloud copies from before the location picker have no region: pick one from the browser.
          if (!cloud.state || typeof cloud.state !== "object" || typeof (cloud.state as Record<string, unknown>).boostRegion !== "string") {
            adopted.boostRegion = detectBoostRegion();
          }
          updatedAt.current = remoteAt;
          saveStateUpdatedAt(remoteAt);
          pushedJson.current = JSON.stringify(adopted);
          saveState(adopted);
          setState(adopted);
        } else if (!cloud?.state || remoteAt < updatedAt.current) {
          // This device holds newer inputs, or the cloud has none yet: send them up.
          pushedJson.current = localJson;
          if (updatedAt.current === 0) {
            updatedAt.current = Date.now();
            saveStateUpdatedAt(updatedAt.current);
          }
          saveCloudState(user.uid, stateRef.current, updatedAt.current).catch(() => undefined);
        } else {
          pushedJson.current = localJson;
        }
        remoteReady.current = true;
      })
      .catch(() => {
        if (alive) remoteReady.current = true;
      });
    return () => {
      alive = false;
    };
  }, [user]);

  // After sign-in: push each change to the cloud, a short beat after the player stops changing it.
  useEffect(() => {
    if (!CLOUD_READY || !user || !remoteReady.current) return;
    const json = JSON.stringify(state);
    if (json === pushedJson.current) return;
    const uid = user.uid;
    const at = updatedAt.current;
    const timer = window.setTimeout(() => {
      pushedJson.current = json;
      saveCloudState(uid, state, at).catch(() => undefined);
    }, 700);
    return () => window.clearTimeout(timer);
  }, [state, user]);

  /* ------------------------------------------------------------- month log + theme */

  // Keep the rolling month-end snapshot fresh, and roll the old month into the profile when a new month starts.
  useEffect(() => {
    captureMonth({
      parcels: r.totalParcels,
      counts: { ...state.counts },
      badges: state.badges,
      bucks: state.bucksOwned,
      rentMonth: r.withBoosts.month.toString(),
    });
  }, [state.counts, state.badges, state.bucksOwned, r]);
  useEffect(() => {
    const run = () =>
      captureMonth({
        parcels: r.totalParcels,
        counts: { ...state.counts },
        badges: state.badges,
        bucks: state.bucksOwned,
        rentMonth: r.withBoosts.month.toString(),
      });
    const timer = window.setInterval(run, 5 * 60 * 1000);
    const wake = () => {
      if (document.visibilityState === "visible") run();
    };
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("focus", wake);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("focus", wake);
    };
    // Run once on mount with the first values; later changes go through the effect above.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = state.theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#060708" : "#f4f4f1");
  }, [state.theme, dark]);

  const toggleTheme = () => set({ theme: dark ? "light" : "dark" });
  return { state, set, r, dark, toggleTheme };
}
