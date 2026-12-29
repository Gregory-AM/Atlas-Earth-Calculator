/* Calculation tests. Run with `npm run verify`. Amounts worked out by hand are in the comments. */
import { boostTiersFor, PASSPORT_TIERS, US_BOOST_TIERS, type ParcelId } from "../src/config/game";
import { bucksFor, daysToBucks, hoursToBucks, loginBonus, loginsBy, patienceMatch, project } from "../src/engine/bucks";
import { calculate, currentMonthDays, daysToReach } from "../src/engine";
import { adsPerDay, LADDER_FREE_AB, LADDER_PASS_AB, packsFor, planGoal, type PlannerInputs } from "../src/engine/planner";
import { boostTierFor, resolveRegularBoost } from "../src/engine/boost";
import { passportPercent } from "../src/engine/passport";
import { basePerSecond } from "../src/engine/rent";
import { dayFactor, scheduleFactor, srbDayFactor, srbMultiplierFactor } from "../src/engine/schedule";
import { factorToNumber, multiplierFactor, multiply, passportFactor, rent } from "../src/engine/segments";
import type { AppState, Counts, Schedule } from "../src/models/types";
import { createDefaultState, sanitizeState } from "../src/storage/state";
import { attoToPlainString, formatAmount } from "../src/utilities/money";

let passes = 0;
let failures = 0;
function check(name: string, actual: unknown, expected: unknown) {
  const text = (value: unknown) => JSON.stringify(value, (_, v) => (typeof v === "bigint" ? `${v}n` : v));
  const a = text(actual);
  const e = text(expected);
  if (a === e) passes++;
  else {
    failures++;
    console.log(`FAIL ${name}\n  expected ${e}\n  actual   ${a}`);
  }
}
const usd = (atto: bigint) => attoToPlainString(atto);
const counts = (common: number, rare = 0, epic = 0, legendary = 0): Counts => ({ common, rare, epic, legendary });
const DAY = 86_400_000;
const state = (changes: Partial<AppState>): AppState => ({ ...createDefaultState(), ...changes });

/* ------------------------------------------------------------ parcel rent */
const perRarity: Record<ParcelId, string> = { common: "0.0000000011", rare: "0.0000000016", epic: "0.0000000022", legendary: "0.0000000044" };
for (const id of Object.keys(perRarity) as ParcelId[]) check(`1 ${id} / sec`, usd(basePerSecond({ ...counts(0), [id]: 1 })), perRarity[id]);
const small = counts(24, 9, 4, 1); // 26.4 + 14.4 + 8.8 + 4.4 = 54 nano-dollars
const inputs = { basePerSecond: basePerSecond(small), passportPercent: 0 };
check("38 parcels / sec", usd(inputs.basePerSecond), "0.000000054");

/* ------------------------------------------------------------ boosted hours, not a whole-day multiplier */
check("no boost / day", usd(rent(inputs, DAY)), "0.0046656");
// 6 h at 30× + 18 h at 1×: 21,600 s × 30 + 64,800 s = 712,800 base-seconds
check("6 h at 30× day factor", factorToNumber(dayFactor(6, 30)), 8.25);
check("6 h at 30× / day", usd(rent(inputs, DAY, dayFactor(6, 30))), "0.0384912");
check("6 h at 30× = boosted + unboosted parts", rent(inputs, DAY, dayFactor(6, 30)), rent(inputs, 21_600_000, multiplierFactor(30)) + rent(inputs, 64_800_000));
check("24 h at 30× / day", usd(rent(inputs, DAY, dayFactor(24, 30))), "0.139968");
check("0 h boosted = unboosted", rent(inputs, DAY, dayFactor(0, 30)), rent(inputs, DAY));

