/**
 * Pure domain calculations for the player tracker backend.
 *
 * Rates come from src/config/game.ts so the service layer and the calculators always agree.
 * All money values here are plain USD numbers (the calculators keep BigInt attodollars for display).
 */
import {
  BUCKS_RATE,
  LOGIN_BASE,
  LOGIN_CYCLE_DAYS,
  LOGIN_MILESTONES,
  PASSPORT_TIERS,
  RATES,
  SRB_EVENT_HOURS,
  SRB_MULTIPLIER,
  SRB_PARCEL_CAP,
  US_BOOST_TIERS,
  type BoostTierRow,
  type ParcelId,
} from "../config/game";

export type Rarity = ParcelId;
export type RarityCounts = Record<Rarity, number>;
/** The five passport bonus values the game uses. */
export type PassportBonusPct = 0 | 5 | 10 | 15 | 20 | 25;

export const RARITY_ORDER: Rarity[] = ["common", "rare", "epic", "legendary"];
export const MAX_PARCELS_PER_RARITY = 1_000_000;

/** Base rent per parcel per second, in USD, from the game's published rates. */
export const BASE_RATE_PER_SEC_USD = {
  common: Number(RATES.common),
  rare: Number(RATES.rare),
  epic: Number(RATES.epic),
  legendary: Number(RATES.legendary),
} as const;

/** Published drop odds for a new parcel. Used to compare real rarity drift against what odds predict. */
export const RARITY_ODDS: Record<Rarity, number> = {
  common: 0.5,
  rare: 0.3,
  epic: 0.15,
  legendary: 0.05,
};

/** Built-in ad-boost tiers by country. The `config/boostTiers` document can override or extend these. */
export const BOOST_TIERS_BY_COUNTRY: Record<string, BoostTierRow[]> = {
  US: US_BOOST_TIERS,
};

/** Shape of the read-only `config/boostTiers` document. */
export interface BoostTiersConfig {
  version: number;
  countries: Record<string, BoostTierRow[]>;
}

export const SRB = {
  multiplier: SRB_MULTIPLIER,
  hours: SRB_EVENT_HOURS,
  parcelCap: SRB_PARCEL_CAP,
} as const;

/** Atlas Bucks needed for one parcel at the base rate (25 AB). The end-of-month rate is 33 AB. */
export const AB_PER_PARCEL_BASE = BUCKS_RATE.base;
export const AB_PER_PARCEL_MONTH_END = BUCKS_RATE.monthEnd;

const clampCount = (value: unknown): number => {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? Math.min(MAX_PARCELS_PER_RARITY, Math.max(0, Math.floor(n))) : 0;
};

/** Drop anything that is not a valid count and cap each rarity. */
export function cleanCounts(counts: Partial<RarityCounts> | null | undefined): RarityCounts {
  return {
    common: clampCount(counts?.common),
    rare: clampCount(counts?.rare),
    epic: clampCount(counts?.epic),
    legendary: clampCount(counts?.legendary),
  };
}

export function totalParcels(counts: Partial<RarityCounts> | null | undefined): number {
  const clean = cleanCounts(counts);
  return RARITY_ORDER.reduce((sum, id) => sum + clean[id], 0);
}

/** Plain rent per second before any boost or passport bonus. */
export function baseRentPerSec(counts: Partial<RarityCounts> | null | undefined): number {
  const clean = cleanCounts(counts);
  return RARITY_ORDER.reduce((sum, id) => sum + clean[id] * BASE_RATE_PER_SEC_USD[id], 0);
}

/** 1–10 = +5%, 11–30 = +10%, 31–60 = +15%, 61–100 = +20%, 101+ = +25%. Zero badges = 0%. */
export function passportBonusPct(badges: number): PassportBonusPct {
  const clean = Number.isFinite(badges) ? Math.max(0, Math.floor(badges)) : 0;
  let pct: PassportBonusPct = 0;
  for (const tier of PASSPORT_TIERS) if (clean >= tier.minBadges) pct = tier.percent as PassportBonusPct;
  return pct;
}

/** Badges needed for the next passport tier, or null when already at the top tier. */
export function nextPassportTier(badges: number): { minBadges: number; percent: PassportBonusPct; badgesNeeded: number } | null {
  const clean = Math.max(0, Math.floor(badges));
  for (const tier of PASSPORT_TIERS) {
    if (clean < tier.minBadges) return { minBadges: tier.minBadges, percent: tier.percent as PassportBonusPct, badgesNeeded: tier.minBadges - clean };
  }
  return null;
}

