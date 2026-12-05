/** Everything the page shows, worked out from what the player typed. */
import { DURATION, PASSPORT_TIERS, SRB_EVENT_HOURS, SRB_PARCEL_CAP, US_BOOST_TIERS } from "../config/game";
import type { AppState, Factor, RentInputs, Schedule } from "../models/types";
import type { Atto } from "../utilities/money";
import { resolveRegularBoost } from "./boost";
import { nextPassportTier, passportPercent } from "./passport";
import { basePerSecond, totalCount } from "./rent";
import { regularDayFactor, scheduleFactor, srbMultiplierFactor } from "./schedule";
import { factorToNumber, multiplierFactor, multiply, passportFactor, rent, UNIT } from "./segments";

export type PeriodId = "day" | "week" | "month" | "year";
export const PERIODS: { id: PeriodId; label: string }[] = [
  { id: "day", label: "Day" },
  { id: "week", label: "Week" },
  { id: "month", label: "Month" },
  { id: "year", label: "Year" },
];

const YEAR_DAYS = 365;

/** Rent for a day, a week, an average month (a year ÷ 12) and a 365-day year at one average multiplier. */
export function periodAmounts(inputs: RentInputs, factor: Factor): Record<PeriodId, Atto> {
  const year = rent(inputs, YEAR_DAYS * DURATION.day, factor);
  return {
    day: rent(inputs, DURATION.day, factor),
    week: rent(inputs, 7 * DURATION.day, factor),
    month: year / 12n,
    year,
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
  const totalFactor = scheduleFactor(schedule, YEAR_DAYS);
  const noAds = periodAmounts(inputs, UNIT);
  const withBoosts = periodAmounts(inputs, withBoostsFactor);
  const total = periodAmounts(inputs, totalFactor);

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
    /** What the page leads with: boosts, plus SRB events when they are on. */
    total,
    noAds,
    withBoosts,
    srbExtraYear: total.year - withBoosts.year,
    /** What SRB events earn on their own: one event, a month of them, a year of them. */
    srb: { event: srbEvent, month: srbMonth, year: srbMonth * 12n, hoursPerMonth: schedule.srbEnabled ? state.srbEventsPerMonth * SRB_EVENT_HOURS : 0 },
    /** Average multiplier of the total, including passport. */
    effective: factorToNumber(multiply(totalFactor, passportFactor(passport))),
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
      normal: spans(inputs, withBoostsFactor),
      effective: factorToNumber(multiply(srbFactor, passportFactor(passport))),
    },
  };
}

export type Results = ReturnType<typeof calculate>;
