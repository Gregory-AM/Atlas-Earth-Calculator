import { DEFAULT_RATES, DURATIONS, PARCELS, PARCEL_IDS, type ParcelId } from "./config";
import { ATTO_PER_USD, attoToNumber, parseAtto, type Atto } from "./money";
import { DAY_MS, HOUR_MS, dayKey, monthKey, startOfDay, startOfMonth, startOfWeek } from "./time";

/*
 * Every amount here is an exact BigInt of attodollars (1e-18 USD).
 * Multipliers are held as integer thousandths and boost coverage as integer
 * milli-hours, so a boosted or averaged amount is one exact rational
 * product followed by a single floor division at 1e-18 USD.
 */

export type Counts = Record<ParcelId, number>;
export type Rates = Record<ParcelId, Atto>;

export interface RentPreferences {
  monthDays: number;
  yearDays: number;
  /** Optional names shown in period labels, e.g. "December" and "2026". */
  monthName?: string;
  yearName?: string;
}

/** Days in the calendar month and year containing `date` (handles leap years). */
export function calendarPreferences(date: Date = new Date()): Required<RentPreferences> {
  const year = date.getFullYear();
  const month = date.getMonth();
  return {
    monthDays: new Date(year, month + 1, 0).getDate(),
    yearDays: Math.round((Date.UTC(year + 1, 0, 1) - Date.UTC(year, 0, 1)) / 86_400_000),
    monthName: date.toLocaleDateString("en-US", { month: "long" }),
    yearName: String(year),
  };
}

/**
 * How a boost is modelled. `enabled` is always an explicit user choice; with
 * it off every figure is base rent (1×).
 */
export interface BoostModel {
  enabled: boolean;
  /** Multiplier shown in game while the boost runs. */
  multiplier: number;
  /** Hours per day the boost is kept running (0–24). */
  hoursPerDay: number;
}

export const NO_BOOST: BoostModel = { enabled: false, multiplier: 1, hoursPerDay: 0 };

/**
 * A timed boost event, such as the 50× Super Rent Boost. It runs for `hours`
 * from the start of each period; after that rent falls back to the regular
 * boost model.
 */
export interface EventBoost {
  enabled: boolean;
  multiplier: number;
  /** How long the event lasts, in hours. */
  hours: number;
  /** How many events a year to count in week, month and year totals (0 leaves them out). */
  perYear?: number;
}

export const SRB_MAX_PER_YEAR = 365;

/**
 * Regular ad boost by total parcels owned (US). The game lowers the boost as
 * you own more parcels. Not published officially; this is the table players
 * and fan guides agree on, so users can still type their own number.
 */
export const BOOST_TIERS: { minParcels: number; multiplier: number }[] = [
  { minParcels: 0, multiplier: 30 },
  { minParcels: 151, multiplier: 20 },
  { minParcels: 221, multiplier: 15 },
  { minParcels: 291, multiplier: 12 },
  { minParcels: 366, multiplier: 10 },
  { minParcels: 436, multiplier: 8 },
  { minParcels: 546, multiplier: 7 },
  { minParcels: 626, multiplier: 6 },
  { minParcels: 731, multiplier: 5 },
  { minParcels: 876, multiplier: 4 },
  { minParcels: 1101, multiplier: 3 },
  { minParcels: 1501, multiplier: 2 },
];

export interface BoostTier {
  multiplier: number;
  /** First and last parcel count of the tier; `to` is null for the top tier. */
  from: number;
  to: number | null;
}

/** The regular boost tier for a parcel count (0 parcels counts as the first tier). */
export function boostTier(totalParcels: number): BoostTier {
  const total = Math.max(0, Math.floor(Number.isFinite(totalParcels) ? totalParcels : 0));
  let index = 0;
  for (let i = 0; i < BOOST_TIERS.length; i++) if (total >= BOOST_TIERS[i].minParcels) index = i;
  const next = BOOST_TIERS[index + 1];
  return { multiplier: BOOST_TIERS[index].multiplier, from: Math.max(1, BOOST_TIERS[index].minParcels), to: next ? next.minParcels - 1 : null };
}

export const EVENT_MAX_HOURS = 24 * 366;
/** The Super Rent Boost is always exactly 50×. It replaces the regular boost while it runs; the two are never combined. */
export const SRB_MULTIPLIER = 50;
export const NO_EVENT: EventBoost = { enabled: false, multiplier: SRB_MULTIPLIER, hours: 32, perYear: 0 };