/** Clean a `config/boostTiers` payload. Returns null when it is not usable. */
export function cleanBoostTiersConfig(input: unknown): BoostTiersConfig | null {
  if (!input || typeof input !== "object") return null;
  const raw = input as { version?: unknown; countries?: unknown };
  if (!raw.countries || typeof raw.countries !== "object") return null;
  const countries: Record<string, BoostTierRow[]> = {};
  for (const [code, rows] of Object.entries(raw.countries as Record<string, unknown>)) {
    if (!/^[A-Z]{2}$/.test(code) || !Array.isArray(rows)) continue;
    const tiers: BoostTierRow[] = [];
    for (const row of rows) {
      if (!row || typeof row !== "object") continue;
      const r = row as { minParcels?: unknown; multiplier?: unknown };
      const minParcels = Number(r.minParcels);
      const multiplier = Number(r.multiplier);
      if (!Number.isInteger(minParcels) || minParcels < 1 || !Number.isFinite(multiplier) || multiplier < 1 || multiplier > 100) continue;
      tiers.push({ minParcels, multiplier });
    }
    if (tiers.length > 0) countries[code] = tiers.sort((a, b) => a.minParcels - b.minParcels);
  }
  if (Object.keys(countries).length === 0) return null;
  const version = Number.isFinite(Number(raw.version)) ? Math.max(0, Math.floor(Number(raw.version))) : 1;
  return { version, countries };
}

/** Tier table for a country: the `config/boostTiers` document first, then the built-in table. */
export function tiersForCountry(countryCode: string, config?: BoostTiersConfig | null): BoostTierRow[] {
  const code = String(countryCode || "US").toUpperCase();
  return config?.countries?.[code] ?? BOOST_TIERS_BY_COUNTRY[code] ?? US_BOOST_TIERS;
}

/** Boost tier for a parcel count. 150 parcels = 30×, 151 parcels = 20× (US table). */
export function boostTierFor(total: number, countryCode = "US", config?: BoostTiersConfig | null): BoostTierRow | null {
  const tiers = tiersForCountry(countryCode, config);
  let found: BoostTierRow | null = null;
  for (const tier of tiers) if (total >= tier.minParcels) found = tier;
  return found;
}

/** Ad boost multiplier for a parcel count. Zero parcels earn no boost (returns 1). */
export function boostMultiplier(total: number, countryCode = "US", config?: BoostTiersConfig | null): number {
  return boostTierFor(total, countryCode, config)?.multiplier ?? 1;
}

/** The next boost tier above this parcel count, or null at the top tier. */
export function nextBoostTier(total: number, countryCode = "US", config?: BoostTiersConfig | null): BoostTierRow | null {
  for (const tier of tiersForCountry(countryCode, config)) if (tier.minParcels > total) return tier;
  return null;
}

/**
 * Effective rent per second.
 * rate * boostMultiplier * (1 + passportBonusPct / 100), scaled by how much of the day the boost runs:
 *
 *   (base * boost * u + base * (1 - u)) * (1 + passportBonusPct / 100),  u = boostUptimePct / 100
 *
 * With the default 100% the boost runs all day, so this equals base * boost * (1 + bonus).
 */
export function effectiveRatePerSec(
  counts: Partial<RarityCounts> | null | undefined,
  passportPct: number,
  countryCode = "US",
  boostUptimePct = 100,
  config?: BoostTiersConfig | null,
): number {
  const base = baseRentPerSec(counts);
  if (base <= 0) return 0;
  const total = totalParcels(counts);
  const boost = boostMultiplier(total, countryCode, config);
  const pct = Math.max(0, Number.isFinite(passportPct) ? passportPct : 0);
  const u = Math.min(1, Math.max(0, (Number.isFinite(boostUptimePct) ? boostUptimePct : 100) / 100));
  return (base * boost * u + base * (1 - u)) * (1 + pct / 100);
}

/**
 * What happens when you cross the next tier boundary.
 * Uses the average rent per parcel of the current portfolio for the extra parcels.
 * abCostBase and abCostMonthEnd show the Atlas Bucks needed to buy the remaining parcels.
 */
