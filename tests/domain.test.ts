/**
 * Unit tests for the tracker domain calculations.
 * Run with: npm run test:domain
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  abSourceBreakdown,
  analyzeMinigames,
  annualRentProjection,
  baseRentPerSec,
  boostMultiplier,
  boostTierFor,
  cleanBoostTiersConfig,
  cleanCounts,
  diffSnapshots,
  effectiveRatePerSec,
  minigameNetAb,
  minigameRoiPct,
  nextBoostTier,
  nextPassportTier,
  nextTierJump,
  passportBonusPct,
  rarityDistribution,
  srbWindowEstimate,
  streakCycle,
  streakRewardForDay,
  tiersForCountry,
  totalParcels,
  type MinigameSession,
  type RarityCounts,
} from "../src/domain/tracker";

const counts = (common = 0, rare = 0, epic = 0, legendary = 0): RarityCounts => ({ common, rare, epic, legendary });

test("base rent per second adds each rarity at its own rate", () => {
  assert.equal(baseRentPerSec(counts()), 0);
  assert.ok(Math.abs(baseRentPerSec(counts(1)) - 0.0000000011) < 1e-18);
  assert.ok(Math.abs(baseRentPerSec(counts(0, 1)) - 0.0000000016) < 1e-18);
  assert.ok(Math.abs(baseRentPerSec(counts(0, 0, 1)) - 0.0000000022) < 1e-18);
  assert.ok(Math.abs(baseRentPerSec(counts(0, 0, 0, 1)) - 0.0000000044) < 1e-18);
  const expected = 100 * 1.1e-9 + 50 * 1.6e-9 + 10 * 2.2e-9 + 5 * 4.4e-9;
  assert.ok(Math.abs(baseRentPerSec(counts(100, 50, 10, 5)) - expected) < 1e-15);
});

test("cleanCounts drops junk and caps values", () => {
  assert.deepEqual(cleanCounts({ common: 12.9, rare: -5, epic: Number.NaN, legendary: 9_999_999 }), {
    common: 12,
    rare: 0,
    epic: 0,
    legendary: 1_000_000,
  });
  assert.equal(totalParcels(counts(1, 2, 3, 4)), 10);
});

test("passport bonus follows the badge tiers", () => {
  assert.equal(passportBonusPct(0), 0);
  assert.equal(passportBonusPct(1), 5);
  assert.equal(passportBonusPct(10), 5);
  assert.equal(passportBonusPct(11), 10);
  assert.equal(passportBonusPct(30), 10);
  assert.equal(passportBonusPct(31), 15);
  assert.equal(passportBonusPct(60), 15);
  assert.equal(passportBonusPct(61), 20);
  assert.equal(passportBonusPct(100), 20);
  assert.equal(passportBonusPct(101), 25);
  assert.equal(passportBonusPct(500), 25);
  assert.deepEqual(nextPassportTier(0), { minBadges: 1, percent: 5, badgesNeeded: 1 });
  assert.deepEqual(nextPassportTier(10), { minBadges: 11, percent: 10, badgesNeeded: 1 });
  assert.equal(nextPassportTier(101), null);
});

test("US boost tiers: 150 parcels is 30x, 151 parcels drops to 20x", () => {
  assert.equal(boostMultiplier(0), 1);
  assert.equal(boostMultiplier(1), 30);
  assert.equal(boostMultiplier(150), 30);
  assert.equal(boostMultiplier(151), 20);
  assert.equal(boostMultiplier(221), 15);
  assert.equal(boostMultiplier(436), 8);
  assert.equal(boostMultiplier(1501), 2);
  assert.equal(boostMultiplier(10_000), 2);
  assert.equal(boostTierFor(150)?.minParcels, 1);
  assert.equal(boostTierFor(151)?.minParcels, 151);
  assert.equal(nextBoostTier(150)?.minParcels, 151);
  assert.equal(nextBoostTier(10_000), null);
  assert.equal(tiersForCountry("US").length, 12);
});

test("boost tier config per country overrides the built-in table", () => {
  const config = cleanBoostTiersConfig({
    version: 2,
    countries: {
      US: [{ minParcels: 1, multiplier: 25 }],
      GB: [
        { minParcels: 1, multiplier: 30 },
        { minParcels: 101, multiplier: 15 },
      ],
    },
  });
  assert.ok(config);
  assert.equal(config.version, 2);
  assert.equal(config.countries.US.length, 1);
  // GB gets its own table from the config.
  assert.equal(boostMultiplier(50, "GB", config), 30);
  assert.equal(boostMultiplier(150, "GB", config), 15);
  assert.equal(tiersForCountry("GB", config).length, 2);
  // A country missing from the config falls back to the built-in US table.
  assert.equal(boostMultiplier(150, "FR", config), 30);
  assert.equal(boostMultiplier(151, "FR", config), 20);

  // Junk entries are dropped; a config with no usable countries returns null.
  const junk = cleanBoostTiersConfig({ version: 1, countries: { US: [{ minParcels: 0, multiplier: 30 }, { minParcels: 1, multiplier: 500 }] } });
  assert.equal(junk, null);
  assert.equal(cleanBoostTiersConfig(null), null);
});

test("effective rate multiplies base rate, boost multiplier and passport bonus", () => {
  const c = counts(100);
  const expected = 100 * 1.1e-9 * 30 * 1.1;
  assert.ok(Math.abs(effectiveRatePerSec(c, 10, "US") - expected) < 1e-15);
  assert.ok(Math.abs(effectiveRatePerSec(counts(100), 0) - 100 * 1.1e-9 * 30) < 1e-15);
  assert.equal(effectiveRatePerSec(counts(), 25), 0);
});

test("estimated boost uptime scales the boost share of the day", () => {
  const base = 100 * 1.1e-9;
  // 50% uptime: half the day at 30x, half at 1x.
  assert.ok(Math.abs(effectiveRatePerSec(counts(100), 0, "US", 50) - base * (30 * 0.5 + 0.5)) < 1e-15);
  // 0% uptime: no boost at all, passport still applies.
  assert.ok(Math.abs(effectiveRatePerSec(counts(100), 10, "US", 0) - base * 1.1) < 1e-15);
  // Out-of-range uptime is clamped.
  assert.ok(Math.abs(effectiveRatePerSec(counts(100), 0, "US", 150) - base * 30) < 1e-15);
});

test("next tier jump shows the rent drop and Atlas Bucks cost for the parcels", () => {
  const jump = nextTierJump(counts(150), 0, "US");
  assert.ok(jump);
  assert.equal(jump.parcelsToNext, 1);
  assert.equal(jump.currentMultiplier, 30);
  assert.equal(jump.nextMultiplier, 20);
  assert.equal(jump.abPerParcelBase, 25);
  assert.equal(jump.abCostBase, 25);
  assert.equal(jump.abCostMonthEnd, 33);
  assert.ok(Math.abs(jump.rateBefore - 150 * 1.1e-9 * 30) < 1e-15);
  assert.ok(Math.abs(jump.rateAfter - 151 * 1.1e-9 * 20) < 1e-15);
  assert.ok(jump.changePct < 0, "rent drops at the boundary");
  assert.ok(Math.abs(jump.changePct - ((151 * 20 - 150 * 30) / (150 * 30)) * 100) < 1e-9);

  // 150 -> 221 needs 71 more parcels: 71 * 25 AB at base, 71 * 33 at month end.
  const second = nextTierJump(counts(150), 0, "US");
  assert.ok(second);
  assert.equal(second.atParcels, 151);
  const from160 = nextTierJump(counts(160), 0, "US");
  assert.ok(from160);
  assert.equal(from160.parcelsToNext, 61);
  assert.equal(from160.abCostBase, 61 * 25);

  assert.equal(nextTierJump(counts(2000), 0, "US"), null);
  const fromEmpty = nextTierJump(counts(0), 0, "US");
  assert.ok(fromEmpty);
  assert.equal(fromEmpty.parcelsToNext, 1);
});

test("SRB window at 50x on the first 150,000 parcels", () => {
  const est = srbWindowEstimate(counts(100), 0, "US");
  assert.equal(est.multiplier, 50);
  assert.equal(est.hours, 32);
  assert.equal(est.cappedParcels, 100);
  const expectedSrb = 100 * 1.1e-9 * 50 * 32 * 3600;
  const expectedNormal = 100 * 1.1e-9 * 30 * 32 * 3600;
  assert.ok(Math.abs(est.srbRentUsd - expectedSrb) < 1e-9);
  assert.ok(Math.abs(est.normalRentUsd - expectedNormal) < 1e-9);
  assert.ok(Math.abs(est.upliftUsd - (expectedSrb - expectedNormal)) < 1e-9);

  const big = srbWindowEstimate(counts(300_000), 0, "US", 1);
  assert.equal(big.cappedParcels, 150_000);
  const perParcel = 1.1e-9;
  const expectedBig = (150_000 * perParcel * 50 + 150_000 * perParcel * 2) * 3600;
  assert.ok(Math.abs(big.srbRentUsd - expectedBig) < 1e-3);
});

test("annual projection adds normal boosted rent and the SRB uplift", () => {
  const proj = annualRentProjection(counts(100), 0, "US", { boostUptimePct: 100, srbEventsPerMonth: 2 });
  const baseYear = 100 * 1.1e-9 * 30 * 365 * 86_400;
  const upliftYear = srbWindowEstimate(counts(100), 0, "US").upliftUsd * 2 * 12;
  assert.ok(Math.abs(proj.yearlyBaseUsd - baseYear) < 1e-6);
  assert.ok(Math.abs(proj.yearlySrbUpliftUsd - upliftYear) < 1e-6);
  assert.ok(Math.abs(proj.yearlyTotalUsd - (baseYear + upliftYear)) < 1e-6);
  assert.ok(Math.abs(proj.monthlyAverageUsd - proj.yearlyTotalUsd / 12) < 1e-9);

  // No SRB events: plain boosted year. Half uptime halves the boost part.
  const plain = annualRentProjection(counts(100), 0, "US", { srbEventsPerMonth: 0 });
  assert.ok(Math.abs(plain.yearlySrbUpliftUsd) < 1e-9);
  const half = annualRentProjection(counts(100), 0, "US", { boostUptimePct: 50, srbEventsPerMonth: 0 });
  assert.ok(Math.abs(half.yearlyBaseUsd - 100 * 1.1e-9 * (30 * 0.5 + 0.5) * 365 * 86_400) < 1e-6);
});

test("rarity distribution compares the portfolio with drop odds", () => {
  const odds = rarityDistribution(counts(50, 30, 15, 5));
  assert.equal(odds.total, 100);
  for (const row of odds.rows) assert.ok(Math.abs(row.driftPct) < 1e-9, `${row.rarity} drift is zero at exact odds`);
  const common = rarityDistribution(counts(100, 0, 0, 0));
  const commonRow = common.rows.find((r) => r.rarity === "common");
  assert.ok(commonRow && Math.abs(commonRow.actualPct - 100) < 1e-9 && Math.abs(commonRow.driftPct - 50) < 1e-9);
  const legendaryRow = common.rows.find((r) => r.rarity === "legendary");
  assert.ok(legendaryRow && Math.abs(legendaryRow.driftPct + 5) < 1e-9);
  // Empty portfolio: no shares, no drift.
  const empty = rarityDistribution(counts());
  assert.ok(empty.rows.every((r) => r.actualPct === 0));
});

test("diffSnapshots: parcels gained, rarity drift vs odds, ROI, break-even and cashout speed", () => {
  const from = {
    recordedAt: new Date("2026-01-01T00:00:00Z"),
    totalParcels: 100,
    rarityCounts: counts(50, 30, 15, 5),
    passportBonusPct: 0,
    effectiveRatePerSecUsd: 0.00006,
    rentBalanceUsd: 2,
    cumulativeWithdrawnUsd: 1,
  };
  const to = {
    recordedAt: new Date("2026-01-11T00:00:00Z"), // 10 days later
    totalParcels: 120,
    rarityCounts: counts(50, 30, 15, 25), // +20 legendary parcels
    passportBonusPct: 5,
    effectiveRatePerSecUsd: 0.00012,
    rentBalanceUsd: 3,
    cumulativeWithdrawnUsd: 6,
  };
  const diff = diffSnapshots(from, to, { outOfPocketSpendUsd: 50 });
  assert.equal(diff.days, 10);
  assert.equal(diff.parcelsGained, 20);
  assert.deepEqual(diff.rarityDeltas, { common: 0, rare: 0, epic: 0, legendary: 20 });
  // All 20 new parcels are legendary (100% actual) against 5% odds: drift +0.95.
  assert.ok(Math.abs(diff.rarityDrift.legendary - 0.95) < 1e-12);
  assert.ok(Math.abs(diff.rarityDrift.common + 0.5) < 1e-12);
  assert.ok(Math.abs(diff.rarityDrift.rare + 0.3) < 1e-12);
  assert.ok(Math.abs(diff.rarityDrift.epic + 0.15) < 1e-12);
  const driftSum = Object.values(diff.rarityDrift).reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(driftSum) < 1e-12, "drift sums to zero");
  assert.equal(diff.expectedParcels.legendary, 1);
  // Net cash ROI = (rent held + withdrawn) / spent = (3 + 6) / 50.
  assert.ok(diff.netCashRoi !== null && Math.abs(diff.netCashRoi - 9 / 50) < 1e-12);
  // Break-even: $41 still to recover at 0.00012/s × 86,400 = $10.368/day.
  assert.ok(diff.breakEvenUsdRemaining !== null && Math.abs(diff.breakEvenUsdRemaining - 41) < 1e-12);
  assert.ok(Math.abs(diff.dailyRateUsd - 0.00012 * 86_400) < 1e-12);
  assert.ok(diff.breakEvenDays !== null && Math.abs(diff.breakEvenDays - 41 / (0.00012 * 86_400)) < 1e-9);
  // Cashout speed = $5 withdrawn over 10 days.
  assert.ok(Math.abs(diff.cashoutVelocityUsdPerDay - 0.5) < 1e-12);
  assert.ok(Math.abs(diff.rentEarnedUsd - 6) < 1e-12);
  assert.ok(Math.abs(diff.rateChangePct - 100) < 1e-9);

  // Spend already covered: nothing left to break even.
  const covered = diffSnapshots(from, to, { outOfPocketSpendUsd: 5 });
  assert.equal(covered.breakEvenUsdRemaining, 0);
  assert.equal(covered.breakEvenDays, 0);
});

test("diffSnapshots handles shrinking portfolios and missing spend", () => {
  const a = {
    recordedAt: "2026-01-01T00:00:00Z",
    totalParcels: 50,
    rarityCounts: counts(50),
    passportBonusPct: 0,
    effectiveRatePerSecUsd: 0.00001,
    rentBalanceUsd: 1,
    cumulativeWithdrawnUsd: 0,
  };
  const b = {
    recordedAt: "2026-01-02T00:00:00Z",
    totalParcels: 40,
    rarityCounts: counts(40),
    passportBonusPct: 0,
    effectiveRatePerSecUsd: 0.00001,
    rentBalanceUsd: 1,
    cumulativeWithdrawnUsd: 0,
  };
  const diff = diffSnapshots(a, b);
  assert.equal(diff.parcelsGained, -10);
  assert.equal(diff.rarityDrift.common, 0);
  assert.equal(diff.netCashRoi, null);
  assert.equal(diff.breakEvenUsdRemaining, null);
  assert.equal(diff.breakEvenDays, null);
  assert.equal(diff.rateChangePct, 0);
  const zero = diffSnapshots(a, { ...b, recordedAt: "2026-01-01T00:00:00Z" });
  assert.equal(zero.cashoutVelocityUsdPerDay, 0);
});

test("minigame net AB and ROI", () => {
  assert.equal(minigameNetAb({ abSpent: 60, abWon: 180 }), 120);
  assert.equal(minigameNetAb({ abSpent: 80, abWon: 10 }), -70);
  assert.equal(minigameRoiPct({ abSpent: 60, abWon: 180 }), 200);
  assert.equal(minigameRoiPct({ abSpent: 0, abWon: 0 }), null);
  assert.ok(Math.abs((minigameRoiPct({ abSpent: 80, abWon: 10 }) as number) + 87.5) < 1e-12);
});

test("minigame breakdown shows which games earn and which lose", () => {
  const sessions: MinigameSession[] = [
    { game: "racer", abSpent: 60, abWon: 180, wins: 3, rank: 2, region: "state" },
    { game: "racer", abSpent: 40, abWon: 160, wins: 2, rank: 1, region: "state" },
    { game: "fishing", abSpent: 80, abWon: 10, rank: 48, region: "country" },
    { game: "golf", abSpent: 20, abWon: 20, wins: 0 },
  ];
  const result = analyzeMinigames(sessions);
  assert.equal(result.sessions, 4);
  assert.equal(result.abSpent, 200);
  assert.equal(result.abWon, 370);
  assert.equal(result.netAb, 170);
  assert.ok(result.roiPct !== null && Math.abs(result.roiPct - 85) < 1e-9);
  assert.equal(result.avgProfitPerEvent, 42.5);
  // Sorted by net AB: racer, golf (0), fishing (-70).
  assert.deepEqual(
    result.byGame.map((g) => g.game),
    ["racer", "golf", "fishing"],
  );
  const racer = result.byGame[0];
  assert.equal(racer.sessions, 2);
  assert.equal(racer.netAb, 240);
  assert.equal(racer.abSpent, 100);
  assert.equal(racer.roiPct, 240);
  assert.equal(racer.avgProfitPerEvent, 120);
  assert.equal(racer.bestNetAb, 120);
  assert.equal(racer.winRatePct, 100);
  const fishing = result.byGame.find((g) => g.game === "fishing");
  assert.ok(fishing && fishing.netAb === -70 && fishing.roiPct === -87.5 && fishing.avgProfitPerEvent === -70 && fishing.winRatePct === null);
  const golf = result.byGame.find((g) => g.game === "golf");
  assert.ok(golf && golf.winRatePct === 0);
  assert.equal(result.mostProfitable, "racer");
  assert.equal(result.leastProfitable, "fishing");
  // No sessions: all zeros.
  const none = analyzeMinigames([]);
  assert.equal(none.netAb, 0);
  assert.equal(none.roiPct, null);
  assert.equal(none.mostProfitable, null);
});

test("Atlas Bucks source share: passive ads, minigames and extras", () => {
  const result = abSourceBreakdown({ ads: 144, minigames: 170, arcade: 20, wheel_spin: 15, mayor_royalties: 51 });
  // Total = 144 + 170 + 20 + 15 + 51 = 400.
  assert.equal(result.total, 400);
  assert.equal(result.groups.passive.ab, 195);
  assert.equal(result.groups.minigames.ab, 170);
  assert.equal(result.groups.extras.ab, 35);
  assert.ok(Math.abs(result.groups.passive.sharePct - 48.75) < 1e-9);
  assert.ok(Math.abs(result.groups.minigames.sharePct - 42.5) < 1e-9);
  assert.ok(Math.abs(result.groups.extras.sharePct - 8.75) < 1e-9);
  // Rows are sorted by AB, biggest first, and zero sources are left out.
  assert.deepEqual(
    result.rows.map((r) => r.key),
    ["minigames", "ads", "mayor_royalties", "arcade", "wheel_spin"],
  );
  assert.equal(result.rows.find((r) => r.key === "ads")?.sharePct, 36);
  // A losing minigame run lowers the total; nothing earned gives zero shares.
  const loss = abSourceBreakdown({ ads: 100, minigames: -30 });
  assert.equal(loss.total, 70);
  assert.ok(Math.abs(loss.rows.find((r) => r.key === "minigames")!.sharePct - (-30 / 70) * 100) < 1e-9);
  const empty = abSourceBreakdown({});
  assert.equal(empty.total, 0);
  assert.equal(empty.rows.length, 0);
  assert.equal(empty.groups.passive.sharePct, 0);
});

test("90-day login streak cycle: milestones, Explorer Club and remaining rewards", () => {
  // Milestone days replace the daily base reward.
  assert.equal(streakRewardForDay(7, false), 8);
  assert.equal(streakRewardForDay(14, false), 25);
  assert.equal(streakRewardForDay(30, false), 50);
  assert.equal(streakRewardForDay(60, false), 80);
  assert.equal(streakRewardForDay(90, false), 200);
  assert.equal(streakRewardForDay(1, false), 1);
  // Explorer Club pays the free reward and the club's bonus together: 1 + 90 a normal day, 200 + 1200 on day 90.
  assert.equal(streakRewardForDay(1, true), 91);
  assert.equal(streakRewardForDay(90, true), 1400);

  const start = streakCycle(1, false);
  assert.equal(start.earnedSoFarAb, 1);
  assert.equal(start.dailyBaseAb, 1);
  assert.equal(start.daysLeft, 89);
  assert.deepEqual(start.nextMilestone, { day: 7, ab: 8, daysAway: 6 });
  // 85 base days × 1 AB + 5 milestones = 85 + 363 = 448 AB per cycle.
  assert.equal(start.cycleTotalAb, 448);
  assert.equal(start.remainingInCycleAb, 447);

  const day14 = streakCycle(14, false);
  assert.equal(day14.earnedSoFarAb, 6 * 1 + 8 + 6 * 1 + 25);
  assert.equal(day14.earnedSoFarAb + day14.remainingInCycleAb, 448);
  assert.equal(day14.nextMilestone?.day, 30);
  assert.equal(day14.nextMilestone?.daysAway, 16);

  const done = streakCycle(90, false);
  assert.equal(done.earnedSoFarAb, 448);
  assert.equal(done.remainingInCycleAb, 0);
  assert.equal(done.nextMilestone, null);
  assert.equal(done.daysLeft, 0);

  // Explorer Club: 91 AB daily base (1 free + 90 club), 85 × 91 + the club milestones (363 + 2855) = 10953 AB per cycle.
  const explorer = streakCycle(30, true);
  assert.equal(explorer.dailyBaseAb, 91);
  assert.equal(explorer.cycleTotalAb, 10_953);
  assert.deepEqual(explorer.milestones[0], { day: 7, ab: 188 });
  assert.equal(explorer.nextMilestone?.day, 60);
  assert.equal(explorer.nextMilestone?.ab, 730);
  // Out-of-range days are clamped.
  assert.equal(streakCycle(0, false).day, 1);
  assert.equal(streakCycle(500, false).day, 90);
});