export const emptyCounts = (): Counts => ({ common: 0, rare: 0, epic: 0, legendary: 0 });

const clampNumber = (value: number, minimum: number, maximum: number): number =>
  Math.min(maximum, Math.max(minimum, Number.isFinite(value) ? value : minimum));

export const sanitizeCount = (value: number): number =>
  Math.floor(clampNumber(value, 0, 10_000_000));

export function ratesFromStrings(input: Record<ParcelId, string>): Rates {
  const result: Rates = { common: 0n, rare: 0n, epic: 0n, legendary: 0n };
  for (const id of PARCEL_IDS) {
    const parsed = parseAtto(input[id] ?? "");
    const fallback = parseAtto(DEFAULT_RATES[id]) ?? 0n;
    result[id] = parsed !== null && parsed >= 0n ? parsed : fallback;
  }
  return result;
}

/* ---------------------------------------------------------------- boosts */

export const MAX_MULTIPLIER = 10_000;

export function multiplierMilli(multiplier: number): bigint {
  return BigInt(Math.round(clampNumber(multiplier, 1, MAX_MULTIPLIER) * 1000));
}

export function effectiveMultiplier(multiplier: number): number {
  return clampNumber(multiplier, 1, MAX_MULTIPLIER);
}

/**
 * A rate factor as an exact fraction: amount × num / den.
 * For an averaged day: (h·m + (24 − h)·1) / 24.
 */
export interface Factor {
  num: bigint;
  den: bigint;
}

export const UNIT_FACTOR: Factor = { num: 1n, den: 1n };

/** Factor while a boost is running (instantaneous). */
export function boostedFactor(boost: BoostModel): Factor {
  if (!boost.enabled) return UNIT_FACTOR;
  return { num: multiplierMilli(boost.multiplier), den: 1000n };
}

/** Factor averaged over a 24 h day of modelled coverage. */
export function averageFactor(boost: BoostModel): Factor {
  if (!boost.enabled) return UNIT_FACTOR;
  const hoursMilli = BigInt(Math.round(clampNumber(boost.hoursPerDay, 0, 24) * 1000));
  const mult = multiplierMilli(boost.multiplier);
  return {
    num: hoursMilli * mult + (24_000n - hoursMilli) * 1000n,
    den: 24_000n * 1000n,
  };
}

export function factorToNumber(factor: Factor): number {
  return Number(factor.num) / Number(factor.den);
}

export function averageMultiplier(boost: BoostModel): number {
  return factorToNumber(averageFactor(boost));
}

export function applyFactor(amount: Atto, factor: Factor): Atto {
  return (amount * factor.num) / factor.den;
}

/** rate × seconds × factor, exact (seconds must be an integer). */
export function earnSeconds(ratePerSecond: Atto, seconds: number | bigint, factor: Factor = UNIT_FACTOR): Atto {
  const secs = typeof seconds === "bigint" ? seconds : BigInt(Math.max(0, Math.round(seconds)));
  if (secs <= 0n) return 0n;
  return (ratePerSecond * secs * factor.num) / factor.den;
}

/** rate × milliseconds / 1000 × factor, exact to 1e-18 USD. */
export function earnMs(ratePerSecond: Atto, ms: number, factor: Factor = UNIT_FACTOR): Atto {
  if (!Number.isFinite(ms) || ms <= 0) return 0n;
  return (ratePerSecond * BigInt(Math.round(ms)) * factor.num) / (factor.den * 1000n);
}

/* ------------------------------------------------------------- portfolio */

export interface RarityRow {
  id: ParcelId;
  label: string;
  count: number;
  ratePerSecond: Atto;
  perSecond: Atto;
  perDay: Atto;
  shareOfParcels: number;
  shareOfRent: number;
}

export interface PortfolioSummary {
  counts: Counts;
  totalParcels: number;
  /** Σ count × rate, before badge bonus. */
  parcelPerSecond: Atto;
  /** Badge bonus applied to all rent, in percent. */
  bonusPercent: number;
  /** Unboosted rent per second including the badge bonus. */
  basePerSecond: Atto;
  basePerDay: Atto;
  rows: RarityRow[];
}

/* -------------------------------------------------------- passport badges */

/** One passport tier: owning at least `minBadges` gives `percent` extra rent. */
export interface PassportTier {
  minBadges: number;
  percent: number;
}

export interface RentBonus {
  /** Location badges the player owns. */
  badges: number;
  /** Tier table. Configurable in case Atlas Earth changes the passport. */
  tiers: PassportTier[];
  /** Atlas Bucks per badge. */
  badgePrice: number;
}