export function nextTierJump(
  counts: Partial<RarityCounts> | null | undefined,
  passportPct: number,
  countryCode = "US",
  config?: BoostTiersConfig | null,
): {
  atParcels: number;
  parcelsToNext: number;
  abPerParcelBase: number;
  abCostBase: number;
  abCostMonthEnd: number;
  currentMultiplier: number;
  nextMultiplier: number;
  rateBefore: number;
  rateAfter: number;
  changePct: number;
} | null {
  const clean = cleanCounts(counts);
  const total = totalParcels(clean);
  const next = nextBoostTier(total, countryCode, config);
  if (!next) return null;
  const currentMultiplier = boostMultiplier(total, countryCode, config);
  const base = baseRentPerSec(clean);
  const perParcel = total > 0 ? base / total : 0;
  const parcelsToNext = next.minParcels - total;
  const pct = Math.max(0, Number.isFinite(passportPct) ? passportPct : 0);
  const rateBefore = base * currentMultiplier * (1 + pct / 100);
  const rateAfter = (base + perParcel * parcelsToNext) * next.multiplier * (1 + pct / 100);
  return {
    atParcels: next.minParcels,
    parcelsToNext,
    abPerParcelBase: AB_PER_PARCEL_BASE,
    abCostBase: parcelsToNext * AB_PER_PARCEL_BASE,
    abCostMonthEnd: parcelsToNext * AB_PER_PARCEL_MONTH_END,
    currentMultiplier,
    nextMultiplier: next.multiplier,
    rateBefore,
    rateAfter,
    changePct: rateBefore > 0 ? ((rateAfter - rateBefore) / rateBefore) * 100 : 0,
  };
}

/**
 * Super Rent Boost window: every hour boosted at 50× (instead of the regular boost) on the first
 * 150,000 parcels. Parcels above the cap keep the normal effective rate.
 */
export function srbWindowEstimate(
  counts: Partial<RarityCounts> | null | undefined,
  passportPct: number,
  countryCode = "US",
  hours = SRB.hours,
  config?: BoostTiersConfig | null,
): {
  multiplier: number;
  hours: number;
  cappedParcels: number;
  baseRatePerSec: number;
  srbRatePerSec: number;
  srbRentUsd: number;
  normalRentUsd: number;
  upliftUsd: number;
} {
  const clean = cleanCounts(counts);
  const total = totalParcels(clean);
  const base = baseRentPerSec(clean);
  const pct = Math.max(0, Number.isFinite(passportPct) ? passportPct : 0);
  const passport = 1 + pct / 100;
  const cappedParcels = Math.min(total, SRB.parcelCap);
  const cappedBase = total > 0 ? base * (cappedParcels / total) : 0;
  const restBase = base - cappedBase;
  const srbRatePerSec = (cappedBase * SRB.multiplier + restBase * boostMultiplier(total, countryCode, config)) * passport;
  const normalRatePerSec = base * boostMultiplier(total, countryCode, config) * passport;
  const seconds = Math.max(0, hours) * 3600;
  return {
    multiplier: SRB.multiplier,
    hours: Math.max(0, hours),
    cappedParcels,
    baseRatePerSec: base,
    srbRatePerSec,
    srbRentUsd: srbRatePerSec * seconds,
    normalRentUsd: normalRatePerSec * seconds,
    upliftUsd: (srbRatePerSec - normalRatePerSec) * seconds,
  };
}

/**
 * Yearly USD projection: normal boosted rent for 365 days plus the SRB uplift.
 * eventsPerMonth is how many 32-hour SRB events happen each month.
 */
export function annualRentProjection(
  counts: Partial<RarityCounts> | null | undefined,
  passportPct: number,
  countryCode = "US",
  opts: { boostUptimePct?: number; srbEventsPerMonth?: number; config?: BoostTiersConfig | null } = {},
): {
  yearlyBaseUsd: number;
  yearlySrbUpliftUsd: number;
  yearlyTotalUsd: number;
  dailyAverageUsd: number;
  monthlyAverageUsd: number;
} {
  const uptime = opts.boostUptimePct ?? 100;
  const eventsPerMonth = Math.max(0, Number.isFinite(opts.srbEventsPerMonth ?? 0) ? (opts.srbEventsPerMonth ?? 0) : 0);
  const dailyRate = effectiveRatePerSec(counts, passportPct, countryCode, uptime, opts.config);
  const yearlyBaseUsd = dailyRate * 365 * 86_400;
  const srb = srbWindowEstimate(counts, passportPct, countryCode, SRB.hours, opts.config);
  const yearlySrbUpliftUsd = srb.upliftUsd * eventsPerMonth * 12;
  const yearlyTotalUsd = yearlyBaseUsd + yearlySrbUpliftUsd;
  return {
    yearlyBaseUsd,
    yearlySrbUpliftUsd,
    yearlyTotalUsd,
    dailyAverageUsd: yearlyTotalUsd / 365,
    monthlyAverageUsd: yearlyTotalUsd / 12,
  };
}