/* ------------------------------------------------------------ boost tiers */
const tierCases: [number, number][] = [
  [0, 30], [1, 30], [150, 30], [151, 20], [220, 20], [221, 15], [290, 15], [291, 12], [365, 12], [366, 10], [435, 10],
  [436, 8], [545, 8], [546, 7], [625, 7], [626, 6], [730, 6], [731, 5], [875, 5], [876, 4], [1100, 4], [1101, 3], [1500, 3], [1501, 2], [15000, 2],
];
for (const [parcels, multiplier] of tierCases) check(`${parcels} parcels → ${multiplier}×`, boostTierFor(US_BOOST_TIERS, parcels).multiplier, multiplier);
check("tier range 436–545", boostTierFor(US_BOOST_TIERS, 500), { multiplier: 8, from: 436, to: 545 });
check("Canada 60 parcels → 20×", boostTierFor(boostTiersFor("CA"), 60).multiplier, 20);
check("Canada 61 parcels → 15×", boostTierFor(boostTiersFor("CA"), 61).multiplier, 15);
check("Canada 451 parcels → 2×", boostTierFor(boostTiersFor("CA"), 451).multiplier, 2);
check("EU 70 parcels → 20×, 71 → 15×", [boostTierFor(boostTiersFor("EU"), 70).multiplier, boostTierFor(boostTiersFor("EU"), 71).multiplier], [20, 15]);
check("top tier open-ended", boostTierFor(US_BOOST_TIERS, 20000).to, null);
check("boost follows parcels", resolveRegularBoost(US_BOOST_TIERS, 15000).multiplier, 2);

/* ------------------------------------------------------------ passport */
const passportCases: [number, number][] = [[0, 0], [1, 5], [10, 5], [11, 10], [30, 10], [31, 15], [60, 15], [61, 20], [100, 20], [101, 25], [500, 25]];
for (const [badges, percent] of passportCases) check(`${badges} badges → +${percent}%`, passportPercent(PASSPORT_TIERS, badges), percent);
// Passport multiplies the ad boost: 30 × 1.25 = 37.5, never 30 + 0.25.
check("30× × 1.25 = 37.5×", factorToNumber(multiply(multiplierFactor(30), passportFactor(25))), 37.5);
check("passport once / unboosted day", usd(rent({ ...inputs, passportPercent: 25 }, DAY)), "0.005832");

/* ------------------------------------------------------------ SRB */
const schedule: Schedule = { boostedHoursPerDay: 6, regularMultiplier: 30, srbEnabled: true, srbEventsPerYear: 12, srbEventHours: 32, srbBoostedHoursPerDay: 6 };
// SRB day: 6 h at 50× (replacing 30×, never 80× or 1,500×) + 18 h at 1× = 13.25×
check("SRB day factor 13.25×", factorToNumber(srbDayFactor(schedule)), 13.25);
check("SRB off = regular day", scheduleFactor({ ...schedule, srbEnabled: false }), dayFactor(6, 30));
check("0 events = regular day", scheduleFactor({ ...schedule, srbEventsPerYear: 0 }), dayFactor(6, 30));
check("events capped at the whole year", factorToNumber(scheduleFactor({ ...schedule, srbEventsPerYear: 365, srbEventHours: 48 })), 13.25);
// 12 × 32 h = 384 h of 8,760 in SRB: 8.25 + (13.25 − 8.25) × 384 / 8760
check("year mixes SRB hours in", factorToNumber(scheduleFactor(schedule)), 8.25 + (5 * 384) / 8760);

/* ------------------------------------------------------------ SRB 150,000-parcel cap */
check("150,000 parcels all at 50×", factorToNumber(srbMultiplierFactor(150_000, 2)), 50);
// 150,000 × 50 + 150,000 × 2 over 300,000 parcels = 26×
check("300,000 parcels average 26×", factorToNumber(srbMultiplierFactor(300_000, 2)), 26);
check("150,001 parcels just under 50×", srbMultiplierFactor(150_001, 2), { num: 7_500_002n, den: 150_001n });
// Atlas Earth help center example: 150,010 parcels → 1–150,000 at 50×, 150,001–150,010 at the 2× tier boost.
// (150,000 × 50 + 10 × 2) / 150,010 = 7,500,020 / 150,010, in lowest terms.
check("help center: 150,010 parcels", srbMultiplierFactor(150_010, 2), { num: 750_002n, den: 15_001n });
{
  const huge = calculate(state({ counts: counts(300_000), badges: 0, boostedHoursPerDay: 24, srbEventsPerMonth: 2 }));
  check("huge account flagged as capped", huge.srbCapped, true);
  check("huge account SRB 26×", huge.srbMultiplier, 26);
  // 768 SRB hours a year at 26× instead of 2×: base/s × 768 h × 3,600 s × 24
  const base = 300_000n * 1_100_000_000n;
  check("huge account SRB extra = 768 h × (26 − 2)", huge.srbExtraYear, base * 768n * 3600n * 24n);
  check("huge account SRB event = 32 h × 26", huge.srb.event, base * 32n * 3600n * 26n);
  check("under the cap not flagged", calculate(state({ counts: counts(150_000) })).srbCapped, false);
}

