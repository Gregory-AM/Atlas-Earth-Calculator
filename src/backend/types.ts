/**
 * Firestore schema types for the player tracking backend.
 *
 * Collections:
 *   users/{uid}                          portfolio, AB, streak and totals (owner only)
 *   users/{uid}/snapshots/{snapshotId}   growth checkpoints (owner only, append-only)
 *   users/{uid}/events/{eventId}         audit ledger (owner only, append-only)
 *   publicLeaderboards/{uid}             public display fields only (anyone reads, owner writes)
 *   config/boostTiers                    versioned boost-tier tables by country (read-only for players)
 *
 * Not stored: single ad clicks, single minigame matches, or live second-by-second rent balances.
 * Store daily/weekly rollups and post-event session summaries; the UI works out live accrual from
 * the latest snapshot and its effectiveRatePerSecUsd.
 */
import type { Timestamp } from "firebase/firestore";
import type { BoostTiersConfig, MinigameGame, PassportBonusPct, RarityCounts } from "../domain/tracker";

export type SnapshotReason = "manual" | "parcel_purchase" | "badge_tier_up" | "cashout" | "tier_jump";

export const SNAPSHOT_REASONS: SnapshotReason[] = ["manual", "parcel_purchase", "badge_tier_up", "cashout", "tier_jump"];

export type PlayerEventType =
  | "parcels_delta"
  | "badge_purchase"
  | "cashout"
  | "rent_to_ab"
  | "streak_milestone"
  | "srb_session"
  | "ab_rollup"
  | "minigame_session"
  | "boost_session"
  | "ab_transaction";

export const PLAYER_EVENT_TYPES: PlayerEventType[] = [
  "parcels_delta",
  "badge_purchase",
  "cashout",
  "rent_to_ab",
  "streak_milestone",
  "srb_session",
  "ab_rollup",
  "minigame_session",
  "boost_session",
  "ab_transaction",
];

/** Plain JSON-safe metadata for events. Keep it flat and small (rules cap it at 20 keys). */
export type EventMetadataValue = string | number | boolean | null;
export type EventMetadata = Record<string, EventMetadataValue>;

/** Mayor / Governor / President title counts, for royalty tracking. */
export interface ActiveTitles {
  mayor: number;
  governor: number;
  president: number;
}

export interface ProfileTotals {
  lifetimeRentUsd: number;
  currentRentBalanceUsd: number;
  withdrawnUsd: number;
  rentConvertedToAbUsd: number;
  outOfPocketSpendUsd: number;
  adCyclesLogged: number;
  minigameNetAb: number;
  arcadeAb: number;
  surveyAb: number;
  wheelAb: number;
  merchantAb: number;
}

/* ------------------------------------------------------------- stored documents */

export interface ProfileDoc {
  handle?: string;
  countryCode: string;
  startedAt: Timestamp;
  parcels: RarityCounts;
  passportBadges: number;
  passportBonusPct: PassportBonusPct;
  explorerClub: boolean;
  activeTitles?: ActiveTitles;
  currentAbBalance: number;
  streakDay: number;
  lastStreakDate: Timestamp;
  totals: ProfileTotals;
  updatedAt: Timestamp;
}

export interface SnapshotDoc {
  recordedAt: Timestamp;
  reason: SnapshotReason;
  totalParcels: number;
  rarityCounts: RarityCounts;
  passportBonusPct: PassportBonusPct;
  boostTierMultiplier: number;
  effectiveRatePerSecUsd: number;
  estimatedBoostUptimePct: number;
  rentBalanceUsd: number;
  cumulativeWithdrawnUsd: number;
  note: string;
}

export interface PlayerEventDoc {
  type: PlayerEventType;
  occurredAt: Timestamp;
  abDelta: number;
  usdDelta: number;
  parcelDelta: number;
  metadata: EventMetadata;
}

export interface PublicLeaderboardDoc {
  handle: string;
  countryCode: string;
  totalParcels: number;
  passportBonusPct: PassportBonusPct;
  updatedAt: Timestamp;
}

export interface BoostTiersConfigDoc {
  version: number;
  countries: Record<string, { minParcels: number; multiplier: number }[]>;
  updatedAt: Timestamp;
}

/* ------------------------------------------------------------- goals */

/** What a goal measures. Must match the metric ids in src/domain/analytics.ts. */
export type GoalMetric = "parcels" | "legendary" | "rent_balance" | "lifetime_rent" | "badges" | "atlas_bucks";

export const GOAL_METRIC_VALUES: GoalMetric[] = ["parcels", "legendary", "rent_balance", "lifetime_rent", "badges", "atlas_bucks"];

