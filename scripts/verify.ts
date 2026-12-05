/**
 * Formula checks. Run with `npm run verify`.
 * Expected values are worked out by hand from the published base rates.
 */
import {
  accrue,
  averageFactor,
  boostSchedule,
  bucketSeries,
  computeEarnings,
  earnMs,
  earnSeconds,
  historyStats,
  maintenancePlan,
  milestoneProgress,
  projectDays,
  ratesFromStrings,
  summarize,
  timeToEarn,
  rentPerSecond,
  bonusPercent,
  calendarPreferences,
  periods,
  combinedMultiplier,
  boostTier,
  passportEarnings,
  passportStatus,
  DEFAULT_BONUS,
  DEFAULT_TIERS,
  DEFAULT_AD_REWARDS,
  adMaximum,
  adsInMinutes,
  projectAds,
  rewardPerAd,
  type CollectionRecord,
} from "../src/lib/calc";
import { DEFAULT_RATES } from "../src/lib/config";
import { attoToPlainString, formatAtto, formatReadable, parseAtto } from "../src/lib/money";
import { createDefaultState, sanitizeState } from "../src/lib/store";
import { collectionsFromCsv, buildCollectionsCsv } from "../src/lib/export";

let failures = 0;
let passes = 0;
function check(name: string, actual: unknown, expected: unknown) {
  const ok = actual === expected;
  if (ok) passes += 1;
  else {
    failures += 1;
    console.error(`FAIL ${name}\n  expected ${String(expected)}\n  actual   ${String(actual)}`);
  }
}
const usd = (value: bigint) => attoToPlainString(value);

// Exact parsing
check("rate common", parseAtto(DEFAULT_RATES.common), 1_100_000_000n);
check("rate legendary", parseAtto(DEFAULT_RATES.legendary), 4_400_000_000n);
check("0.1 + 0.2 = 0.3 exactly", parseAtto("0.1")! + parseAtto("0.2")!, parseAtto("0.3"));
check("scientific input", parseAtto("1.1e-9"), 1_100_000_000n);
check("invalid input", parseAtto("abc"), null);

// Portfolio: 24 C, 9 R, 4 E, 1 L
// 24×1.1 + 9×1.6 + 4×2.2 + 1×4.4 = 26.4 + 14.4 + 8.8 + 4.4 = 54.0 nano-USD / s
const rates = ratesFromStrings(DEFAULT_RATES);
const summary = summarize({ common: 24, rare: 9, epic: 4, legendary: 1 }, rates);
check("total parcels", summary.totalParcels, 38);
check("base / sec", usd(summary.basePerSecond), "0.000000054");
check("base / day", usd(summary.basePerDay), "0.0046656");
check("rent share legendary", summary.rows[3].shareOfRent.toFixed(6), (4.4 / 54).toFixed(6));
check("1 common / sec", usd(summarize({ common: 1, rare: 0, epic: 0, legendary: 0 }, rates).basePerSecond), "0.0000000011");

const prefs = { monthDays: 30, yearDays: 365 };
const off = computeEarnings(summary.basePerSecond, { enabled: false, multiplier: 30, hoursPerDay: 24 }, prefs);
check("boost off → multiplier 1", off.multiplier, 1);
check("boost off modelled = base (year)", off.modelled.year, off.base.year);
check("base / minute", usd(off.base.minute), "0.00000324");
check("base / hour", usd(off.base.hour), "0.0001944");
check("base / week", usd(off.base.week), "0.0326592");
check("base / 30-day month", usd(off.base.month), "0.139968");
check("base / 365-day year", usd(off.base.year), "1.702944");

const on = computeEarnings(summary.basePerSecond, { enabled: true, multiplier: 30, hoursPerDay: 24 }, prefs);
check("boosted / sec 30×", usd(on.boostedPerSecond), "0.00000162");
check("boosted / day 30×", usd(on.boosted.day), "0.139968");
check("modelled 24h = boosted", on.modelled.day, on.boosted.day);

