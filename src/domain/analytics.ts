/**
 * Pure analytics for the player dashboard: earnings breakdown, history, boost and passport
 * performance, goals, milestones and insights. Every figure here is calculated or estimated from
 * the player's saved data — nothing is fetched live and nothing is hardcoded as a sample.
 *
 * Inputs are plain duck-typed shapes so this file has no dependency on Firestore types.
 */
import { PASSPORT_TIERS, RATES, PARCELS, US_BOOST_TIERS, type ParcelId } from "../config/game";
import {
  RARITY_ORDER,
  baseRentPerSec,
  boostMultiplier,
  boostTierFor,
  cleanCounts,
  effectiveRatePerSec,
  nextBoostTier,
  nextPassportTier,
  passportBonusPct,
  srbWindowEstimate,
  totalParcels,
  type BoostTiersConfig,
  type RarityCounts,
} from "./tracker";

const DAY_SECONDS = 86_400;
const PARCEL_PRICE_AB = 100;
const BADGE_PRICE_AB = 200;
export const AB_PER_PARCEL = PARCEL_PRICE_AB;
export const AB_PER_BADGE = BADGE_PRICE_AB;

/* ------------------------------------------------------------- minimal input shapes */

export interface SnapshotLike {
  recordedAt: Date;
  totalParcels: number;
  rarityCounts: RarityCounts;
  passportBonusPct: number;
  effectiveRatePerSecUsd: number;
  estimatedBoostUptimePct: number;
  rentBalanceUsd: number;
  cumulativeWithdrawnUsd: number;
}

export interface EventLike {
  id?: string;
  type: string;
  occurredAt: Date;
  abDelta: number;
  usdDelta: number;
  parcelDelta: number;
  metadata: Record<string, unknown>;
}

export interface ProfileLike {
  countryCode: string;
  parcels: RarityCounts;
  passportBadges: number;
  passportBonusPct: number;
  currentAbBalance: number;
  startedAt: Date;
  totals: {
    lifetimeRentUsd: number;
    currentRentBalanceUsd: number;
    withdrawnUsd: number;
    outOfPocketSpendUsd: number;
  };
}

const num = (meta: Record<string, unknown>, key: string): number | undefined => {
  const value = meta[key];
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
};

const str = (meta: Record<string, unknown>, key: string): string | undefined => {
  const value = meta[key];
  return typeof value === "string" ? value : undefined;
};

const DAY_MS = 86_400_000;

/* ------------------------------------------------------------- earnings */

export interface EarningsBreakdown {
  perSecond: number;
  perMinute: number;
  perHour: number;
  perDay: number;
  perWeek: number;
  perMonth: number;
  perYear: number;
}

/** Plain boosted rent at every time scale (no SRB events). Year = 365 days, month = year / 12. */
export function earningsBreakdown(perSecond: number): EarningsBreakdown {
  const safe = Number.isFinite(perSecond) ? Math.max(0, perSecond) : 0;
  const perDay = safe * DAY_SECONDS;
  const perYear = perDay * 365;
  return {
    perSecond: safe,
    perMinute: safe * 60,
    perHour: safe * 3600,
    perDay,
    perWeek: perDay * 7,
    perMonth: perYear / 12,
    perYear,
  };
}

/** Days needed to grow from current to target at a steady rate. Null when the rate is zero. */
export function daysToReach(current: number, target: number, perDay: number): number | null {
  if (!Number.isFinite(target) || !Number.isFinite(current)) return null;
  if (current >= target) return 0;
  if (!Number.isFinite(perDay) || perDay <= 0) return null;
  return (target - current) / perDay;
}

