/**
 * Redesigned account overview.
 *
 * The workspace opens on one screen of decisions: estimated rent rate, account position, rent by
 * period, performance history with an interactive chart and range selector, composition, the four
 * progression tracks, insights, goals and recent activity. Each block links to its detail page.
 * Sections can be turned off in Settings.
 *
 * Rent figures are calculated from saved data with the game's published rates. They are estimates.
 */
import { Activity, Award, CalendarCheck, Coins, Gamepad2, Layers, LineChart as LineChartIcon, LoaderCircle, Plus, Sparkles, Target, TrendingUp, Zap } from "lucide-react";
import { useMemo, useState } from "react";
import { recordStreakCheckpoint } from "../../backend/repository";
import { formatCount } from "../../utilities/money";
import { formatDuration, goalMetricLabel, goalUnit, metricProgress } from "../../domain/analytics";
import { MINIGAME_LABELS } from "../../domain/tracker";
import { Donut, LineChart } from "./charts";
import {
  Bar,
  EmptyState,
  EventList,
  LABEL as LABEL_CLASS,
  LinkButton,
  Metric,
  PageHeader,
  Panel,
  Segmented,
  Tag,
  Trend,
} from "./kit";
import type { PageProps } from "./props";
import { DataNote, PRIMARY_BUTTON, RARITY_COLORS, SourceTag, money, shortDate, shortMoney, signedAb, cx } from "./ui";

type MetricKey = "rate" | "total" | "parcels";
type RangeKey = "30" | "90" | "365" | "all";

const DAY_MS = 86_400_000;
const RANGE_OPTIONS: { value: RangeKey; label: string; days: number | null }[] = [
  { value: "30", label: "30D", days: 30 },
  { value: "90", label: "90D", days: 90 },
  { value: "365", label: "1Y", days: 365 },
  { value: "all", label: "All", days: null },
];
const METRIC_OPTIONS: { value: MetricKey; label: string }[] = [
  { value: "rate", label: "Rent rate" },
  { value: "total", label: "Lifetime rent" },
  { value: "parcels", label: "Parcels" },
];
const AB_MILESTONES = [500, 1_000, 2_500, 5_000, 10_000, 25_000, 50_000, 100_000];