/* ------------------------------------------------------------ the reported account */
// 15,000 parcels, 101 badges, 2× tier, boosted all day, 2 SRB events a month (64 h, fully boosted).
// $0.000029650625 a second with passport = $0.10674225 an hour unboosted.
{
  const big = state({ counts: counts(7415, 4574, 2274, 737), badges: 101, boostEnabled: true, boostedHoursPerDay: 24, srbEventsPerMonth: 2 });
  const r = calculate(big, 30);
  check("big: 2× from parcels", r.regular.multiplier, 2);
  check("big: +25% passport", r.passport, 25);
  check("big year no SRB", usd(r.withBoosts.year), "1870.12422");
  // (8,760 − 768) h × 2 + 768 h × 50 = 54,384 boosted hours × $0.10674225
  check("big year with SRB", usd(r.yearWithSrb), "5805.070524");
  check("big SRB event: 32 h × 50", usd(r.srb.event), "170.7876");
  check("big SRB month: 64 h × 50", usd(r.srb.month), "341.5752");
  check("big SRB year: 768 h × 50", usd(r.srb.year), "4098.9024");
  check("big SRB extra: 768 h × (50 − 2)", usd(r.srbExtraYear), "3934.946304");
  check("big SRB now: hour at 62.5×", usd(r.srbNow.srb.hour), "5.3371125");
  check("big SRB now: day", usd(r.srbNow.srb.day), "128.0907");
  check("big SRB now: event", r.srbNow.srb.event, r.srb.event);
  check("big normal day", usd(r.srbNow.normal.day), "5.123628");
  check("big normal event: 32 h × 2", usd(r.srbNow.normal.event), "6.831504");
  check("big SRB effective 62.5×", r.srbNow.effective, 62.5);
  // 30 days × 24 h × 2 × $0.10674225
  check("big 30-day month", usd(r.withBoosts.month), "153.70884");
  check("big no ads / day", usd(r.noAds.day), "2.561814");
  check("big SRB extra", r.srbExtraYear, r.yearWithSrb - r.withBoosts.year);
  check("0 SRB events → year = boosts only", calculate({ ...big, srbEventsPerMonth: 0 }).yearWithSrb, r.withBoosts.year);
  check("0 SRB events → no SRB earnings", calculate({ ...big, srbEventsPerMonth: 0 }).srb.year, 0n);
  check("boost off → no-ads rent, SRB adds nothing", calculate({ ...big, boostEnabled: false }).yearWithSrb, r.noAds.year);
  check("boost off → rows are no-ads rent", calculate({ ...big, boostEnabled: false }, 30).withBoosts, r.noAds);
}

