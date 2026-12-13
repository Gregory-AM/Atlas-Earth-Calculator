/** Atlas Bucks from watching the ad: one every 20 minutes you are watching, 2 Atlas Bucks each. */
import { ADS_PER_HOUR, BUCKS_PACKS, BUCKS_RATE, type BucksPack, BUCKS_PER_AD, LOGIN_BASE, LOGIN_CYCLE_DAYS, LOGIN_MILESTONES } from "../config/game";

export interface BucksResult {
  adsPerDay: number;
  day: number;
  week: number;
  month: number;
  year: number;
}

/** Whole ads only: a part-hour counts the ads that fit in it. */
export function bucksFor(hoursPerDay: number, monthDays: number, yearDays = 365): BucksResult {
  const adsPerDay = Math.floor(Math.max(0, hoursPerDay) * ADS_PER_HOUR + 1e-9);
  const day = adsPerDay * BUCKS_PER_AD;
  return { adsPerDay, day, week: day * 7, month: day * monthDays, year: day * yearDays };
}

/** Atlas Bucks from the daily login bonus on a day (1–90) of the cycle. */
export function loginBonus(cycleDay: number, explorer: boolean): number {
  const milestone = LOGIN_MILESTONES.find((m) => m.day === cycleDay);
  if (milestone) return explorer ? milestone.explorer : milestone.free;
  return explorer ? LOGIN_BASE.explorer : LOGIN_BASE.free;
}

export interface BucksGoalResult {
  /** Days to collect, counting today as day 1. */
  days: number;
  fromLogin: number;
  fromAds: number;
  /** Cycle day of the last collection. */
  lastCycleDay: number;
}

const nextCycleDay = (day: number) => (day === LOGIN_CYCLE_DAYS ? 1 : day + 1);

/**
 * Walks day by day (ads + login bonus) until the goal is reached. The login day you set is today's, already
 * collected, so the first bonus counted is tomorrow's, which lands at the end of each day.
 */
export function daysToBucks(goal: number, startDay: number, explorer: boolean, adBucksPerDay: number): BucksGoalResult {
  let total = 0;
  let fromLogin = 0;
  let days = 0;
  let cycleDay = Math.min(LOGIN_CYCLE_DAYS, Math.max(1, Math.floor(startDay)));
  while (total < goal) {
    days++;
    total += adBucksPerDay;
    if (total >= goal) break;
    cycleDay = nextCycleDay(cycleDay);
    const login = loginBonus(cycleDay, explorer);
    fromLogin += login;
    total += login;
  }
  return { days, fromLogin, fromAds: days * adBucksPerDay, lastCycleDay: cycleDay };
}

/** Login bonuses received `hours` from now. Today's is already collected, so the first is tomorrow's, as the next day starts. */
export function loginsBy(hours: number, startDay: number, explorer: boolean): number {
  let cycleDay = Math.min(LOGIN_CYCLE_DAYS, Math.max(1, Math.floor(startDay)));
  let sum = 0;
  for (let t = 24; t <= hours + 1e-9; t += 24) {
    cycleDay = cycleDay === LOGIN_CYCLE_DAYS ? 1 : cycleDay + 1;
    sum += loginBonus(cycleDay, explorer);
  }
  return sum;
}

/**
 * Hours from now until the goal is reached. Today's login is already collected: ads add up evenly across each
 * day, and the next day's login bonus lands when that day starts.
 */
export function hoursToBucks(goal: number, startDay: number, explorer: boolean, adBucksPerDay: number): number {
  let total = 0;
  let hours = 0;
  let cycleDay = Math.min(LOGIN_CYCLE_DAYS, Math.max(1, Math.floor(startDay)));
  while (total < goal) {
    if (adBucksPerDay > 0 && total + adBucksPerDay >= goal) return hours + ((goal - total) / adBucksPerDay) * 24;
    total += adBucksPerDay;
    hours += 24;
    cycleDay = nextCycleDay(cycleDay);
    total += loginBonus(cycleDay, explorer);
  }
  return hours;
}

export interface MilestoneHit {
  /** Which day of the run (1 = today). */
  runDay: number;
  cycleDay: number;
  bucks: number;
}

