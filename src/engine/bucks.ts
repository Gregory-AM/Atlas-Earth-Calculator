/** Atlas Bucks from watching the ad: one every 20 minutes you are watching, 2 Atlas Bucks each. */
import { ADS_PER_HOUR, BUCKS_PER_AD, LOGIN_BASE, LOGIN_CYCLE_DAYS, LOGIN_MILESTONES } from "../config/game";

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

/** Walks day by day (login bonus + ads) until the goal is reached. Today counts as the first day. */
export function daysToBucks(goal: number, startDay: number, explorer: boolean, adBucksPerDay: number): BucksGoalResult {
  let total = 0;
  let fromLogin = 0;
  let days = 0;
  let cycleDay = Math.min(LOGIN_CYCLE_DAYS, Math.max(1, Math.floor(startDay)));
  while (total < goal) {
    days++;
    const login = loginBonus(cycleDay, explorer);
    fromLogin += login;
    total += login + adBucksPerDay;
    if (total >= goal) break;
    cycleDay = cycleDay === LOGIN_CYCLE_DAYS ? 1 : cycleDay + 1;
  }
  return { days, fromLogin, fromAds: days * adBucksPerDay, lastCycleDay: cycleDay };
}

/**
 * Hours from now until the goal is reached. The login bonus lands at the start of each day
 * (today's is already collected), and ads then add up evenly across that day.
 */
export function hoursToBucks(goal: number, startDay: number, explorer: boolean, adBucksPerDay: number): number {
  let total = 0;
  let hours = 0;
  let cycleDay = Math.min(LOGIN_CYCLE_DAYS, Math.max(1, Math.floor(startDay)));
  while (total < goal) {
    const login = loginBonus(cycleDay, explorer);
    const start = total + login;
    if (start >= goal) return hours;
    if (start + adBucksPerDay >= goal) return hours + ((goal - start) / adBucksPerDay) * 24;
    total = start + adBucksPerDay;
    hours += 24;
    cycleDay = cycleDay === LOGIN_CYCLE_DAYS ? 1 : cycleDay + 1;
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
    const bonus = loginBonus(cycleDay, explorer);
    login += bonus;
    total += bonus + adBucksPerDay;
    if (days <= 400) daily.push(bonus + adBucksPerDay);
    if (LOGIN_MILESTONES.some((m) => m.day === cycleDay) && markers.length < 30) markers.push({ day, total, bucks: bonus });
    if (day % step === 0 || day === days) points.push({ day, total });
    cycleDay = cycleDay === LOGIN_CYCLE_DAYS ? 1 : cycleDay + 1;
  }
  return { points, markers, daily, login, ads: days * adBucksPerDay, total };
}