export const DEFAULT_TIERS: PassportTier[] = [
  { minBadges: 0, percent: 0 },
  { minBadges: 1, percent: 5 },
  { minBadges: 11, percent: 10 },
  { minBadges: 31, percent: 15 },
  { minBadges: 61, percent: 20 },
  { minBadges: 101, percent: 25 },
];

export const DEFAULT_BADGE_PRICE = 200;

export const DEFAULT_BONUS: RentBonus = { badges: 0, tiers: DEFAULT_TIERS, badgePrice: DEFAULT_BADGE_PRICE };

/** Sorted, de-duplicated tiers that always start with a 0-badge tier. */
export function normalizeTiers(tiers: PassportTier[] | undefined): PassportTier[] {
  const clean = (tiers ?? [])
    .filter((t) => Number.isFinite(t.minBadges) && Number.isFinite(t.percent))
    .map((t) => ({ minBadges: Math.floor(clampNumber(t.minBadges, 0, 1_000_000)), percent: clampNumber(t.percent, 0, 1000) }))
    .sort((a, b) => a.minBadges - b.minBadges);
  const unique: PassportTier[] = [];
  for (const tier of clean) {
    if (unique.length && unique[unique.length - 1].minBadges === tier.minBadges) unique[unique.length - 1] = tier;
    else unique.push(tier);
  }
  if (!unique.length || unique[0].minBadges > 0) unique.unshift({ minBadges: 0, percent: 0 });
  return unique;
}

function tierIndexFor(badges: number, tiers: PassportTier[]): number {
  let index = 0;
  for (let i = 0; i < tiers.length; i += 1) if (badges >= tiers[i].minBadges) index = i;
  return index;
}

/** Bonus percent for a badge count. The single source of truth for the passport bonus. */
export function bonusPercent(bonus: RentBonus | undefined): number {
  if (!bonus) return 0;
  const tiers = normalizeTiers(bonus.tiers);
  const badges = Math.floor(clampNumber(bonus.badges, 0, 1_000_000));
  return tiers[tierIndexFor(badges, tiers)].percent;
}

/** Passport multiplier 1 + percent/100, exact to 0.01%. */
export function bonusFactor(bonus: RentBonus | undefined): Factor {
  return { num: 10_000n + BigInt(Math.round(bonusPercent(bonus) * 100)), den: 10_000n };
}

export interface TierProgress extends PassportTier {
  index: number;
  reached: boolean;
  current: boolean;
  badgesNeeded: number;
  bucksNeeded: number;
}

export interface PassportStatus {
  badges: number;
  percent: number;
  tierIndex: number;
  tierCount: number;
  next: TierProgress | null;
  max: TierProgress;
  badgesToNext: number;
  bucksToNext: number;
  badgesToMax: number;
  bucksToMax: number;
  /** Fraction of the way from the current tier to the next (1 at the top tier). */
  progress: number;
  tiers: TierProgress[];
}

export function passportStatus(bonus: RentBonus): PassportStatus {
  const tiers = normalizeTiers(bonus.tiers);
  const badges = Math.floor(clampNumber(bonus.badges, 0, 1_000_000));
  const price = clampNumber(bonus.badgePrice, 0, 1_000_000_000);
  const index = tierIndexFor(badges, tiers);
  const list: TierProgress[] = tiers.map((tier, i) => {
    const badgesNeeded = Math.max(0, tier.minBadges - badges);
    return { ...tier, index: i, reached: i <= index, current: i === index, badgesNeeded, bucksNeeded: badgesNeeded * price };
  });
  const next = index + 1 < list.length ? list[index + 1] : null;
  const max = list[list.length - 1];
  const span = next ? next.minBadges - tiers[index].minBadges : 0;
  return {
    badges,
    percent: tiers[index].percent,
    tierIndex: index,
    tierCount: tiers.length,
    next,
    max,
    badgesToNext: next ? next.badgesNeeded : 0,
    bucksToNext: next ? next.bucksNeeded : 0,
    badgesToMax: max.badgesNeeded,
    bucksToMax: max.bucksNeeded,
    progress: next ? clampNumber((badges - tiers[index].minBadges) / span, 0, 1) : 1,
    tiers: list,
  };
}

/** The same bonus with a different badge count (for comparisons). */
export function withBadges(bonus: RentBonus, badges: number): RentBonus {
  return { ...bonus, badges };
}

/**
 * Effective multiplier on base parcel rent:
 * passport multiplier × boost multiplier (daily average when boost hours < 24).
 */