/** The big login days (7, 14, 30, 60, 90) that fall inside a run of `days` days starting on `startDay`. */
export function milestonesWithin(startDay: number, days: number, explorer: boolean): MilestoneHit[] {
  const hits: MilestoneHit[] = [];
  let cycleDay = Math.min(LOGIN_CYCLE_DAYS, Math.max(1, Math.floor(startDay)));
  for (let runDay = 1; runDay <= days; runDay++) {
    const m = LOGIN_MILESTONES.find((x) => x.day === cycleDay);
    if (m) hits.push({ runDay, cycleDay, bucks: explorer ? m.explorer : m.free });
    cycleDay = cycleDay === LOGIN_CYCLE_DAYS ? 1 : cycleDay + 1;
  }
  return hits;
}

/** The last Thursday of a month (month is 0-11): the last SRB event of that month. */
export function lastThursday(year: number, month: number): Date {
  const d = new Date(year, month + 1, 0);
  d.setDate(d.getDate() - ((d.getDay() + 7 - 4) % 7));
  return d;
}

/** Atlas Bucks per $1 in force on a date: 25 until the last Thursday of the month, then 33 (40 in December). */
export function ratePerDollar(date: Date): number {
  const after = date.getDate() > lastThursday(date.getFullYear(), date.getMonth()).getDate();
  if (!after) return BUCKS_RATE.base;
  return date.getMonth() === 11 ? BUCKS_RATE.december : BUCKS_RATE.monthEnd;
}

/** Dollars an amount of Atlas Bucks is worth when `rate` Atlas Bucks = $1. */
export function bucksValue(bucks: number, rate: number): number {
  return bucks / rate;
}

export interface Projection {
  /** Cumulative Atlas Bucks earned (not counting what you already have), sampled across the run. */
  points: { day: number; total: number }[];
  /** Milestone login days inside the run, with the cumulative total after that day. */
  markers: { day: number; total: number; bucks: number }[];
  /** What each day pays (login + ads); day 1 is index 0. Empty for very long runs. */
  daily: number[];
  login: number;
  ads: number;
  total: number;
}

/** Day by day totals over `days` days (today is day 1): login bonus plus ads. Samples at most `maxPoints` points for charts. */
export function project(days: number, startDay: number, explorer: boolean, adBucksPerDay: number, maxPoints = 140): Projection {
  const step = Math.max(1, Math.ceil(days / maxPoints));
  const points: Projection["points"] = [{ day: 0, total: 0 }];
  const markers: Projection["markers"] = [];
  const daily: number[] = [];
  let cycleDay = Math.min(LOGIN_CYCLE_DAYS, Math.max(1, Math.floor(startDay)));
  let login = 0;
  let total = 0;
  for (let day = 1; day <= days; day++) {
    cycleDay = cycleDay === LOGIN_CYCLE_DAYS ? 1 : cycleDay + 1;
    const bonus = loginBonus(cycleDay, explorer);
    login += bonus;
    total += bonus + adBucksPerDay;
    if (days <= 400) daily.push(bonus + adBucksPerDay);
    if (LOGIN_MILESTONES.some((m) => m.day === cycleDay) && markers.length < 30) markers.push({ day, total, bucks: bonus });
    if (day % step === 0 || day === days) points.push({ day, total });
  }
  return { points, markers, daily, login, ads: days * adBucksPerDay, total };
}

export interface PatienceMatch {
  pack: BucksPack;
  /** Packs it takes to cover a goal bigger than the biggest pack (1 otherwise). */
  count: number;
  /** Dollars of packs the goal would have cost. */
  saved: number;
}

/**
 * The pack a goal would otherwise have been bought with: the pack nearest in Atlas Bucks (a tie goes to the larger
 * pack). Under half the smallest pack there is nothing worth showing; past the biggest pack the biggest is
 * stacked, goal ÷ pack rounded to the nearest whole pack.
 */
export function patienceMatch(goal: number, packs: BucksPack[] = BUCKS_PACKS): PatienceMatch | null {
  if (!Number.isFinite(goal) || goal <= 0 || packs.length === 0) return null;
  const sorted = [...packs].sort((a, b) => a.bucks - b.bucks);
  if (goal < sorted[0].bucks / 2) return null;
  const biggest = sorted[sorted.length - 1];
  if (goal > biggest.bucks) {
    const count = Math.max(1, Math.round(goal / biggest.bucks));
    return { pack: biggest, count, saved: Math.round(biggest.price * count * 100) / 100 };
  }
  let best = sorted[0];
  for (const p of sorted) if (Math.abs(p.bucks - goal) <= Math.abs(best.bucks - goal)) best = p;
  return { pack: best, count: 1, saved: best.price };
}
