/**
 * Unit tests for the dashboard analytics (src/domain/analytics.ts).
 *   npm run test:analytics
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  abLedgerFromEvents,
  badgesFromEvents,
  boostLogsFromEvents,
  boostOverview,
  buildInsights,
  buildProgressContext,
  dailyGrowth,
  daysToReach,
  earningsBreakdown,
  etaDate,
  formatDuration,
  historyFromSnapshots,
  metricProgress,
  nextMilestones,
  passportOverview,
  periodComparison,
  rarityIncome,
  scenarioRent,
  splitDuration,
  summarizeAbLedger,
  type EventLike,
  type ProfileLike,
  type SnapshotLike,
} from "../src/domain/analytics";
import { effectiveRatePerSec, passportBonusPct } from "../src/domain/tracker";

const DAY = 86_400_000;
const close = (actual: number, expected: number, eps = 1e-9) => assert.ok(Math.abs(actual - expected) <= eps * Math.max(1, Math.abs(expected)), `${actual} != ${expected}`);

const counts = (common = 0, rare = 0, epic = 0, legendary = 0) => ({ common, rare, epic, legendary });

const snapshot = (day: number, totalParcels: number, ratePerSec: number, badgesPct = 0, rent = 0, withdrawn = 0): SnapshotLike => ({
  recordedAt: new Date(Date.UTC(2026, 0, 1) + day * DAY),
  totalParcels,
  rarityCounts: counts(totalParcels),
  passportBonusPct: badgesPct,
  effectiveRatePerSecUsd: ratePerSec,
  estimatedBoostUptimePct: 100,
  rentBalanceUsd: rent,
  cumulativeWithdrawnUsd: withdrawn,
});

const event = (day: number, type: string, partial: Partial<EventLike> = {}): EventLike => ({
  id: `${type}-${day}`,
  type,
  occurredAt: new Date(Date.UTC(2026, 0, 1) + day * DAY),
  abDelta: 0,
  usdDelta: 0,
  parcelDelta: 0,
  metadata: {},
  ...partial,
});

const profile = (partial: Partial<ProfileLike> = {}): ProfileLike => ({
  countryCode: "US",
  parcels: counts(150),
  passportBadges: 0,
  passportBonusPct: 0,
  currentAbBalance: 1000,
  startedAt: new Date(Date.UTC(2026, 0, 1)),
  totals: { lifetimeRentUsd: 10, currentRentBalanceUsd: 3, withdrawnUsd: 2, outOfPocketSpendUsd: 0 },
  ...partial,
});

describe("earnings breakdown", () => {
  it("scales one rate to every period", () => {
    const b = earningsBreakdown(4.95e-6);
    close(b.perSecond, 4.95e-6);
    close(b.perMinute, 4.95e-6 * 60);
    close(b.perHour, 4.95e-6 * 3600);
    close(b.perDay, 0.42768);
    close(b.perWeek, 0.42768 * 7);
    close(b.perYear, 0.42768 * 365);
    close(b.perMonth, (0.42768 * 365) / 12);
  });

  it("handles zero and bad values", () => {
    assert.equal(earningsBreakdown(0).perDay, 0);
    assert.equal(earningsBreakdown(Number.NaN).perDay, 0);
    assert.equal(earningsBreakdown(-5).perDay, 0);
  });
});

describe("time to reach", () => {
  it("computes days and handles reached or zero rate", () => {
    assert.equal(daysToReach(20, 100, 10), 8);
    assert.equal(daysToReach(100, 100, 10), 0);
    assert.equal(daysToReach(200, 100, 10), 0);
    assert.equal(daysToReach(0, 100, 0), null);
    assert.equal(daysToReach(0, 100, -1), null);
  });

  it("formats durations", () => {
    assert.equal(formatDuration(null), "—");
    assert.equal(formatDuration(0), "now");
    assert.equal(formatDuration(30 / 1440), "30 min");
    assert.equal(formatDuration(3 / 24), "3 h");
    assert.equal(formatDuration(12), "12 days");
    assert.equal(formatDuration(60), "2.0 mo");
    assert.equal(formatDuration(800), "2.2 yr");
    assert.deepEqual(splitDuration(45), { months: 1, days: 14 });
    assert.equal(splitDuration(null), null);
    const from = new Date(Date.UTC(2026, 0, 1));
    assert.equal(etaDate(10, from)?.toISOString().slice(0, 10), "2026-01-11");
    assert.equal(etaDate(null), null);
  });
});

describe("rarity income", () => {
  it("matches the effective rate for the same portfolio", () => {
    const c = counts(80, 30, 20, 10);
    const income = rarityIncome(c, 30, 1.1, 100);
    const rate = effectiveRatePerSec(c, 10, "US", 100, null);
    close(income.totalPerDayUsd, rate * 86400);
    const legendary = income.rows.find((r) => r.rarity === "legendary")!;
    close(legendary.perDayUsd, 10 * 4.4e-9 * 30 * 1.1 * 86400);
    close(legendary.purchaseCostAb, 1000);
    close(income.rows.reduce((sum, row) => sum + row.sharePct, 0), 100, 1e-6);
  });

  it("scales with uptime", () => {
    const full = rarityIncome(counts(100), 30, 1).totalPerDayUsd;
    const half = rarityIncome(counts(100), 30, 1, 50).totalPerDayUsd;
    close(half, (full * (30 * 0.5 + 0.5)) / 30);
    assert.equal(rarityIncome(counts().valueOf(), 30, 1).totalPerDayUsd, 0);
  });
});

describe("history and periods", () => {
  it("orders snapshots oldest first and totals rent held + withdrawn", () => {
    const history = historyFromSnapshots([snapshot(10, 20, 1e-6, 5, 2, 1), snapshot(0, 10, 5e-7, 0, 1, 0)]);
    assert.equal(history.length, 2);
    assert.equal(history[0].parcels, 10);
    assert.equal(history[1].lifetimeRentUsd, 3);
    close(history[1].dailyRateUsd, 1e-6 * 86400);
  });

  it("compares the last N days with the N days before", () => {
    const now = new Date(Date.UTC(2026, 2, 1));
    const series = [
      { date: new Date(now.getTime() - 10 * DAY), value: 2 },
      { date: new Date(now.getTime() - 3 * DAY), value: 3 },
      { date: new Date(now.getTime() - 20 * DAY), value: 5 },
    ];
    const cmp = periodComparison(series, 7, now);
    assert.equal(cmp.current, 3);
    assert.equal(cmp.previous, 2);
    assert.equal(cmp.changePct, 50);
    const noPrevious = periodComparison([{ date: new Date(now.getTime() - 2 * DAY), value: 4 }], 7, now);
    assert.equal(noPrevious.previous, 0);
    assert.equal(noPrevious.changePct, null);
    const cmp2 = periodComparison(
      [
        { date: new Date(now.getTime() - 2 * DAY), value: 10 },
        { date: new Date(now.getTime() - 9 * DAY), value: 5 },
      ],
      7,
      now,
    );
    assert.equal(cmp2.current, 10);
    assert.equal(cmp2.previous, 5);
    assert.equal(cmp2.changePct, 100);
  });

  it("computes daily growth and rejects short spans", () => {
    assert.equal(dailyGrowth({ date: new Date(0), value: 0 }, { date: new Date(10 * DAY), value: 50 }), 5);
    assert.equal(dailyGrowth({ date: new Date(0), value: 0 }, { date: new Date(DAY / 4), value: 50 }), null);
  });
});

describe("boost", () => {
  it("reads manual and SRB boost logs", () => {
    const logs = boostLogsFromEvents([
      event(5, "boost_session", { metadata: { date: "2026-01-06", hours: 12, multiplier: 30 } }),
      event(1, "srb_session", { metadata: { hours: 32, multiplier: 50 } }),
      event(2, "boost_session", { metadata: { hours: 30, multiplier: 30 } }),
      event(3, "cashout", { metadata: { usdAmount: 1 } }),
    ]);
    assert.equal(logs.length, 3);
    assert.equal(logs[0].hours, 32);
    assert.equal(logs[1].hours, 24);
    assert.equal(logs[2].hours, 12);
    assert.equal(logs[2].multiplier, 30);
  });

  it("splits with-boost, without-boost and missed rent", () => {
    const o = boostOverview({ counts: counts(150), passportPct: 0, countryCode: "US", uptimePct: 50, logs: [], config: null });
    const base = 150 * 1.1e-9;
    close(o.withoutBoostPerDay, base * 86400);
    close(o.withBoostPerDay, base * (30 * 0.5 + 0.5) * 86400);
    close(o.boostUpliftPerDay, base * 29 * 0.5 * 86400);
    close(o.missedPerDay, base * 29 * 12 * 3600);
    close(o.missedPerWeek, base * 29 * 12 * 3600 * 7);
    close(o.hoursBoostedPerDay, 12);
    assert.equal(o.currentMultiplier, 30);
    assert.ok(o.srbUpliftPerEvent > 0);
  });

  it("uses a manual multiplier and logs extra earnings", () => {
    const logs = boostLogsFromEvents([event(0, "boost_session", { metadata: { hours: 10, multiplier: 3 } })]);
    const o = boostOverview({ counts: counts(10), passportPct: 0, countryCode: "US", multiplier: 2, uptimePct: 100, logs, startedAt: new Date(0), now: new Date(10 * DAY) });
    assert.equal(o.currentMultiplier, 2);
    close(o.boostEarningsLogged, 10 * 1.1e-9 * 2 * 10 * 3600);
    close(o.averageHoursPerDay ?? 0, 1, 0.02);
    assert.equal(o.loggedHours, 10);
    assert.equal(o.topMultiplier, 3);
    close(o.missedPerDay, 0);
  });
});

describe("passport", () => {
  it("splits state and city badges and values the bonus", () => {
    const events = [
      event(0, "badge_purchase", { abDelta: -200, metadata: { kind: "state", name: "Texas", region: "TX", costAb: 200 } }),
      event(2, "badge_purchase", { abDelta: -200, metadata: { kind: "city", name: "Cedar Park", region: "TX", costAb: 200 } }),
      event(4, "badge_purchase", { abDelta: -400, metadata: { kind: "city", name: "Austin", costAb: 200, count: 2 } }),
    ];
    const badges = badgesFromEvents(events);
    assert.equal(badges.length, 3);
    assert.equal(badges[0].kind, "state");
    const p = passportOverview({ badges: 12, counts: counts(150), countryCode: "US", uptimePct: 100, events, config: null });
    assert.equal(p.bonusPct, 10);
    assert.equal(p.next?.minBadges, 31);
    assert.equal(p.next?.badgesNeeded, 19);
    assert.equal(p.stateBadges, 1);
    assert.equal(p.cityBadges, 2);
    assert.equal(p.loggedCostAb, 600);
    close(p.bonusRentPerDay, p.baseRentPerDay * 0.1);
    assert.equal(p.averageDaysPerBadge, 2);
    assert.ok(p.projectedNextTierDate instanceof Date);
    assert.equal(p.tiers.filter((t) => t.reached).length, 3);
    assert.equal(p.tiers.find((t) => t.current)?.percent, 10);
    assert.equal(passportBonusPct(101), 25);
  });
});

describe("Atlas Bucks ledger", () => {
  it("turns events into categorized transactions", () => {
    const rows = abLedgerFromEvents([
      event(1, "ab_rollup", { abDelta: 144, metadata: { source: "ads", count: 72 } }),
      event(2, "parcels_delta", { abDelta: -500, parcelDelta: 5, metadata: { reason: "parcel_purchase" } }),
      event(3, "badge_purchase", { abDelta: -200, metadata: { kind: "state", name: "Texas", costAb: 200 } }),
      event(4, "ab_transaction", { abDelta: -300, metadata: { category: "other_spend", label: "Gift" } }),
      event(5, "ab_transaction", { abDelta: 75, metadata: { category: "other_income", label: "Refund" } }),
      event(6, "streak_milestone", { abDelta: 50, metadata: { streakDay: 30 } }),
      event(7, "minigame_session", { abDelta: 120, metadata: { game: "racer" } }),
      event(8, "boost_session", { abDelta: 0, metadata: { hours: 5, multiplier: 30 } }),
    ]);
    assert.equal(rows.length, 7);
    assert.equal(rows[0].source, "minigame_session");
    const byId = new Map(rows.map((r) => [r.source + ":" + r.date.getUTCDate(), r]));
    assert.equal(byId.get("ab_rollup:2")?.category, "ads");
    assert.equal(byId.get("parcels_delta:3")?.category, "parcel_purchase");
    assert.equal(byId.get("badge_purchase:4")?.label, "Texas");
    assert.equal(byId.get("ab_transaction:5")?.label, "Gift");
    assert.equal(byId.get("streak_milestone:7")?.category, "streak");
    const summary = summarizeAbLedger(rows);
    assert.equal(summary.earned, 144 + 75 + 50 + 120);
    assert.equal(summary.spent, 500 + 200 + 300);
    assert.equal(summary.net, summary.earned - summary.spent);
    const ads = summary.byCategory.find((c) => c.category === "ads")!;
    assert.equal(ads.earned, 144);
    assert.equal(summary.byCategory.length, 7);
  });

  it("filters by a date window and handles empty input", () => {
    const base = Date.UTC(2026, 0, 1);
    const rows = abLedgerFromEvents([event(0, "ab_rollup", { abDelta: 10, metadata: { source: "ads" } }), event(20, "ab_rollup", { abDelta: 20, metadata: { source: "ads" } })]);
    const onlyFirst = summarizeAbLedger(rows, { from: new Date(base - DAY), to: new Date(base + 5 * DAY) });
    assert.equal(onlyFirst.earned, 10);
    assert.equal(onlyFirst.averageNetPerDay, 10);
    const empty = summarizeAbLedger([]);
    assert.equal(empty.net, 0);
    assert.equal(empty.averageNetPerDay, null);
  });
});

describe("goals and progress", () => {
  const now = new Date(Date.UTC(2026, 1, 1));

  it("builds growth rates from history and events", () => {
    const ctx = buildProgressContext(
      profile({ passportBadges: 3, currentAbBalance: 900 }),
      [snapshot(0, 100, 1e-6), snapshot(10, 150, 2e-6)],
      [
        event(0, "badge_purchase", { abDelta: -200, metadata: { kind: "state", name: "Texas" } }),
        event(5, "badge_purchase", { abDelta: -200, metadata: { kind: "city", name: "Austin" } }),
        event(1, "ab_rollup", { abDelta: 900, metadata: { source: "ads" } }),
        event(31, "ab_rollup", { abDelta: -300, metadata: { source: "ads" } }),
      ],
      0.5,
      now,
    );
    assert.equal(ctx.parcels, 150);
    assert.equal(ctx.parcelsPerDay, 5);
    assert.equal(ctx.badgesPerDay, 0.2);
    // Badge purchases count as Atlas Bucks spent: 900 − 300 − 200 = 400 over 30 days.
    close(ctx.abPerDay ?? 0, 400 / 30);
    const p = metricProgress("parcels", 200, ctx, now);
    assert.equal(p.remaining, 50);
    assert.equal(p.etaDays, 10);
    assert.equal(p.etaDate?.toISOString().slice(0, 10), "2026-02-11");
    const rent = metricProgress("lifetime_rent", 20, ctx, now);
    assert.equal(rent.etaDays, 20);
    const balance = metricProgress("rent_balance", 3, ctx, now);
    assert.equal(balance.achieved, true);
    assert.equal(balance.pct, 1);
  });

  it("falls back to parcel events and reports no ETA without a rate", () => {
    const ctx = buildProgressContext(profile(), [], [event(0, "parcels_delta", { parcelDelta: 30 }), event(10, "parcels_delta", { parcelDelta: 0 })], 0, new Date(Date.UTC(2026, 0, 21)));
    close(ctx.parcelsPerDay ?? 0, 1.5);
    const noRate = buildProgressContext(profile({ parcels: counts(0), currentAbBalance: 900 }), [], [], 0, now);
    const p = metricProgress("parcels", 10, noRate, now);
    assert.equal(p.etaDays, null);
    assert.equal(p.etaDate, null);
    assert.equal(p.pct, 0);
    assert.equal(metricProgress("legendary", 5, ctx, now).current, 0);
    assert.equal(metricProgress("badges", 10, ctx, now).perDay, null);
    assert.equal(metricProgress("atlas_bucks", 2000, ctx, now).current, 1000);
    assert.equal(metricProgress("parcels", 0, ctx, now).pct, 0);
  });

  it("lists the next milestone in each area", () => {
    const ctx = buildProgressContext(profile({ parcels: counts(140, 0, 0, 1), passportBadges: 9 }), [], [], 1, now);
    const list = nextMilestones(ctx, now);
    assert.equal(list.find((m) => m.scope === "parcels")?.target, 150);
    assert.equal(list.find((m) => m.scope === "legendary")?.target, 5);
    assert.equal(list.find((m) => m.scope === "badges")?.target, 11);
    assert.equal(list.find((m) => m.scope === "rent_balance")?.target, 5);
    assert.equal(list.find((m) => m.scope === "lifetime_rent")?.target, 25);
    assert.equal(list.find((m) => m.scope === "atlas_bucks")?.target, 2500);
    const parcels = list.find((m) => m.scope === "parcels")!;
    assert.equal(parcels.pct, 141 / 150);
  });
});

describe("earnings calculator scenario", () => {
  it("agrees with the engine at 100% uptime", () => {
    const c = counts(80, 30, 20, 10);
    const s = scenarioRent({ counts: c, badges: 12, countryCode: "US", uptimePct: 100 });
    close(s.perSecond, effectiveRatePerSec(c, 10, "US", 100, null));
    assert.equal(s.boost, 30);
    assert.equal(s.passportPct, 10);
    close(s.yearlyWithSrb, s.perYear + s.srbUpliftPerYear);
    assert.ok(s.srbUpliftPerYear > 0);
    assert.equal(s.nextTier?.minParcels, 151);
  });

  it("applies uptime, manual boost and SRB event count", () => {
    const c = counts(150);
    const half = scenarioRent({ counts: c, badges: 0, countryCode: "US", uptimePct: 50 });
    close(half.perSecond, effectiveRatePerSec(c, 0, "US", 50, null));
    const manual = scenarioRent({ counts: counts(10), badges: 0, countryCode: "US", boostOverride: 3 });
    const tier = scenarioRent({ counts: counts(10), badges: 0, countryCode: "US" });
    close(manual.perSecond, tier.perSecond * (3 / 30));
    const noSrb = scenarioRent({ counts: c, badges: 0, countryCode: "US", srbEventsPerMonth: 0 });
    close(noSrb.yearlyWithSrb, noSrb.perYear);
    assert.equal(tier.nextTier?.minParcels, 151);
  });
});

describe("insights", () => {
  const now = new Date(Date.UTC(2026, 1, 1));

  it("warns about the boost tier cliff and sync problems", () => {
    const insights = buildInsights({
      profile: profile({ parcels: counts(145), passportBadges: 0, currentAbBalance: 200 }),
      snapshots: [snapshot(0, 145, 1e-6), snapshot(5, 145, 2e-6)],
      events: [],
      lastSyncAt: new Date(now.getTime() - 10 * DAY),
      syncError: "Offline.",
      now,
    });
    const ids = insights.map((i) => i.id);
    assert.ok(ids.includes("sync-error"));
    assert.ok(ids.includes("sync-stale"));
    assert.ok(ids.includes("tier-cliff"));
    assert.ok(ids.includes("rate-trend"));
    assert.ok(ids.includes("srb-window"));
    assert.ok(ids.includes("passport-next"));
    assert.equal(insights.find((i) => i.id === "rate-trend")?.tone, "positive");
    assert.equal(insights.find((i) => i.id === "tier-cliff")?.tone, "warning");
  });

  it("reports missing history and badge bookkeeping without inventing numbers", () => {
    const insights = buildInsights({ profile: profile({ parcels: counts(0), passportBadges: 5 }), snapshots: [], events: [], now });
    const ids = insights.map((i) => i.id);
    assert.ok(ids.includes("need-history"));
    assert.ok(ids.includes("badges-unlogged"));
    assert.ok(!ids.includes("rate-trend"));
    assert.ok(!ids.includes("sync-error"));
  });

  it("reports missed boost rent from the latest snapshot uptime", () => {
    const latest: SnapshotLike = { ...snapshot(0, 150, 0, 0), estimatedBoostUptimePct: 50 };
    const insights = buildInsights({ profile: profile({ parcels: counts(150) }), snapshots: [snapshot(-1, 150, 1e-6), latest], events: [], now });
    const missed = insights.find((i) => i.id === "boost-missed");
    assert.ok(missed);
    assert.match(missed!.title, /missed per day/);
  });
});
