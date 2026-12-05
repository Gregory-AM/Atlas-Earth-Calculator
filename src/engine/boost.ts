/** The regular ad boost, from the parcel-count tier. */
import type { BoostTierRow } from "../config/game";

export interface BoostTierInfo {
  multiplier: number;
  /** First and last parcel count of the tier; `to` is null for the top tier. */
  from: number;
  to: number | null;
}

/** The tier for a parcel count. Fewer parcels than the first tier count as the first tier. */
export function boostTierFor(tiers: BoostTierRow[], totalParcels: number): BoostTierInfo {
  const sorted = [...tiers].sort((a, b) => a.minParcels - b.minParcels);
  let index = 0;
  for (let i = 0; i < sorted.length; i++) if (totalParcels >= sorted[i].minParcels) index = i;
  const next = sorted[index + 1];
  return { multiplier: sorted[index].multiplier, from: sorted[index].minParcels, to: next ? next.minParcels - 1 : null };
}

export interface RegularBoost {
  multiplier: number;
  tier: BoostTierInfo;
}

/** The ad boost always follows the parcel count. */
export function resolveRegularBoost(tiers: BoostTierRow[], totalParcels: number): RegularBoost {
  const tier = boostTierFor(tiers, totalParcels);
  return { multiplier: tier.multiplier, tier };
}
