/**
 * The monthly challenge catalog: every challenge level (what it asks for and how many Challenge Tickets it pays),
 * the ticket goal and the reward tiers. The site bundles the current month as a snapshot and tries to read the
 * live catalog first, so a new month arrives without a deploy when the endpoint exists.
 */
import snapshot from "./challenges.catalog.json";

export type Challenge = {
  id: string;
  name: string;
  level: number;
  requirement: number;
  tickets: number;
  category?: string;
  usaOnly: boolean;
  confirmed?: boolean;
};

export type ChallengeReward = { tickets: number; free: string; premium: string };

export type ChallengeCatalog = {
  schemaVersion: number;
  month: string;
  goal: number;
  challenges: Challenge[];
  rewards: ChallengeReward[];
};

/** Blank (not complete), planned (first tap, gold) or done (second tap, green). */
export type ChallengeState = "" | "planned" | "done";
export type TickState = "planned" | "done";
export type Region = "USA" | "INT";

/** Sparse map: only the challenges with a mark have a key. */
export type TickMap = Partial<Record<string, TickState>>;

const STORAGE_PREFIX = "ae_challenge_";
const REGION_KEY = "locationCValue";

/** The catalog bundled with the site (the current month when this build was made). */
export const CHALLENGE_SNAPSHOT: ChallengeCatalog = snapshot;

export function validateChallengeCatalog(data: unknown): ChallengeCatalog {
  const d = data as Partial<ChallengeCatalog> | null;
  if (
    !d ||
    typeof d !== "object" ||
    !/^\d{4}-(0[1-9]|1[0-2])$/.test(String(d.month)) ||
    !(Number(d.goal) > 0) ||
    !Array.isArray(d.challenges) ||
    !Array.isArray(d.rewards) ||
    !d.challenges.length ||
    !d.rewards.length ||
    !d.challenges.every(
      (x: Challenge) =>
        typeof x.id === "string" &&
        typeof x.name === "string" &&
        Number.isInteger(x.level) &&
        x.level >= 1 &&
        x.level <= 8 &&
        Number.isFinite(x.requirement) &&
        Number.isFinite(x.tickets) &&
        typeof x.usaOnly === "boolean",
    ) ||
    !d.rewards.every((r: ChallengeReward) => Number.isFinite(r.tickets) && typeof r.free === "string" && typeof r.premium === "string")
  ) {
    throw new Error("Invalid challenge data");
  }
  return d as ChallengeCatalog;
}

/** The live catalog when the site serves it, else the bundled snapshot. */
export async function loadChallengeCatalog(): Promise<ChallengeCatalog> {
  try {
    const response = await fetch("/api/v1/challenges.php", { cache: "no-store" });
    if (response.ok) return validateChallengeCatalog(await response.json());
  } catch {
    // No live catalog (or invalid data): keep the bundled snapshot.
  }
  return validateChallengeCatalog(CHALLENGE_SNAPSHOT);
}

export const challengeKey = (month: string, id: string) => `${STORAGE_PREFIX}${month}_${id}`;

/** Add up the visible challenge tickets: completed (green), planned (gold) and the levels marked done. */
export function sumTickets(challenges: Pick<Challenge, "id" | "tickets" | "usaOnly">[], ticks: TickMap, region: Region) {
  let completed = 0;
  let planned = 0;
  let done = 0;
  for (const c of challenges) {
    if (region === "INT" && c.usaOnly) continue;
    const state = ticks[c.id];
    if (state === "done") {
      completed += c.tickets;
      done += 1;
    } else if (state === "planned") planned += c.tickets;
  }
  return { completed, planned, potential: completed + planned, done };
}

/** Read this month's marks. Anything unreadable or unknown counts as not selected. */
export function readTicks(month: string, challenges: Pick<Challenge, "id">[]): TickMap {
  const out: TickMap = {};
  for (const c of challenges) {
    try {
      const value = localStorage.getItem(challengeKey(month, c.id));
      if (value === "planned" || value === "done") out[c.id] = value;
    } catch {
      // Private browsing: the page still works, it just does not remember.
    }
  }
  return out;
}

export function saveTick(month: string, id: string, state: TickState | undefined) {
  try {
    if (state) localStorage.setItem(challengeKey(month, id), state);
    else localStorage.removeItem(challengeKey(month, id));
  } catch {
    // Private browsing: skip saving.
  }
}

export function clearTicks(month: string, challenges: Pick<Challenge, "id">[]) {
  for (const c of challenges) {
    try {
      localStorage.removeItem(challengeKey(month, c.id));
    } catch {
      // Private browsing: nothing to clear.
    }
  }
}

export function readRegion(): Region {
  try {
    return localStorage.getItem(REGION_KEY) === "INT" ? "INT" : "USA";
  } catch {
    return "USA";
  }
}

export function saveRegion(region: Region) {
  try {
    localStorage.setItem(REGION_KEY, region);
  } catch {
    // Private browsing: skip saving.
  }
}
