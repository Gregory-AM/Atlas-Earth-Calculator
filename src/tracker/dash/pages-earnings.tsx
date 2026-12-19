/**
 * Earnings page: what the saved portfolio earns at every time scale, how the rent rate changed
 * over time, where the rent comes from by rarity, what is projected, and a what-if calculator.
 *
 * Every number is calculated from the player's saved data with the game's published rates.
 * Nothing on this page is live account data.
 */
import { Calculator, Clock3, History, Layers, RotateCcw, TrendingUp } from "lucide-react";
import { useMemo, useState } from "react";
import { cx } from "../../components/ui";
import { PARCELS } from "../../config/game";
import { daysToReach, etaDate, formatDuration, periodComparison, scenarioRent } from "../../domain/analytics";
import type { Rarity } from "../../domain/tracker";
import { formatCount } from "../../utilities/money";
import { LineChart, Sparkline } from "./charts";
import { Bar, EmptyState, LABEL as LABEL_CLASS, Metric, PageHeader, Panel, Segmented, SortHeader, TABLE_WRAP, TD_CLASS, TH_CLASS, Tag, Trend, useSort } from "./kit";
import type { PageProps } from "./props";
import { DataNote, FormField, GHOST_BUTTON, INPUT, RARITY_COLORS, SourceTag, dateTime, money, shortMoney } from "./ui";

type RangeKey = "30" | "90" | "all";
type HistoryMetric = "rate" | "lifetime" | "parcels" | "bonus";
type Horizon = "30" | "90" | "180";

const RANGE_OPTIONS: { value: RangeKey; label: string; days: number | null }[] = [
  { value: "30", label: "30D", days: 30 },
  { value: "90", label: "90D", days: 90 },
  { value: "all", label: "All", days: null },
];
const METRIC_OPTIONS: { value: HistoryMetric; label: string }[] = [
  { value: "rate", label: "Rent rate" },
  { value: "lifetime", label: "Lifetime rent" },
  { value: "parcels", label: "Parcels" },
  { value: "bonus", label: "Passport bonus" },
];
const HORIZON_OPTIONS: { value: Horizon; label: string }[] = [
  { value: "30", label: "30 days" },
  { value: "90", label: "90 days" },
  { value: "180", label: "180 days" },
];

const RENT_TARGETS = [1, 5, 10, 25, 50, 100, 250, 500, 1000];
const DAY_MS = 86_400_000;

const toInt = (text: string): number => Math.max(0, Math.floor(Number(String(text).replace(/[^\d]/g, "")) || 0));
const toNum = (text: string, fallback: number): number => {
  const n = Number(String(text).replace(/,/g, ""));
  return Number.isFinite(n) ? n : fallback;
};

function ScaleRow({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 px-3.5 py-2">
      <span className="text-[11.5px] text-[var(--d-muted)]">
        {label}
        {hint ? <span className="ml-1.5 text-[10.5px] text-[var(--d-subtle)]">{hint}</span> : null}
      </span>
      <span className="tabular text-[12px] font-semibold text-[var(--d-text)]">{value}</span>
    </div>
  );
}

function MilestoneRow({ target, balance, perDay, now }: { target: number; balance: number; perDay: number; now: Date }) {
  const remaining = Math.max(0, target - balance);
  const days = daysToReach(balance, target, perDay);
  const eta = etaDate(days, now);
  const pct = target > 0 ? Math.min(1, balance / target) : 0;
  return (
    <li className="px-3.5 py-2.5">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-[12px] font-medium text-[var(--d-text)]">{money(target, 2)}</span>
        <span className="tabular text-[11px] text-[var(--d-muted)]">
          {days === null ? "—" : days === 0 ? "Reached" : `${formatDuration(days)} · ${eta ? eta.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "—"}`}
        </span>
      </div>
      <Bar className="mt-2" value={pct} />
      <p className="tabular mt-1.5 text-[10.5px] text-[var(--d-subtle)]">{money(remaining, 2)} to go</p>
    </li>
  );
}

/* ------------------------------------------------------------- earnings calculator */

