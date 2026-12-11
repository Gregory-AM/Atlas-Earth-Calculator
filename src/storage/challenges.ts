/** Challenge marks, saved in this browser. Tickets expire at month end, so a new month starts blank. */
import type { Mark } from "../config/challenges";

const KEY = "atlas-earth-challenges:v1";

export interface ChallengeSave {
  month: string;
  marks: Record<string, Mark>;
}

export const currentMonth = (date = new Date()) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
export const markKey = (challengeId: string, level: number) => `${challengeId}:${level}`;

export function loadChallenges(): ChallengeSave {
  const empty = { month: currentMonth(), marks: {} };
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (!raw || raw.month !== empty.month || typeof raw.marks !== "object" || !raw.marks) return empty;
    const marks: Record<string, Mark> = {};
    for (const [k, v] of Object.entries(raw.marks)) if (v === 1 || v === 2) marks[k] = v;
    return { month: empty.month, marks };
  } catch {
    return empty;
  }
}

export function saveChallenges(save: ChallengeSave): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(save));
  } catch {
    // Storage unavailable: tracking still works until the page closes.
  }
}
