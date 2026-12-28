import type { ParcelId } from "../config/game";
import type { Atto } from "../utilities/money";

export type Counts = Record<ParcelId, number>;

/** Exact ratio, used for multipliers so nothing is rounded mid-calculation. */
export interface Factor {
  num: bigint;
  den: bigint;
}

/** Inputs every rent figure is built from. */
export interface RentInputs {
  basePerSecond: Atto;
  passportPercent: number;
}

/** The player's routine, used for every figure. */
export interface Schedule {
  /** Hours a day an ad boost is running (0–24). */
  boostedHoursPerDay: number;
  regularMultiplier: number;
  /** Include expected SRB events. */
  srbEnabled: boolean;
  srbEventsPerYear: number;
  srbEventHours: number;
  /** Hours a day a boost is running during an SRB event (0–24). */
  srbBoostedHoursPerDay: number;
  /** Parcels owned, for the SRB parcel cap. Missing = under the cap. */
  totalParcels?: number;
}

/** Everything the player types in. Saved in the browser. */
export interface AppState {
  version: number;
  counts: Counts;
  badges: number;
  /** Whether the player keeps an ad boost running. */
  boostEnabled: boolean;
  /** Location group for the ad boost tier table (US, CA, MX, EU, ASIA, BR, NORDIC, EE). */
  boostRegion: string;
  boostedHoursPerDay: number;
  /** 32-hour Super Rent Boost events a month, fully boosted; 0 leaves them out. */
  srbEventsPerMonth: number;
  /** Hours a day the player keeps watching the Atlas Bucks ad (one every 20 minutes). */
  bucksHoursPerDay: number;
  /** Atlas Bucks the player wants to earn. */
  bucksGoal: number;
  /** Atlas Bucks the player already has; counted toward the goal. */
  bucksOwned: number;
  /** Explorer Club members get larger daily login bonuses. */
  explorerClub: boolean;
  /** Day (1–90) of the login bonus cycle the player is on today. */
  loginDay: number;
  /** A Super Rent Boost event is running now: show what it earns. */
  srbActive: boolean;
  /** The rent period the calculator headline shows. */
  period: "second" | "hour" | "day" | "week" | "month" | "year";
  /** The span shown while a Super Rent Boost is running. */
  span: "hour" | "day" | "event";
  theme: "dark" | "light";
}
