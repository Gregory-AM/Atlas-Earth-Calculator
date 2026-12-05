/**
 * The player's routine turned into an average multiplier.
 *
 * Regular day:  boosted hours × regular boost + the other hours × 1.
 * SRB day:      boosted hours × 50 (first 150,000 parcels) + the other hours × 1.
 * Year:         regular days, with the expected SRB event hours replacing the same hours of a regular day.
 */
import { DURATION, SRB_MULTIPLIER, SRB_PARCEL_CAP } from "../config/game";
import type { Factor, Schedule } from "../models/types";
import { add, clamp, hoursToMs, multiplierFactor, reduce, scale, subtract, UNIT, weightedFactor } from "./segments";

/** Average multiplier of a day with `boostedHours` at `multiplier` and the rest unboosted. */
export function dayFactor(boostedHours: number, multiplier: number | Factor): Factor {
  const boosted = hoursToMs(clamp(boostedHours, 0, 24));
  return weightedFactor([
    { ms: boosted, factor: typeof multiplier === "number" ? multiplierFactor(multiplier) : multiplier },
    { ms: DURATION.day - boosted, factor: UNIT },
  ]);
}

export const regularDayFactor = (schedule: Schedule): Factor => dayFactor(schedule.boostedHoursPerDay, schedule.regularMultiplier);

/**
 * The boost during an SRB event. Only the first 150,000 parcels earn 50×; parcels past that keep the
 * regular boost. Parcels are taken as an even mix of the portfolio, so the result is a weighted average.
 */
export function srbMultiplierFactor(totalParcels: number | undefined, regularMultiplier: number): Factor {
  const total = Math.max(0, Math.floor(totalParcels ?? 0));
  if (total <= SRB_PARCEL_CAP) return multiplierFactor(SRB_MULTIPLIER);
  const capped = BigInt(SRB_PARCEL_CAP) * BigInt(SRB_MULTIPLIER * 1000);
  const rest = BigInt(total - SRB_PARCEL_CAP) * BigInt(Math.round(clamp(regularMultiplier, 0, 10_000) * 1000));
  return reduce({ num: capped + rest, den: BigInt(total) * 1000n });
}

export const srbDayFactor = (schedule: Schedule): Factor =>
  dayFactor(schedule.srbBoostedHoursPerDay, srbMultiplierFactor(schedule.totalParcels, schedule.regularMultiplier));

/** Average multiplier over a year (or any long period): the regular day plus the expected SRB events. */
export function scheduleFactor(schedule: Schedule, yearDays = 365): Factor {
  const regular = regularDayFactor(schedule);
  if (!schedule.srbEnabled) return regular;
  const events = BigInt(Math.round(clamp(schedule.srbEventsPerYear, 0, 365) * 1000));
  const eventMs = BigInt(hoursToMs(schedule.srbEventHours));
  const yearMs = BigInt(Math.round(clamp(yearDays, 1, 366)) * DURATION.day);
  // Share of the year spent in SRB events, capped at the whole year.
  const share: Factor = events * eventMs >= 1000n * yearMs ? UNIT : { num: events * eventMs, den: 1000n * yearMs };
  return add(regular, scale(subtract(srbDayFactor(schedule), regular), share.num, share.den));
}
