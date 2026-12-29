/** The goal planner's own inputs, saved in this browser like the season pass ticks. Shared numbers (balance, ad time, account, login day) come from the main saved state. */
import { BUCKS_RATE, MAX_BUCKS_GOAL } from "../config/game";
import { ratePerDollar } from "../engine/bucks";

export type AdRegion = "us" | "international";

export interface PlannerSaved {
  targetParcels: number;
  months: number;
  adRegion: AdRegion;
  wheelSpinsPerDay: number;
  badgeAbPerDay: number;
  extraAbPerDay: number;
  ladderFree: boolean;
  ladderPass: boolean;
  rentUsd: number;
  rentRate: number;
}

export const PLANNER_STORAGE_KEY = "atlas-earth-goal-planner:v1";

const RATES: number[] = [BUCKS_RATE.base, BUCKS_RATE.monthEnd, BUCKS_RATE.december];

type Raw = Record<string, unknown>;
const obj = (value: unknown): Raw => (value && typeof value === "object" && !Array.isArray(value) ? (value as Raw) : {});
const num = (value: unknown, fallback: number, min = 0, max = Infinity): number => {
  const n = typeof value === "number" ? value : typeof value === "string" && value.trim() !== "" ? Number(value) : NaN;
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};
const bool = (value: unknown, fallback: boolean): boolean => (typeof value === "boolean" ? value : fallback);

export function defaultPlanner(): PlannerSaved {
  return {
    targetParcels: 150,
    months: 6,
    adRegion: "us",
    wheelSpinsPerDay: 5,
    badgeAbPerDay: 0,
    extraAbPerDay: 0,
    ladderFree: true,
    ladderPass: false,
    rentUsd: 0,
    rentRate: ratePerDollar(new Date()),
  };
}

export function sanitizePlanner(input: unknown): PlannerSaved {
  const base = defaultPlanner();
  const raw = obj(input);
  const rate = num(raw.rentRate, base.rentRate, 0, 1_000);
  return {
    targetParcels: Math.floor(num(raw.targetParcels, base.targetParcels, 1, 100_000)),
    months: Math.floor(num(raw.months, base.months, 1, 120)),
    adRegion: raw.adRegion === "international" ? "international" : "us",
    wheelSpinsPerDay: Math.floor(num(raw.wheelSpinsPerDay, base.wheelSpinsPerDay, 0, 50)),
    badgeAbPerDay: Math.floor(num(raw.badgeAbPerDay, base.badgeAbPerDay, 0, MAX_BUCKS_GOAL)),
    extraAbPerDay: Math.floor(num(raw.extraAbPerDay, base.extraAbPerDay, 0, MAX_BUCKS_GOAL)),
    ladderFree: bool(raw.ladderFree, base.ladderFree),
    ladderPass: bool(raw.ladderPass, base.ladderPass),
    rentUsd: num(raw.rentUsd, base.rentUsd, 0, 1_000_000),
    rentRate: RATES.includes(rate) ? rate : base.rentRate,
  };
}

export function loadPlanner(): PlannerSaved {
  try {
    const raw = localStorage.getItem(PLANNER_STORAGE_KEY);
    return raw === null ? defaultPlanner() : sanitizePlanner(JSON.parse(raw));
  } catch {
    return defaultPlanner();
  }
}

export function savePlanner(saved: PlannerSaved): void {
  try {
    localStorage.setItem(PLANNER_STORAGE_KEY, JSON.stringify(saved));
  } catch {
    // Private browsing: the page still works, it just will not remember.
  }
}