/** The parts of a snapshot or profile a diff needs. */
export interface SnapshotLike {
  recordedAt: Date | number | { toDate(): Date };
  totalParcels: number;
  rarityCounts: Partial<RarityCounts>;
  passportBonusPct: number;
  effectiveRatePerSecUsd: number;
  rentBalanceUsd: number;
  cumulativeWithdrawnUsd: number;
}

const toDate = (value: SnapshotLike["recordedAt"]): Date =>
  value instanceof Date ? value : typeof value === "number" ? new Date(value) : value && typeof value.toDate === "function" ? value.toDate() : new Date(0);

export interface SnapshotDiff {
  from: Date;
  to: Date;
  days: number;
  hours: number;
  parcelsGained: number;
  rarityDeltas: RarityCounts;
  /** Actual share of new parcels per rarity minus the share drop odds predict. Sums to 0. */
  rarityDrift: RarityCounts;
  expectedParcels: RarityCounts;
  actualParcels: RarityCounts;
  rateBefore: number;
  rateAfter: number;
  rateChangePct: number;
  rentEarnedUsd: number;
  withdrawnDeltaUsd: number;
  /** (rent still held + withdrawn) ÷ out-of-pocket spend, when a spend figure is given. */
  netCashRoi: number | null;
  /** Average dollars cashed out per day between the two snapshots. */
  cashoutVelocityUsdPerDay: number;
  /** Current run rate: effective rate per second × 86,400. */
  dailyRateUsd: number;
  /** Spend not yet recovered from rent held plus withdrawn. Null when no spend figure is given. */
  breakEvenUsdRemaining: number | null;
  /** Days to recover the rest at the current daily rate. Null when it cannot be paid off from rent. */
  breakEvenDays: number | null;
}

/**
 * Compare any two snapshots (or one snapshot against the current state).
 * Returns parcels gained, rarity drift against drop odds, rate change, net cash ROI versus
 * out-of-pocket spend, cashout speed and a break-even estimate.
 */
export function diffSnapshots(from: SnapshotLike, to: SnapshotLike, opts: { outOfPocketSpendUsd?: number } = {}): SnapshotDiff {
  const fromDate = toDate(from.recordedAt);
  const toDateValue = toDate(to.recordedAt);
  const hours = Math.max(0, (toDateValue.getTime() - fromDate.getTime()) / 3_600_000);
  const days = hours / 24;

  const fromCounts = cleanCounts(from.rarityCounts);
  const toCounts = cleanCounts(to.rarityCounts);
  const rarityDeltas = {
    common: toCounts.common - fromCounts.common,
    rare: toCounts.rare - fromCounts.rare,
    epic: toCounts.epic - fromCounts.epic,
    legendary: toCounts.legendary - fromCounts.legendary,
  } as RarityCounts;
  const parcelsGained = to.totalParcels - from.totalParcels;

  // Drift compares the mix of new parcels with what drop odds predict.
  // When parcels went down (a sale or a correction) there is no mix to compare, so drift is zero.
  const added = parcelsGained > 0 ? parcelsGained : 0;
  const expectedParcels = {
    common: Math.round(added * RARITY_ODDS.common),
    rare: Math.round(added * RARITY_ODDS.rare),
    epic: Math.round(added * RARITY_ODDS.epic),
    legendary: Math.round(added * RARITY_ODDS.legendary),
  } as RarityCounts;
  const actualShare = (id: Rarity) => (added > 0 ? rarityDeltas[id] / added : 0);
  const rarityDrift = {
    common: added > 0 ? actualShare("common") - RARITY_ODDS.common : 0,
    rare: added > 0 ? actualShare("rare") - RARITY_ODDS.rare : 0,
    epic: added > 0 ? actualShare("epic") - RARITY_ODDS.epic : 0,
    legendary: added > 0 ? actualShare("legendary") - RARITY_ODDS.legendary : 0,
  } as RarityCounts;

  const rentEarnedUsd = to.rentBalanceUsd - from.rentBalanceUsd + (to.cumulativeWithdrawnUsd - from.cumulativeWithdrawnUsd);
  const withdrawnDeltaUsd = to.cumulativeWithdrawnUsd - from.cumulativeWithdrawnUsd;
  const spend = opts.outOfPocketSpendUsd;
  const heldPlusWithdrawn = to.rentBalanceUsd + to.cumulativeWithdrawnUsd;
  const netCashRoi = typeof spend === "number" && spend > 0 ? heldPlusWithdrawn / spend : null;
  const dailyRateUsd = to.effectiveRatePerSecUsd * 86_400;
  const breakEvenUsdRemaining = typeof spend === "number" ? Math.max(0, spend - heldPlusWithdrawn) : null;
  const breakEvenDays =
    breakEvenUsdRemaining === null ? null : breakEvenUsdRemaining === 0 ? 0 : dailyRateUsd > 0 ? breakEvenUsdRemaining / dailyRateUsd : null;

  return {
    from: fromDate,
    to: toDateValue,
    days,
    hours,
    parcelsGained,
    rarityDeltas,
    rarityDrift,
    expectedParcels,
    actualParcels: rarityDeltas,
    rateBefore: from.effectiveRatePerSecUsd,
    rateAfter: to.effectiveRatePerSecUsd,
    rateChangePct: from.effectiveRatePerSecUsd > 0 ? ((to.effectiveRatePerSecUsd - from.effectiveRatePerSecUsd) / from.effectiveRatePerSecUsd) * 100 : 0,
    rentEarnedUsd,
    withdrawnDeltaUsd,
    netCashRoi,
    cashoutVelocityUsdPerDay: days > 0 ? withdrawnDeltaUsd / days : 0,
    dailyRateUsd,
    breakEvenUsdRemaining,
    breakEvenDays,
  };
}

