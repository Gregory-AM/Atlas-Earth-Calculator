/** The player's saved inputs, shared by every page: loaded once, saved on change, theme applied. */
import { useEffect, useMemo, useState } from "react";
import { calculate } from "../engine";
import type { AppState } from "../models/types";
import { loadState, saveState } from "./persist";

export function useAppState() {
  const [state, setState] = useState<AppState>(loadState);
  const set = (changes: Partial<AppState>) => setState((s) => ({ ...s, ...changes }));
  const r = useMemo(() => calculate(state), [state]);
  const dark = state.theme !== "light";

  useEffect(() => saveState(state), [state]);
  useEffect(() => {
    document.documentElement.dataset.theme = state.theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#060708" : "#f4f4f1");
  }, [state.theme, dark]);

  const toggleTheme = () => set({ theme: dark ? "light" : "dark" });
  return { state, set, r, dark, toggleTheme };
}