/* ------------------------------------------------------------ worked by hand: 37 parcels, continuous 30×, +5% passport
   18 × 1.1 + 13 × 1.6 + 3 × 2.2 + 3 × 4.4 = 60.4 nano-dollars a second; × 30 × 1.05 = $0.0000019026 a second. */
{
  const r = calculate(state({ counts: counts(18, 13, 3, 3), badges: 1, boostEnabled: true, boostedHoursPerDay: 24, srbEventsPerMonth: 2 }), 30);
  check("37 parcels → 30×", r.regular.multiplier, 30);
  check("37 parcels: base / sec", usd(r.noAds.second), "0.00000006342");
  check("37 parcels: second", usd(r.withBoosts.second), "0.0000019026");
  check("37 parcels: hour", usd(r.withBoosts.hour), "0.00684936");
  check("37 parcels: day", usd(r.withBoosts.day), "0.16438464");
  check("37 parcels: week", usd(r.withBoosts.week), "1.15069248");
  check("37 parcels: 30-day month", usd(r.withBoosts.month), "4.9315392");
  check("37 parcels: year", usd(r.withBoosts.year), "60.0003936");
  check("SRB stays out of the plain rows", calculate(state({ counts: counts(18, 13, 3, 3), badges: 1, srbEventsPerMonth: 0 }), 30).withBoosts, r.withBoosts);
  check("shown: second", formatAmount(r.withBoosts.second), "$0.0000019026");
  check("shown: day", formatAmount(r.withBoosts.day), "$0.16438464");
  check("shown: week", formatAmount(r.withBoosts.week), "$1.150692");
  check("shown: month", formatAmount(r.withBoosts.month), "$4.931539");
  // Year with 2 SRB events a month: 60.0003936 + 768 h × 3,600 × 60.4 n × 20 × 1.05 = 63.50726592
  check("37 parcels: year with SRB", usd(r.yearWithSrb), "63.50726592");
  check("37 parcels: average month with SRB = year ÷ 12", usd(r.averageMonth), "5.29227216");
}
// Another calculator's page, same account, no badges (it uses slightly higher base rates, 60.63 n a second;
// scaled to our 60.4 n its year of $60.71342688 is $60.4831104).
{
  const r = calculate(state({ counts: counts(18, 13, 3, 3), badges: 0, boostEnabled: true, boostedHoursPerDay: 24, srbEventsPerMonth: 2 }));
  check("0 badges: year with SRB", usd(r.yearWithSrb), "60.4831104");
  check("0 badges: average month", usd(r.averageMonth), "5.0402592");
  const near = (a: number, b: number) => Math.abs(a - b) < 0.005;
  const dollars = (n: number) => BigInt(n) * 10n ** 18n;
  // $1: under an average month, so the normal day only: 1 ÷ 0.1565568 = 6.3875 days.
  const one = daysToReach(dollars(1), r.withBoosts.day, r.averageDay);
  check("$1 in 6.39 days, no SRB", [near(one!.days, 6.3874), one!.withSrb], [true, false]);
  // $25: longer than a month, so the average day with SRB: 25 × 365 ÷ 60.4831104 = 150.869 days.
  const goal = daysToReach(dollars(25), r.withBoosts.day, r.averageDay);
  check("$25 in 150.87 days with SRB", [near(goal!.days, 150.8687), goal!.withSrb], [true, true]);
  check("no rent → no answer", daysToReach(dollars(1), 0n, 0n), null);
}
// Boost for part of the day: a second and an hour at the running boost, a day at the daily average.
{
  const part = calculate(state({ counts: counts(18, 13, 3, 3), badges: 1, boostEnabled: true, boostedHoursPerDay: 6, srbEventsPerMonth: 0 }));
  check("6 h: hour while boosted", usd(part.withBoosts.hour), "0.00684936");
  // (6 × 30 + 18) / 24 = 8.25× for the day
  check("6 h: day = 6 h at 30× + 18 h at 1×", part.withBoosts.day, rent({ basePerSecond: basePerSecond(counts(18, 13, 3, 3)), passportPercent: 5 }, DAY, dayFactor(6, 30)));
}

/* ------------------------------------------------------------ community chart (US, top of each bracket, 20 boosts a day, no passport)
   Columns: parcels, boost shown, rent a month without ads, rent a month with ads.
   Its "with ads" ÷ "without ads" is the time-weighted day factor, so boosted hours and 1× hours are split as here. */
{
  const chart: [number, number, number, number][] = [
    [150, 30, 0.6266, 15.77], [220, 20, 0.919, 15.47], [290, 15, 1.2114, 15.34], [365, 12, 1.5247, 15.5],
    [435, 10, 1.8171, 15.45], [545, 8, 2.2766, 15.56], [625, 7, 2.6108, 15.66], [730, 6, 3.0494, 15.76],
    [875, 5, 3.6551, 15.84], [1100, 4, 4.595, 16.08], [1500, 3, 6.266, 16.65], [3000, 2, 12.53, 22.97],
    [6000, 2, 25.06, 45.95], [10000, 2, 41.77, 76.58],
  ];
  // Last two columns: rent a year with ads, and with Super Rent Boosts added.
  const srbColumns: Record<number, [number, number]> = {
    150: [189.23, 221.99], 220: [185.64, 233.69], 290: [184.13, 247.48], 365: [186.01, 265.74], 435: [185.35, 280.36],
    545: [186.68, 305.72], 625: [187.98, 324.49], 730: [189.06, 348.51], 875: [190.07, 381.18], 1100: [192.99, 433.25],
    1500: [199.84, 527.47], 3000: [275.7, 930.96], 6000: [551.4, 1861.91], 10000: [919.0, 3103.19],
  };
  for (const [parcels, boost, without, withAds] of chart) {
    // What SRB adds ÷ a year without ads = 64 h a month × 12 × 50 ÷ 8,760 h (within 1%).
    const [year, withSrb] = srbColumns[parcels];
    const srbShare = (64 * 12 * 50) / 8760;
    check(`chart: ${parcels} parcels, SRB = 768 h a year at 50×`, Math.abs((withSrb - year) / (without * 12) - srbShare) / srbShare < 0.01, true);
    check(`chart: ${parcels} parcels → ${boost}×`, boostTierFor(US_BOOST_TIERS, parcels).multiplier, boost);
    const ours = factorToNumber(dayFactor(20, boost));
    check(`chart: ${parcels} parcels, 20 h boosted ≈ ×${ours.toFixed(3)}`, Math.abs(withAds / without - ours) / ours < 0.005, true);
  }
}

