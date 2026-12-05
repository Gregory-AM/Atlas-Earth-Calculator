/** Base rent: each rarity at its own rate, added up, before any boost or passport. */
import { MAX_PARCELS, PARCEL_IDS, RATES } from "../config/game";
import type { Counts } from "../models/types";
import { parseAtto, type Atto } from "../utilities/money";
import { clamp } from "./segments";

export const emptyCounts = (): Counts => ({ common: 0, rare: 0, epic: 0, legendary: 0 });

export const sanitizeCount = (value: number): number => Math.floor(clamp(value, 0, MAX_PARCELS));

export function totalCount(counts: Partial<Counts>): number {
  return PARCEL_IDS.reduce((sum, id) => sum + sanitizeCount(counts[id] ?? 0), 0);
}

/** Common × rate + rare × rate + epic × rate + legendary × rate, per second, unboosted. */
export function basePerSecond(counts: Counts): Atto {
  return PARCEL_IDS.reduce((sum, id) => sum + BigInt(sanitizeCount(counts[id])) * (parseAtto(RATES[id]) as Atto), 0n);
}