/* ------------------------------------------------------------- minigames */

export type MinigameGame = "racer" | "fishing" | "golf" | "warship" | "bowling" | "other";
export const MINIGAME_GAMES: MinigameGame[] = ["racer", "fishing", "golf", "warship", "bowling", "other"];

export const MINIGAME_LABELS: Record<MinigameGame, string> = {
  racer: "Racer",
  fishing: "Fishing",
  golf: "Golf",
  warship: "Warship",
  bowling: "Bowling",
  other: "Other",
};

/** One post-event minigame summary (never an individual match). */
export interface MinigameSession {
  game: MinigameGame;
  abSpent: number;
  abWon: number;
  wins?: number;
  rank?: number;
  placementBracket?: string;
  region?: "state" | "country";
}

const cleanAb = (value: unknown): number => {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? Math.min(1e9, Math.max(0, n)) : 0;
};

/** Net Atlas Bucks from one session: abWon - abSpent. */
export function minigameNetAb(session: Pick<MinigameSession, "abSpent" | "abWon">): number {
  return cleanAb(session.abWon) - cleanAb(session.abSpent);
}

/** Profit as a percent of what was spent. Null when nothing was spent. */
export function minigameRoiPct(session: Pick<MinigameSession, "abSpent" | "abWon">): number | null {
  const spent = cleanAb(session.abSpent);
  if (spent <= 0) return null;
  return (minigameNetAb(session) / spent) * 100;
}

export interface MinigameStats {
  game: MinigameGame;
  label: string;
  sessions: number;
  abSpent: number;
  abWon: number;
  netAb: number;
  roiPct: number | null;
  avgProfitPerEvent: number;
  bestNetAb: number;
  /** Win share out of the sessions that recorded wins. Null when none did. */
  winRatePct: number | null;
}

export interface MinigameAnalysis {
  sessions: number;
  abSpent: number;
  abWon: number;
  netAb: number;
  roiPct: number | null;
  avgProfitPerEvent: number;
  byGame: MinigameStats[];
  /** Game with the highest total net Atlas Bucks, or null when there is no session. */
  mostProfitable: MinigameGame | null;
  /** Game with the lowest total net Atlas Bucks, or null when there is no session. */
  leastProfitable: MinigameGame | null;
}

const emptyGameStats = (game: MinigameGame): MinigameStats => ({
  game,
  label: MINIGAME_LABELS[game],
  sessions: 0,
  abSpent: 0,
  abWon: 0,
  netAb: 0,
  roiPct: null,
  avgProfitPerEvent: 0,
  bestNetAb: 0,
  winRatePct: null,
});

