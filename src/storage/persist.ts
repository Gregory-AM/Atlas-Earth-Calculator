/** Saves what the player typed in this browser, so it is there next visit. */
import { STORAGE_KEY } from "../config/game";
import type { AppState } from "../models/types";
import { createDefaultState, detectBoostRegion, sanitizeState } from "./state";

const UPDATED_KEY = "ae-state-updated-v1";

export function loadState(): AppState {
  try {
    const text = localStorage.getItem(STORAGE_KEY);
    if (!text) return { ...createDefaultState(), boostRegion: detectBoostRegion() };
    const raw: unknown = JSON.parse(text);
    const state = sanitizeState(raw);
    // Saves from before the location picker have no region: pick one from the browser.
    if (!raw || typeof raw !== "object" || typeof (raw as Record<string, unknown>).boostRegion !== "string") {
      state.boostRegion = detectBoostRegion();
    }
    return state;
  } catch {
    return { ...createDefaultState(), boostRegion: detectBoostRegion() };
  }
}

export function saveState(state: AppState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Private browsing or full storage: the calculator still works, it just won't remember.
  }
}

/** When the saved inputs last changed in this browser (epoch ms). 0 = never changed here. */
export function loadStateUpdatedAt(): number {
  try {
    const n = Number(localStorage.getItem(UPDATED_KEY));
    return Number.isFinite(n) && n > 0 ? n : 0;
  } catch {
    return 0;
  }
}

export function saveStateUpdatedAt(at: number): void {
  try {
    localStorage.setItem(UPDATED_KEY, String(at));
  } catch {
    // Storage blocked: the cloud copy still keeps its own timestamp.
  }
}