/* ------------------------------------------------------------ saved data */
{
  const bigCounts = { common: 7415, rare: 4574, epic: 2274, legendary: 737 };
  const stuck = sanitizeState({ version: 1, portfolio: { counts: bigCounts, bonus: { badges: 101 } }, boost: { enabled: true, multiplier: 30, autoMultiplier: false, hoursPerDay: 24, eventsPerYear: 12 } });
  check("v1 stuck 30× → parcel tier", calculate(stuck).regular.multiplier, 2);
  check("v1 counts kept", stuck.counts.common, 7415);
  check("v1 badges kept", stuck.badges, 101);
  check("v1 hours kept", stuck.boostedHoursPerDay, 24);
  check("v1 SRB events → 2 a month", stuck.srbEventsPerMonth, 2);
  check("v1 account / year", usd(calculate(stuck).yearWithSrb), "5805.070524");
  check("v1 typed 3× → parcel tier", calculate(sanitizeState({ version: 1, portfolio: { counts: bigCounts }, boost: { enabled: true, multiplier: 3, autoMultiplier: false } })).regular.multiplier, 2);
  check("v1 boost off kept off", sanitizeState({ version: 1, boost: { enabled: false, hoursPerDay: 24 } }).boostEnabled, false);
  const v2 = sanitizeState({
    version: 2,
    portfolio: { counts: bigCounts, badges: 40 },
    boost: { manualEnabled: true, manualMultiplier: 3, boostedHoursPerDay: 12 },
    srb: { enabled: false, eventsPerYear: 6 },
    rent: { sync: { balance: "2.5", at: 1 } },
    settings: { theme: "light" },
  });
  check("v2 migrated", v2, { version: 5, counts: bigCounts, badges: 40, boostEnabled: true, boostRegion: "US", boostedHoursPerDay: 12, srbEventsPerMonth: 0, bucksHoursPerDay: 24, bucksGoal: 500, bucksOwned: 0, explorerClub: false, loginDay: 1, srbActive: false, period: "day", span: "event", theme: "light" });
  check("v4 keeps its numbers and gets the US table", sanitizeState({ version: 4, counts: { common: 10 }, badges: 11 }).boostRegion, "US");
  check("v5 keeps a saved location", sanitizeState({ version: 5, boostRegion: "CA" }).boostRegion, "CA");
  check("unknown location falls back to US", sanitizeState({ version: 5, boostRegion: "ZZ" }).boostRegion, "US");
  check("v3 12 a year → 2 a month", sanitizeState({ version: 3, srbEventsPerYear: 12 }).srbEventsPerMonth, 2);
  check("v3 0 a year stays off", sanitizeState({ version: 3, srbEventsPerYear: 0 }).srbEventsPerMonth, 0);
  const v4 = { ...v2, srbEventsPerMonth: 3, srbActive: true };
  check("v4 round trip", sanitizeState(JSON.parse(JSON.stringify(v4))), v4);
  check("garbage → defaults", sanitizeState("nope"), createDefaultState());
  check("negative counts clamped", sanitizeState({ version: 4, counts: { common: -5 } }).counts.common, 0);
}

check("December has 31 days", currentMonthDays(new Date(2026, 11, 9)), 31);
check("February 2028 has 29 days", currentMonthDays(new Date(2028, 1, 10)), 29);
check("April has 30 days", currentMonthDays(new Date(2026, 3, 1)), 30);

/* Atlas Bucks: an ad every 20 minutes, 2 Atlas Bucks each. */
check("24 h = 72 ads", bucksFor(24, 31).adsPerDay, 72);
check("24 h = 144 Atlas Bucks a day", bucksFor(24, 31).day, 144);
check("24 h week", bucksFor(24, 31).week, 1008);
check("24 h in a 31-day month", bucksFor(24, 31).month, 4464);
check("24 h year", bucksFor(24, 31).year, 52560);
check("12 h = 72 Atlas Bucks a day", bucksFor(12, 30).day, 72);
check("0 h = nothing", bucksFor(0, 30).day, 0);
check("part hour counts whole ads (1.5 h = 4 ads)", bucksFor(1.5, 30).adsPerDay, 4);
check("0.1 h = no ad yet", bucksFor(0.1, 30).day, 0);