/** Short human duration for a number of days: "3 h", "12 days", "2.1 mo", "1.4 yr". */
export function formatDuration(days: number | null | undefined): string {
  if (days === null || days === undefined || !Number.isFinite(days)) return "—";
  if (days <= 0) return "now";
  const hours = days * 24;
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))} min`;
  if (hours < 48) return `${Math.round(hours)} h`;
  if (days < 60) return `${Math.round(days)} days`;
  if (days < 365) return `${(days / 30.4375).toFixed(1)} mo`;
  return `${(days / 365).toFixed(1)} yr`;
}

export interface DateParts {
  months: number;
  days: number;
}

/** Rough calendar breakdown used for goal ETAs. */
export function splitDuration(days: number | null | undefined): DateParts | null {
  if (days === null || days === undefined || !Number.isFinite(days) || days < 0) return null;
  const months = Math.floor(days / 30.4375);
  const rest = Math.floor(days - months * 30.4375);
  return { months, days: rest };
}

export function etaDate(days: number | null | undefined, from: Date = new Date()): Date | null {
  if (days === null || days === undefined || !Number.isFinite(days)) return null;
  return new Date(from.getTime() + Math.max(0, days) * DAY_MS);
}

/* ------------------------------------------------------------- parcel income */

export interface RarityIncomeRow {
  rarity: ParcelId;
  label: string;
  count: number;
  baseRatePerSec: number;
  boostedRatePerSec: number;
  perDayUsd: number;
  sharePct: number;
  purchaseCostAb: number;
}

/**
 * Rent contribution by rarity for the current portfolio.
 * boost and passport are the multipliers applied after the base rate (passport already includes 1 + pct/100).
 * uptime is 0–100: share of the day the ad boost runs.
 */
export function rarityIncome(
  counts: Partial<RarityCounts> | null | undefined,
  boost: number,
  passportFactor: number,
  uptimePct = 100,
): { rows: RarityIncomeRow[]; totalPerDayUsd: number } {
  const clean = cleanCounts(counts);
  const u = Math.min(1, Math.max(0, uptimePct / 100));
  const labels: Record<ParcelId, string> = { common: "Common", rare: "Rare", epic: "Epic", legendary: "Legendary" };
  const raw = RARITY_ORDER.map((rarity) => {
    const baseRatePerSec = clean[rarity] * Number(RATES[rarity]);
    const boostedRatePerSec = baseRatePerSec * (boost * u + (1 - u)) * passportFactor;
    return { rarity, label: labels[rarity], count: clean[rarity], baseRatePerSec, boostedRatePerSec, perDayUsd: boostedRatePerSec * DAY_SECONDS, purchaseCostAb: clean[rarity] * PARCEL_PRICE_AB };
  });
  const totalPerDayUsd = raw.reduce((sum, row) => sum + row.perDayUsd, 0);
  const rows = raw.map((row) => ({ ...row, sharePct: totalPerDayUsd > 0 ? (row.perDayUsd / totalPerDayUsd) * 100 : 0 }));
  return { rows, totalPerDayUsd };
}

/* ------------------------------------------------------------- history & period changes */

export interface HistoryPoint {
  date: Date;
  dailyRateUsd: number;
  parcels: number;
  badges: number;
  rentBalanceUsd: number;
  lifetimeRentUsd: number;
}

/** Snapshot history, oldest first. lifetimeRentUsd here is rent held + withdrawn at that snapshot. */
export function historyFromSnapshots(snapshots: SnapshotLike[]): HistoryPoint[] {
  return [...snapshots]
    .sort((a, b) => a.recordedAt.getTime() - b.recordedAt.getTime())
    .map((s) => ({
      date: s.recordedAt,
      dailyRateUsd: s.effectiveRatePerSecUsd * DAY_SECONDS,
      parcels: s.totalParcels,
      badges: passportBonusPctFor(s.passportBonusPct),
      rentBalanceUsd: s.rentBalanceUsd,
      lifetimeRentUsd: s.rentBalanceUsd + s.cumulativeWithdrawnUsd,
    }));
}

/** Snapshots do not store the badge count itself, only the bonus tier. Keep the tier as a stand-in. */
function passportBonusPctFor(pct: number): number {
  return Number.isFinite(pct) ? pct : 0;
}

export interface PeriodComparison {
  current: number;
  previous: number;
  changePct: number | null;
}

/**
 * Compare the last `days` of a daily series with the `days` before that.
 * Series points are { date, value }. Days without a point count as zero only when `fillMissing` is true.
 */
export function periodComparison(series: { date: Date; value: number }[], days: number, now: Date = new Date()): PeriodComparison {
  const end = now.getTime();
  const dayMs = DAY_MS;
  const currentStart = end - days * dayMs;
  const previousStart = currentStart - days * dayMs;
  let current = 0;
  let previous = 0;
  for (const point of series) {
    const t = point.date.getTime();
    if (t > currentStart && t <= end) current += point.value;
    else if (t > previousStart && t <= currentStart) previous += point.value;
  }
  return { current, previous, changePct: previous > 0 ? ((current - previous) / previous) * 100 : null };
}

/** Projected cumulative value from startValue, growing by perDay for `days` days. */
export function projectSeries(startValue: number, perDay: number, days: number, points = 12): { day: number; value: number }[] {
  const out: { day: number; value: number }[] = [];
  const n = Math.max(2, Math.min(60, Math.floor(points)));
  for (let i = 0; i <= n; i++) {
    const day = Math.round((i / n) * days);
    out.push({ day, value: startValue + perDay * day });
  }
  return out;
}

/** Average daily growth per day between the oldest and newest value over a time span. */
export function dailyGrowth(from: { date: Date; value: number }, to: { date: Date; value: number }): number | null {
  const days = (to.date.getTime() - from.date.getTime()) / DAY_MS;
  if (!(days >= 0.5)) return null;
  return (to.value - from.value) / days;
}

/* ------------------------------------------------------------- boost */

export interface BoostLog {
  id: string;
  date: Date;
  hours: number;
  multiplier: number;
}

/** Manual boost logs and SRB sessions recorded as events, oldest first. */
export function boostLogsFromEvents(events: EventLike[]): BoostLog[] {
  const out: BoostLog[] = [];
  for (const event of events) {
    const hours = num(event.metadata, "hours") ?? num(event.metadata, "boostedHours");
    const multiplier = num(event.metadata, "multiplier");
    if (event.type === "boost_session") {
      if (hours === undefined || multiplier === undefined) continue;
      out.push({ id: event.id ?? `${event.occurredAt.getTime()}-${out.length}`, date: event.occurredAt, hours: clamp(hours, 0, 24), multiplier: clamp(multiplier, 1, 100) });
    } else if (event.type === "srb_session") {
      if (hours === undefined) continue;
      out.push({ id: event.id ?? `${event.occurredAt.getTime()}-${out.length}`, date: event.occurredAt, hours: clamp(hours, 0, 200), multiplier: clamp(multiplier ?? 50, 1, 100) });
    }
  }
  return out.sort((a, b) => a.date.getTime() - b.date.getTime());
}

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

export interface BoostOverview {
  currentMultiplier: number;
  withoutBoostPerDay: number;
  withBoostPerDay: number;
  boostUpliftPerDay: number;
  uptimePct: number;
  hoursBoostedPerDay: number;
  missedPerDay: number;
  missedPerWeek: number;
  loggedHours: number;
  loggedSessions: number;
  trackedDays: number | null;
  averageHoursPerDay: number | null;
  boostEarningsLogged: number;
  topMultiplier: number | null;
  srbUpliftPerEvent: number;
}

/**
 * Boost figures for the current portfolio.
 * - with/without: the current ad boost and passport bonus, at the latest known uptime.
 * - missed: the extra rent a full day of boost would add for the hours the boost is not running.
 * - boostEarningsLogged: extra rent the logged sessions earned over no boost (base × passport × (multiplier − 1) × hours).
 */
export function boostOverview(input: {
  counts: Partial<RarityCounts>;
  passportPct: number;
  countryCode: string;
  multiplier?: number;
  uptimePct: number;
  logs: BoostLog[];
  config?: BoostTiersConfig | null;
  startedAt?: Date;
  now?: Date;
}): BoostOverview {
  const { counts, passportPct, countryCode, uptimePct, logs, config } = input;
  const now = input.now ?? new Date();
  const total = totalParcels(counts);
  const tierMultiplier = boostMultiplier(total, countryCode, config);
  const currentMultiplier = input.multiplier && input.multiplier >= 1 ? input.multiplier : tierMultiplier;
  const passport = 1 + Math.max(0, passportPct) / 100;
  const base = baseRentPerSec(counts);
  const u = clamp(uptimePct, 0, 100) / 100;
  const withoutBoostPerDay = base * passport * DAY_SECONDS;
  const withBoostPerDay = (base * currentMultiplier * u + base * (1 - u)) * passport * DAY_SECONDS;
  const boostUpliftPerDay = withBoostPerDay - withoutBoostPerDay;
  const unboostedHours = (1 - u) * 24;
  // What those unboosted hours would earn if the boost ran instead.
  const missedPerDay = base * passport * (currentMultiplier - 1) * unboostedHours * 3600;

  const first = logs[0]?.date;
  const start = first && input.startedAt && input.startedAt < first ? input.startedAt : first ?? input.startedAt;
  const trackedDays = start ? Math.max(0, (now.getTime() - start.getTime()) / DAY_MS) : null;
  const loggedHours = logs.reduce((sum, log) => sum + log.hours, 0);
  const averageHoursPerDay = trackedDays && trackedDays >= 1 ? loggedHours / trackedDays : null;
  const boostEarningsLogged = logs.reduce((sum, log) => sum + base * passport * Math.max(0, log.multiplier - 1) * log.hours * 3600, 0);
  const topMultiplier = logs.length > 0 ? Math.max(...logs.map((log) => log.multiplier)) : null;
  const srb = srbWindowEstimate(counts, passportPct, countryCode, undefined, config);

  return {
    currentMultiplier,
    withoutBoostPerDay,
    withBoostPerDay,
    boostUpliftPerDay,
    uptimePct: clamp(uptimePct, 0, 100),
    hoursBoostedPerDay: u * 24,
    missedPerDay,
    missedPerWeek: missedPerDay * 7,
    loggedHours,
    loggedSessions: logs.length,
    trackedDays,
    averageHoursPerDay,
    boostEarningsLogged,
    topMultiplier,
    srbUpliftPerEvent: srb.upliftUsd,
  };
}

/* ------------------------------------------------------------- passport */

export interface BadgeRecord {
  id: string;
  date: Date;
  kind: "city" | "state" | "other";
  name: string;
  region: string | null;
  costAb: number;
}

/** Badge acquisitions recorded as `badge_purchase` events, oldest first. */
export function badgesFromEvents(events: EventLike[]): BadgeRecord[] {
  const out: BadgeRecord[] = [];
  for (const event of events) {
    if (event.type !== "badge_purchase") continue;
    const kindRaw = str(event.metadata, "kind");
    const legacy = str(event.metadata, "badge");
    const name = str(event.metadata, "name") ?? legacy ?? "Badge";
    const kind: BadgeRecord["kind"] = kindRaw === "state" ? "state" : kindRaw === "city" ? "city" : "other";
    const cost = num(event.metadata, "costAb");
    out.push({
      id: event.id ?? `${event.occurredAt.getTime()}-${out.length}`,
      date: event.occurredAt,
      kind,
      name,
      region: str(event.metadata, "region") ?? null,
      costAb: cost !== undefined ? Math.abs(cost) : Math.abs(Math.min(0, event.abDelta)),
    });
  }
  return out.sort((a, b) => a.date.getTime() - b.date.getTime());
}

export interface PassportOverview {
  badges: number;
  bonusPct: number;
  next: { minBadges: number; percent: number; badgesNeeded: number } | null;
  baseRentPerDay: number;
  boostedRentPerDay: number;
  bonusRentPerDay: number;
  stateBadges: number;
  cityBadges: number;
  loggedBadges: number;
  loggedCostAb: number;
  averageDaysPerBadge: number | null;
  projectedNextTierDate: Date | null;
  tiers: { minBadges: number; percent: number; reached: boolean; current: boolean }[];
}

export function passportOverview(input: {
  badges: number;
  counts: Partial<RarityCounts>;
  countryCode: string;
  uptimePct: number;
  config?: BoostTiersConfig | null;
  events: EventLike[];
  now?: Date;
}): PassportOverview {
  const now = input.now ?? new Date();
  const badges = Math.max(0, Math.floor(input.badges));
  const bonusPct = passportBonusPct(badges);
  const next = nextPassportTier(badges);
  const total = totalParcels(input.counts);
  const boost = boostMultiplier(total, input.countryCode, input.config);
  const u = clamp(input.uptimePct, 0, 100) / 100;
  const base = baseRentPerSec(input.counts);
  const factor = boost * u + (1 - u);
  const baseRentPerDay = base * factor * DAY_SECONDS;
  const boostedRentPerDay = base * factor * (1 + bonusPct / 100) * DAY_SECONDS;
  const log = badgesFromEvents(input.events);
  const stateBadges = log.filter((b) => b.kind === "state").length;
  const cityBadges = log.filter((b) => b.kind === "city").length;
  const averageDaysPerBadge = log.length >= 2 ? (log[log.length - 1].date.getTime() - log[0].date.getTime()) / DAY_MS / (log.length - 1) : null;
  const projectedNextTierDate = next && averageDaysPerBadge !== null ? new Date(now.getTime() + averageDaysPerBadge * next.badgesNeeded * DAY_MS) : null;
  return {
    badges,
    bonusPct,
    next,
    baseRentPerDay,
    boostedRentPerDay,
    bonusRentPerDay: boostedRentPerDay - baseRentPerDay,
    stateBadges,
    cityBadges,
    loggedBadges: log.length,
    loggedCostAb: log.reduce((sum, b) => sum + b.costAb, 0),
    averageDaysPerBadge,
    projectedNextTierDate,
    tiers: PASSPORT_TIERS.map((tier) => ({ minBadges: tier.minBadges, percent: tier.percent, reached: badges >= tier.minBadges, current: tier.percent === bonusPct })),
  };
}

/* ------------------------------------------------------------- Atlas Bucks ledger */

export type AbTxCategory = "parcel_purchase" | "badge_purchase" | "rent_to_ab" | "cashout" | "other_spend" | "other_income" | "ads" | "minigames" | "streak" | "arcade" | "surveys" | "wheel_spin" | "merchant" | "mayor_royalties";

export interface AbTransaction {
  id: string;
  date: Date;
  amount: number;
  category: AbTxCategory;
  label: string;
  source: "ab_rollup" | "ab_transaction" | "parcels_delta" | "badge_purchase" | "minigame_session" | "streak_milestone" | "cashout" | "rent_to_ab" | "other";
}

const TX_CATEGORY_LABELS: Record<AbTxCategory, string> = {
  parcel_purchase: "Parcel purchase",
  badge_purchase: "Badge purchase",
  rent_to_ab: "Rent to Atlas Bucks",
  cashout: "Cashout",
  other_spend: "Other spend",
  other_income: "Other income",
  ads: "Rewarded ads",
  minigames: "Minigames",
  streak: "Daily login",
  arcade: "Arcade",
  surveys: "Surveys",
  wheel_spin: "Wheel spin",
  merchant: "Merchant offers",
  mayor_royalties: "Mayor royalties",
};

export const AB_TX_LABEL: Record<AbTxCategory, string> = TX_CATEGORY_LABELS;

/** Every event that moves Atlas Bucks, as a flat ledger (newest first). */
export function abLedgerFromEvents(events: EventLike[]): AbTransaction[] {
  const out: AbTransaction[] = [];
  for (const event of events) {
    const meta = event.metadata;
    let category: AbTxCategory | null = null;
    let label = "";
    let source: AbTransaction["source"] = "other";
    switch (event.type) {
      case "ab_rollup": {
        const src = str(meta, "source");
        category = src && src in TX_CATEGORY_LABELS ? (src as AbTxCategory) : "other_income";
        label = TX_CATEGORY_LABELS[category];
        source = "ab_rollup";
        break;
      }
      case "ab_transaction": {
        const cat = str(meta, "category");
        category = cat && cat in TX_CATEGORY_LABELS ? (cat as AbTxCategory) : event.abDelta >= 0 ? "other_income" : "other_spend";
        label = str(meta, "label") || TX_CATEGORY_LABELS[category];
        source = "ab_transaction";
        break;
      }
      case "parcels_delta": {
        if (event.abDelta === 0) break;
        category = event.abDelta < 0 ? "parcel_purchase" : "other_income";
        label = event.parcelDelta > 0 ? `${event.parcelDelta} parcel${event.parcelDelta === 1 ? "" : "s"}` : "Portfolio adjustment";
        source = "parcels_delta";
        break;
      }
      case "badge_purchase": {
        if (event.abDelta === 0) break;
        category = "badge_purchase";
        label = str(meta, "name") ?? str(meta, "badge") ?? "Passport badge";
        source = "badge_purchase";
        break;
      }
      case "minigame_session": {
        if (event.abDelta === 0) break;
        category = "minigames";
        label = str(meta, "game") ?? "Minigame";
        source = "minigame_session";
        break;
      }
      case "streak_milestone": {
        if (event.abDelta === 0) break;
        category = "streak";
        label = "Login bonus";
        source = "streak_milestone";
        break;
      }
      case "cashout": {
        if (event.abDelta === 0) break;
        category = event.abDelta >= 0 ? "rent_to_ab" : "other_spend";
        label = "Cashout";
        source = "cashout";
        break;
      }
      case "rent_to_ab": {
        category = "rent_to_ab";
        label = "Rent to Atlas Bucks";
        source = "rent_to_ab";
        break;
      }
      default:
        break;
    }
    if (!category || event.abDelta === 0) continue;
    out.push({ id: event.id ?? `${event.occurredAt.getTime()}-${out.length}`, date: event.occurredAt, amount: event.abDelta, category, label, source });
  }
  return out.sort((a, b) => b.date.getTime() - a.date.getTime());
}

export interface AbLedgerSummary {
  earned: number;
  spent: number;
  net: number;
  byCategory: { category: AbTxCategory; label: string; earned: number; spent: number; net: number; count: number }[];
  averageNetPerDay: number | null;
}

/** Totals for the ledger, optionally inside a date window. */
export function summarizeAbLedger(rows: AbTransaction[], opts: { from?: Date; to?: Date } = {}): AbLedgerSummary {
  const from = opts.from?.getTime() ?? -Infinity;
  const to = opts.to?.getTime() ?? Infinity;
  const inWindow = rows.filter((r) => r.date.getTime() >= from && r.date.getTime() <= to);
  const map = new Map<AbTxCategory, { category: AbTxCategory; label: string; earned: number; spent: number; net: number; count: number }>();
  let earned = 0;
  let spent = 0;
  for (const row of inWindow) {
    const entry = map.get(row.category) ?? { category: row.category, label: row.label.length > 0 && row.source === "ab_transaction" ? row.label : TX_CATEGORY_LABELS[row.category], earned: 0, spent: 0, net: 0, count: 0 };
    entry.net += row.amount;
    entry.count += 1;
    if (row.amount >= 0) {
      earned += row.amount;
      entry.earned += row.amount;
    } else {
      spent += -row.amount;
      entry.spent += -row.amount;
    }
    map.set(row.category, entry);
  }
  let spanDays: number | null = null;
  if (inWindow.length > 0) {
    const times = inWindow.map((r) => r.date.getTime());
    const first = Math.min(...times);
    const last = Math.max(...times);
    // Spread across the transactions themselves; a single day of entries counts as one day.
    spanDays = Math.max(1, (last - first) / DAY_MS);
  }
  const net = earned - spent;
  return {
    earned,
    spent,
    net,
    byCategory: [...map.values()].sort((a, b) => b.earned + b.spent - (a.earned + a.spent)),
    averageNetPerDay: spanDays ? net / spanDays : null,
  };
}

/* ------------------------------------------------------------- goals & progress */

export type GoalMetric = "parcels" | "legendary" | "rent_balance" | "lifetime_rent" | "badges" | "atlas_bucks";

export const GOAL_METRICS: { id: GoalMetric; label: string; unit: "count" | "usd"; step: number; hint: string }[] = [
  { id: "parcels", label: "Total parcels", unit: "count", step: 10, hint: "Reach a parcel count" },
  { id: "legendary", label: "Legendary parcels", unit: "count", step: 1, hint: "Own a number of Legendary parcels" },
  { id: "rent_balance", label: "Rent balance", unit: "usd", step: 5, hint: "Accumulate rent in your balance" },
  { id: "lifetime_rent", label: "Lifetime rent earned", unit: "usd", step: 10, hint: "Earn a total of rent over time" },
  { id: "badges", label: "Passport badges", unit: "count", step: 1, hint: "Collect more city and state badges" },
  { id: "atlas_bucks", label: "Atlas Bucks balance", unit: "count", step: 100, hint: "Save up a balance" },
];

export const GOAL_METRIC_IDS: GoalMetric[] = GOAL_METRICS.map((m) => m.id);

export function goalMetricLabel(metric: GoalMetric): string {
  return GOAL_METRICS.find((m) => m.id === metric)?.label ?? metric;
}

export function goalUnit(metric: GoalMetric): "count" | "usd" {
  return GOAL_METRICS.find((m) => m.id === metric)?.unit ?? "count";
}

export interface ProgressContext {
  counts: RarityCounts;
  parcels: number;
  badges: number;
  abBalance: number;
  lifetimeRentUsd: number;
  rentBalanceUsd: number;
  perDayUsd: number;
  parcelsPerDay: number | null;
  badgesPerDay: number | null;
  abPerDay: number | null;
}

/**
 * Growth rates from history: parcels from snapshots (fallback: parcels_delta events),
 * badges from badge_purchase events, Atlas Bucks net flow from events in the last 30 days.
 */
export function buildProgressContext(profile: ProfileLike, snapshots: SnapshotLike[], events: EventLike[], perDayUsd: number, now: Date = new Date()): ProgressContext {
  const counts = cleanCounts(profile.parcels);
  const parcels = totalParcels(counts);

  // Parcel growth: snapshots first.
  let parcelsPerDay: number | null = null;
  if (snapshots.length >= 2) {
    const asc = [...snapshots].sort((a, b) => a.recordedAt.getTime() - b.recordedAt.getTime());
    const first = asc[0];
    const last = asc[asc.length - 1];
    const days = (last.recordedAt.getTime() - first.recordedAt.getTime()) / DAY_MS;
    if (days >= 1) parcelsPerDay = (last.totalParcels - first.totalParcels) / days;
  }
  if (parcelsPerDay === null) {
    const deltas = events.filter((e) => e.type === "parcels_delta" && e.parcelDelta !== 0);
    if (deltas.length > 0) {
      const times = deltas.map((e) => e.occurredAt.getTime());
      const days = Math.max(1, (now.getTime() - Math.min(...times)) / DAY_MS);
      parcelsPerDay = deltas.reduce((sum, e) => sum + e.parcelDelta, 0) / days;
    }
  }
  if (parcelsPerDay !== null && parcelsPerDay <= 0) parcelsPerDay = null;

  // Badge growth: one badge takes (span between first and last acquisition) / badges logged.
  const badgeLog = badgesFromEvents(events);
  let badgesPerDay: number | null = null;
  if (badgeLog.length > 0) {
    const first = badgeLog[0].date.getTime();
    const last = badgeLog[badgeLog.length - 1].date.getTime();
    const days = Math.max(1, (last - first) / DAY_MS);
    if (badgeLog.length >= 2 && days >= 1) badgesPerDay = (badgeLog.length - 1) / days;
  }

  // Atlas Bucks net flow over the last 30 days of logged events.
  const ledger = abLedgerFromEvents(events);
  const since = now.getTime() - 30 * DAY_MS;
  const recent = ledger.filter((row) => row.date.getTime() >= since);
  let abPerDay: number | null = null;
  if (recent.length > 0) {
    const earliest = Math.min(...recent.map((row) => row.date.getTime()));
    const days = Math.max(1, (now.getTime() - earliest) / DAY_MS);
    abPerDay = recent.reduce((sum, row) => sum + row.amount, 0) / days;
  }

  return {
    counts,
    parcels,
    badges: Math.max(0, profile.passportBadges),
    abBalance: Math.max(0, profile.currentAbBalance),
    lifetimeRentUsd: profile.totals.lifetimeRentUsd,
    rentBalanceUsd: profile.totals.currentRentBalanceUsd,
    perDayUsd: Math.max(0, perDayUsd),
    parcelsPerDay,
    badgesPerDay,
    abPerDay,
  };
}

export interface GoalProgress {
  metric: GoalMetric;
  current: number;
  target: number;
  remaining: number;
  pct: number;
  perDay: number | null;
  etaDays: number | null;
  etaDate: Date | null;
  achieved: boolean;
}

export function metricProgress(metric: GoalMetric, target: number, ctx: ProgressContext, now: Date = new Date()): GoalProgress {
  let current = 0;
  let perDay: number | null = null;
  switch (metric) {
    case "parcels":
      current = ctx.parcels;
      perDay = ctx.parcelsPerDay;
      break;
    case "legendary":
      current = ctx.counts.legendary;
      perDay = ctx.parcelsPerDay !== null ? ctx.parcelsPerDay * 0.05 : null;
      break;
    case "rent_balance":
      current = ctx.rentBalanceUsd;
      perDay = ctx.perDayUsd > 0 ? ctx.perDayUsd : null;
      break;
    case "lifetime_rent":
      current = ctx.lifetimeRentUsd;
      perDay = ctx.perDayUsd > 0 ? ctx.perDayUsd : null;
      break;
    case "badges":
      current = ctx.badges;
      perDay = ctx.badgesPerDay;
      break;
    case "atlas_bucks":
      current = ctx.abBalance;
      perDay = ctx.abPerDay !== null && ctx.abPerDay > 0 ? ctx.abPerDay : null;
      break;
  }
  const safeTarget = Number.isFinite(target) ? Math.max(0, target) : 0;
  const remaining = Math.max(0, safeTarget - current);
  const achieved = safeTarget > 0 && current >= safeTarget;
  const etaDays = achieved ? 0 : perDay !== null && perDay > 0 ? remaining / perDay : null;
  return {
    metric,
    current,
    target: safeTarget,
    remaining,
    pct: safeTarget > 0 ? Math.min(1, current / safeTarget) : 0,
    perDay,
    etaDays,
    etaDate: etaDate(daysToReach(current, safeTarget, perDay ?? 0), now),
    achieved,
  };
}

/* ------------------------------------------------------------- milestones */

export interface Milestone {
  id: string;
  scope: "parcels" | "legendary" | "badges" | "rent_balance" | "lifetime_rent" | "atlas_bucks";
  label: string;
  current: number;
  target: number;
  unit: "count" | "usd";
  pct: number;
  etaDays: number | null;
}

const nextAbove = (current: number, steps: number[]): number | null => steps.find((step) => step > current) ?? null;

const PARCEL_STEPS = [10, 25, 50, 100, 150, 250, 365, 500, 750, 1000, 1500, 2500, 5000, 10000, 25000, 50000];
const LEGENDARY_STEPS = [1, 5, 10, 25, 50, 100, 250, 500, 1000];
const BADGE_STEPS = [1, 11, 31, 61, 101];
const RENT_STEPS = [1, 5, 10, 25, 50, 100, 250, 500, 1000, 5000];
const AB_STEPS = [100, 500, 1000, 2500, 5000, 10000, 25000, 50000, 100000, 250000, 500000, 1000000];

/** The next milestone in each area, with progress and an ETA at current growth rates. */
export function nextMilestones(ctx: ProgressContext, now: Date = new Date()): Milestone[] {
  const out: Milestone[] = [];
  const add = (scope: Milestone["scope"], prefix: string, current: number, target: number | null, unit: Milestone["unit"]) => {
    if (target === null) return;
    const metricMap: Record<Milestone["scope"], GoalMetric> = {
      parcels: "parcels",
      legendary: "legendary",
      badges: "badges",
      rent_balance: "rent_balance",
      lifetime_rent: "lifetime_rent",
      atlas_bucks: "atlas_bucks",
    };
    const p = metricProgress(metricMap[scope], target, ctx, now);
    out.push({ id: `${scope}-${target}`, scope, label: `${prefix} ${unit === "usd" ? `$${target.toLocaleString("en-US")}` : target.toLocaleString("en-US")}`, current, target, unit, pct: p.pct, etaDays: p.etaDays });
  };
  add("parcels", "Parcels", ctx.parcels, nextAbove(ctx.parcels, PARCEL_STEPS), "count");
  add("legendary", "Legendary parcels", ctx.counts.legendary, nextAbove(ctx.counts.legendary, LEGENDARY_STEPS), "count");
  add("badges", "Passport badges", ctx.badges, nextAbove(ctx.badges, BADGE_STEPS), "count");
  add("rent_balance", "Rent balance", ctx.rentBalanceUsd, nextAbove(ctx.rentBalanceUsd, RENT_STEPS), "usd");
  add("lifetime_rent", "Lifetime rent", ctx.lifetimeRentUsd, nextAbove(ctx.lifetimeRentUsd, RENT_STEPS), "usd");
  add("atlas_bucks", "Atlas Bucks", ctx.abBalance, nextAbove(ctx.abBalance, AB_STEPS), "count");
  return out;
}

/* ------------------------------------------------------------- unboosted tier & calculator helpers */

/** Boost tier table row for a count, for the earnings calculator and boost page. */
export function tierTable(countryCode: string, config?: BoostTiersConfig | null) {
  const tiers = config?.countries?.[countryCode.toUpperCase()] ?? (countryCode.toUpperCase() === "US" ? US_BOOST_TIERS : US_BOOST_TIERS);
  return tiers;
}

/** Scenario math for the interactive earnings calculator. Uses the same formulas as the engine. */
export function scenarioRent(input: {
  counts: Partial<RarityCounts>;
  badges: number;
  countryCode: string;
  uptimePct?: number;
  boostOverride?: number | null;
  srbEventsPerMonth?: number;
  config?: BoostTiersConfig | null;
}) {
  const counts = cleanCounts(input.counts);
  const total = totalParcels(counts);
  const pct = passportBonusPct(Math.max(0, Math.floor(input.badges)));
  const uptime = clamp(input.uptimePct ?? 100, 0, 100);
  const tierMultiplier = boostMultiplier(total, input.countryCode, input.config);
  const boost = input.boostOverride && input.boostOverride >= 1 ? input.boostOverride : tierMultiplier;
  const basePerSec = baseRentPerSec(counts);
  const effectivePerSec = effectiveRatePerSec(counts, pct, input.countryCode, uptime, input.config) * (boost / tierMultiplier);
  const plain = earningsBreakdown(effectivePerSec);
  const srb = srbWindowEstimate(counts, pct, input.countryCode, undefined, input.config);
  const eventsPerMonth = Math.max(0, input.srbEventsPerMonth ?? 2);
  const srbUpliftPerYear = srb.upliftUsd * eventsPerMonth * 12 * (boost / tierMultiplier);
  const yearlyWithSrb = plain.perYear + srbUpliftPerYear;
  const tier = boostTierFor(total, input.countryCode, input.config);
  const nextTier = nextBoostTier(total, input.countryCode, input.config);
  return {
    total,
    basePerSec,
    passportPct: pct,
    boost,
    tierMultiplier,
    tier,
    nextTier,
    ...plain,
    yearlyWithSrb,
    srbUpliftPerYear,
  };
}

export const PARCEL_META = PARCELS;

/* ------------------------------------------------------------- insights */

export type InsightCategory = "performance" | "portfolio" | "milestones" | "boost" | "passport" | "atlas_bucks" | "sync";

export const INSIGHT_CATEGORIES: { id: InsightCategory; label: string }[] = [
  { id: "performance", label: "Performance" },
  { id: "portfolio", label: "Portfolio" },
  { id: "milestones", label: "Milestones" },
  { id: "boost", label: "Boost" },
  { id: "passport", label: "Passport" },
  { id: "atlas_bucks", label: "Atlas Bucks" },
  { id: "sync", label: "Sync & data" },
];

export const INSIGHT_CATEGORY_IDS: InsightCategory[] = INSIGHT_CATEGORIES.map((c) => c.id);

export interface Insight {
  id: string;
  category: InsightCategory;
  tone: "positive" | "info" | "warning";
  title: string;
  detail: string;
}

const fmtUsd = (value: number): string => {
  const abs = Math.abs(value);
  const digits = abs === 0 ? 2 : abs < 0.01 ? 6 : abs < 1 ? 4 : 2;
  return `$${abs.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
};

