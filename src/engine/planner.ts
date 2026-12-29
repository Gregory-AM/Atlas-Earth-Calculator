/**
 * The goal planner: add up every Atlas Bucks source over a chosen time and compare the total with a parcels goal.
 * The daily login bonus comes from the same 90-day cycle as the Atlas Bucks calculator; everything else is the
 * player's own input, spread evenly across the plan. Pure functions only.
 */
import { AD_INTERVAL_MINUTES, BUCKS_PACKS, LOGIN_CYCLE_DAYS, PARCEL_PRICE_AB, WHEEL_SPIN_AB_AVG, type BucksPack } from "../config/game";
import { LADDER } from "../config/season";
import { loginBonus } from "./bucks";
import { AVG_MONTH_DAYS } from "./index";

/** Atlas Bucks paid on the free track of the monthly challenge ladder (294 AB). */
export const LADDER_FREE_AB = LADDER.reduce((sum, level) => sum + (level.free.kind === "bucks" ? (level.free.amount ?? 0) : 0), 0);
/** Atlas Bucks paid on the premium (pass) track of the monthly challenge ladder (1,030 AB). */
export const LADDER_PASS_AB = LADDER.reduce((sum, level) => sum + (level.premium.kind === "bucks" ? (level.premium.amount ?? 0) : 0), 0);

/** Ads that fit in an amount of ad time: one every 20 minutes, whole ads only. */
export function adsPerDay(hoursPerDay: number): number {
  return Math.floor(Math.max(0, Math.min(24, hoursPerDay)) * (60 / AD_INTERVAL_MINUTES) + 1e-9);
}

export interface PlannerInputs {
  /** Parcels you own today. They already count toward the goal. */
  ownedParcels: number;
  /** Total parcels you want to own at the end (100 AB each for the extra ones). */
  targetParcels: number;
  /** Months you give yourself to reach the goal. */
  months: number;
  /** Atlas Bucks already banked. */
  bankedAb: number;
  explorerClub: boolean;
  /** Day (1–90) of the login bonus cycle the player is on today, already collected. */
  loginDay: number;
  adHoursPerDay: number;
  /** Atlas Bucks each ad pays: 2 in the US, 1 elsewhere. */
  adValue: number;
  wheelSpinsPerDay: number;
  /** Atlas Bucks a day from badge titles. */
  badgeAbPerDay: number;
  /** Atlas Bucks a day from the arcade, mini-games and surveys. */
  extraAbPerDay: number;
  /** Count the free track of the monthly challenge ladder. */
  ladderFree: boolean;
  /** Count the premium (pass) track of the monthly challenge ladder. */
  ladderPass: boolean;
  /** Rent you will convert to Atlas Bucks, in US dollars. */
  rentUsd: number;
  /** Atlas Bucks per $1: 25 normally, 33 at month end, 40 at year end. */
  rentRate: number;
}

export type PlannerSourceKey = "banked" | "rent" | "login" | "ads" | "wheel" | "badges" | "extra" | "ladder";

export interface PlannerBreakdown {
  key: PlannerSourceKey;
  label: string;
  /** Atlas Bucks from this source over the whole plan. */
  total: number;
  note: string;
}

export interface PlannerResult {
  /** Extra parcels to buy: the target minus the parcels you already own (never below 0). */
  parcelsNeeded: number;
  /** Atlas Bucks the extra parcels cost. */
  targetAb: number;
  /** Days in the plan (months × average month length). */
  days: number;
  convertedAb: number;
  /** Banked Atlas Bucks plus converted rent: what you start with. */
  startingAb: number;
  /** What the daily sources add over the plan. */
  earnedAb: number;
  /** Balance at the end of the plan. */
  availableAb: number;
  /** Average Atlas Bucks a day over the plan. */
  perDayAb: number;
  reached: boolean;
  shortfall: number;
  surplus: number;
  /** Share of the goal covered at the end of the plan, 0–1. */
  progress: number;
  /** Days from today until the goal is met at this pace; null when it is more than 100 years away. */
  daysToGoal: number | null;
  /** The date the goal is met at this pace. */
  finishDate: Date | null;
  /** The date the plan ends. */
  plannedDate: Date;
  breakdown: PlannerBreakdown[];
  /** Balance at the start and at each month boundary of the plan, for the chart. */
  series: { day: number; balance: number }[];
}