export function combinedMultiplier(bonus: RentBonus | undefined, boost: BoostModel): number {
  return factorToNumber(bonusFactor(bonus)) * averageMultiplier(boost);
}

/** Earnings for each period with a given passport bonus applied once. */
export function passportEarnings(parcelPerSecond: Atto, bonus: RentBonus | undefined, boost: BoostModel, preferences: RentPreferences): PeriodAmounts {
  return periodAmounts(applyFactor(parcelPerSecond, bonusFactor(bonus)), averageFactor(boost), preferences);
}

/** Unboosted rent per second including the badge bonus. */
export function rentPerSecond(counts: Counts, rates: Rates, bonus?: RentBonus): Atto {
  return applyFactor(basePerSecond(counts, rates), bonusFactor(bonus));
}

/** Total Base Rent/s = Σ count × rate. Exact. */
export function basePerSecond(counts: Counts, rates: Rates): Atto {
  let total = 0n;
  for (const id of PARCEL_IDS) total += BigInt(sanitizeCount(counts[id] ?? 0)) * rates[id];
  return total;
}

export function addCounts(first: Counts, second: Partial<Counts>): Counts {
  const result = emptyCounts();
  for (const id of PARCEL_IDS) result[id] = sanitizeCount((first[id] ?? 0) + (second[id] ?? 0));
  return result;
}

export function totalCount(counts: Partial<Counts>): number {
  return PARCEL_IDS.reduce((sum, id) => sum + sanitizeCount(counts[id] ?? 0), 0);
}

export function summarize(counts: Counts, rates: Rates, bonus?: RentBonus): PortfolioSummary {
  const safe = addCounts(emptyCounts(), counts);
  const base = basePerSecond(safe, rates);
  const withBonus = applyFactor(base, bonusFactor(bonus));
  const totalParcels = totalCount(safe);
  const rows: RarityRow[] = PARCELS.map((parcel) => {
    const perSecond = BigInt(safe[parcel.id]) * rates[parcel.id];
    return {
      id: parcel.id,
      label: parcel.label,
      count: safe[parcel.id],
      ratePerSecond: rates[parcel.id],
      perSecond,
      perDay: perSecond * BigInt(DURATIONS.day),
      shareOfParcels: totalParcels > 0 ? safe[parcel.id] / totalParcels : 0,
      shareOfRent: base > 0n ? Number((perSecond * 1_000_000n) / base) / 1_000_000 : 0,
    };
  });
  return {
    counts: safe,
    totalParcels,
    parcelPerSecond: base,
    bonusPercent: bonusPercent(bonus),
    basePerSecond: withBonus,
    basePerDay: withBonus * BigInt(DURATIONS.day),
    rows,
  };
}

/* -------------------------------------------------------------- earnings */

export type PeriodId = "second" | "minute" | "hour" | "day" | "week" | "month" | "year";

export interface Period {
  id: PeriodId;
  label: string;
  seconds: number;
}

/** Month and year lengths in whole days, as every period table uses them. */
export function periodDays(preferences: RentPreferences): { monthDays: number; yearDays: number } {
  return {
    monthDays: Math.round(clampNumber(preferences.monthDays, 1, 31)),
    yearDays: Math.round(clampNumber(preferences.yearDays, 1, 366)),
  };
}

export function periods(preferences: RentPreferences): Period[] {
  const { monthDays, yearDays } = periodDays(preferences);
  return [
    { id: "second", label: "Per second", seconds: 1 },
    { id: "minute", label: "Per minute", seconds: DURATIONS.minute },
    { id: "hour", label: "Per hour", seconds: DURATIONS.hour },
    { id: "day", label: "Per day", seconds: DURATIONS.day },
    { id: "week", label: "Per week", seconds: DURATIONS.week },
    {
      id: "month",
      label: preferences.monthName ? `Per month (${preferences.monthName}, ${monthDays} days)` : `Per ${monthDays}-day month`,
      seconds: DURATIONS.day * monthDays,
    },
    {
      id: "year",
      label: preferences.yearName ? `Per year (${preferences.yearName}, ${yearDays} days)` : `Per ${yearDays}-day year`,
      seconds: DURATIONS.day * yearDays,
    },
  ];
}

export type PeriodAmounts = Record<PeriodId, Atto>;

export function periodAmounts(ratePerSecond: Atto, factor: Factor, preferences: RentPreferences): PeriodAmounts {
  const result = {} as PeriodAmounts;
  for (const period of periods(preferences)) {
    result[period.id] = earnSeconds(ratePerSecond, period.seconds, factor);
  }
  return result;
}