// 30× for 6 h/day → (6×30 + 18×1)/24 = 8.25
const six = { enabled: true, multiplier: 30, hoursPerDay: 6 };
const f = averageFactor(six);
check("average factor 6h@30×", Number(f.num) / Number(f.den), 8.25);
check("modelled / day 6h@30×", usd(computeEarnings(summary.basePerSecond, six, prefs).modelled.day), "0.0384912");
{
  // Second/minute/hour are the live rate while boosted (what the game's counter shows); day and up stay averaged.
  const live = computeEarnings(summary.basePerSecond, six, prefs);
  check("6h@30× / sec is live 30×", usd(live.modelled.second), "0.00000162");
  check("6h@30× / hour is live 30×", usd(live.modelled.hour), "0.005832");
  check("6h@30× / week = 7 × day", live.modelled.week, live.modelled.day * 7n);
  check("boost off / sec = base", computeEarnings(summary.basePerSecond, { ...six, enabled: false }, prefs).modelled.second, summary.basePerSecond);
  const srbLive = computeEarnings(summary.basePerSecond, six, prefs, { enabled: true, multiplier: 50, hours: 0.5 });
  check("SRB 30 min left / hour still live 50×", usd(srbLive.modelled.hour), "0.00972");
  check("SRB 0 h / sec = regular 30×", usd(computeEarnings(summary.basePerSecond, six, prefs, { enabled: true, multiplier: 50, hours: 0 }).modelled.second), "0.00000162");
}
check("fractional multiplier 2.5×", usd(earnSeconds(summary.basePerSecond, 1, { num: 2500n, den: 1000n })), "0.000000135");
check("projection 365d = year", projectDays(summary.basePerSecond, six, 365), computeEarnings(summary.basePerSecond, six, prefs).modelled.year);
check("projection 7d", usd(projectDays(summary.basePerSecond, { enabled: false, multiplier: 1, hoursPerDay: 0 }, 7)), "0.0326592");

// Milliseconds
check("1.5 s at base", usd(earnMs(summary.basePerSecond, 1500)), "0.000000081");

// Accrual: 2 h elapsed, boost timer window covers the last 30 min at 10×
const t0 = Date.UTC(2026, 0, 1, 0, 0, 0);
const t2 = t0 + 2 * 3_600_000;
const ten = { enabled: true, multiplier: 10, hoursPerDay: 24 };
const window = { start: t2 - 1_800_000, end: t2 + 5 * 3_600_000 };
// 5400 s × 54e-9 + 1800 s × 540e-9 = 0.0002916 + 0.000972 = 0.0012636
check("accrue timer overlap", usd(accrue(summary.basePerSecond, t0, t2, "timer", ten, window)), "0.0012636");
check("accrue none", usd(accrue(summary.basePerSecond, t0, t2, "none", ten, window)), "0.0003888");
check("accrue boost disabled ignores mode", accrue(summary.basePerSecond, t0, t2, "modelled", { ...ten, enabled: false }, null), parseAtto("0.0003888"));
check("accrue modelled 24h@10×", usd(accrue(summary.basePerSecond, t0, t2, "modelled", ten, null)), "0.003888");

// Time to earn $1 at 54e-9/s = 18,518,518.518… s → ceil in ms
check("time to $1", timeToEarn(parseAtto("1")!, summary.basePerSecond), 18_518_518_519);
check("time to earn, zero rate", timeToEarn(1n, 0n), null);

// Milestones
const m = milestoneProgress(parseAtto("3.25")!);
check("milestone current", usd(m.current), "0.25");
check("milestone next", usd(m.next), "0.75");
check("milestone reached", m.reached, 3n);

// Boost timer: started 30 min ago, 6 h, refresh at 5 h left
const now = t0 + 30 * 60_000;
const s = boostSchedule(new Date(t0).toISOString(), 6, 5, now);
check("timer active", s.active, true);
check("timer remaining", s.remainingMs, 5.5 * 3_600_000);
check("next refresh = start + 1 h", s.refreshAt, t0 + 3_600_000);
check("refresh not yet due", s.refreshDue, false);
check("expired after 6 h", boostSchedule(new Date(t0).toISOString(), 6, 5, t0 + 6 * 3_600_000 + 1).active, false);

// Planner: refresh hourly for 16 h → boost runs 22 h
const plan = maintenancePlan(16, 6, 5);
check("planner coverage", plan.coverageHours, 22);
check("planner refreshes", plan.refreshesPerDay, 17);
check("planner 24h", maintenancePlan(24, 6, 5).coverageHours, 24);
check("planner 0h", maintenancePlan(0, 6, 5).coverageHours, 0);