function CalculatorBody({ profile }: { profile: PageProps["profile"] }) {
  const startCounts = (): Record<Rarity, string> => ({
    common: String(profile.parcels.common),
    rare: String(profile.parcels.rare),
    epic: String(profile.parcels.epic),
    legendary: String(profile.parcels.legendary),
  });
  const [counts, setCounts] = useState<Record<Rarity, string>>(startCounts);
  const [badges, setBadges] = useState(String(profile.passportBadges));
  const [uptime, setUptime] = useState("100");
  const [boost, setBoost] = useState("");
  const [srb, setSrb] = useState("2");

  const scenario = useMemo(() => {
    const boostValue = boost.trim() === "" ? null : Math.max(1, Math.min(100, toNum(boost, 1)));
    return scenarioRent({
      counts: {
        common: toInt(counts.common),
        rare: toInt(counts.rare),
        epic: toInt(counts.epic),
        legendary: toInt(counts.legendary),
      },
      badges: toInt(badges),
      countryCode: profile.countryCode,
      uptimePct: Math.max(0, Math.min(100, toNum(uptime, 100))),
      boostOverride: boostValue,
      srbEventsPerMonth: Math.max(0, Math.min(20, toNum(srb, 2))),
      config: null,
    });
  }, [counts, badges, uptime, boost, srb, profile.countryCode]);

  const reset = () => {
    setCounts(startCounts());
    setBadges(String(profile.passportBadges));
    setUptime("100");
    setBoost("");
    setSrb("2");
  };

  const inputs: { key: Rarity; label: string }[] = PARCELS.map((p) => ({ key: p.id, label: p.label }));

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {inputs.map((input) => (
          <FormField key={input.key} label={input.label}>
            <input
              type="text"
              inputMode="numeric"
              aria-label={`${input.label} parcels in the what-if scenario`}
              value={counts[input.key]}
              onChange={(e) => setCounts((prev) => ({ ...prev, [input.key]: e.target.value }))}
              className={INPUT}
            />
          </FormField>
        ))}
        <FormField label="Passport badges">
          <input type="text" inputMode="numeric" aria-label="Passport badges in the scenario" value={badges} onChange={(e) => setBadges(e.target.value)} className={INPUT} />
        </FormField>
        <FormField label="Boost uptime %" hint="0–100 of the day">
          <input type="text" inputMode="decimal" aria-label="Boost uptime percent" value={uptime} onChange={(e) => setUptime(e.target.value)} className={INPUT} />
        </FormField>
        <FormField label="Boost multiplier" hint="Blank = country tier table">
          <input
            type="text"
            inputMode="decimal"
            aria-label="Manual boost multiplier override"
            value={boost}
            onChange={(e) => setBoost(e.target.value)}
            placeholder={`${scenario.tierMultiplier}× tier`}
            className={INPUT}
          />
        </FormField>
        <FormField label="SRB events / month" hint="32 h at 50× each">
          <input type="text" inputMode="decimal" aria-label="Super Rent Boost events per month" value={srb} onChange={(e) => setSrb(e.target.value)} className={INPUT} />
        </FormField>
      </div>

      <div className="rounded-[8px] border border-[var(--d-line)] bg-[var(--d-raised)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className={LABEL_CLASS}>Scenario result</span>
            <SourceTag source="estimated" />
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <Tag tone="accent">{scenario.boost}× boost</Tag>
            <Tag tone={scenario.passportPct > 0 ? "gold" : "neutral"}>Passport +{scenario.passportPct}%</Tag>
            <Tag>{formatCount(Math.round(scenario.total))} parcels</Tag>
          </div>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-4 sm:grid-cols-4">
          <Metric label="Per day" value={money(scenario.perDay)} size="sm" sub="Plain boosted rent" />
          <Metric label="Per week" value={money(scenario.perWeek)} size="sm" sub="7 days" />
          <Metric label="Per month" value={money(scenario.perMonth)} size="sm" sub="Year ÷ 12" />
          <Metric label="Per year" value={shortMoney(scenario.perYear)} size="sm" sub="365 days, no SRB events" />
          <Metric label="Year with SRB" value={shortMoney(scenario.yearlyWithSrb)} size="sm" tone="gold" sub={`+${shortMoney(scenario.srbUpliftPerYear)} from SRB events`} />
          <Metric label="Per second" value={money(scenario.perSecond, 10)} size="sm" sub="Base × boost × passport" />
          <Metric
            label={scenario.tier ? `Tier ${scenario.tier.multiplier}×` : "Tier"}
            value={scenario.tier ? `${formatCount(Math.round(scenario.total))} parcels` : "—"}
            size="sm"
            sub={scenario.nextTier ? `${scenario.nextTier.multiplier}× at ${formatCount(scenario.nextTier.minParcels)} parcels` : "Top tier or no parcels"}
          />
          <Metric label="Passport bonus" value={`+${scenario.passportPct}%`} size="sm" sub="Tier from badge count" />
        </div>
        <p className="mt-4 text-[10.5px] leading-snug text-[var(--d-subtle)]">
          What-if only. Nothing here is saved: your portfolio, badges and boost log stay as they are. The tier multiplier comes from the {profile.countryCode} table; a manual multiplier
          replaces it.
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <button type="button" onClick={reset} className={GHOST_BUTTON}>
          <RotateCcw className="size-3.5" /> Reset to my portfolio
        </button>
        <span className="tabular text-[11px] text-[var(--d-subtle)]">
          Saved portfolio: {formatCount(profile.parcels.common + profile.parcels.rare + profile.parcels.epic + profile.parcels.legendary)} parcels · {profile.passportBadges} badges
        </span>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------- page */

export function EarningsPage({ profile, derived }: PageProps) {
  const [range, setRange] = useState<RangeKey>("90");
  const [historyMetric, setHistoryMetric] = useState<HistoryMetric>("rate");
  const [horizon, setHorizon] = useState<Horizon>("90");
  const { earnings, history, rarity, perDay, ratePerSec, projection, srb } = derived;
  const totals = profile.totals;
  const now = new Date();
  const nowMs = now.getTime();

  const historyData = useMemo(() => {
    const days = RANGE_OPTIONS.find((o) => o.value === range)?.days ?? null;
    const cutoff = days === null ? -Infinity : nowMs - days * DAY_MS;
    return history.filter((point) => point.date.getTime() >= cutoff);
  }, [history, range, nowMs]);

  const earnedSeries = useMemo(
    () => history.slice(1).map((point, index) => ({ date: point.date, value: point.lifetimeRentUsd - history[index].lifetimeRentUsd })),
    [history],
  );
  const week = periodComparison(earnedSeries, 7, now);
  const month = periodComparison(earnedSeries, 30, now);
  const hasHistory = history.length >= 2;

  const historyPoints = historyData.map((point) => ({
    x: point.date.getTime(),
    y: historyMetric === "rate" ? point.dailyRateUsd : historyMetric === "lifetime" ? point.lifetimeRentUsd : historyMetric === "parcels" ? point.parcels : point.badges,
  }));
  const historyFormatY =
    historyMetric === "rate" || historyMetric === "lifetime"
      ? (v: number) => shortMoney(v)
      : historyMetric === "parcels"
        ? (v: number) => formatCount(Math.round(v))
        : (v: number) => `${Math.round(v)}%`;
  const historyFormatTip =
    historyMetric === "rate"
      ? (v: number) => `${money(v, 4)} per day`
      : historyMetric === "lifetime"
        ? (v: number) => money(v)
        : historyMetric === "parcels"
          ? (v: number) => `${formatCount(Math.round(v))} parcels`
          : (v: number) => `${v}% passport bonus`;
  const historyColor = historyMetric === "parcels" || historyMetric === "bonus" ? "var(--d-gold)" : "var(--d-accent)";
  const historyFormatX =
    range === "all"
      ? (v: number) => new Date(v).toLocaleDateString("en-US", { month: "short", year: "2-digit" })
      : (v: number) => new Date(v).toLocaleDateString("en-US", { month: "short", day: "numeric" });

  const parcelPoints = historyData.map((p) => ({ x: p.date.getTime(), y: p.parcels }));

  const horizonDays = Number(horizon);
  const projectionPoints = useMemo(() => {
    if (history.length === 0) return [];
    const base = history.map((p) => ({ x: p.date.getTime(), y: p.dailyRateUsd }));
    return [...base, { x: nowMs, y: perDay }, { x: nowMs + horizonDays * DAY_MS, y: perDay }];
  }, [history, nowMs, perDay, horizonDays]);

  const balance = totals.currentRentBalanceUsd;
  const upcomingTargets = RENT_TARGETS.filter((target) => target > balance).slice(0, 5);
  const scales: { label: string; value: string; hint?: string }[] = [
    { label: "Per second", value: money(earnings.perSecond, 10) },
    { label: "Per minute", value: money(earnings.perMinute, 8) },
    { label: "Per hour", value: money(earnings.perHour, 6) },
    { label: "Per day", value: money(earnings.perDay) },
    { label: "Per week", value: money(earnings.perWeek), hint: "7 days" },
    { label: "Per month", value: money(earnings.perMonth), hint: "year ÷ 12" },
    { label: "Per year", value: money(earnings.perYear), hint: "365 days, no SRB" },
  ];

  const raritySort = useSort(
    rarity.rows,
    {
      count: (row) => row.count,
      perDay: (row) => row.perDayUsd,
      share: (row) => row.sharePct,
      cost: (row) => row.purchaseCostAb,
    },
    "perDay",
  );
  const totalCostAb = rarity.rows.reduce((sum, row) => sum + row.purchaseCostAb, 0);
  const metricLabel = METRIC_OPTIONS.find((o) => o.value === historyMetric)?.label ?? "Rent rate";
  const rangeLabel = RANGE_OPTIONS.find((o) => o.value === range)?.label ?? "";

  return (
    <div className="space-y-4 sm:space-y-5">
      <PageHeader page="earnings" actions={<SourceTag source="calculated" />} />

      {/* Rent at every scale */}
      <section className="dl-panel overflow-hidden" aria-label="Rent rate at every scale">
        <div className="p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="flex items-center gap-2">
              <span className={LABEL_CLASS}>Rent rate at every scale</span>
              <SourceTag source="calculated" />
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              <Tag tone="accent">{derived.boost}× ad boost</Tag>
              <Tag tone={profile.passportBonusPct > 0 ? "gold" : "neutral"}>Passport +{profile.passportBonusPct}%</Tag>
              {derived.uptime < 100 ? <Tag>{Math.round(derived.uptime)}% uptime</Tag> : null}
            </div>
          </div>

          <div className="mt-4 grid gap-5 lg:grid-cols-[1.05fr_minmax(0,0.95fr)] lg:items-start">
            <div className="min-w-0">
              <p className="tabular break-all text-[38px] font-semibold leading-[0.95] tracking-[-0.045em] text-[var(--d-text)] sm:text-[46px]">
                {money(perDay)}
                <span className="ml-2 align-middle text-[13px] font-medium tracking-normal text-[var(--d-muted)]">per day</span>
              </p>
              <p className="tabular mt-3 flex flex-wrap items-baseline gap-x-5 gap-y-1 text-[12px] text-[var(--d-muted)]">
                <span>
                  <span className="text-[10.5px] text-[var(--d-subtle)]">Per second </span>
                  {money(ratePerSec, 8)}
                </span>
                <span>
                  <span className="text-[10.5px] text-[var(--d-subtle)]">Year with SRB </span>
                  {shortMoney(derived.yearlyWithSrb)}
                </span>
              </p>
              <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-4 sm:grid-cols-4">
                <Metric label="Rent balance" value={money(balance)} size="sm" sub="Held now" />
                <Metric
                  label="Lifetime rent"
                  value={money(totals.lifetimeRentUsd)}
                  size="sm"
                  tone="accent"
                  sub={totals.withdrawnUsd > 0 ? `${money(totals.withdrawnUsd)} withdrawn` : "None withdrawn yet"}
                />
                <Metric label="Year, plain" value={shortMoney(projection.yearlyTotalUsd)} size="sm" sub={`${shortMoney(projection.yearlySrbUpliftUsd)} from 2 SRB a month`} />
                <Metric label="SRB window" value={money(srb.upliftUsd)} size="sm" tone="gold" sub={`Extra per ${srb.hours} h event at 50×`} />
              </div>
            </div>

            <div className="overflow-hidden rounded-[8px] border border-[var(--d-line)] bg-[var(--d-raised)]">
              <div className="flex items-center justify-between border-b border-[var(--d-line)] px-3.5 py-2">
                <span className={LABEL_CLASS}>Per period</span>
                <span className="text-[10.5px] text-[var(--d-subtle)]">
                  {profile.countryCode} · {formatCount(derived.total)} parcels
                </span>
              </div>
              <div className="divide-y divide-[var(--d-line)]">
                {scales.map((row) => (
                  <ScaleRow key={row.label} label={row.label} value={row.value} hint={row.hint} />
                ))}
              </div>
            </div>
          </div>

          <div className="mt-4">
            <DataNote>
              Calculated from your saved {formatCount(derived.total)} parcels, {profile.passportBadges} badges and {Math.round(derived.uptime)}% boost uptime with the game&apos;s published rates and
              the {profile.countryCode} boost tier. These are estimates: Atlas Earth has no public API, so the dashboard cannot read your live rent balance.
            </DataNote>
          </div>
        </div>
      </section>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,380px)] xl:items-start">
        <div className="space-y-4">
          <Panel
            icon={TrendingUp}
            kicker="History"
            title="Historical rent performance"
            aside={
              <div className="flex flex-wrap items-center gap-1.5">
                <Segmented options={METRIC_OPTIONS} value={historyMetric} onChange={setHistoryMetric} label="History chart metric" size="sm" />
                <Segmented options={RANGE_OPTIONS.map((o) => ({ value: o.value, label: o.label }))} value={range} onChange={setRange} label="History chart range" size="sm" />
              </div>
            }
          >
            {hasHistory ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className={LABEL_CLASS}>
                    {metricLabel} · {rangeLabel}
                  </span>
                  <SourceTag source="history" />
                </div>
                <div className="mt-2">
                  <LineChart
                    points={historyPoints}
                    label={`${metricLabel} over time`}
                    formatY={historyFormatY}
                    formatTip={historyFormatTip}
                    formatX={historyFormatX}
                    color={historyColor}
                    height={224}
                    empty="No snapshots in this range. Pick a wider range or save a portfolio update."
                  />
                </div>
                <p className="mt-1.5 text-[10.5px] leading-snug text-[var(--d-subtle)]">
                  Each point is a saved snapshot. Rent rate is the snapshot&apos;s effective rate per second × 86,400. Passport bonus is the saved bonus tier at that snapshot. Hover or tap the chart
                  to inspect a point.
                </p>

                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <div className="rounded-[8px] border border-[var(--d-line)] bg-[var(--d-raised)] p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className={LABEL_CLASS}>Rent earned · last 7 days</span>
                      <Trend value={week.changePct} />
                    </div>
                    <p className="tabular mt-2 text-[18px] font-semibold leading-none tracking-[-0.02em] text-[var(--d-text)]">{money(week.current)}</p>
                    <p className="tabular mt-1.5 text-[11px] text-[var(--d-muted)]">Previous 7 days: {money(week.previous)}</p>
                  </div>
                  <div className="rounded-[8px] border border-[var(--d-line)] bg-[var(--d-raised)] p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className={LABEL_CLASS}>Rent earned · last 30 days</span>
                      <Trend value={month.changePct} />
                    </div>
                    <p className="tabular mt-2 text-[18px] font-semibold leading-none tracking-[-0.02em] text-[var(--d-text)]">{money(month.current)}</p>
                    <p className="tabular mt-1.5 text-[11px] text-[var(--d-muted)]">Previous 30 days: {money(month.previous)}</p>
                  </div>
                </div>
                <p className="mt-2 text-[10.5px] leading-snug text-[var(--d-subtle)]">
                  Rent earned is the change in (rent balance + withdrawn) between consecutive snapshots. A &ldquo;—&rdquo; means there are no snapshots in the earlier period to compare with.
                </p>

                <div className="mt-5 border-t border-[var(--d-line)] pt-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className={LABEL_CLASS}>Parcels over time</span>
                    <span className="tabular inline-flex items-center gap-2 text-[11px] text-[var(--d-muted)]">
                      <Sparkline values={historyData.map((p) => p.parcels)} width={84} height={22} color="var(--d-gold)" />
                      {historyData.length > 0 ? `${formatCount(Math.round(historyData[0].parcels))} → ${formatCount(Math.round(historyData[historyData.length - 1].parcels))}` : "—"}
                    </span>
                  </div>
                  <div className="mt-2">
                    <LineChart
                      points={parcelPoints}
                      height={124}
                      label="Parcels owned"
                      formatY={(v) => formatCount(Math.round(v))}
                      formatX={historyFormatX}
                      formatTip={(v) => `${formatCount(Math.round(v))} parcels`}
                      color="var(--d-gold)"
                      empty="No snapshots in this range."
                    />
                  </div>
                </div>
              </>
            ) : (
              <EmptyState icon={History} title="Save two snapshots to unlock history">
                Save at least two portfolio updates to see rate history and period changes.{" "}
                {history.length === 0 ? "No snapshots are saved yet." : "One snapshot is saved; one more unlocks this chart."}
              </EmptyState>
            )}
          </Panel>

          <Panel
            icon={Layers}
            kicker="Composition"
            title="Rent contribution by rarity"
            aside={
              <>
                <Tag>{formatCount(derived.total)} parcels</Tag>
                <SourceTag source="calculated" />
              </>
            }
          >
            <div className={TABLE_WRAP}>
              <table className="w-full min-w-[500px] border-separate border-spacing-0 text-left">
                <thead className="bg-[var(--d-raised)]">
                  <tr>
                    <th scope="col" className={TH_CLASS}>
                      Rarity
                    </th>
                    <SortHeader label="Owned" active={raritySort.sortKey === "count"} dir={raritySort.dir} onClick={() => raritySort.toggle("count")} />
                    <SortHeader label="Rent / day" active={raritySort.sortKey === "perDay"} dir={raritySort.dir} onClick={() => raritySort.toggle("perDay")} />
                    <SortHeader label="Share" active={raritySort.sortKey === "share"} dir={raritySort.dir} onClick={() => raritySort.toggle("share")} />
                    <SortHeader label="Purchase cost" active={raritySort.sortKey === "cost"} dir={raritySort.dir} onClick={() => raritySort.toggle("cost")} />
                  </tr>
                </thead>
                <tbody>
                  {raritySort.sorted.map((row) => (
                    <tr key={row.rarity}>
                      <td className={cx(TD_CLASS, "font-medium")}>
                        <span className="flex items-center gap-2">
                          <span className="size-2 shrink-0 rounded-[2px]" style={{ background: RARITY_COLORS[row.rarity] }} />
                          {row.label}
                        </span>
                      </td>
                      <td className={cx(TD_CLASS, "tabular text-right text-[var(--d-muted)]")}>{formatCount(row.count)}</td>
                      <td className={cx(TD_CLASS, "tabular text-right font-semibold")}>{money(row.perDayUsd)}</td>
                      <td className={cx(TD_CLASS, "tabular text-right text-[var(--d-muted)]")}>{row.sharePct.toFixed(1)}%</td>
                      <td className={cx(TD_CLASS, "tabular text-right text-[var(--d-muted)]")}>{formatCount(row.purchaseCostAb)} AB</td>
                    </tr>
                  ))}
                  <tr>
                    <td className={cx(TD_CLASS, "font-semibold")}>Total</td>
                    <td className={cx(TD_CLASS, "tabular text-right font-semibold")}>{formatCount(derived.total)}</td>
                    <td className={cx(TD_CLASS, "tabular text-right font-semibold text-[var(--d-accent)]")}>{money(rarity.totalPerDayUsd)}</td>
                    <td className={cx(TD_CLASS, "tabular text-right text-[var(--d-muted)]")}>{rarity.totalPerDayUsd > 0 ? "100.0%" : "—"}</td>
                    <td className={cx(TD_CLASS, "tabular text-right text-[var(--d-muted)]")}>{formatCount(totalCostAb)} AB</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p className="mt-3 flex flex-wrap items-center gap-2 text-[10.5px] leading-snug text-[var(--d-subtle)]">
              <SourceTag source="calculated" />
              Base rate per parcel × {derived.boost}× boost × {1 + profile.passportBonusPct / 100} passport at {Math.round(derived.uptime)}% uptime. Purchase cost uses 100 AB per parcel, the same for
              every rarity. Select a column header to sort.
            </p>
          </Panel>
        </div>

        <div className="space-y-4">
          <Panel
            icon={TrendingUp}
            kicker="Projection"
            title="Rate projection"
            aside={
              <div className="flex items-center gap-1.5">
                <Segmented options={HORIZON_OPTIONS} value={horizon} onChange={setHorizon} label="Projection horizon" size="sm" />
                <SourceTag source="estimated" />
              </div>
            }
          >
            {hasHistory ? (
              <>
                <LineChart
                  points={projectionPoints}
                  height={170}
                  label={`Daily rate and ${horizonDays}-day projection`}
                  formatY={(v) => shortMoney(v)}
                  formatTip={(v) => `${money(v, 4)} per day`}
                  formatX={(v) => new Date(v).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                  forecastFrom={nowMs}
                  color="var(--d-gold)"
                  empty="Save two snapshots to project the rate."
                />
                <p className="tabular mt-2 text-[11.5px] leading-snug text-[var(--d-muted)]">
                  The dotted tail holds today&apos;s {money(perDay)} per day for {horizonDays} days: about {shortMoney(perDay * horizonDays)} if parcels, boost uptime and badges do not change.
                  That is {money(perDay * 30.4375)} a month.
                </p>
              </>
            ) : (
              <EmptyState title="Projection needs two snapshots">Save two snapshots to see your rate and a {horizonDays}-day projection.</EmptyState>
            )}
            <p className="mt-2 text-[10.5px] leading-snug text-[var(--d-subtle)]">Estimate only. It assumes no new parcels, no extra boost time and no passport tier change.</p>
          </Panel>

          <Panel icon={Clock3} kicker="Milestones" title="Time to rent targets" aside={<SourceTag source="estimated" />}>
            <ul className="divide-y divide-[var(--d-line)] overflow-hidden rounded-[8px] border border-[var(--d-line)] bg-[var(--d-raised)]">
              {upcomingTargets.length === 0 ? (
                <li className="px-3.5 py-4 text-center text-[11.5px] text-[var(--d-muted)]">
                  You hold more than {money(RENT_TARGETS[RENT_TARGETS.length - 1], 2)} rent. Set a bigger goal on the Goals page.
                </li>
              ) : (
                upcomingTargets.map((target) => <MilestoneRow key={target} target={target} balance={balance} perDay={perDay} now={now} />)
              )}
            </ul>
            <p className="tabular mt-2.5 text-[10.5px] leading-snug text-[var(--d-subtle)]">
              {perDay > 0
                ? `Based on ${money(perDay)} per day at the current saved portfolio. Balance now: ${money(balance, 2)}.`
                : "Add parcels to your portfolio to get a rent rate and an ETA."}
            </p>
          </Panel>
        </div>
      </div>

      <Panel icon={Calculator} kicker="What-if" title="Earnings calculator" aside={<Tag tone="muted">Not saved</Tag>}>
        <CalculatorBody profile={profile} />
      </Panel>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-1 text-[10.5px] text-[var(--d-subtle)]">
        <span className="inline-flex items-center gap-1.5">
          <SourceTag source="history" /> from saved snapshots
        </span>
        <span className="inline-flex items-center gap-1.5">
          <SourceTag source="calculated" /> from your saved numbers
        </span>
        <span className="inline-flex items-center gap-1.5">
          <SourceTag source="estimated" /> projection or what-if
        </span>
        <span className="inline-flex items-center gap-1.5">
          <History className="size-3" /> snapshot dates: {hasHistory ? `${dateTime(history[0].date)} – ${dateTime(history[history.length - 1].date)}` : "none yet"}
        </span>
      </div>
    </div>
  );
}