export interface GoalDoc {
  metric: GoalMetric;
  target: number;
  label: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

/* ------------------------------------------------------------- app-facing records */

export interface Profile extends Omit<ProfileDoc, "startedAt" | "updatedAt" | "lastStreakDate"> {
  uid: string;
  startedAt: Date;
  lastStreakDate: Date;
  updatedAt: Date;
}

export interface Snapshot extends Omit<SnapshotDoc, "recordedAt"> {
  id: string;
  recordedAt: Date;
}

export interface PlayerEvent extends Omit<PlayerEventDoc, "occurredAt"> {
  id: string;
  occurredAt: Date;
}

export interface LeaderboardEntry extends Omit<PublicLeaderboardDoc, "updatedAt"> {
  uid: string;
  updatedAt: Date;
}

export interface Goal extends Omit<GoalDoc, "createdAt" | "updatedAt"> {
  id: string;
  createdAt: Date;
  updatedAt: Date;
}

/* ------------------------------------------------------------- event metadata shapes */

/** Metadata for a `minigame_session` event (one post-event summary, not one match). */
export interface MinigameEventMetadata {
  game: MinigameGame;
  abSpent: number;
  abWon: number;
  netAb: number;
  wins?: number;
  rank?: number;
  placementBracket?: string;
  region?: "state" | "country";
}

export type AbRollupSource = "ads" | "arcade" | "surveys" | "wheel_spin" | "merchant" | "mayor_royalties";

export const AB_ROLLUP_SOURCES: AbRollupSource[] = ["ads", "arcade", "surveys", "wheel_spin", "merchant", "mayor_royalties"];

/** Metadata for an `ab_rollup` event (daily or weekly total, not one ad click). */
export interface AbRollupEventMetadata {
  source: AbRollupSource;
  count?: number;
}

/* ------------------------------------------------------------- goal, boost, badge and ledger inputs */

export interface GoalInput {
  metric: GoalMetric;
  target: number;
  label?: string;
}

export interface GoalPatch {
  metric?: GoalMetric;
  target?: number;
  label?: string;
}

export type BoostSessionInput = {
  /** Calendar day of the boost, YYYY-MM-DD. Defaults to today. */
  date?: string;
  /** Hours the ad boost actually ran that day, 0–24. */
  hours: number;
  /** The multiplier that was active, e.g. 30 for a US 30× tier. */
  multiplier: number;
  note?: string;
};

export interface BadgePurchaseInput {
  kind: "city" | "state";
  name: string;
  /** State or country the badge belongs to, optional. */
  region?: string;
  /** Atlas Bucks paid for each badge. Defaults to 200. */
  costAb?: number;
  /** Badges bought in this purchase. Defaults to 1. */
  count?: number;
  note?: string;
}

export type AbTransactionCategory = "parcel_purchase" | "badge_purchase" | "rent_to_ab" | "cashout" | "other_spend" | "other_income";

export const AB_TRANSACTION_CATEGORIES: AbTransactionCategory[] = [
  "parcel_purchase",
  "badge_purchase",
  "rent_to_ab",
  "cashout",
  "other_spend",
  "other_income",
];

export interface AbTransactionInput {
  category: AbTransactionCategory;
  /** Signed Atlas Bucks: positive adds to the balance, negative spends from it. */
  abDelta: number;
  label?: string;
  /** Optional count behind the transaction (parcels, badges, offers). */
  count?: number;
  note?: string;
}

/* ------------------------------------------------------------- inputs */

export interface CreateProfileInput {
  handle?: string;
  countryCode?: string;
  parcels?: Partial<RarityCounts>;
  passportBadges?: number;
  explorerClub?: boolean;
  activeTitles?: Partial<ActiveTitles>;
  currentAbBalance?: number;
  streakDay?: number;
  totals?: Partial<ProfileTotals>;
}

export interface ProfilePatch {
  handle?: string;
  countryCode?: string;
  parcels?: Partial<RarityCounts>;
  passportBadges?: number;
  explorerClub?: boolean;
  activeTitles?: Partial<ActiveTitles>;
  currentAbBalance?: number;
  streakDay?: number;
  totals?: Partial<ProfileTotals>;
}

export interface ParcelUpdateInput {
  /** New totals per rarity. Omit a field to keep its current count. */
  parcels: Partial<RarityCounts>;
  /** New badge count. Omit to keep the current count. */
  passportBadges?: number;
  /** Atlas Bucks moved by this change, for the event ledger (added to currentAbBalance). */
  abDelta?: number;
  /** How much of the day the ad boost runs (0–100) for the snapshot rate. Defaults to 100. */
  estimatedBoostUptimePct?: number;
  /** Rent still held after this change. Defaults to totals.currentRentBalanceUsd. */
  rentBalanceUsd?: number;
  note?: string;
  reason?: SnapshotReason;
}

export interface CashoutInput {
  /** Dollars withdrawn to cash. */
  usdAmount: number;
  /** Atlas Bucks converted or spent by this cashout (added to currentAbBalance). */
  abDelta?: number;
  /** Dollars of rent converted into Atlas Bucks with this action. */
  rentConvertedToAbUsd?: number;
  /** Extra out-of-pocket spend to add to totals (for example fees). */
  outOfPocketSpendUsdDelta?: number;
  /** Rent still held after the cashout. Defaults to lifetime rent minus withdrawn and converted. */
  rentBalanceUsd?: number;
  note?: string;
}

export interface StreakCheckpointInput {
  streakDay?: number;
  explorerClub?: boolean;
  note?: string;
}

export interface AbRollupInput {
  source: AbRollupSource;
  /** Net Atlas Bucks for this rollup (for example today's ad total). */
  abDelta: number;
  /** Count behind the rollup: ad cycles for ads, plays or offers for the rest. */
  count?: number;
  /** Spend or cash value moved by this rollup, if any. */
  usdDelta?: number;
  note?: string;
}

export interface MinigameSessionInput {
  game: MinigameGame;
  abSpent: number;
  abWon: number;
  wins?: number;
  rank?: number;
  placementBracket?: string;
  region?: "state" | "country";
  note?: string;
}

export interface ListSnapshotsOptions {
  limit?: number;
  reason?: SnapshotReason;
  from?: Date;
  to?: Date;
}

export interface ListEventsOptions {
  limit?: number;
  type?: PlayerEventType;
  /** Filter minigame sessions by game (`metadata.game`). */
  game?: MinigameGame;
  from?: Date;
  to?: Date;
}

export type { BoostTiersConfig };