// Passport tiers: 0 → 0%, 1–10 → 5%, 11–30 → 10%, 31–60 → 15%, 61–100 → 20%, 101+ → 25%
const counts38 = { common: 24, rare: 9, epic: 4, legendary: 1 };
const pp = (badges: number) => ({ ...DEFAULT_BONUS, badges });
for (const [badges, percent] of [
  [0, 0], [1, 5], [10, 5], [11, 10], [30, 10], [31, 15], [60, 15], [61, 20], [100, 20], [101, 25], [5000, 25],
] as const) {
  check(`tier ${badges} badges → ${percent}%`, bonusPercent(pp(badges)), percent);
}
check("no bonus = parcel rent", summarize(counts38, rates).basePerSecond, summary.parcelPerSecond);
const with31 = summarize(counts38, rates, pp(31));
check("31 badges / sec (×1.15)", usd(with31.basePerSecond), "0.0000000621");
check("31 badges parcel rent unchanged", usd(with31.parcelPerSecond), "0.000000054");
check("31 badges / day", usd(with31.basePerDay), "0.00536544");
check("101 badges / sec (×1.25)", usd(rentPerSecond(counts38, rates, pp(101))), "0.0000000675");

// Effective multipliers from the spec
const allDay = (multiplier: number) => ({ enabled: true, multiplier, hoursPerDay: 24 });
check("30× + 5% = 31.5×", combinedMultiplier(pp(1), allDay(30)), 31.5);
check("30× + 25% = 37.5×", combinedMultiplier(pp(101), allDay(30)), 37.5);
check("50× + 25% = 62.5×", combinedMultiplier(pp(101), allDay(50)), 62.5);
check("no boost + 0 badges = 1×", combinedMultiplier(pp(0), { enabled: false, multiplier: 30, hoursPerDay: 24 }), 1);
// Applied exactly once: boosted rent = parcel rent × 37.5
const once = computeEarnings(rentPerSecond(counts38, rates, pp(101)), allDay(30), prefs).boosted.second;
check("bonus applied once (37.5× of parcel rent)", usd(once), "0.000002025");
check("passportEarnings matches engine", passportEarnings(summary.parcelPerSecond, pp(101), allDay(30), prefs).month, computeEarnings(rentPerSecond(counts38, rates, pp(101)), allDay(30), prefs).modelled.month);
check("passportEarnings no bonus", passportEarnings(summary.parcelPerSecond, undefined, allDay(30), prefs).day, on.boosted.day);
check("50× + 25% / month", usd(passportEarnings(summary.parcelPerSecond, pp(101), allDay(50), prefs).month), "8.748");

// Milestones and Atlas Bucks (200 AB per badge)
const st0 = passportStatus(pp(0));
check("0 badges next tier", st0.next?.minBadges, 1);
check("0 badges AB to next", st0.bucksToNext, 200);
check("0 badges AB to max", st0.bucksToMax, 20_200);
const st25 = passportStatus(pp(25));
check("25 badges tier index", st25.tierIndex, 2);
check("25 badges next milestone", st25.next?.minBadges, 31);
check("25 badges to next", st25.badgesToNext, 6);
check("25 badges AB to next", st25.bucksToNext, 1_200);
check("25 badges AB to max", st25.bucksToMax, 15_200);
check("25 badges progress 14/20 through 11–30 tier", st25.progress, 0.7);
check("25 badges AB for 61 tier", st25.tiers[4].bucksNeeded, 7_200);
check("25 badges completed tiers", st25.tiers.filter((t) => t.reached).length, 3);
const stMax = passportStatus(pp(150));
check("max tier has no next", stMax.next, null);
check("max tier AB to max", stMax.bucksToMax, 0);
check("max tier progress", stMax.progress, 1);
check("custom price", passportStatus({ ...pp(25), badgePrice: 150 }).bucksToNext, 900);
check("custom tiers", bonusPercent({ ...pp(3), tiers: [{ minBadges: 0, percent: 0 }, { minBadges: 3, percent: 7.5 }] }), 7.5);
check("unsorted tiers normalised", bonusPercent({ ...pp(40), tiers: [{ minBadges: 31, percent: 15 }, { minBadges: 1, percent: 5 }] }), 15);