/** Which minigames earn Atlas Bucks and which lose them. */
export function analyzeMinigames(sessions: MinigameSession[]): MinigameAnalysis {
  const byGame = new Map<MinigameGame, MinigameStats & { winSessions: number; winningSessions: number }>();
  let totalSpent = 0;
  let totalWon = 0;
  let count = 0;

  for (const session of sessions) {
    const game: MinigameGame = MINIGAME_GAMES.includes(session.game) ? session.game : "other";
    const spent = cleanAb(session.abSpent);
    const won = cleanAb(session.abWon);
    const net = won - spent;
    const stats = byGame.get(game) ?? { ...emptyGameStats(game), winSessions: 0, winningSessions: 0 };
    stats.sessions += 1;
    stats.abSpent += spent;
    stats.abWon += won;
    stats.netAb += net;
    if (stats.sessions === 1 || net > stats.bestNetAb) stats.bestNetAb = net;
    if (session.wins !== undefined && Number.isFinite(session.wins)) {
      stats.winSessions += 1;
      if (session.wins > 0) stats.winningSessions += 1;
    }
    byGame.set(game, stats);
    totalSpent += spent;
    totalWon += won;
    count += 1;
  }

  const rows: MinigameStats[] = [...byGame.values()]
    .map((s) => ({
      game: s.game,
      label: s.label,
      sessions: s.sessions,
      abSpent: s.abSpent,
      abWon: s.abWon,
      netAb: s.netAb,
      roiPct: s.abSpent > 0 ? (s.netAb / s.abSpent) * 100 : null,
      avgProfitPerEvent: s.sessions > 0 ? s.netAb / s.sessions : 0,
      bestNetAb: s.bestNetAb,
      winRatePct: s.winSessions > 0 ? (s.winningSessions / s.winSessions) * 100 : null,
    }))
    .sort((a, b) => b.netAb - a.netAb);

  const netAb = totalWon - totalSpent;
  const mostProfitable = rows.length > 0 && rows[0].netAb > 0 ? rows[0].game : null;
  const leastProfitable = rows.length > 1 ? rows[rows.length - 1].game : null;
  return {
    sessions: count,
    abSpent: totalSpent,
    abWon: totalWon,
    netAb,
    roiPct: totalSpent > 0 ? (netAb / totalSpent) * 100 : null,
    avgProfitPerEvent: count > 0 ? netAb / count : 0,
    byGame: rows,
    mostProfitable,
    leastProfitable,
  };
}

/* ------------------------------------------------------------- Atlas Bucks sources */

export type AbSourceKey = "ads" | "minigames" | "arcade" | "surveys" | "wheel_spin" | "merchant" | "mayor_royalties";
export type AbSourceGroup = "passive" | "minigames" | "extras";

export const AB_SOURCE_LABELS: Record<AbSourceKey, string> = {
  ads: "Passive ads",
  minigames: "Minigames",
  arcade: "Arcade",
  surveys: "Surveys",
  wheel_spin: "Wheel spin",
  merchant: "Merchant offers",
  mayor_royalties: "Mayor royalties",
};

export const AB_SOURCE_GROUPS: Record<AbSourceKey, AbSourceGroup> = {
  ads: "passive",
  mayor_royalties: "passive",
  minigames: "minigames",
  arcade: "extras",
  surveys: "extras",
  wheel_spin: "extras",
  merchant: "extras",
};

export type AbSourceInput = Partial<Record<AbSourceKey, number>>;

export interface AbSourceRow {
  key: AbSourceKey;
  label: string;
  group: AbSourceGroup;
  ab: number;
  /** Share of all Atlas Bucks earned from the sources. 0 when nothing was earned. */
  sharePct: number;
}

export interface AbSourceBreakdown {
  rows: AbSourceRow[];
  total: number;
  groups: Record<AbSourceGroup, { ab: number; sharePct: number }>;
}

/**
 * Share of Atlas Bucks by source: passive ads, minigames, and the extra sources
 * (arcade, surveys, wheel spin, merchant offers, plus mayor royalties under passive).
 */
