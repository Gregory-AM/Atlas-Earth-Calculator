/**
 * Emulator seed data for the player tracker.
 * Used by `npm run seed:emulator` and by the Security Rules tests.
 */
import { collection, doc, getDocs, deleteDoc, setDoc, Timestamp, type Firestore } from "firebase/firestore";
import type { RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { US_BOOST_TIERS } from "../src/config/game";
import {
  boostMultiplier,
  effectiveRatePerSec,
  passportBonusPct,
  totalParcels,
  type MinigameGame,
  type RarityCounts,
} from "../src/domain/tracker";
import type { ProfileTotals } from "../src/backend/types";

export const PROJECT_ID = "demo-atlas-tracker";

const DAY = 86_400_000;
const START = Date.UTC(2026, 0, 1, 12, 0, 0);
const at = (daysAfterStart: number) => Timestamp.fromDate(new Date(START + daysAfterStart * DAY));

type SeedEventType =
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

interface SeedSnapshot {
  daysAfterStart: number;
  reason: "manual" | "parcel_purchase" | "badge_tier_up" | "cashout" | "tier_jump";
  parcels: RarityCounts;
  badges: number;
  uptimePct?: number;
  rentBalanceUsd: number;
  withdrawnUsd: number;
  note: string;
}

interface SeedEvent {
  daysAfterStart: number;
  type: SeedEventType;
  abDelta: number;
  usdDelta: number;
  parcelDelta: number;
  metadata: Record<string, string | number | boolean | null>;
}

export interface SeedUser {
  uid: string;
  profile: {
    handle: string;
    countryCode: string;
    parcels: RarityCounts;
    badges: number;
    explorerClub: boolean;
    activeTitles: { mayor: number; governor: number; president: number };
    currentAbBalance: number;
    streakDay: number;
    totals: ProfileTotals;
  };
  snapshots: SeedSnapshot[];
  events: SeedEvent[];
}

const c = (common = 0, rare = 0, epic = 0, legendary = 0): RarityCounts => ({ common, rare, epic, legendary });

const totals = (partial: Partial<ProfileTotals> = {}): ProfileTotals => ({
  lifetimeRentUsd: 0,
  currentRentBalanceUsd: 0,
  withdrawnUsd: 0,
  rentConvertedToAbUsd: 0,
  outOfPocketSpendUsd: 0,
  adCyclesLogged: 0,
  minigameNetAb: 0,
  arcadeAb: 0,
  surveyAb: 0,
  wheelAb: 0,
  merchantAb: 0,
  ...partial,
});

const minigame = (game: MinigameGame, abSpent: number, abWon: number, extra: Record<string, string | number> = {}) => ({
  game,
  abSpent,
  abWon,
  netAb: abWon - abSpent,
  ...extra,
});

/** Three players: a growing US account, a tier-boundary US account with minigames, and a UK account. */
export const SEED_USERS: SeedUser[] = [
  {
    uid: "alice",
    profile: {
      handle: "Alice Atlas",
      countryCode: "US",
      parcels: c(90, 35, 20, 10),
      badges: 12,
      explorerClub: true,
      activeTitles: { mayor: 1, governor: 0, president: 0 },
      currentAbBalance: 480,
      streakDay: 14,
      totals: totals({
        lifetimeRentUsd: 12.5,
        currentRentBalanceUsd: 0.8,
        withdrawnUsd: 2,
        rentConvertedToAbUsd: 0,
        outOfPocketSpendUsd: 5,
        adCyclesLogged: 360,
        minigameNetAb: 170,
        arcadeAb: 20,
        surveyAb: 0,
        wheelAb: 15,
        merchantAb: 0,
      }),
    },
    snapshots: [
      { daysAfterStart: 0, reason: "manual", parcels: c(50, 20, 10, 5), badges: 5, uptimePct: 100, rentBalanceUsd: 0.4, withdrawnUsd: 0, note: "First check-in" },
      { daysAfterStart: 10, reason: "parcel_purchase", parcels: c(70, 25, 15, 5), badges: 5, uptimePct: 100, rentBalanceUsd: 1.2, withdrawnUsd: 0, note: "Bought 20 parcels" },
      { daysAfterStart: 20, reason: "badge_tier_up", parcels: c(70, 25, 15, 5), badges: 12, uptimePct: 96, rentBalanceUsd: 2.1, withdrawnUsd: 0, note: "Passport +10%" },
      { daysAfterStart: 30, reason: "cashout", parcels: c(90, 35, 20, 10), badges: 12, uptimePct: 90, rentBalanceUsd: 0.8, withdrawnUsd: 2, note: "Cashed out $2 · hit 150 parcels" },
    ],
    events: [
      { daysAfterStart: 0, type: "streak_milestone", abDelta: 1, usdDelta: 0, parcelDelta: 0, metadata: { streakDay: 1, explorerClub: true, rewardAb: 1 } },
      { daysAfterStart: 10, type: "parcels_delta", abDelta: -500, usdDelta: 0, parcelDelta: 20, metadata: { reason: "parcel_purchase", common: 20 } },
      { daysAfterStart: 12, type: "badge_purchase", abDelta: -200, usdDelta: 0, parcelDelta: 0, metadata: { kind: "state", name: "Texas", region: "TX", costAb: 200, count: 1 } },
      { daysAfterStart: 30, type: "cashout", abDelta: 0, usdDelta: 2, parcelDelta: 0, metadata: { usdAmount: 2, withdrawnUsd: 2 } },
      { daysAfterStart: 31, type: "srb_session", abDelta: 0, usdDelta: 0.35, parcelDelta: 0, metadata: { hours: 32, multiplier: 50 } },
      { daysAfterStart: 33, type: "boost_session", abDelta: 0, usdDelta: 0, parcelDelta: 0, metadata: { date: "2026-02-03", hours: 18, multiplier: 30 } },
      { daysAfterStart: 34, type: "ab_transaction", abDelta: -1000, usdDelta: 0, parcelDelta: 0, metadata: { category: "parcel_purchase", label: "10 parcels", count: 10 } },
      // Daily/weekly rollups only, never single ad clicks.
      { daysAfterStart: 32, type: "ab_rollup", abDelta: 144, usdDelta: 0, parcelDelta: 0, metadata: { source: "ads", count: 72 } },
      { daysAfterStart: 33, type: "ab_rollup", abDelta: 20, usdDelta: 0, parcelDelta: 0, metadata: { source: "arcade", count: 4 } },
      { daysAfterStart: 34, type: "ab_rollup", abDelta: 15, usdDelta: 0, parcelDelta: 0, metadata: { source: "wheel_spin", count: 1 } },
      { daysAfterStart: 35, type: "minigame_session", abDelta: 120, usdDelta: 0, parcelDelta: 0, metadata: minigame("racer", 60, 180, { wins: 3, rank: 2, placementBracket: "top-10", region: "state" }) },
      { daysAfterStart: 36, type: "minigame_session", abDelta: -70, usdDelta: 0, parcelDelta: 0, metadata: minigame("fishing", 80, 10, { rank: 48, placementBracket: "top-100", region: "country" }) },
      { daysAfterStart: 37, type: "minigame_session", abDelta: 120, usdDelta: 0, parcelDelta: 0, metadata: minigame("racer", 40, 160, { wins: 2, rank: 1, region: "state" }) },
    ],
  },
  {
    uid: "bob",
    profile: {
      handle: "BobBoost",
      countryCode: "US",
      parcels: c(151, 0, 0, 0),
      badges: 0,
      explorerClub: false,
      activeTitles: { mayor: 0, governor: 0, president: 0 },
      currentAbBalance: 95,
      streakDay: 3,
      totals: totals({
        lifetimeRentUsd: 1.05,
        currentRentBalanceUsd: 0.61,
        withdrawnUsd: 0,
        outOfPocketSpendUsd: 0,
        adCyclesLogged: 72,
        minigameNetAb: -50,
        surveyAb: 25,
        merchantAb: 10,
      }),
    },
    snapshots: [
      { daysAfterStart: 0, reason: "manual", parcels: c(150, 0, 0, 0), badges: 0, uptimePct: 100, rentBalanceUsd: 0.5, withdrawnUsd: 0, note: "150 parcels, 30x boost" },
      { daysAfterStart: 1, reason: "tier_jump", parcels: c(151, 0, 0, 0), badges: 0, uptimePct: 100, rentBalanceUsd: 0.55, withdrawnUsd: 0, note: "Bought 1 more, boost fell to 20x" },
      { daysAfterStart: 2, reason: "manual", parcels: c(151, 0, 0, 0), badges: 0, uptimePct: 75, rentBalanceUsd: 0.61, withdrawnUsd: 0, note: "Daily check" },
    ],
    events: [
      { daysAfterStart: 0, type: "parcels_delta", abDelta: -3750, usdDelta: 0, parcelDelta: 150, metadata: { reason: "parcel_purchase" } },
      { daysAfterStart: 1, type: "parcels_delta", abDelta: -20, usdDelta: 0, parcelDelta: 1, metadata: { reason: "tier_jump", boostBefore: 30, boostAfter: 20 } },
      { daysAfterStart: 2, type: "parcels_delta", abDelta: 0, usdDelta: 0, parcelDelta: 0, metadata: { reason: "manual" } },
      { daysAfterStart: 3, type: "ab_rollup", abDelta: 25, usdDelta: 0, parcelDelta: 0, metadata: { source: "surveys", count: 1 } },
      { daysAfterStart: 4, type: "minigame_session", abDelta: -50, usdDelta: 0, parcelDelta: 0, metadata: minigame("golf", 90, 40, { rank: 12, placementBracket: "top-25" }) },
    ],
  },
  {
    uid: "carol",
    profile: {
      handle: "Carol",
      countryCode: "GB",
      parcels: c(20, 10, 5, 2),
      badges: 1,
      explorerClub: false,
      activeTitles: { mayor: 0, governor: 1, president: 0 },
      currentAbBalance: 250,
      streakDay: 90,
      totals: totals({
        lifetimeRentUsd: 0.5,
        currentRentBalanceUsd: 0.5,
        withdrawnUsd: 0,
        rentConvertedToAbUsd: 2,
        outOfPocketSpendUsd: 2,
        adCyclesLogged: 24,
        minigameNetAb: 15,
        wheelAb: 40,
        merchantAb: 10,
      }),
    },
    snapshots: [
      { daysAfterStart: 0, reason: "manual", parcels: c(20, 10, 5, 2), badges: 1, uptimePct: 100, rentBalanceUsd: 0.5, withdrawnUsd: 0, note: "UK starter" },
      { daysAfterStart: 5, reason: "manual", parcels: c(20, 10, 5, 2), badges: 1, uptimePct: 100, rentBalanceUsd: 0.9, withdrawnUsd: 0, note: "Day 90 streak" },
    ],
    events: [
      { daysAfterStart: 0, type: "rent_to_ab", abDelta: 50, usdDelta: -2, parcelDelta: 0, metadata: { rate: 25 } },
      { daysAfterStart: 5, type: "streak_milestone", abDelta: 200, usdDelta: 0, parcelDelta: 0, metadata: { streakDay: 90, explorerClub: false, rewardAb: 200 } },
      { daysAfterStart: 6, type: "ab_rollup", abDelta: 40, usdDelta: 0, parcelDelta: 0, metadata: { source: "wheel_spin", count: 2 } },
      { daysAfterStart: 7, type: "minigame_session", abDelta: 15, usdDelta: 0, parcelDelta: 0, metadata: minigame("bowling", 30, 45, { wins: 1, region: "country" }) },
    ],
  },
];

/** Document shapes shared by seed and tests. */
export function snapshotDocFor(user: SeedUser, snap: SeedSnapshot) {
  const total = totalParcels(snap.parcels);
  const pct = passportBonusPct(snap.badges);
  const uptime = snap.uptimePct ?? 100;
  return {
    recordedAt: at(snap.daysAfterStart),
    reason: snap.reason,
    totalParcels: total,
    rarityCounts: snap.parcels,
    passportBonusPct: pct,
    boostTierMultiplier: boostMultiplier(total, user.profile.countryCode),
    effectiveRatePerSecUsd: effectiveRatePerSec(snap.parcels, pct, user.profile.countryCode, uptime),
    estimatedBoostUptimePct: uptime,
    rentBalanceUsd: snap.rentBalanceUsd,
    cumulativeWithdrawnUsd: snap.withdrawnUsd,
    note: snap.note,
  };
}

export function profileDocFor(user: SeedUser) {
  return {
    handle: user.profile.handle,
    countryCode: user.profile.countryCode,
    startedAt: at(0),
    parcels: user.profile.parcels,
    passportBadges: user.profile.badges,
    passportBonusPct: passportBonusPct(user.profile.badges),
    explorerClub: user.profile.explorerClub,
    activeTitles: user.profile.activeTitles,
    currentAbBalance: user.profile.currentAbBalance,
    streakDay: user.profile.streakDay,
    lastStreakDate: at(user.profile.streakDay === 90 ? 5 : 30),
    totals: user.profile.totals,
    updatedAt: at(30),
  };
}

export function eventDocFor(user: SeedUser, event: SeedEvent) {
  return {
    type: event.type,
    occurredAt: at(event.daysAfterStart),
    abDelta: event.abDelta,
    usdDelta: event.usdDelta,
    parcelDelta: event.parcelDelta,
    metadata: event.metadata,
  };
}

export function leaderboardDocFor(user: SeedUser) {
  return {
    handle: user.profile.handle,
    countryCode: user.profile.countryCode,
    totalParcels: totalParcels(user.profile.parcels),
    passportBonusPct: passportBonusPct(user.profile.badges),
    updatedAt: at(30),
  };
}

export function boostTiersConfigDoc() {
  return {
    version: 1,
    countries: { US: US_BOOST_TIERS },
    updatedAt: at(0),
  };
}

async function writeSeed(db: Firestore): Promise<void> {
  await setDoc(doc(db, "config", "boostTiers"), boostTiersConfigDoc());
  for (const user of SEED_USERS) {
    await setDoc(doc(db, "users", user.uid), profileDocFor(user));
    let i = 0;
    for (const snap of user.snapshots) {
      await setDoc(doc(db, "users", user.uid, "snapshots", `snap-${String(++i).padStart(2, "0")}`), snapshotDocFor(user, snap));
    }
    i = 0;
    for (const event of user.events) {
      await setDoc(doc(db, "users", user.uid, "events", `evt-${String(++i).padStart(2, "0")}`), eventDocFor(user, event));
    }
    await setDoc(doc(db, "publicLeaderboards", user.uid), leaderboardDocFor(user));
  }
}

/** Writes the seed data with Security Rules turned off (emulator only). */
export async function seedEmulator(env: RulesTestEnvironment): Promise<void> {
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    // Clear old seed docs first so repeated runs stay clean.
    for (const user of SEED_USERS) {
      for (const sub of ["snapshots", "events"]) {
        const old = await getDocs(collection(db, "users", user.uid, sub));
        for (const d of old.docs) await deleteDoc(d.ref);
      }
    }
    await writeSeed(db);
  });
}