// Calendar months and years
const dec = calendarPreferences(new Date(2026, 11, 4));
check("December has 31 days", dec.monthDays, 31);
check("December name", dec.monthName, "December");
check("2026 has 365 days", dec.yearDays, 365);
check("April has 30 days", calendarPreferences(new Date(2026, 3, 15)).monthDays, 30);
check("Feb 2026 has 28 days", calendarPreferences(new Date(2026, 1, 10)).monthDays, 28);
check("Feb 2028 has 29 days (leap)", calendarPreferences(new Date(2028, 1, 10)).monthDays, 29);
check("2028 has 366 days (leap)", calendarPreferences(new Date(2028, 5, 1)).yearDays, 366);
check("2100 is not a leap year", calendarPreferences(new Date(2100, 1, 1)).monthDays, 28);
const decEarn = computeEarnings(summary.basePerSecond, { enabled: false, multiplier: 1, hoursPerDay: 0 }, dec);
check("31-day month = 31 × day", decEarn.base.month, decEarn.base.day * 31n);
check("31-day month amount", usd(decEarn.base.month), "0.1446336");
check("month label", periods(dec).find((p) => p.id === "month")!.label, "Per month (December, 31 days)");
check("fixed 30-day label kept", periods({ monthDays: 30, yearDays: 365 }).find((p) => p.id === "month")!.label, "Per 30-day month");
check("calendar months on by default", createDefaultState().settings.calendarMonths, true);
check("older save → calendar months on", sanitizeState({ settings: { monthDays: 30 } }).settings.calendarMonths, true);
check("calendar toggle off kept", sanitizeState({ settings: { calendarMonths: false } }).settings.calendarMonths, false);

// Display never rounds a tiny value to zero
check("format 1.1e-9", formatAtto(1_100_000_000n), "$0.0000000011");
check("format 1e-18", formatAtto(1n), "$0.000000000000000001");
check("readable small", formatReadable(parseAtto("0.0046656")!), "$0.00467");
check("readable normal", formatReadable(parseAtto("12.345")!), "$12.35");

// History
const day = 86_400_000;
const records: CollectionRecord[] = [
  { id: "a", timestamp: t0 + 1000, amountAtto: "0.10", multiplier: 1, parcels: 38, notes: "" },
  { id: "b", timestamp: t0 + day + 1000, amountAtto: "0.30", multiplier: 1, parcels: 38, notes: "x, \"quoted\"" },
  { id: "c", timestamp: t0 + 3 * day + 1000, amountAtto: "0.000000001", multiplier: 1, parcels: 38, notes: "" },
];
const stats = historyStats(records, t0, t0 + 3 * day + 5000);
check("history total exact", usd(stats.total), "0.400000001");
check("history entries", stats.entries, 3);
check("history span days", stats.spanDays, 4);
check("history best day", usd(stats.bestDay!.total), "0.3");
const daily = bucketSeries(records, "day", t0, t0 + 3 * day + 5000);
check("daily buckets incl. empty day", daily.length >= 4, true);

// Persistence round-trip and sanitising
const state = createDefaultState();
state.portfolio.counts = { common: 24, rare: 9, epic: 4, legendary: 1 };
state.collections = records;
state.boost.enabled = true;
state.boost.multiplier = 12.5;
const restored = sanitizeState(JSON.parse(JSON.stringify(state)));
check("round-trip counts", JSON.stringify(restored.portfolio.counts), JSON.stringify(state.portfolio.counts));
check("round-trip collections", restored.collections.length, 3);
check("round-trip boost", restored.boost.multiplier, 12.5);
state.portfolio.bonus = { badges: 42, tiers: DEFAULT_TIERS, badgePrice: 180 };
const rt = sanitizeState(JSON.parse(JSON.stringify(state))).portfolio.bonus;
check("round-trip badges", rt.badges, 42);
check("round-trip badge price", rt.badgePrice, 180);
check("round-trip tiers", JSON.stringify(rt.tiers), JSON.stringify(DEFAULT_TIERS));
check("older save keeps badge count", sanitizeState({ portfolio: { bonus: { badges: 3, percentPerBadge: 5, maxPercent: 25 } } }).portfolio.bonus.badges, 3);
check("older save gets default tiers", sanitizeState({ portfolio: { bonus: { badges: 3 } } }).portfolio.bonus.tiers.length, 6);
check("default badges 0", createDefaultState().portfolio.bonus.badges, 0);
check("old save without bonus → 0 badges", sanitizeState({ portfolio: { counts: counts38 } }).portfolio.bonus.badges, 0);
check("default boost is off", createDefaultState().boost.enabled, false);
check("garbage input → defaults", sanitizeState("nope").boost.enabled, false);
check("negative count clamped", sanitizeState({ portfolio: { counts: { common: -5 } } }).portfolio.counts.common, 0);
check("bad rate → default", sanitizeState({ portfolio: { rates: { rare: "x" } } }).portfolio.rates.rare, DEFAULT_RATES.rare);