export function OverviewPage(props: PageProps) {
  const { uid, profile, events, snapshots, derived, pending, go, run, prefs, goals } = props;
  const [metric, setMetric] = useState<MetricKey>("rate");
  const [range, setRange] = useState<RangeKey>("90");
  const show = prefs.overview;
  const {
    total,
    latestSnapshot,
    uptime,
    boost,
    tierBoost,
    usingManualBoost,
    tier,
    nextTier,
    perDay,
    ratePerSec,
    projection,
    srb,
    distribution,
    passport,
    streak,
    minigames,
    diff,
    earnings,
    rarity,
    history,
    ledgerSummary,
    insights,
    progressCtx,
  } = derived;
  const totals = profile.totals;
  const now = new Date();
  const nowMs = now.getTime();

  /* Rent actually recorded between snapshots inside a window. Null when snapshots cannot show it. */
  const recordedSince = (sinceMs: number | null): { value: number; from: Date; to: Date } | null => {
    if (history.length < 2) return null;
    const inWindow = history.filter((point) => point.date.getTime() >= (sinceMs ?? -Infinity));
    if (inWindow.length < 2) return null;
    const first = inWindow[0];
    const last = inWindow[inWindow.length - 1];
    return { value: last.lifetimeRentUsd - first.lifetimeRentUsd, from: first.date, to: last.date };
  };
  const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const periods = [
    { key: "today", label: "Today", recorded: recordedSince(startOfDay), estimate: earnings.perDay },
    { key: "week", label: "Last 7 days", recorded: recordedSince(nowMs - 7 * DAY_MS), estimate: earnings.perWeek },
    { key: "month", label: "Last 30 days", recorded: recordedSince(nowMs - 30 * DAY_MS), estimate: earnings.perMonth },
    { key: "year", label: "Last 12 months", recorded: recordedSince(nowMs - 365 * DAY_MS), estimate: earnings.perYear },
  ];

  /* Performance chart */
  const rangeDays = RANGE_OPTIONS.find((option) => option.value === range)?.days ?? null;
  const cutoff = rangeDays === null ? -Infinity : nowMs - rangeDays * DAY_MS;
  const chartHistory = useMemo(() => history.filter((point) => point.date.getTime() >= cutoff), [history, cutoff]);
  const chartFirst = chartHistory[0];
  const chartLast = chartHistory[chartHistory.length - 1];
  const chartPoints = chartHistory.map((point) => ({
    x: point.date.getTime(),
    y: metric === "rate" ? point.dailyRateUsd : metric === "total" ? point.lifetimeRentUsd : point.parcels,
  }));
  const rateChange = chartHistory.length >= 2 && chartFirst.dailyRateUsd > 0 ? ((chartLast.dailyRateUsd - chartFirst.dailyRateUsd) / chartFirst.dailyRateUsd) * 100 : null;
  const parcelsGained = chartHistory.length >= 2 ? chartLast.parcels - chartFirst.parcels : null;
  const earnedInRange = chartHistory.length >= 2 ? chartLast.lifetimeRentUsd - chartFirst.lifetimeRentUsd : null;
  const chartColor = metric === "parcels" ? "var(--d-gold)" : "var(--d-accent)";
  const formatY = metric === "parcels" ? (v: number) => formatCount(Math.round(v)) : (v: number) => shortMoney(v);
  const formatTip = metric === "rate" ? (v: number) => `${money(v, 4)} per day` : metric === "total" ? (v: number) => money(v) : (v: number) => `${formatCount(Math.round(v))} parcels`;
  const formatX =
    range === "365" || range === "all"
      ? (v: number) => new Date(v).toLocaleDateString("en-US", { month: "short", year: "2-digit" })
      : (v: number) => new Date(v).toLocaleDateString("en-US", { month: "short", day: "numeric" });

  /* Progression */
  const tierProgress = nextTier ? (total - (tier?.minParcels ?? 1)) / Math.max(1, nextTier.atParcels - (tier?.minParcels ?? 1)) : 1;
  const passportProgress = passport ? profile.passportBadges / Math.max(1, passport.minBadges) : 1;
  const abMilestone = AB_MILESTONES.find((milestone) => milestone > profile.currentAbBalance) ?? null;
  const abProgress = abMilestone ? metricProgress("atlas_bucks", abMilestone, progressCtx) : null;

  /* Insights and goals */
  const unread = insights.filter((insight) => prefs.notifications[insight.category] && !prefs.seen.includes(insight.id));
  const activeGoals = goals
    .map((goal) => ({ goal, progress: metricProgress(goal.metric, goal.target, progressCtx) }))
    .filter((item) => !item.progress.achieved)
    .sort((a, b) => (a.progress.etaDays ?? Infinity) - (b.progress.etaDays ?? Infinity))
    .slice(0, 4);

  const heroCells = [
    {
      key: "parcels",
      label: "Parcels owned",
      value: formatCount(total),
      sub: nextTier ? `${formatCount(nextTier.parcelsToNext)} to ${nextTier.nextMultiplier}× boost` : "Top boost tier",
      tone: "default" as const,
      page: "portfolio" as const,
    },
    {
      key: "ab",
      label: "Atlas Bucks",
      value: formatCount(profile.currentAbBalance),
      sub: "Current balance · 100 AB per parcel",
      tone: "gold" as const,
      page: "bucks" as const,
    },
    {
      key: "lifetime",
      label: "Lifetime rent earned",
      value: money(totals.lifetimeRentUsd),
      sub: totals.withdrawnUsd > 0 ? `${money(totals.withdrawnUsd)} withdrawn` : "None withdrawn yet",
      tone: "accent" as const,
      page: "earnings" as const,
    },
    {
      key: "balance",
      label: "Rent balance now",
      value: money(totals.currentRentBalanceUsd),
      sub: totals.outOfPocketSpendUsd > 0 ? `${money(totals.outOfPocketSpendUsd)} out of pocket` : "Free to play so far",
      tone: "default" as const,
      page: "earnings" as const,
    },
  ];

  const tiersHidden = !show.tier && !show.streak && !show.bucks;

  return (
    <div className="space-y-4 sm:space-y-5">
      <PageHeader
        page="overview"
        actions={
          <button type="button" onClick={() => go("portfolio")} className={PRIMARY_BUTTON}>
            <Plus className="size-3.5" /> Update portfolio
          </button>
        }
      />

      {/* Account position */}
      <section className="dl-panel overflow-hidden" aria-label="Account position">
        <div className="grid lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
          <div className="border-b border-[var(--d-line)] p-5 sm:p-6 lg:border-b-0 lg:border-r">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-2">
                <span className={LABEL_CLASS}>Estimated rent rate</span>
                <SourceTag source="calculated" />
              </span>
              <span className="text-[10.5px] text-[var(--d-subtle)]">
                {latestSnapshot ? `Updated ${shortDate(latestSnapshot.recordedAt)}` : "New profile"}
              </span>
            </div>
            <p className="tabular mt-3 break-all text-[38px] font-semibold leading-[0.95] tracking-[-0.045em] text-[var(--d-text)] sm:text-[46px]">
              {money(perDay, 2)}
              <span className="ml-2 align-middle text-[13px] font-medium tracking-normal text-[var(--d-muted)]">per day</span>
            </p>
            <dl className="mt-5 grid grid-cols-2 gap-x-5 gap-y-3 sm:grid-cols-4">
              {[
                { label: "Per second", value: money(ratePerSec, 8) },
                { label: "Per hour", value: money(earnings.perHour, 6) },
                { label: "Per month", value: money(earnings.perMonth) },
                { label: "Year with SRB", value: shortMoney(projection.yearlyTotalUsd) },
              ].map((item) => (
                <div key={item.label} className="min-w-0">
                  <dt className="text-[10.5px] text-[var(--d-subtle)]">{item.label}</dt>
                  <dd className="tabular mt-1 truncate text-[12.5px] font-semibold text-[var(--d-text)]">{item.value}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-5 text-[11px] leading-relaxed text-[var(--d-muted)]">
              {boost}× ad boost{usingManualBoost ? ` (manual, tier ${tierBoost}×)` : ` at ${Math.round(uptime)}% uptime`} · passport +{profile.passportBonusPct}% · SRB 50×
              adds {money(srb.upliftUsd)} per event.
            </p>
            <div className="mt-4">
              <LinkButton label="Earnings breakdown" onClick={() => go("earnings")} />
            </div>
          </div>

          <div className="grid grid-cols-2">
            {heroCells.map((cell, index) => (
              <button
                key={cell.key}
                type="button"
                onClick={() => go(cell.page)}
                className={cx(
                  "group min-w-0 p-4 text-left transition-colors hover:bg-[var(--d-raised)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--d-accent)]/40 sm:p-5",
                  index % 2 === 0 && "border-r border-[var(--d-line)]",
                  index < 2 && "border-b border-[var(--d-line)]",
                )}
              >
                <Metric label={cell.label} value={cell.value} sub={cell.sub} tone={cell.tone} />
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Financial performance */}
      <Panel
        icon={Coins}
        kicker="Financial performance"
        title="Rent earned by period"
        aside={
          <div className="flex items-center gap-1.5">
            <SourceTag source="history" />
            <SourceTag source="estimated" />
          </div>
        }
        bodyClassName="p-0"
      >
        <div className="grid grid-cols-2 gap-px bg-[var(--d-line)] lg:grid-cols-4">
          {periods.map((period) => (
            <div key={period.key} className="min-w-0 bg-[var(--d-panel)] p-4 sm:px-5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11.5px] text-[var(--d-muted)]">{period.label}</p>
                {period.recorded ? <Tag tone="accent">Recorded</Tag> : <Tag tone="muted">Estimate</Tag>}
              </div>
              <p className="tabular mt-2 break-words text-[22px] font-semibold leading-none tracking-[-0.03em] text-[var(--d-text)]">
                {period.recorded ? money(period.recorded.value) : money(period.estimate)}
              </p>
              <p className="tabular mt-2 text-[10.5px] leading-snug text-[var(--d-subtle)]">
                {period.recorded ? `${shortDate(period.recorded.from)} – ${shortDate(period.recorded.to)}` : "If your rate stays the same"}
              </p>
            </div>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-x-6 gap-y-3 border-t border-[var(--d-line)] px-4 py-3.5 sm:px-5 lg:grid-cols-4">
          <Metric label="Estimated per hour" value={money(earnings.perHour, 6)} size="sm" sub="Ad boost and passport included" />
          <Metric label="Without ad boosts" value={money(derived.boostInfo.withoutBoostPerDay, 2)} size="sm" sub="Base rate + passport, no boost" />
          <Metric label="With ad boosts" value={money(derived.boostInfo.withBoostPerDay, 2)} size="sm" sub={`At ${boost}× and ${Math.round(uptime)}% uptime`} tone="accent" />
          <Metric label="Boost adds" value={`+${money(derived.boostInfo.boostUpliftPerDay, 2)}`} size="sm" tone="gold" sub={`${money(derived.boostInfo.missedPerDay, 2)} a day missed at full boost`} />
        </div>
      </Panel>

      {/* Performance chart + composition */}
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)] xl:items-start">
        {show.performance ? (
          <Panel
            icon={LineChartIcon}
            kicker="Performance"
            title="Account history"
            aside={
              <div className="flex flex-wrap items-center gap-1.5">
                <Segmented options={METRIC_OPTIONS} value={metric} onChange={setMetric} label="Chart metric" size="sm" />
                <Segmented options={RANGE_OPTIONS.map((o) => ({ value: o.value, label: o.label }))} value={range} onChange={setRange} label="Chart range" size="sm" />
              </div>
            }
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className={LABEL_CLASS}>
                {METRIC_OPTIONS.find((o) => o.value === metric)?.label} · {RANGE_OPTIONS.find((o) => o.value === range)?.label}
              </p>
              <SourceTag source="history" />
            </div>
            <div className="mt-2">
              <LineChart
                points={chartPoints}
                label={`${METRIC_OPTIONS.find((o) => o.value === metric)?.label} over time`}
                height={232}
                color={chartColor}
                formatY={formatY}
                formatX={formatX}
                formatTip={formatTip}
                empty="No snapshots in this range. Pick a wider range, or save a portfolio update to add a snapshot."
              />
            </div>
            <p className="mt-1.5 text-[10.5px] leading-snug text-[var(--d-subtle)]">Each point is a saved snapshot. Hover or tap to inspect. Lifetime rent is rent balance plus withdrawals.</p>
            <div className="mt-4 grid grid-cols-3 gap-x-5 border-t border-[var(--d-line)] pt-3.5">
              <div>
                <p className="text-[10.5px] text-[var(--d-subtle)]">Rate change</p>
                <p className="mt-1">
                  <Trend value={rateChange} />
                </p>
                <p className="tabular mt-1 text-[10.5px] text-[var(--d-subtle)]">
                  {chartHistory.length >= 2 ? `${money(chartFirst.dailyRateUsd, 2)} → ${money(chartLast.dailyRateUsd, 2)}/day` : "Needs two snapshots"}
                </p>
              </div>
              <div>
                <p className="text-[10.5px] text-[var(--d-subtle)]">Parcels added</p>
                <p className="tabular mt-1.5 text-[15px] font-semibold leading-tight text-[var(--d-text)]">
                  {parcelsGained === null ? "—" : `${parcelsGained > 0 ? "+" : ""}${formatCount(parcelsGained)}`}
                </p>
                <p className="tabular mt-1 text-[10.5px] text-[var(--d-subtle)]">
                  {chartHistory.length >= 2 ? `${formatCount(chartFirst.parcels)} → ${formatCount(chartLast.parcels)}` : "Needs two snapshots"}
                </p>
              </div>
              <div>
                <p className="text-[10.5px] text-[var(--d-subtle)]">Rent earned</p>
                <p className="tabular mt-1.5 text-[15px] font-semibold leading-tight text-[var(--d-accent)]">{earnedInRange === null ? "—" : money(earnedInRange)}</p>
                <p className="tabular mt-1 text-[10.5px] text-[var(--d-subtle)]">
                  {chartHistory.length >= 2 ? `${shortDate(chartFirst.date)} – ${shortDate(chartLast.date)}` : "Needs two snapshots"}
                </p>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
              <LinkButton label="Earnings and projections" onClick={() => go("earnings")} />
              <LinkButton label="History and exports" onClick={() => go("growth")} />
            </div>
          </Panel>
        ) : null}

        <Panel
          icon={Layers}
          kicker="Composition"
          title="Parcels and rarity"
          aside={<LinkButton label="Portfolio" onClick={() => go("portfolio")} />}
        >
          <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center">
            <DonutBlock total={total} rows={rarity.rows} />
          </div>
          <ul className="mt-4 space-y-2">
            {rarity.rows.map((row) => {
              const share = distribution.rows.find((item) => item.rarity === row.rarity);
              return (
                <li key={row.rarity} className="flex items-center justify-between gap-3 text-[12px]">
                  <span className="flex min-w-0 items-center gap-2 font-medium text-[var(--d-text)]">
                    <span className="size-2 shrink-0 rounded-[2px]" style={{ background: RARITY_COLORS[row.rarity] }} />
                    {row.label}
                  </span>
                  <span className="tabular flex shrink-0 items-center gap-3 text-[11.5px]">
                    <span className="w-12 text-right font-semibold text-[var(--d-text)]">{formatCount(row.count)}</span>
                    <span className="w-12 text-right text-[var(--d-muted)]">{share ? `${share.actualPct.toFixed(1)}%` : "—"}</span>
                    <span className="hidden w-20 text-right text-[var(--d-muted)] sm:inline">{money(row.perDayUsd)}/day</span>
                  </span>
                </li>
              );
            })}
          </ul>
          <div className="mt-3 flex items-center justify-between gap-3 border-t border-[var(--d-line)] pt-2.5 text-[11.5px]">
            <span className="text-[var(--d-muted)]">Rent by rarity at {boost}× boost</span>
            <span className="tabular font-semibold text-[var(--d-accent)]">{money(rarity.totalPerDayUsd)}/day</span>
          </div>
          <p className="mt-2 text-[10.5px] leading-snug text-[var(--d-subtle)]">Rent by rarity is an estimate at {boost}× boost.</p>
        </Panel>
      </div>

      {/* Progression tracks */}
      <Panel
        icon={Award}
        kicker="Progress"
        title="Account progression"

        bodyClassName="p-0 overflow-hidden"
        className="overflow-hidden"
      >
        <div className="grid gap-px bg-[var(--d-line)] sm:grid-cols-2 xl:grid-cols-4">
          {show.tier ? (
            <div className="flex min-w-0 flex-col gap-3 bg-[var(--d-panel)] p-4 sm:p-5">
              <div className="flex items-center justify-between gap-2">
                <span className={LABEL_CLASS}>Boost tier</span>
                <Tag tone="accent">
                  <Zap className="size-2.5" /> {boost}×
                </Tag>
              </div>
              <div>
                <p className="tabular text-[19px] font-semibold leading-none tracking-[-0.025em] text-[var(--d-text)]">
                  {nextTier ? `${nextTier.nextMultiplier}× next` : "Top tier"}
                </p>
                <Bar className="mt-2.5" value={tierProgress} />
                <p className="tabular mt-2 text-[11px] leading-snug text-[var(--d-muted)]">
                  {nextTier
                    ? `${formatCount(nextTier.parcelsToNext)} parcels to ${formatCount(nextTier.atParcels)} · ${formatCount(nextTier.abCostBase)} AB at 25 AB per parcel`
                    : `Highest ad boost for ${profile.countryCode}. Every parcel adds its base rate at ${boost}×.`}
                </p>
              </div>
              <div className="mt-auto flex items-center justify-between gap-2 pt-1">
                <span className="text-[10.5px] text-[var(--d-subtle)]">{tier ? `${formatCount(tier.minParcels)}+ parcel bracket` : "No bracket"}</span>
                <LinkButton label="Boost" onClick={() => go("boost")} />
              </div>
            </div>
          ) : null}

          <div className="flex min-w-0 flex-col gap-3 bg-[var(--d-panel)] p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <span className={LABEL_CLASS}>Passport</span>
              <Tag tone={profile.passportBonusPct > 0 ? "gold" : "neutral"}>
                <Award className="size-2.5" /> +{profile.passportBonusPct}%
              </Tag>
            </div>
            <div>
              <p className="tabular text-[19px] font-semibold leading-none tracking-[-0.025em] text-[var(--d-text)]">
                {formatCount(profile.passportBadges)} badges
              </p>
              <Bar className="mt-2.5" value={passportProgress} color="var(--d-gold)" />
              <p className="tabular mt-2 text-[11px] leading-snug text-[var(--d-muted)]">
                {passport
                  ? `${formatCount(passport.badgesNeeded)} more for +${passport.percent}% at ${formatCount(passport.minBadges)} badges. A badge costs 200 AB.`
                  : "Top passport tier reached: every badge adds the full +25% rent bonus."}
              </p>
            </div>
            <div className="mt-auto flex items-center justify-between gap-2 pt-1">
              <span className="text-[10.5px] text-[var(--d-subtle)]">Badge collection</span>
              <LinkButton label="Passport" onClick={() => go("passport")} />
            </div>
          </div>

          {show.streak ? (
            <div className="flex min-w-0 flex-col gap-3 bg-[var(--d-panel)] p-4 sm:p-5">
              <div className="flex items-center justify-between gap-2">
                <span className={LABEL_CLASS}>Login streak</span>
                <Tag tone={profile.explorerClub ? "gold" : "neutral"}>
                  <CalendarCheck className="size-2.5" /> Day {streak.day} of 90
                </Tag>
              </div>
              <div>
                <p className="tabular text-[19px] font-semibold leading-none tracking-[-0.025em] text-[var(--d-text)]">
                  {streak.nextMilestone ? `${formatCount(streak.nextMilestone.ab)} AB next` : "Cycle complete"}
                </p>
                <Bar className="mt-2.5" value={streak.day / 90} />
                <p className="tabular mt-2 text-[11px] leading-snug text-[var(--d-muted)]">
                  {streak.nextMilestone
                    ? `Day ${streak.nextMilestone.day} (${streak.nextMilestone.daysAway} ${streak.nextMilestone.daysAway === 1 ? "day" : "days"} away)${profile.explorerClub ? " · Explorer Club" : ""}.`
                    : "The next check-in starts day 1 of a new cycle."}
                </p>
              </div>
              <div className="mt-auto flex items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  disabled={pending === "streak"}
                  onClick={() => void run("streak", () => recordStreakCheckpoint(uid, {}), "Streak day logged")}
                  className="inline-flex h-7 items-center gap-1.5 rounded-[6px] border border-[var(--d-line)] px-2.5 text-[11.5px] font-medium text-[var(--d-text)] transition-colors hover:bg-[var(--d-raised)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--d-accent)]/40 disabled:opacity-50"
                >
                  {pending === "streak" ? <LoaderCircle className="size-3 animate-spin" /> : <CalendarCheck className="size-3" />}
                  Check in
                </button>
                <LinkButton label="Settings" onClick={() => go("settings")} />
              </div>
            </div>
          ) : null}

          {show.bucks ? (
            <div className="flex min-w-0 flex-col gap-3 bg-[var(--d-panel)] p-4 sm:p-5">
              <div className="flex items-center justify-between gap-2">
                <span className={LABEL_CLASS}>Atlas Bucks</span>
                <Tag tone="gold">
                  <Coins className="size-2.5" /> {formatCount(profile.currentAbBalance)} AB
                </Tag>
              </div>
              <div>
                <p className="tabular text-[19px] font-semibold leading-none tracking-[-0.025em] text-[var(--d-text)]">
                  {abMilestone ? `${formatCount(abMilestone)} AB milestone` : "All milestones passed"}
                </p>
                <Bar className="mt-2.5" value={abProgress ? abProgress.pct : 1} color="var(--d-gold)" />
                <p className="tabular mt-2 text-[11px] leading-snug text-[var(--d-muted)]">
                  {abMilestone && abProgress
                    ? `${formatCount(Math.max(0, abMilestone - profile.currentAbBalance))} to go · ${abProgress.etaDays === null ? "no ETA yet" : abProgress.etaDays === 0 ? "reached" : `about ${formatDuration(abProgress.etaDays)} at recent net flow`}.`
                    : "Keep saving for the next parcel or badge target."}
                </p>
              </div>
              <div className="mt-auto flex items-center justify-between gap-2 pt-1">
                <span className="tabular text-[10.5px] text-[var(--d-subtle)]">
                  {formatCount(Math.round(ledgerSummary.earned))} earned · {formatCount(Math.round(ledgerSummary.spent))} spent
                </span>
                <LinkButton label="Atlas Bucks" onClick={() => go("bucks")} />
              </div>
            </div>
          ) : null}

          {tiersHidden ? (
            <div className="flex min-w-0 flex-col justify-center gap-2 bg-[var(--d-panel)] p-4 sm:p-5">
              <p className="text-[11.5px] leading-snug text-[var(--d-muted)]">Boost tier, streak and Atlas Bucks blocks are hidden in Settings. Turn them back on to see them here.</p>
              <LinkButton label="Overview settings" onClick={() => go("settings")} />
            </div>
          ) : null}
        </div>
      </Panel>

      {/* Insights + goals */}
      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <Panel
          icon={Sparkles}
          kicker="Insights"
          title="What changed and what to watch"
          aside={
            <>
              {unread.length > 0 ? <Tag tone="accent">{unread.length} new</Tag> : <Tag tone="muted">All read</Tag>}
              <LinkButton label="All insights" onClick={() => go("insights")} />
            </>
          }
        >
          {unread.length > 0 ? (
            <ul className="-my-1 divide-y divide-[var(--d-line)]">
              {unread.slice(0, 4).map((insight) => (
                <li key={insight.id} className="flex items-start gap-2.5 py-2.5">
                  <span
                    className={cx(
                      "mt-1.5 size-1.5 shrink-0 rounded-full",
                      insight.tone === "warning" ? "bg-[var(--d-danger)]" : insight.tone === "positive" ? "bg-[var(--d-accent)]" : "bg-[var(--d-subtle)]",
                    )}
                  />
                  <div className="min-w-0">
                    <p className="text-[12px] font-medium leading-snug text-[var(--d-text)]">{insight.title}</p>
                    <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-[var(--d-muted)]">{insight.detail}</p>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[11.5px] leading-snug text-[var(--d-muted)]">
              No new insights. Save updates and log history to get trends, milestone alerts and boost tips.{" "}
              <button type="button" onClick={() => go("insights")} className="font-medium text-[var(--d-accent)] hover:underline">
                Open insights
              </button>
            </p>
          )}
        </Panel>

        <Panel
          icon={Target}
          kicker="Goals"
          title="Targets and ETAs"
          aside={
            <>
              <Tag tone="muted">{goals.length} set</Tag>
              <LinkButton label="Manage goals" onClick={() => go("goals")} />
            </>
          }
        >
          {activeGoals.length > 0 ? (
            <ul className="-my-1 divide-y divide-[var(--d-line)]">
              {activeGoals.map(({ goal, progress }) => (
                <li key={goal.id} className="py-2.5">
                  <div className="flex items-baseline justify-between gap-3 text-[12px]">
                    <span className="truncate font-medium text-[var(--d-text)]">{goal.label}</span>
                    <span className="tabular shrink-0 text-[11.5px] text-[var(--d-subtle)]">
                      {goalUnit(goal.metric) === "usd" ? money(progress.current) : formatCount(Math.round(progress.current))} /{" "}
                      {goalUnit(goal.metric) === "usd" ? money(progress.target) : formatCount(Math.round(progress.target))}
                    </span>
                  </div>
                  <Bar className="mt-1.5" value={progress.pct} />
                  <p className="tabular mt-1.5 text-[10.5px] text-[var(--d-subtle)]">
                    {goalMetricLabel(goal.metric)} ·{" "}
                    {progress.etaDate ? `on track for ${progress.etaDate.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}` : "no ETA yet (needs a growth rate)"}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState icon={Target} title={goals.length === 0 ? "No goals yet" : "All goals reached"}>
              {goals.length === 0 ? "Set a parcel, rent, badge or Atlas Bucks target and track your progress." : "Set a new target to keep going."}{" "}
              <button type="button" onClick={() => go("goals")} className="font-medium text-[var(--d-accent)] hover:underline">
                Open goals
              </button>
            </EmptyState>
          )}
        </Panel>
      </div>

      {/* Activity, minigames, growth */}
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] xl:items-start">
        {show.activity ? (
          <Panel
            icon={Activity}
            kicker="Activity"
            title="Recent account changes"
            aside={
              <>
                <Tag tone="muted">{formatCount(events.length)} events</Tag>
                <LinkButton label="Full ledger" onClick={() => go("growth")} />
              </>
            }
          >
            <EventList events={events} limit={7} />
          </Panel>
        ) : null}

        <div className="space-y-4">
          {show.minigames ? (
            <Panel icon={Gamepad2} kicker="Minigames" title="Net Atlas Bucks from games" aside={<LinkButton label="Details" onClick={() => go("minigames")} />}>
              {minigames.sessions > 0 ? (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-end justify-between gap-3">
                    <div>
                      <p className={cx("tabular text-[22px] font-semibold leading-none tracking-[-0.03em]", minigames.netAb >= 0 ? "text-[var(--d-accent)]" : "text-[var(--d-danger)]")}>{signedAb(minigames.netAb)}</p>
                      <p className="tabular mt-1.5 text-[11px] text-[var(--d-muted)]">
                        {formatCount(minigames.sessions)} sessions · ROI {minigames.roiPct === null ? "—" : `${minigames.roiPct.toFixed(1)}%`} · avg {signedAb(minigames.avgProfitPerEvent)}
                      </p>
                    </div>
                    {minigames.mostProfitable ? <Tag tone="accent">Best: {MINIGAME_LABELS[minigames.mostProfitable]}</Tag> : <Tag tone="danger">No game is net positive yet</Tag>}
                  </div>
                </div>
              ) : (
                <p className="text-[11.5px] leading-snug text-[var(--d-muted)]">
                  No minigame sessions yet.{" "}
                  <button type="button" onClick={() => go("minigames")} className="font-medium text-[var(--d-accent)] hover:underline">
                    Log a session
                  </button>{" "}
                  to see which games earn Atlas Bucks.
                </p>
              )}
            </Panel>
          ) : null}

          {show.growth ? (
            <Panel icon={TrendingUp} kicker="Growth" title="Since your first snapshot" aside={<LinkButton label="History" onClick={() => go("growth")} />}>
              {diff ? (
                <div className="grid grid-cols-3 gap-3">
                  <Metric label="Parcels" value={`${diff.parcelsGained > 0 ? "+" : ""}${formatCount(diff.parcelsGained)}`} size="sm" tone={diff.parcelsGained > 0 ? "accent" : "default"} sub={`over ${formatCount(Math.round(diff.days))} days`} />
                  <Metric label="Rent earned" value={money(diff.rentEarnedUsd)} size="sm" sub={`${money(diff.rentEarnedUsd / Math.max(1, diff.days))}/day average`} />
                  <Metric label="Net ROI" value={diff.netCashRoi === null ? "—" : `${(diff.netCashRoi * 100).toFixed(0)}%`} size="sm" sub={diff.netCashRoi === null ? "Add your spend in Settings" : "Cash returned vs spend"} />
                </div>
              ) : (
                <p className="text-[11.5px] leading-snug text-[var(--d-muted)]">
                  {snapshots.length === 0 ? "No snapshots yet. Update your portfolio to save the first one." : "One snapshot saved. Save one more to compare growth."}{" "}
                  <button type="button" onClick={() => go("portfolio")} className="font-medium text-[var(--d-accent)] hover:underline">
                    Update portfolio
                  </button>
                </p>
              )}
            </Panel>
          ) : null}

          {!show.activity && !show.minigames && !show.growth ? (
            <Panel title="Overview sections are hidden">
              <p className="text-[11.5px] leading-snug text-[var(--d-muted)]">Turn activity, minigames or growth back on in Settings to see them here.</p>
              <div className="mt-2">
                <LinkButton label="Open settings" onClick={() => go("settings")} />
              </div>
            </Panel>
          ) : null}
        </div>
      </div>

      <DataNote>
        Rent figures are estimates from your saved parcel counts, boosts and badges, using the game&apos;s published rates. Counts, balances and events are entered by you. Atlas Earth has no
        public API, so no live game data is used. Tags show the source of each figure.
      </DataNote>
    </div>
  );
}

/** Compact composition donut used on the overview. */
function DonutBlock({ total, rows }: { total: number; rows: { rarity: string; label: string; count: number }[] }) {
  const slices = rows.map((row) => ({ label: row.label, value: row.count, color: RARITY_COLORS[row.rarity as keyof typeof RARITY_COLORS] }));
  return (
    <div className="shrink-0">
      <Donut slices={slices} center={formatCount(total)} centerSub="parcels" label="Parcel rarity distribution" legend={false} size={148} />
    </div>
  );
}