/* Atlas Bucks login bonus and goal timing. Today's login is already collected: the next one lands as each new day starts. */
check("free base day", loginBonus(1, false), 1);
check("free day 7", loginBonus(7, false), 8);
check("free day 90", loginBonus(90, false), 200);
check("explorer base day", loginBonus(2, true), 91);
check("explorer day 30", loginBonus(30, true), 550);
check("2 Atlas Bucks is one 20-minute ad (144 a day)", hoursToBucks(2, 1, false, 144), 1 / 3);
check("a full day of ads", hoursToBucks(144, 1, false, 144), 24);
check("144 + tomorrow's login lands at 24 h", hoursToBucks(145, 1, false, 144), 24);
check("146 needs a little into day 2", hoursToBucks(146, 1, false, 144), 24 + (1 / 144) * 24);
check("goal inside day 1 is 1 day", daysToBucks(100, 1, false, 144).days, 1);
check("login on day 6 → 7 is 8", daysToBucks(145 + 7, 6, false, 144).fromLogin, 8);
check("logins in 24 h (day 29 → 30 free)", loginsBy(24, 29, false), 50);
check("logins in 23.9 h", loginsBy(23.9, 29, false), 0);
check("cycle wraps 90 → 1", loginsBy(24, 90, false), 1);
check("cycle wraps 89 → 90 free", loginsBy(24, 89, false), 200);
check("project 2 days from day 29", project(2, 29, false, 144, 1).total, 144 * 2 + 50 + 1);
// days, hours and the day-by-day projection must agree for every goal, start day and account type.
{
  let bad = "";
  for (const explorer of [false, true]) {
    for (const start of [1, 6, 13, 29, 59, 89, 90]) {
      for (const ads of [0, 2, 48, 144]) {
        for (let goal = 1; goal <= 1500; goal += 7) {
          if (ads === 0 && goal > 1) continue;
          const days = daysToBucks(goal, start, explorer, ads).days;
          const hours = hoursToBucks(goal, start, explorer, ads);
          const total = (n: number) => (n === 0 ? 0 : project(n, start, explorer, ads, 1).total);
          const enough = total(days) >= goal; // the goal is met by the end of its day
          const minimal = total(days - 1) < goal; // and not already met when that day began
          const inDays = Math.ceil(hours / 24 - 1e-9) === days || (hours === 0 && days === 1);
          if (!enough || !minimal || !inDays) bad += ` [${explorer ? "E" : "F"} start ${start} ads ${ads} goal ${goal}: days ${days}, hours ${hours}]`;
        }
      }
    }
  }
  check("days, hours and projection agree", bad.slice(0, 400), "");
}

{
  // Patience campaign: nearest pack by Atlas Bucks, ties to the larger pack, stacked past the biggest pack.
  const pick = (goal: number) => {
    const m = patienceMatch(goal);
    return m && [m.pack.bucks, m.count, m.saved];
  };
  check("patience: no goal", pick(0), null);
  check("patience: under half the smallest pack", pick(54), null);
  check("patience: half the smallest pack", pick(55), [110, 1, 4.99]);
  check("patience: 100 AB", pick(100), [110, 1, 4.99]);
  check("patience: 500 AB is five of the smallest pack", pick(500), [110, 5, 24.95]);
  check("patience: 300 AB is three of the smallest pack", pick(300), [110, 3, 14.97]);
  check("patience: between packs, nearer the lower, bought twice", pick(1_500), [990, 2, 79.98]);
  check("patience: between packs, nearer the higher", pick(2_000), [2_550, 1, 99.99]);
  check("patience: exact midpoint goes up", pick(550), [990, 1, 39.99]);
  check("patience: 12,900 AB", pick(12_900), [12_900, 1, 499.99]);
  check("patience: the biggest pack", pick(290_000), [290_000, 1, 9_999.99]);
  check("patience: past the biggest pack", pick(600_000), [290_000, 2, 19_999.98]);
}