/** Seconds the event covers (whole seconds, never negative). */
export function eventSeconds(event: EventBoost): number {
  return Math.round(clampNumber(event.hours, 0, EVENT_MAX_HOURS) * 3600);
}

export interface Earnings {
  basePerSecond: Atto;
  /** Multiplier applied while boosted (1 when boost is off). */
  multiplier: number;
  /** Multiplier averaged over a day of modelled coverage. */
  averageMultiplier: number;
  boostedPerSecond: Atto;
  /** Base rent with no boost at all. */
  base: PeriodAmounts;
  /** Boost running continuously at the multiplier. */
  boosted: PeriodAmounts;
  /** Boost running only for the modelled hours per day. */
  modelled: PeriodAmounts;
}

export function computeEarnings(base: Atto, boost: BoostModel, preferences: RentPreferences, event: EventBoost = NO_EVENT): Earnings {
  const eventOn = boost.enabled && event.enabled;
  const srbFactor: Factor = { num: multiplierMilli(event.multiplier), den: 1000n };
  const boosted: Factor = eventOn ? srbFactor : boostedFactor(boost);
  const average = averageFactor(boost);
  const covered = eventSeconds(event);
  const list = periods(preferences);
  const yearSeconds = BigInt(list.find((period) => period.id === "year")!.seconds);

  // Week, month and year: the regular boost all period, plus the expected share of the
  // SRB events a year (each one swaps `covered` seconds of regular boost for 50×).
  const modelled = periodAmounts(base, average, preferences);
  const perYearMilli = boost.enabled ? BigInt(Math.round(clampNumber(event.perYear ?? 0, 0, SRB_MAX_PER_YEAR) * 1000)) : 0n;
  const extraPerEvent = earnSeconds(base, covered, srbFactor) - earnSeconds(base, covered, average);
  for (const period of list) {
    if (!LONG_PERIODS.has(period.id) || extraPerEvent <= 0n) continue;
    // An expected share of events is an estimate, so it is rounded to a millionth of a dollar.
    const share = (extraPerEvent * perYearMilli * BigInt(period.seconds)) / (1000n * yearSeconds);
    modelled[period.id] += ((share + MICRO_USD / 2n) / MICRO_USD) * MICRO_USD;
  }

  // Second, minute and hour: the rate while the boost (or a running SRB) is on, like the game's
  // rent counter. Day: the regular daily average, or the SRB day while an event is running.
  const running: Factor = eventOn && covered > 0 ? srbFactor : boostedFactor(boost);
  for (const [id, seconds] of LIVE_PERIODS) modelled[id] = earnSeconds(base, seconds, running);
  if (eventOn) {
    const during = Math.min(covered, DURATIONS.day);
    modelled.day = earnSeconds(base, during, srbFactor) + earnSeconds(base, DURATIONS.day - during, average);
  }

  return {
    basePerSecond: base,
    multiplier: eventOn ? effectiveMultiplier(event.multiplier) : boost.enabled ? effectiveMultiplier(boost.multiplier) : 1,
    averageMultiplier: factorToNumber(average),
    boostedPerSecond: applyFactor(base, boosted),
    base: periodAmounts(base, UNIT_FACTOR, preferences),
    boosted: periodAmounts(base, boosted, preferences),
    modelled,
  };
}

/** A millionth of a dollar, in attodollars. */
const MICRO_USD = 1_000_000_000_000n;

/** Periods that count expected SRB events a year instead of one running event. */
export const LONG_PERIODS = new Set<PeriodId>(["week", "month", "year"]);

/** Periods short enough to show the live (while-boosted) rate rather than a daily average. */
export const LIVE_PERIODS: [PeriodId, number][] = [
  ["second", 1],
  ["minute", DURATIONS.minute],
  ["hour", DURATIONS.hour],
];

/* ----------------------------------------------------------- projections */

export const PROJECTION_HORIZONS = [7, 30, 90, 180, 365] as const;

export function projectDays(base: Atto, boost: BoostModel, days: number): Atto {
  return earnSeconds(base, BigInt(Math.max(0, Math.round(days))) * BigInt(DURATIONS.day), averageFactor(boost));
}

/* ------------------------------------------------------------- accruing */

export type AccrualMode = "none" | "modelled" | "timer";

export interface BoostWindow {
  start: number;
  end: number;
}

