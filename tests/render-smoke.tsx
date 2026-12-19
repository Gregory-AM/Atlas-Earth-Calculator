/**
 * Render smoke test: renders every dashboard page with static account data to catch runtime errors.
 *   npm run test:render
 * This does not touch Firestore or the browser; it uses react-dom/server.
 */
import assert from "node:assert/strict";
import { renderToString } from "react-dom/server";
import { deriveDashboard } from "../src/tracker/dash/derive";
import { DEFAULT_PREFS } from "../src/tracker/prefs";
import type { PageProps } from "../src/tracker/dash/props";
import type { Goal, PlayerEvent, Profile, Snapshot } from "../src/backend/types";
import { BuckPage } from "../src/tracker/dash/pages-bucks";
import { BoostPage } from "../src/tracker/dash/pages-boost";
import { EarningsPage } from "../src/tracker/dash/pages-earnings";
import { GoalsPage } from "../src/tracker/dash/pages-goals";
import { InsightsPage } from "../src/tracker/dash/pages-insights";
import { OverviewPage } from "../src/tracker/dash/pages-overview";
import { PassportPage } from "../src/tracker/dash/pages-passport";
import { GrowthPage, MinigamesPage, PortfolioPage } from "../src/tracker/dash/pages";
import { SettingsPage } from "../src/tracker/dash/pages-settings";

const DAY = 86_400_000;
const base = Date.UTC(2026, 0, 1);
const at = (day: number) => new Date(base + day * DAY);

const profile: Profile = {
  uid: "smoke",
  handle: "Smoke Tester",
  countryCode: "US",
  startedAt: at(0),
  parcels: { common: 90, rare: 35, epic: 20, legendary: 10 },
  passportBadges: 12,
  passportBonusPct: 10,
  explorerClub: true,
  activeTitles: { mayor: 1, governor: 0, president: 0 },
  currentAbBalance: 480,
  streakDay: 14,
  lastStreakDate: at(30),
  totals: { lifetimeRentUsd: 12.5, currentRentBalanceUsd: 0.8, withdrawnUsd: 2, rentConvertedToAbUsd: 0, outOfPocketSpendUsd: 5, adCyclesLogged: 360, minigameNetAb: 170, arcadeAb: 20, surveyAb: 0, wheelAb: 15, merchantAb: 0 },
  updatedAt: at(30),
};

const snapshots: Snapshot[] = [
  { id: "s3", recordedAt: at(30), reason: "cashout", totalParcels: 155, rarityCounts: profile.parcels, passportBonusPct: 10, boostTierMultiplier: 20, effectiveRatePerSecUsd: 8.019e-6, estimatedBoostUptimePct: 90, rentBalanceUsd: 0.8, cumulativeWithdrawnUsd: 2, note: "Cashed out" },
  { id: "s2", recordedAt: at(20), reason: "badge_tier_up", totalParcels: 115, rarityCounts: { common: 70, rare: 25, epic: 15, legendary: 5 }, passportBonusPct: 10, boostTierMultiplier: 30, effectiveRatePerSecUsd: 6.5e-6, estimatedBoostUptimePct: 96, rentBalanceUsd: 2.1, cumulativeWithdrawnUsd: 0, note: "" },
  { id: "s1", recordedAt: at(0), reason: "manual", totalParcels: 85, rarityCounts: { common: 50, rare: 20, epic: 10, legendary: 5 }, passportBonusPct: 5, boostTierMultiplier: 30, effectiveRatePerSecUsd: 5.2e-6, estimatedBoostUptimePct: 100, rentBalanceUsd: 0.4, cumulativeWithdrawnUsd: 0, note: "First" },
];

const events: PlayerEvent[] = [
  { id: "e1", type: "ab_rollup", occurredAt: at(28), abDelta: 144, usdDelta: 0, parcelDelta: 0, metadata: { source: "ads", count: 72 } },
  { id: "e2", type: "parcels_delta", occurredAt: at(20), abDelta: -500, usdDelta: 0, parcelDelta: 20, metadata: { reason: "parcel_purchase" } },
  { id: "e3", type: "badge_purchase", occurredAt: at(12), abDelta: -200, usdDelta: 0, parcelDelta: 0, metadata: { kind: "state", name: "Texas", region: "TX", costAb: 200, count: 1 } },
  { id: "e4", type: "badge_purchase", occurredAt: at(16), abDelta: -200, usdDelta: 0, parcelDelta: 0, metadata: { kind: "city", name: "Cedar Park", costAb: 200, count: 1 } },
  { id: "e5", type: "boost_session", occurredAt: at(18), abDelta: 0, usdDelta: 0, parcelDelta: 0, metadata: { date: "2026-01-19", hours: 12, multiplier: 30 } },
  { id: "e6", type: "ab_transaction", occurredAt: at(25), abDelta: -1000, usdDelta: 0, parcelDelta: 0, metadata: { category: "parcel_purchase", label: "10 parcels", count: 10 } },
  { id: "e7", type: "minigame_session", occurredAt: at(26), abDelta: 120, usdDelta: 0, parcelDelta: 0, metadata: { game: "racer", abSpent: 60, abWon: 180, netAb: 120 } },
  { id: "e8", type: "streak_milestone", occurredAt: at(29), abDelta: 50, usdDelta: 0, parcelDelta: 0, metadata: { streakDay: 30, explorerClub: true, rewardAb: 50 } },
  { id: "e9", type: "cashout", occurredAt: at(30), abDelta: 0, usdDelta: 2, parcelDelta: 0, metadata: { usdAmount: 2, withdrawnUsd: 2 } },
];