export function abSourceBreakdown(input: AbSourceInput): AbSourceBreakdown {
  const keys = Object.keys(AB_SOURCE_LABELS) as AbSourceKey[];
  const rowsIn = keys
    .map((key) => ({ key, label: AB_SOURCE_LABELS[key], group: AB_SOURCE_GROUPS[key], ab: Number.isFinite(input[key]) ? (input[key] as number) : 0 }))
    .filter((row) => row.ab !== 0);
  const total = rowsIn.reduce((sum, row) => sum + row.ab, 0);
  const rows: AbSourceRow[] = rowsIn
    .map((row) => ({ ...row, sharePct: total > 0 ? (row.ab / total) * 100 : 0 }))
    .sort((a, b) => b.ab - a.ab);
  const groupSum = (group: AbSourceGroup) => rowsIn.filter((row) => row.group === group).reduce((sum, row) => sum + row.ab, 0);
  const passive = groupSum("passive");
  const minigames = groupSum("minigames");
  const extras = groupSum("extras");
  return {
    rows,
    total,
    groups: {
      passive: { ab: passive, sharePct: total > 0 ? (passive / total) * 100 : 0 },
      minigames: { ab: minigames, sharePct: total > 0 ? (minigames / total) * 100 : 0 },
      extras: { ab: extras, sharePct: total > 0 ? (extras / total) * 100 : 0 },
    },
  };
}

/* ------------------------------------------------------------- login streak cycle */

export interface StreakMilestone {
  day: number;
  ab: number;
  daysAway: number;
}

export interface StreakCycle {
  day: number;
  explorerClub: boolean;
  dailyBaseAb: number;
  daysLeft: number;
  earnedSoFarAb: number;
  remainingInCycleAb: number;
  cycleTotalAb: number;
  nextMilestone: StreakMilestone | null;
  milestones: { day: number; ab: number }[];
}

/** Reward for one day of the 90-day login cycle. Milestone days pay more than the daily base. Explorer Club pays the free reward plus the club bonus. */
export function streakRewardForDay(day: number, explorerClub: boolean): number {
  const clean = Math.min(LOGIN_CYCLE_DAYS, Math.max(1, Math.floor(day)));
  const milestone = LOGIN_MILESTONES.find((m) => m.day === clean);
  if (milestone) return explorerClub ? milestone.explorer : milestone.free;
  return explorerClub ? LOGIN_BASE.explorer : LOGIN_BASE.free;
}

/**
 * Where the player is in the 90-day login cycle: what they earned so far, what is left,
 * the cycle total, and the next milestone day with its reward.
 */
export function streakCycle(streakDay: number, explorerClub: boolean): StreakCycle {
  const day = Math.min(LOGIN_CYCLE_DAYS, Math.max(1, Math.floor(Number.isFinite(streakDay) ? streakDay : 1)));
  let earnedSoFarAb = 0;
  let remainingInCycleAb = 0;
  for (let d = 1; d <= LOGIN_CYCLE_DAYS; d++) {
    const reward = streakRewardForDay(d, explorerClub);
    if (d <= day) earnedSoFarAb += reward;
    else remainingInCycleAb += reward;
  }
  const milestones = LOGIN_MILESTONES.map((m) => ({ day: m.day, ab: explorerClub ? m.explorer : m.free }));
  const next = milestones.find((m) => m.day > day) ?? null;
  return {
    day,
    explorerClub,
    dailyBaseAb: explorerClub ? LOGIN_BASE.explorer : LOGIN_BASE.free,
    daysLeft: LOGIN_CYCLE_DAYS - day,
    earnedSoFarAb,
    remainingInCycleAb,
    cycleTotalAb: earnedSoFarAb + remainingInCycleAb,
    nextMilestone: next ? { ...next, daysAway: next.day - day } : null,
    milestones,
  };
}

/** Rarity share of the portfolio compared with the standard drop odds. */
export function rarityDistribution(counts: Partial<RarityCounts> | null | undefined): {
  total: number;
  rows: { rarity: Rarity; label: string; count: number; actualPct: number; expectedPct: number; driftPct: number }[];
} {
  const clean = cleanCounts(counts);
  const total = totalParcels(clean);
  const labels: Record<Rarity, string> = { common: "Common", rare: "Rare", epic: "Epic", legendary: "Legendary" };
  const rows = RARITY_ORDER.map((rarity) => {
    const actualPct = total > 0 ? (clean[rarity] / total) * 100 : 0;
    const expectedPct = RARITY_ODDS[rarity] * 100;
    return { rarity, label: labels[rarity], count: clean[rarity], actualPct, expectedPct, driftPct: actualPct - expectedPct };
  });
  return { total, rows };
}
