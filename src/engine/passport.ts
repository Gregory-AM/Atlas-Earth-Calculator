/** Passport (location badge) rent bonus. Applied once, to boosted and unboosted rent alike. */
import type { PassportTier } from "../config/game";

export function passportPercent(tiers: PassportTier[], badges: number): number {
  let percent = 0;
  for (const tier of [...tiers].sort((a, b) => a.minBadges - b.minBadges)) if (badges >= tier.minBadges) percent = tier.percent;
  return percent;
}

/** The next tier up, or null at the top tier. */
export function nextPassportTier(tiers: PassportTier[], badges: number): PassportTier | null {
  return [...tiers].sort((a, b) => a.minBadges - b.minBadges).find((tier) => tier.minBadges > badges) ?? null;
}