/**
 * Rent accumulated between two instants.
 * - none: base rent only.
 * - modelled: the daily average from the boost model.
 * - timer: base rent, plus the boost only where [from, to] overlaps the
 *   recorded boost window from the Boost Manager.
 */
export function accrue(
  base: Atto,
  from: number | null,
  to: number,
  mode: AccrualMode,
  boost: BoostModel,
  window: BoostWindow | null,
): Atto {
  if (from === null || !Number.isFinite(from) || to <= from) return 0n;
  const elapsed = to - from;
  if (mode === "none" || !boost.enabled) return earnMs(base, elapsed);
  if (mode === "modelled") return earnMs(base, elapsed, averageFactor(boost));
  if (!window) return earnMs(base, elapsed);
  const overlap = Math.max(0, Math.min(to, window.end) - Math.max(from, window.start));
  return earnMs(base, elapsed - overlap) + earnMs(base, overlap, boostedFactor(boost));
}

/** Rate used to project forward from now under a given accrual mode. */
export function forwardFactor(mode: AccrualMode, boost: BoostModel): Factor {
  if (mode === "none" || !boost.enabled) return UNIT_FACTOR;
  return averageFactor(boost);
}

/** Milliseconds until `remaining` is earned at base × factor; null if never. */
export function timeToEarn(remaining: Atto, base: Atto, factor: Factor = UNIT_FACTOR): number | null {
  if (remaining <= 0n) return 0;
  const perSecond = applyFactor(base, factor);
  if (perSecond <= 0n) return null;
  // ms = remaining × 1000 / perSecond, rounded up so the target is reached.
  const ms = (remaining * 1000n + perSecond - 1n) / perSecond;
  const asNumber = Number(ms);
  return Number.isFinite(asNumber) ? asNumber : null;
}

/** Progress toward the next whole dollar. Exact. */
export function milestoneProgress(total: Atto): { current: Atto; target: Atto; next: Atto; progress: number; reached: bigint } {
  const positive = total > 0n ? total : 0n;
  const current = positive % ATTO_PER_USD;
  return {
    current,
    target: ATTO_PER_USD,
    next: ATTO_PER_USD - current,
    progress: Number((current * 1_000_000n) / ATTO_PER_USD) / 1_000_000,
    reached: positive / ATTO_PER_USD,
  };
}

/* ------------------------------------------------------------ boost timer */

export interface BoostSchedule {
  hasStart: boolean;
  startedAt: number | null;
  endsAt: number | null;
  remainingMs: number;
  active: boolean;
  /** Fraction of the boost duration still remaining (1 = just refreshed). */
  fill: number;
  /** When the timer drops to the refresh threshold (may be now or past). */
  refreshAt: number | null;
  refreshDue: boolean;
  refreshIntervalMs: number;
  durationMs: number;
  thresholdMs: number;
}

/**
 * A boost of `durationHours` that the player tops up whenever
 * `thresholdHours` remain. Refreshing resets the timer to the full duration.
 */
export function boostSchedule(
  startedAtIso: string | null,
  durationHours: number,
  thresholdHours: number,
  now: number,
): BoostSchedule {
  const duration = clampNumber(durationHours, 0.25, 48);
  const threshold = clampNumber(thresholdHours, 0, duration);
  const durationMs = duration * HOUR_MS;
  const thresholdMs = threshold * HOUR_MS;
  const refreshIntervalMs = Math.max(60_000, durationMs - thresholdMs);
  const startedAt = startedAtIso ? new Date(startedAtIso).getTime() : NaN;

  if (!Number.isFinite(startedAt)) {
    return {
      hasStart: false,
      startedAt: null,
      endsAt: null,
      remainingMs: 0,
      active: false,
      fill: 0,
      refreshAt: null,
      refreshDue: false,
      refreshIntervalMs,
      durationMs,
      thresholdMs,
    };
  }

  const endsAt = startedAt + durationMs;
  const remainingMs = Math.max(0, endsAt - now);
  const refreshAt = startedAt + refreshIntervalMs;
  return {
    hasStart: true,
    startedAt,
    endsAt,
    remainingMs,
    active: remainingMs > 0 && now >= startedAt,
    fill: clampNumber(remainingMs / durationMs, 0, 1),
    refreshAt,
    refreshDue: now >= refreshAt,
    refreshIntervalMs,
    durationMs,
    thresholdMs,
  };
}

/**
 * Maintenance planner: refreshing every (duration − threshold) hours while
 * awake for `activeHours`, the boost keeps running for the active window plus
 * the full duration after the last refresh.
 */
