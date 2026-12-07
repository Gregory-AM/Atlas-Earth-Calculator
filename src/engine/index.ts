/** Everything the page shows, worked out from what the player typed. */
import { DURATION, PASSPORT_TIERS, SRB_EVENT_HOURS, SRB_PARCEL_CAP, US_BOOST_TIERS } from "../config/game";
import type { AppState, Factor, RentInputs, Schedule } from "../models/types";
import type { Atto } from "../utilities/money";
import { resolveRegularBoost } from "./boost";
import { nextPassportTier, passportPercent } from "./passport";
import { basePerSecond, totalCount } from "./rent";
import { regularDayFactor, scheduleFactor, srbMultiplierFactor } from "./schedule";
import { factorToNumber, multiplierFactor, multiply, passportFactor, rent, UNIT } from "./segments";

export type PeriodId = "second" | "hour" | "day" | "week" | "month" | "year";
export const PERIODS: { id: PeriodId; label: string }[] = [
  { id: "second", label: "Second" },
  { id: "hour", label: "Hour" },
  { id: "day", label: "Day (24 h)" },
  { id: "week", label: "Week (7 days)" },
  { id: "month", label: "Month (30 days)" },
  { id: "year", label: "Year (365 days)" },
];

const MONTH_DAYS = 30;
const YEAR_DAYS = 365;

/**
 * Plain rent for each period. A second and an hour use the rate while the boost is running (what the
 * game's counter shows); a day and longer use the daily routine (boosted hours at the boost, the rest
 * at 1×). With a boost running all 24 hours the two are the same.
 */
export function periodAmounts(inputs: RentInputs, running: Factor, day: Factor): Record<PeriodId, Atto> {
  return {
    second: rent(inputs, DURATION.second, running),
    hour: rent(inputs, DURATION.hour, running),
    day: rent(inputs, DURATION.day, day),
    week: rent(inputs, 7 * DURATION.day, day),
    month: rent(inputs, MONTH_DAYS * DURATION.day, day),
    year: rent(inputs, YEAR_DAYS * DURATION.day, day),
  };
}

export type SpanId = "hour" | "day" | "event";
export const SPANS: { id: SpanId; label: string }[] = [
  { id: "hour", label: "Hour" },
  { id: "day", label: "Day (24 h)" },
  { id: "event", label: `Whole event (${SRB_EVENT_HOURS} h)` },
];

/** Rent over an hour, a day and one SRB event at one average multiplier. */
export function spans(inputs: RentInputs, factor: Factor): Record<SpanId, Atto> {
  return {
    hour: rent(inputs, DURATION.hour, factor),
    day: rent(inputs, DURATION.day, factor),
    event: rent(inputs, SRB_EVENT_HOURS * DURATION.hour, factor),
  };
}

export function buildSchedule(state: AppState, regularMultiplier: number, totalParcels: number): Schedule {
  // No boost running means nothing to boost during an SRB event either.
  const hours = state.boostEnabled ? state.boostedHoursPerDay : 0;
  return {
    boostedHoursPerDay: hours,
    regularMultiplier,
    srbEnabled: state.boostEnabled && state.srbEventsPerMonth > 0,
    srbEventsPerYear: state.srbEventsPerMonth * 12,
    srbEventHours: SRB_EVENT_HOURS,
    // Players keep the boost running for the whole event.
    srbBoostedHoursPerDay: state.boostEnabled ? 24 : 0,
    totalParcels,
  };
}

export function calculate(state: AppState) {
  const totalParcels = totalCount(state.counts);
  const regular = resolveRegularBoost(US_BOOST_TIERS, totalParcels);
  const passport = passportPercent(PASSPORT_TIERS, state.badges);
  const inputs: RentInputs = { basePerSecond: basePerSecond(state.counts), passportPercent: passport };
  const schedule = buildSchedule(state, regular.multiplier, totalParcels);

  const withBoostsFactor = regularDayFactor(schedule);
  const runningFactor = schedule.boostedHoursPerDay > 0 ? multiplierFactor(regular.multiplier) : UNIT;
  const noAds = periodAmounts(inputs, UNIT, UNIT);
  const withBoosts = periodAmounts(inputs, runningFactor, withBoostsFactor);
  // A year with SRB events: their hours at 50× in place of the same hours of a normal day.
  const yearWithSrb = rent(inputs, YEAR_DAYS * DURATION.day, scheduleFactor(schedule, YEAR_DAYS));

  // Rent earned during SRB events alone: every event hour boosted at 50× (first 150,000 parcels).
  const srbFactor = srbMultiplierFactor(totalParcels, regular.multiplier);
  const srbEvent = schedule.srbEnabled ? rent(inputs, SRB_EVENT_HOURS * DURATION.hour, srbFactor) : 0n;
  const srbMonth = srbEvent * BigInt(Math.round(state.srbEventsPerMonth));

  return {
    totalParcels,
    regular,
    passport,
    nextPassport: nextPassportTier(PASSPORT_TIERS, state.badges),
    schedule,
    noAds,
    /** Plain math with the ad boost, no SRB events. */
    withBoosts,
    yearWithSrb,
    srbExtraYear: yearWithSrb - withBoosts.year,
    /** What SRB events earn on their own: one event, a month of them, a year of them. */
    srb: { event: srbEvent, month: srbMonth, year: srbMonth * 12n, hoursPerMonth: schedule.srbEnabled ? state.srbEventsPerMonth * SRB_EVENT_HOURS : 0 },
    /** Boost multiplier with passport, while a regular boost runs. */
    boostedEffective: factorToNumber(multiply(multiplierFactor(regular.multiplier), passportFactor(passport))),
    srbCapped: totalParcels > SRB_PARCEL_CAP,
    srbMultiplier: factorToNumber(srbFactor),
    /**
     * While an SRB event runs: every hour boosted at 50× (first 150,000 parcels), against the same
     * hours on your normal routine.
     */
    srbNow: {
      srb: spans(inputs, srbFactor),
      normal: { hour: withBoosts.hour, day: withBoosts.day, event: rent(inputs, SRB_EVENT_HOURS * DURATION.hour, withBoostsFactor) },
      effective: factorToNumber(multiply(srbFactor, passportFactor(passport))),
    },
  };
}

export type Results = ReturnType<typeof calculate>;