const goals: Goal[] = [
  { id: "g1", metric: "parcels", target: 500, label: "Reach 500 parcels", createdAt: at(1), updatedAt: at(1) },
  { id: "g2", metric: "lifetime_rent", target: 100, label: "Earn $100 lifetime rent", createdAt: at(2), updatedAt: at(2) },
  { id: "g3", metric: "badges", target: 31, label: "Collect 31 badges", createdAt: at(3), updatedAt: at(3) },
];

const derived = deriveDashboard(profile, snapshots, events, null, { boostOverride: null, lastSyncAt: at(31), syncError: null });
const props: PageProps = {
  uid: "smoke",
  profile,
  snapshots,
  events,
  goals,
  derived,
  pending: null,
  go: () => undefined,
  run: async () => true,
  prefs: DEFAULT_PREFS,
  updatePrefs: () => undefined,
  markSeen: () => undefined,
  dark: true,
  onToggleTheme: () => undefined,
  lastSyncAt: at(31),
  syncError: null,
};

const pages: [string, () => unknown][] = [
  ["overview", () => <OverviewPage {...props} />],
  ["portfolio", () => <PortfolioPage {...props} />],
  ["earnings", () => <EarningsPage {...props} />],
  ["boost", () => <BoostPage {...props} />],
  ["passport", () => <PassportPage {...props} />],
  ["bucks", () => <BuckPage {...props} />],
  ["minigames", () => <MinigamesPage {...props} />],
  ["goals", () => <GoalsPage {...props} />],
  ["insights", () => <InsightsPage {...props} />],
  ["growth", () => <GrowthPage {...props} />],
  ["settings", () => <SettingsPage {...props} email="smoke@example.com" onSignOut={() => undefined} />],
];

let failed = 0;
for (const [name, render] of pages) {
  try {
    const html = renderToString(render() as React.ReactElement);
    assert.ok(html.length > 400, `${name} rendered too little HTML`);
    console.log(`ok   ${name} (${html.length} chars)`);
  } catch (err) {
    failed += 1;
    console.error(`FAIL ${name}:`, err);
  }
}

// Empty-account variants: a brand-new player with no history, badges, goals or events must not crash.
const emptyProfile: Profile = { ...profile, parcels: { common: 0, rare: 0, epic: 0, legendary: 0 }, passportBadges: 0, passportBonusPct: 0, currentAbBalance: 0, totals: { ...profile.totals, lifetimeRentUsd: 0, currentRentBalanceUsd: 0, withdrawnUsd: 0, outOfPocketSpendUsd: 0, adCyclesLogged: 0, minigameNetAb: 0, arcadeAb: 0, surveyAb: 0, wheelAb: 0, merchantAb: 0 } };
const emptyDerived = deriveDashboard(emptyProfile, [], [], null, {});
const emptyProps: PageProps = { ...props, profile: emptyProfile, snapshots: [], events: [], goals: [], derived: emptyDerived, prefs: { ...DEFAULT_PREFS, currency: "EUR", rate: 0.92 }, lastSyncAt: null };
const emptyPages: [string, () => unknown][] = [
  ["overview", () => <OverviewPage {...emptyProps} />],
  ["portfolio", () => <PortfolioPage {...emptyProps} />],
  ["earnings", () => <EarningsPage {...emptyProps} />],
  ["boost", () => <BoostPage {...emptyProps} />],
  ["passport", () => <PassportPage {...emptyProps} />],
  ["bucks", () => <BuckPage {...emptyProps} />],
  ["minigames", () => <MinigamesPage {...emptyProps} />],
  ["goals", () => <GoalsPage {...emptyProps} />],
  ["insights", () => <InsightsPage {...emptyProps} />],
  ["growth", () => <GrowthPage {...emptyProps} />],
  ["settings", () => <SettingsPage {...emptyProps} email="" onSignOut={() => undefined} />],
];
for (const [name, render] of emptyPages) {
  try {
    const html = renderToString(render() as React.ReactElement);
    assert.ok(html.length > 400, `empty ${name} rendered too little HTML`);
    console.log(`ok   ${name} (empty account)`);
  } catch (err) {
    failed += 1;
    console.error(`FAIL ${name} (empty account):`, err);
  }
}

if (failed > 0) process.exit(1);
console.log("All dashboard pages render.");
