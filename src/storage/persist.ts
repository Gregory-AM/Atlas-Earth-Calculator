/** Saves what the player typed in this browser, so it is there next visit. */
import { STORAGE_KEY } from "../config/game";
import type { AppState } from "../models/types";
import { createDefaultState, sanitizeState } from "./state";

export function loadState(): AppState {
  try {
    const text = localStorage.getItem(STORAGE_KEY);
    return text ? sanitizeState(JSON.parse(text)) : createDefaultState();
  } catch {
    return createDefaultState();
  }
}

export function saveState(state: AppState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Private browsing or full storage: the calculator still works, it just won't remember.
  }
}