/** Account insights and alerts built from saved data. Nothing is shown when there is nothing to say. */
export function buildInsights(input: {
  profile: ProfileLike;
  snapshots: SnapshotLike[];
  events: EventLike[];
  config?: BoostTiersConfig | null;
  lastSyncAt?: Date | null;
  syncError?: string | null;
  now?: Date;
}): Insight[] {
  const now = input.now ?? new Date();
  const { profile, snapshots, events } = input;
  const out: Insight[] = [];
  const counts = cleanCounts(profile.parcels);
  const total = totalParcels(counts);
  const badgeLog = badgesFromEvents(events);

  /* sync */
  if (input.syncError) {
    out.push({ id: "sync-error", category: "sync", tone: "warning", title: "Account sync failed", detail: `${input.syncError} Your saved data is still on this device until the connection returns.` });
  }
  if (input.lastSyncAt && now.getTime() - input.lastSyncAt.getTime() > 7 * DAY_MS) {
    out.push({ id: "sync-stale", category: "sync", tone: "warning", title: "No portfolio update in over a week", detail: `Last account sync was ${input.lastSyncAt.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}. Log a portfolio update to keep your history accurate.` });
  }

  /* performance */
  if (snapshots.length >= 2) {
    const asc = [...snapshots].sort((a, b) => a.recordedAt.getTime() - b.recordedAt.getTime());
    const first = asc[0];
    const last = asc[asc.length - 1];
    const rateFirst = first.effectiveRatePerSecUsd;
    const rateLast = last.effectiveRatePerSecUsd;
    if (rateFirst > 0 && rateLast > 0) {
      const pct = ((rateLast - rateFirst) / rateFirst) * 100;
      if (Math.abs(pct) >= 1) {
        out.push({
          id: "rate-trend",
          category: "performance",
          tone: pct > 0 ? "positive" : "warning",
          title: pct > 0 ? `Rent rate is up ${pct.toFixed(1)}%` : `Rent rate is down ${Math.abs(pct).toFixed(1)}%`,
          detail: `${fmtUsd(rateFirst * DAY_SECONDS)} per day on ${first.recordedAt.toLocaleDateString("en-US", { month: "short", day: "numeric" })} → ${fmtUsd(rateLast * DAY_SECONDS)} per day now.`,
        });
      }
    }
    const days = (last.recordedAt.getTime() - first.recordedAt.getTime()) / DAY_MS;
    if (days >= 1) {
      const earned = last.rentBalanceUsd + last.cumulativeWithdrawnUsd - (first.rentBalanceUsd + first.cumulativeWithdrawnUsd);
      if (earned > 0) {
        out.push({ id: "rent-earned", category: "performance", tone: "info", title: `${fmtUsd(earned)} rent earned in ${Math.round(days)} days`, detail: `That is about ${fmtUsd(earned / days)} per day on average since your first snapshot.` });
      }
    }
  } else if (snapshots.length < 2) {
    out.push({ id: "need-history", category: "performance", tone: "info", title: "Add one more snapshot for trends", detail: "History charts, period changes and ETAs need at least two saved portfolio updates." });
  }

  /* portfolio */
  if (total > 0) {
    const legendaryPct = (counts.legendary / total) * 100;
    if (legendaryPct > 8) {
      out.push({ id: "legendary-luck", category: "portfolio", tone: "positive", title: `Legendary parcels are ${legendaryPct.toFixed(1)}% of your land`, detail: `Drop odds are 5%. Your mix beats the odds by ${(legendaryPct - 5).toFixed(1)} points.` });
    } else if (total >= 40 && legendaryPct < 2) {
      out.push({ id: "legendary-dry", category: "portfolio", tone: "info", title: `Only ${counts.legendary} Legendary parcels so far`, detail: `Drop odds are 5%; a typical ${total}-parcel portfolio has about ${(total * 0.05).toFixed(1)}.` });
    }
    // Next boost tier jump.
    const nextTier = nextBoostTier(total, profile.countryCode, input.config);
    if (nextTier) {
      const currentMult = boostMultiplier(total, profile.countryCode, input.config);
      const away = nextTier.minParcels - total;
      if (nextTier.multiplier < currentMult && away <= 15) {
        out.push({
          id: "tier-cliff",
          category: "boost",
          tone: "warning",
          title: `Next parcel buys drop your boost to ${nextTier.multiplier}×`,
          detail: `At ${nextTier.minParcels} parcels the ad boost falls from ${currentMult}× to ${nextTier.multiplier}×. Save Atlas Bucks and buy past the dip in one go.`,
        });
      } else if (nextTier.multiplier > currentMult) {
        out.push({
          id: "tier-up",
          category: "boost",
          tone: "info",
          title: `${away} parcels to ${nextTier.multiplier}× boost`,
          detail: `At ${nextTier.minParcels} parcels your ad boost rises from ${currentMult}× to ${nextTier.multiplier}×.`,
        });
      }
    }
  }

  /* boost */
  const latest = snapshots.length > 0 ? [...snapshots].sort((a, b) => b.recordedAt.getTime() - a.recordedAt.getTime())[0] : null;
  if (latest && latest.estimatedBoostUptimePct < 90 && total > 0) {
    const base = baseRentPerSec(counts);
    const passport = 1 + Math.max(0, profile.passportBonusPct) / 100;
    const boost = boostMultiplier(total, profile.countryCode, input.config);
    const missedPerDay = base * passport * (boost - 1) * (1 - latest.estimatedBoostUptimePct / 100) * 24 * 3600;
    if (missedPerDay > 0) {
      out.push({
        id: "boost-missed",
        category: "boost",
        tone: "warning",
        title: `About ${fmtUsd(missedPerDay)} of boost rent missed per day`,
        detail: `Your boost runs ${Math.round(latest.estimatedBoostUptimePct)}% of the day. Each extra boosted hour adds ${fmtUsd((base * passport * (boost - 1) * 3600))}.`,
      });
    }
  }
  if (total > 0) {
    const srb = srbWindowEstimate(counts, profile.passportBonusPct, profile.countryCode, undefined, input.config);
    if (srb.upliftUsd > 0) {
      out.push({ id: "srb-window", category: "boost", tone: "info", title: `A 32-hour SRB event adds about ${fmtUsd(srb.upliftUsd)}`, detail: `Keep your ad boost running when a Super Rent Boost event starts: boosted parcels earn 50× instead of ${boostMultiplier(total, profile.countryCode, input.config)}×.` });
    }
  }

  /* passport */
  const nextPassport = nextPassportTier(profile.passportBadges);
  if (nextPassport) {
    const base = baseRentPerSec(counts);
    const boost = boostMultiplier(total, profile.countryCode, input.config);
    const extraPct = nextPassport.percent - profile.passportBonusPct;
    const extraPerDay = base * boost * (extraPct / 100) * DAY_SECONDS;
    out.push({
      id: "passport-next",
      category: "passport",
      tone: extraPerDay > 0 ? "info" : "info",
      title: `${nextPassport.badgesNeeded} badge${nextPassport.badgesNeeded === 1 ? "" : "s"} to +${nextPassport.percent}% passport bonus`,
      detail: extraPerDay > 0 ? `That tier adds about ${fmtUsd(extraPerDay)} per day at your current boost and parcels.` : "Badge bonuses multiply all rent, including boosted rent.",
    });
  }

  /* atlas bucks */
  const ledger = summarizeAbLedger(abLedgerFromEvents(events));
  if (ledger.spent > 0 || ledger.earned > 0) {
    out.push({
      id: "ab-ledger",
      category: "atlas_bucks",
      tone: "info",
      title: `${Math.round(ledger.earned).toLocaleString("en-US")} AB earned, ${Math.round(ledger.spent).toLocaleString("en-US")} AB spent`,
      detail: ledger.averageNetPerDay !== null ? `Net flow is about ${ledger.averageNetPerDay >= 0 ? "+" : "−"}${Math.abs(Math.round(ledger.averageNetPerDay)).toLocaleString("en-US")} AB per day across your logged transactions.` : "Log rollups and purchases to see your net flow.",
    });
  }
  const biggestSpend = ledger.byCategory.filter((c) => c.spent > 0).sort((a, b) => b.spent - a.spent)[0];
  if (biggestSpend && ledger.spent > 0) {
    out.push({ id: "ab-biggest-spend", category: "atlas_bucks", tone: "info", title: `Largest Atlas Bucks cost: ${biggestSpend.label}`, detail: `${Math.round(biggestSpend.spent).toLocaleString("en-US")} AB across ${biggestSpend.count} transaction${biggestSpend.count === 1 ? "" : "s"} (${Math.round((biggestSpend.spent / ledger.spent) * 100)}% of logged spending).` });
  }

  /* milestones */
  const ctx = buildProgressContext(profile, snapshots, events, latest ? latest.effectiveRatePerSecUsd * DAY_SECONDS : 0, now);
  for (const milestone of nextMilestones(ctx, now)) {
    if (milestone.etaDays !== null && milestone.etaDays > 0 && milestone.etaDays <= 14) {
      out.push({ id: `milestone-${milestone.id}`, category: "milestones", tone: "positive", title: `${milestone.label} is ${formatDuration(milestone.etaDays)} away`, detail: `${milestone.unit === "usd" ? fmtUsd(milestone.current) : Math.round(milestone.current).toLocaleString("en-US")} of ${milestone.unit === "usd" ? fmtUsd(milestone.target) : milestone.target.toLocaleString("en-US")} reached (${Math.round(milestone.pct * 100)}%).` });
    }
  }
  if (badgeLog.length === 0 && profile.passportBadges > 0) {
    out.push({ id: "badges-unlogged", category: "passport", tone: "info", title: "Log your city and state badges", detail: "You have badges but no badge history yet. Log each badge in Passport to see state vs city counts and the next tier date." });
  }

  return out;
}

/* ------------------------------------------------------------- test surface */

export const ANALYTICS_CONSTANTS = {
  DAY_SECONDS,
  PARCEL_PRICE_AB,
  BADGE_PRICE_AB,
} as const;

export { RATES };