export function maintenancePlan(activeHours: number, durationHours: number, thresholdHours: number) {
  const active = clampNumber(activeHours, 0, 24);
  const duration = clampNumber(durationHours, 0.25, 48);
  const threshold = clampNumber(thresholdHours, 0, duration);
  const interval = Math.max(1 / 60, duration - threshold);
  if (active <= 0) return { coverageHours: 0, refreshesPerDay: 0, intervalHours: interval };
  // First activation at start of active window, then one refresh every interval.
  const refreshes = 1 + Math.floor(active / interval);
  const lastRefreshAt = (refreshes - 1) * interval;
  const coverage = Math.min(24, Math.max(active, lastRefreshAt + duration));
  return { coverageHours: coverage, refreshesPerDay: refreshes, intervalHours: interval };
}

/* --------------------------------------------------------------- history */

export interface CollectionRecord {
  id: string;
  timestamp: number;
  /** Exact USD amount as a decimal string. */
  amountAtto: string;
  multiplier: number;
  parcels: number;
  notes: string;
}

export function collectionAmount(record: CollectionRecord): Atto {
  const parsed = parseAtto(record.amountAtto);
  return parsed !== null && parsed > 0n ? parsed : 0n;
}

export type Granularity = "day" | "week" | "month";

export interface SeriesPoint {
  key: string;
  label: string;
  /** USD as a plain number, for chart rendering only. */
  total: number;
  totalAtto: Atto;
  count: number;
  timestamp: number;
}

function bucketStart(timestamp: number, granularity: Granularity): number {
  if (granularity === "day") return startOfDay(timestamp);
  if (granularity === "week") return startOfWeek(timestamp);
  return startOfMonth(timestamp);
}

function bucketLabel(timestamp: number, granularity: Granularity): string {
  if (granularity === "month") {
    return new Date(timestamp).toLocaleDateString("en-US", { month: "short", year: "2-digit" });
  }
  return new Date(timestamp).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function bucketSeries(records: CollectionRecord[], granularity: Granularity, from: number, to: number): SeriesPoint[] {
  const buckets = new Map<string, { total: Atto; count: number; timestamp: number }>();
  const keyFor = (start: number) => (granularity === "month" ? monthKey(start) : dayKey(start));

  // Seed the range so empty periods render as zero (bounded for safety).
  let cursor = bucketStart(from, granularity);
  for (let guard = 0; cursor <= to && guard < 800; guard += 1) {
    buckets.set(keyFor(cursor), { total: 0n, count: 0, timestamp: cursor });
    const date = new Date(cursor);
    if (granularity === "day") date.setDate(date.getDate() + 1);
    else if (granularity === "week") date.setDate(date.getDate() + 7);
    else date.setMonth(date.getMonth() + 1, 1);
    cursor = date.getTime();
  }

  for (const record of records) {
    if (record.timestamp < from || record.timestamp > to) continue;
    const start = bucketStart(record.timestamp, granularity);
    const key = keyFor(start);
    const entry = buckets.get(key) ?? { total: 0n, count: 0, timestamp: start };
    entry.total += collectionAmount(record);
    entry.count += 1;
    buckets.set(key, entry);
  }

  return [...buckets.entries()]
    .sort((first, second) => first[1].timestamp - second[1].timestamp)
    .map(([key, value]) => ({
      key,
      label: bucketLabel(value.timestamp, granularity),
      total: attoToNumber(value.total),
      totalAtto: value.total,
      count: value.count,
      timestamp: value.timestamp,
    }));
}

export interface HistoryStats {
  total: Atto;
  entries: number;
  activeDays: number;
  spanDays: number;
  averagePerDay: Atto;
  averagePerMonth: Atto;
  averagePerCollection: Atto;
  bestDay: { label: string; total: Atto } | null;
  firstEntryAt: number | null;
  lastEntryAt: number | null;
  /** Second half of the window vs the first half, in percent. */
  growth: number | null;
}

export function historyStats(records: CollectionRecord[], from: number, to: number, monthDays = 30): HistoryStats {
  const sorted = records
    .filter((record) => record.timestamp >= from && record.timestamp <= to)
    .sort((first, second) => first.timestamp - second.timestamp);

  let total = 0n;
  const days = new Map<string, { total: Atto; timestamp: number }>();
  for (const record of sorted) {
    const amount = collectionAmount(record);
    total += amount;
    const key = dayKey(record.timestamp);
    const entry = days.get(key) ?? { total: 0n, timestamp: startOfDay(record.timestamp) };
    entry.total += amount;
    days.set(key, entry);
  }

  const spanDays = Math.max(1, Math.round((startOfDay(to) - startOfDay(from)) / DAY_MS) + 1);
  const averagePerDay = total / BigInt(spanDays);

  let bestDay: HistoryStats["bestDay"] = null;
  for (const entry of days.values()) {
    if (!bestDay || entry.total > bestDay.total) {
      bestDay = {
        label: new Date(entry.timestamp).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }),
        total: entry.total,
      };
    }
  }

  const midpoint = from + (to - from) / 2;
  let firstHalf = 0n;
  let secondHalf = 0n;
  for (const record of sorted) {
    if (record.timestamp <= midpoint) firstHalf += collectionAmount(record);
    else secondHalf += collectionAmount(record);
  }
  const growth = firstHalf > 0n ? Number(((secondHalf - firstHalf) * 1_000_000n) / firstHalf) / 10_000 : null;

  return {
    total,
    entries: sorted.length,
    activeDays: days.size,
    spanDays,
    averagePerDay,
    averagePerMonth: (total * BigInt(Math.round(monthDays))) / BigInt(spanDays),
    averagePerCollection: sorted.length ? total / BigInt(sorted.length) : 0n,
    bestDay,
    firstEntryAt: sorted.length ? sorted[0].timestamp : null,
    lastEntryAt: sorted.length ? sorted[sorted.length - 1].timestamp : null,
    growth,
  };
}