/** Past this many days the goal counts as out of reach at the current pace (about 100 years). */
const MAX_DAYS_TO_GOAL = 36_500;

const DAY_MS = 86_400_000;

/**
 * Works out the plan: walks day by day from today (today's login already collected), adding the next login bonus and
 * the daily sources, and stops at the goal or at the end of the plan. The balance keeps being walked past the plan
 * only to find the date the goal would be met at the same pace.
 */
export function planGoal(input: PlannerInputs, today: Date = new Date()): PlannerResult {
  const owned = Math.max(0, Math.floor(input.ownedParcels));
  const parcelsNeeded = Math.max(0, Math.round(input.targetParcels) - owned);
  const targetAb = parcelsNeeded * PARCEL_PRICE_AB;
  const months = Math.max(1, input.months);
  const days = Math.max(1, Math.round(months * AVG_MONTH_DAYS));
  const banked = Math.max(0, input.bankedAb);
  const convertedAb = Math.max(0, input.rentUsd) * Math.max(0, input.rentRate);
  const startingAb = banked + convertedAb;

  const ladderMonthly = (input.ladderFree ? LADDER_FREE_AB : 0) + (input.ladderPass ? LADDER_PASS_AB : 0);
  const ladderDaily = ladderMonthly / AVG_MONTH_DAYS;
  const adsAb = adsPerDay(input.adHoursPerDay) * Math.max(0, input.adValue);
  const wheelAb = Math.max(0, input.wheelSpinsPerDay) * WHEEL_SPIN_AB_AVG;
  const badgeAb = Math.max(0, input.badgeAbPerDay);
  const extraAb = Math.max(0, input.extraAbPerDay);
  const flatDaily = adsAb + wheelAb + badgeAb + extraAb + ladderDaily;

  const explorer = input.explorerClub;
  let cycleDay = Math.min(LOGIN_CYCLE_DAYS, Math.max(1, Math.floor(input.loginDay)));
  const nextBonus = () => {
    cycleDay = cycleDay === LOGIN_CYCLE_DAYS ? 1 : cycleDay + 1;
    return loginBonus(cycleDay, explorer);
  };

  // Month-boundary points for the chart, evenly split across the plan (at most ~50 points).
  const step = Math.max(1, Math.ceil(months / 48));
  const sampleDays = new Set<number>();
  for (let m = step; m < months; m += step) sampleDays.add(Math.round((m * days) / months));
  sampleDays.add(days);
  const series: { day: number; balance: number }[] = [{ day: 0, balance: startingAb }];

  let loginTotal = 0;
  // Login bonuses counted only up to the end of the plan, not the extra days walked on to find the goal.
  let plannedLogin = 0;
  let daysToGoal: number | null = targetAb <= startingAb ? 0 : null;
  let day = 0;
  while (day < MAX_DAYS_TO_GOAL && (day < days || daysToGoal === null)) {
    day++;
    loginTotal += nextBonus();
    const balance = startingAb + loginTotal + flatDaily * day;
    if (daysToGoal === null && balance >= targetAb) daysToGoal = day;
    if (day === days) plannedLogin = loginTotal;
    if (day <= days && sampleDays.has(day)) series.push({ day, balance });
  }

  const adsTotal = adsAb * days;
  const wheelTotal = wheelAb * days;
  const badgeTotal = badgeAb * days;
  const extraTotal = extraAb * days;
  const ladderTotal = ladderDaily * days;
  const earnedAb = plannedLogin + adsTotal + wheelTotal + badgeTotal + extraTotal + ladderTotal;
  const availableAb = startingAb + earnedAb;
  const reached = availableAb >= targetAb;
  const shortfall = Math.max(0, targetAb - availableAb);
  const surplus = Math.max(0, availableAb - targetAb);
  const progress = targetAb > 0 ? Math.min(1, availableAb / targetAb) : 1;

  const style = input.rentRate > 0 ? `${formatRate(input.rentRate)} AB per $1` : "";
  const breakdown: PlannerBreakdown[] = [
    { key: "banked", label: "Banked now", total: banked, note: "Atlas Bucks you already have" },
    { key: "rent", label: "Rent converted", total: convertedAb, note: convertedAb > 0 ? `$${formatNumber(input.rentUsd)} at ${style}` : "None" },
    { key: "login", label: "Daily login", total: plannedLogin, note: `${explorer ? "Explorer Club" : "Free plan"} · ${LOGIN_CYCLE_DAYS}-day cycle` },
    { key: "ads", label: "Ads", total: adsTotal, note: `${formatNumber(adsPerDay(input.adHoursPerDay))} ads a day at ${formatNumber(input.adValue)} AB` },
    { key: "wheel", label: "Wheel spins", total: wheelTotal, note: `${formatNumber(input.wheelSpinsPerDay)} a day at ~${WHEEL_SPIN_AB_AVG} AB` },
    { key: "badges", label: "Badge income", total: badgeTotal, note: `${formatNumber(badgeAb)} AB a day` },
    { key: "extra", label: "Arcade, mini-games, surveys", total: extraTotal, note: `${formatNumber(extraAb)} AB a day` },
    {
      key: "ladder",
      label: "Challenge ladder",
      total: ladderTotal,
      note: `${input.ladderFree ? `${LADDER_FREE_AB} free` : ""}${input.ladderFree && input.ladderPass ? " + " : ""}${input.ladderPass ? `${LADDER_PASS_AB} pass` : ""}${input.ladderFree || input.ladderPass ? " AB a month" : "Not counted"}`,
    },
  ];

  return {
    parcelsNeeded,
    targetAb,
    days,
    convertedAb,
    startingAb,
    earnedAb,
    availableAb,
    perDayAb: earnedAb / days,
    reached,
    shortfall,
    surplus,
    progress,
    daysToGoal,
    finishDate: daysToGoal === null ? null : new Date(today.getTime() + daysToGoal * DAY_MS),
    plannedDate: new Date(today.getTime() + days * DAY_MS),
    breakdown,
    series,
  };
}