// 50× event for a set number of hours, then the regular 30× boost
{
  const reg = { enabled: true, multiplier: 30, hoursPerDay: 24 };
  const ev = (hours: number) => ({ enabled: true, multiplier: 50, hours });
  const e = computeEarnings(summary.basePerSecond, reg, dec, ev(32));
  check("event / hour fully 50×", usd(e.modelled.hour), "0.00972");
  check("event / day fully 50×", usd(e.modelled.day), "0.23328");
  // Week and up ignore the running event and count SRB events a year instead (0 here).
  check("event / week = regular 30× with 0 events a year", e.modelled.week, computeEarnings(summary.basePerSecond, reg, dec).modelled.week);
  check("event / 31-day month = regular 30×", usd(e.modelled.month), "4.339008");
  check("event multiplier shown", e.multiplier, 50);
  check("event off ignores hours", usd(computeEarnings(summary.basePerSecond, reg, dec, { ...ev(32), enabled: false }).modelled.month), "4.339008");
  check("event 0 h = regular", computeEarnings(summary.basePerSecond, reg, dec, ev(0)).modelled.month, computeEarnings(summary.basePerSecond, reg, dec).modelled.month);
  check("boost off ignores event", computeEarnings(summary.basePerSecond, { ...reg, enabled: false }, dec, ev(32)).modelled.day, computeEarnings(summary.basePerSecond, { ...reg, enabled: false }, dec).modelled.day);
  check("event 12 h / day = 12 h@50× + 12 h@30×", usd(computeEarnings(summary.basePerSecond, reg, dec, ev(12)).modelled.day), "0.186624");
  const legacy = sanitizeState({ boost: { enabled: true, multiplier: 50 } }).boost;
  check("old 50× save → event on", legacy.eventEnabled, true);
  check("old 50× save → regular 30×", legacy.multiplier, 30);
  check("old save event 32 h", legacy.eventHours, 32);
  check("event hours round-trip", sanitizeState({ boost: { eventEnabled: true, eventHours: 30, multiplier: 50 } }).boost.eventHours, 30);
  check("explicit 50× regular kept", sanitizeState({ boost: { eventEnabled: false, multiplier: 50 } }).boost.multiplier, 50);
  // SRB replaces the regular boost (never 30 + 50 or 30 × 50), and the passport still applies.
  const withPassport = summarize({ common: 24, rare: 9, epic: 4, legendary: 1 }, rates, pp(101));
  const srb = computeEarnings(withPassport.basePerSecond, reg, dec, ev(32));
  check("SRB + 25% passport / day = 62.5×", usd(srb.modelled.day), "0.2916");
  check("SRB with a 45× regular boost still 50×", usd(computeEarnings(summary.basePerSecond, { ...reg, multiplier: 45 }, dec, ev(32)).modelled.day), "0.23328");
  check("SRB multiplier always 50×", sanitizeState({ boost: { eventEnabled: true, eventMultiplier: 80 } }).boost.eventMultiplier, 50);
}

// Free Atlas Bucks from ads
{
  const days30 = { monthDays: 30, yearDays: 365 };
  const us = adMaximum(DEFAULT_AD_REWARDS, days30);
  check("ads: US per ad", us.reward, 2);
  check("ads: per hour", us.adsPerHour, 3);
  check("ads: 72 a day", us.adsPerDay, 72);
  check("ads: US AB/hour", us.perHour, 6);
  check("ads: US AB/day", us.perDay, 144);
  check("ads: US AB/week", us.perWeek, 1008);
  check("ads: US AB/30-day month", us.perMonth, 4320);
  check("ads: US AB/year", us.perYear, 52560);
  const other = adMaximum({ ...DEFAULT_AD_REWARDS, country: "OTHER" }, { monthDays: 30, yearDays: 366 });
  check("ads: other per ad", other.reward, 1);
  check("ads: other AB/day", other.perDay, 72);
  check("ads: other leap year", other.perYear, 26352);
  check("ads: custom reward", rewardPerAd({ ...DEFAULT_AD_REWARDS, rewardUs: 3 }), 3);
  check("ads: 100 min → 5", adsInMinutes(100, 20), 5);
  check("ads: 19 min → 0", adsInMinutes(19, 20), 0);
  check("ads: pace 10/day month", projectAds(10, 2, days30).perMonth, 600);
  check("ads: December 31 days", adMaximum(DEFAULT_AD_REWARDS, calendarPreferences(new Date(2026, 11, 4))).perMonth, 4464);
  check("ads: November 30 days", adMaximum(DEFAULT_AD_REWARDS, calendarPreferences(new Date(2026, 10, 4))).perMonth, 4320);
  check("ads: February 28 days", adMaximum(DEFAULT_AD_REWARDS, calendarPreferences(new Date(2027, 1, 4))).perMonth, 4032);
  check("ads: leap February 29 days", adMaximum(DEFAULT_AD_REWARDS, calendarPreferences(new Date(2028, 1, 4))).perMonth, 4176);

  check("ads round-trip country", sanitizeState({ ads: { country: "OTHER" } }).ads.country, "OTHER");
  const junk = sanitizeState({ ads: { country: "XX", cooldownMinutes: 0 } }).ads;
  check("ads junk country → US", junk.country, "US");
  check("ads cooldown min 1", junk.cooldownMinutes, 1);
  check("ads saved without extras", JSON.stringify(Object.keys(createDefaultState().ads).sort()), '["cooldownMinutes","country","rewardOther","rewardUs"]');
  check("ads default cooldown", createDefaultState().ads.cooldownMinutes, 20);
}