/* ------------------------------------------------------------ goal planner */
check("ladder free track is 294 AB a month", LADDER_FREE_AB, 294);
check("ladder pass track is 1,030 AB a month", LADDER_PASS_AB, 1_030);
check("24 h of ads is 72 ads", adsPerDay(24), 72);
check("2 h of ads is 6 ads", adsPerDay(2), 6);
check("half an hour of ads is 1 ad", adsPerDay(0.5), 1);
{
  const inputs = (changes: Partial<PlannerInputs>): PlannerInputs => ({
    ownedParcels: 0,
    targetParcels: 250,
    months: 1,
    bankedAb: 0,
    explorerClub: false,
    loginDay: 1,
    adHoursPerDay: 24,
    adValue: 2,
    wheelSpinsPerDay: 0,
    badgeAbPerDay: 0,
    extraAbPerDay: 0,
    ladderFree: false,
    ladderPass: false,
    rentUsd: 0,
    rentRate: 25,
    ...changes,
  });
  // 30 days from login day 1: ads 144 × 30 = 4,320; logins on cycle days 2–31 = 5×1 + 8 + 6×1 + 25 + 15×1 + 50 + 1 = 110.
  const plain = planGoal(inputs({}), new Date("2026-01-01T00:00:00Z"));
  check("planner plan is 30 days", plain.days, 30);
  check("planner needs 250 parcels", plain.parcelsNeeded, 250);
  check("planner target is 25,000 AB", plain.targetAb, 25_000);
  check("planner earned = ads + logins", plain.earnedAb, 4_320 + 110);
  check("planner available = earned", plain.availableAb, 4_430);
  check("planner shortfall", plain.shortfall, 25_000 - 4_430);
  check("planner not reached in the plan", plain.reached, false);
  check("planner breakdown adds up", Math.round(plain.breakdown.reduce((sum, row) => sum + row.total, 0) * 100) / 100, plain.availableAb);
  check("planner still finds a later finish date", plain.daysToGoal !== null && plain.daysToGoal > 30, true);

  // Parcels you already own are not charged again: owning 100 and aiming for 250 needs 150 parcels (15,000 AB), not 250.
  const owned = planGoal(inputs({ ownedParcels: 100, ladderFree: false }), new Date("2026-01-01T00:00:00Z"));
  check("planner counts only the extra parcels", [owned.parcelsNeeded, owned.targetAb, owned.shortfall], [150, 15_000, 15_000 - 4_430]);
  const over = planGoal(inputs({ targetParcels: 100, ownedParcels: 150 }), new Date("2026-01-01T00:00:00Z"));
  check("planner target already owned costs nothing", [over.parcelsNeeded, over.targetAb, over.reached, over.daysToGoal], [0, 0, true, 0]);

  // 100 banked + 144 from ads + tomorrow's 1 AB login = 245 AB on day 1: a 2-parcel (200 AB) goal is reached on day 1.
  const early = planGoal(inputs({ targetParcels: 2, bankedAb: 100 }), new Date("2026-01-01T00:00:00Z"));
  check("planner reached on day 1", [early.reached, early.daysToGoal, early.availableAb, early.surplus], [true, 1, 4_530, 4_330]);

  // Rent conversion and the free ladder: $10 at 25 AB/$1 = 250 AB; ladder 294 AB over 30 days = 294 × 30 / (365 / 12).
  const rent = planGoal(inputs({ targetParcels: 1, ladderFree: true, adHoursPerDay: 0, rentUsd: 10, rentRate: 25 }), new Date("2026-01-01T00:00:00Z"));
  check("planner converts rent", rent.convertedAb, 250);
  check("planner counts the ladder", Math.round(rent.breakdown.find((row) => row.key === "ladder")!.total * 100) / 100, Math.round(((294 * 30) / (365 / 12)) * 100) / 100);
  check("planner reached with rent", rent.reached, true);

  check("packs: nothing to cover", packsFor(0), null);
  check("packs: 100 AB takes one 110 pack", packsFor(100), { packs: [{ pack: { bucks: 110, price: 4.99 }, count: 1 }], totalBucks: 110, totalPrice: 4.99 });
  check("packs: 5,150 AB takes one 5,150 pack", packsFor(5_150)?.totalPrice, 199.99);
  check("packs: 6,000 AB takes two or more packs and covers the gap", (packsFor(6_000)?.totalBucks ?? 0) >= 6_000 && (packsFor(6_000)?.packs.length ?? 0) > 1, true);
}

console.log(`${passes} passed, ${failures} failed`);
if (failures) (globalThis as unknown as { process: { exit(code: number): void } }).process.exit(1);