export interface PackPlan {
  packs: { pack: BucksPack; count: number }[];
  totalBucks: number;
  totalPrice: number;
}

/**
 * The cheapest web packs that cover an amount of Atlas Bucks: the biggest packs first, then one smaller pack for
 * what is left. Prices are the real pack prices from `config/game.ts`.
 */
export function packsFor(bucks: number, packs: BucksPack[] = BUCKS_PACKS): PackPlan | null {
  if (!Number.isFinite(bucks) || bucks <= 0 || packs.length === 0) return null;
  const bigFirst = [...packs].sort((a, b) => b.bucks - a.bucks);
  const chosen = new Map<number, number>();
  let left = Math.ceil(bucks);
  for (const pack of bigFirst) {
    const count = Math.floor(left / pack.bucks);
    if (count > 0) {
      chosen.set(pack.bucks, count);
      left -= count * pack.bucks;
    }
  }
  if (left > 0) {
    const covering = [...packs].sort((a, b) => a.bucks - b.bucks).find((p) => p.bucks >= left) ?? bigFirst[0];
    chosen.set(covering.bucks, (chosen.get(covering.bucks) ?? 0) + 1);
  }
  const list = [...chosen.entries()]
    .map(([bucksKey, count]) => ({ pack: packs.find((p) => p.bucks === bucksKey) as BucksPack, count }))
    .sort((a, b) => b.pack.bucks - a.pack.bucks);
  const totalBucks = list.reduce((sum, item) => sum + item.pack.bucks * item.count, 0);
  const totalPrice = list.reduce((sum, item) => sum + item.pack.price * item.count, 0);
  return { packs: list, totalBucks, totalPrice: Math.round(totalPrice * 100) / 100 };
}

/** Plain number with thousands separators and up to two decimals. */
function formatNumber(value: number): string {
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(value);
}

function formatRate(rate: number): string {
  return Number.isInteger(rate) ? String(rate) : String(Number(rate.toFixed(2)));
}