// CSV round-trip
const csv = buildCollectionsCsv(state);
const back = collectionsFromCsv(csv);
check("csv rows", back.length, 3);
check("csv exact amount", back[2].amountAtto, "0.000000001");
check("csv quoted note", back[1].notes, 'x, "quoted"');

// Regular boost from parcel count
check("0 parcels → 30×", boostTier(0).multiplier, 30);
check("150 parcels → 30×", boostTier(150).multiplier, 30);
check("151 parcels → 20×", boostTier(151).multiplier, 20);
check("500 parcels → 8×", boostTier(500).multiplier, 8);
check("500 parcels tier range", `${boostTier(500).from}-${boostTier(500).to}`, "436-545");
check("1,500 parcels → 3×", boostTier(1500).multiplier, 3);
check("5,000 parcels → 2×, open-ended", `${boostTier(5000).multiplier} ${boostTier(5000).to}`, "2 null");
check("new state auto boost", createDefaultState().boost.autoMultiplier, true);
check("old save at 30× → auto", sanitizeState({ boost: { enabled: true, multiplier: 30 } }).boost.autoMultiplier, true);
check("old save typed 25× → kept", sanitizeState({ boost: { enabled: true, multiplier: 25 } }).boost.autoMultiplier, false);
check("auto off round-trip", sanitizeState({ boost: { multiplier: 30, autoMultiplier: false } }).boost.autoMultiplier, false);
// SRB events a year, checked against a real account (15,000 parcels, +25% badges, 2× regular)
{
  const big = summarize({ common: 7415, rare: 4574, epic: 2274, legendary: 737 }, rates, pp(101));
  const two = { enabled: true, multiplier: 2, hoursPerDay: 24 };
  const srb = (perYear: number, enabled = false) => ({ enabled, multiplier: 50, hours: 32, perYear });
  const y2026 = calendarPreferences(new Date(2026, 11, 5));
  check("big account / sec no boost", usd(big.basePerSecond), "0.000029650625");
  check("2× all year, 0 SRBs", usd(computeEarnings(big.basePerSecond, two, y2026, srb(0)).modelled.year), "1870.12422");
  check("2× + 10 SRBs a year", usd(computeEarnings(big.basePerSecond, two, y2026, srb(10)).modelled.year), "3509.68518");
  check("2× + 12 SRBs a year", usd(computeEarnings(big.basePerSecond, two, y2026, srb(12)).modelled.year), "3837.597372");
  check("SRB running / day = 62.5×", usd(computeEarnings(big.basePerSecond, two, y2026, srb(12, true)).modelled.day), "128.0907");
  check("SRB running doesn't change the year", computeEarnings(big.basePerSecond, two, y2026, srb(12, true)).modelled.year, computeEarnings(big.basePerSecond, two, y2026, srb(12)).modelled.year);
  check("boost off ignores SRB events", computeEarnings(big.basePerSecond, { ...two, enabled: false }, y2026, srb(12)).modelled.year, computeEarnings(big.basePerSecond, { ...two, enabled: false }, y2026).modelled.year);
  check("default 12 SRBs a year", createDefaultState().boost.eventsPerYear, 12);
}

console.log(`${passes} passed, ${failures} failed`);
if (failures) (globalThis as unknown as { process: { exit(code: number): void } }).process.exit(1);