export function cumulativeSeries(points: SeriesPoint[]): (SeriesPoint & { cumulative: number })[] {
  let running = 0n;
  return points.map((point) => {
    running += point.totalAtto;
    return { ...point, cumulative: attoToNumber(running) };
  });
}

export function lifetimeTotal(records: CollectionRecord[]): Atto {
  return records.reduce((sum, record) => sum + collectionAmount(record), 0n);
}

/* ----------------------------------------------------------- atlas bucks */

export function bucksNeeded(balance: number, pricePerParcel: number, parcels: number): number {
  const need = Math.max(0, parcels) * Math.max(0, pricePerParcel) - Math.max(0, balance);
  return Math.max(0, Math.ceil(need));
}

export function affordableParcels(balance: number, pricePerParcel: number): number {
  if (pricePerParcel <= 0) return 0;
  return Math.floor(Math.max(0, balance) / pricePerParcel);
}

/* ------------------------------------------------------ free ad rewards */

export type AdCountry = "US" | "OTHER";

export interface AdRewardConfig {
  country: AdCountry;
  /** Atlas Bucks per ad in the United States. */
  rewardUs: number;
  /** Atlas Bucks per ad in every other supported country. */
  rewardOther: number;
  cooldownMinutes: number;
}

export const DEFAULT_AD_REWARDS: AdRewardConfig = { country: "US", rewardUs: 2, rewardOther: 1, cooldownMinutes: 20 };

export function rewardPerAd(config: AdRewardConfig): number {
  return Math.max(0, config.country === "US" ? config.rewardUs : config.rewardOther);
}

/** Available ads = available minutes / cooldown, whole ads only. */
export function adsInMinutes(minutes: number, cooldownMinutes: number): number {
  if (!(cooldownMinutes > 0)) return 0;
  return Math.floor(Math.max(0, minutes) / cooldownMinutes + 1e-9);
}

export interface AdProjection {
  adsPerDay: number;
  perDay: number;
  perWeek: number;
  /** The month in effect (calendar length, e.g. 31 days in December). */
  perMonth: number;
  perYear: number;
}

export function projectAds(adsPerDay: number, reward: number, preferences: RentPreferences): AdProjection {
  const perDay = Math.max(0, adsPerDay) * Math.max(0, reward);
  const { monthDays, yearDays } = periodDays(preferences);
  return { adsPerDay: Math.max(0, adsPerDay), perDay, perWeek: perDay * 7, perMonth: perDay * monthDays, perYear: perDay * yearDays };
}

export interface AdMaximum extends AdProjection {
  reward: number;
  adsPerHour: number;
  perHour: number;
}

/** Theoretical maximum: an ad every cooldown, around the clock (72 a day at 20 minutes). */
export function adMaximum(config: AdRewardConfig, preferences: RentPreferences): AdMaximum {
  const reward = rewardPerAd(config);
  const adsPerHour = adsInMinutes(60, config.cooldownMinutes);
  return {
    ...projectAds(adsInMinutes(24 * 60, config.cooldownMinutes), reward, preferences),
    reward,
    adsPerHour,
    perHour: adsPerHour * reward,
  };
}
