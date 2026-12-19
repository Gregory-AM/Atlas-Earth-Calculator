/**
 * Insights page: the notification inbox built from the player's saved data, category preferences,
 * next milestones and a compact performance summary.
 */
import { AlertTriangle, Bell, BellOff, Check, CheckCheck, Sparkles, Target, TrendingDown, TrendingUp } from "lucide-react";
import { useMemo, useState } from "react";
import {
  INSIGHT_CATEGORIES,
  etaDate,
  formatDuration,
  type Insight,
  type InsightCategory,
  type Milestone,
} from "../../domain/analytics";
import { formatCount } from "../../utilities/money";
import {
  Bar,
  EmptyState,
  Metric,
  PageHeader,
  Panel,
  Segmented,
  Tag,
  Trend,
} from "./kit";
import type { PageProps } from "./props";
import { DataNote, GHOST_BUTTON, INPUT, SourceTag, cx, dateTime, money, shortDate } from "./ui";

/* ------------------------------------------------------------- tone styles */

const TONE_STYLE: Record<Insight["tone"], { icon: typeof Sparkles; iconClass: string; badge: string; tag: "accent" | "neutral" | "danger"; label: string }> = {
  positive: { icon: TrendingUp, iconClass: "text-[var(--d-accent)]", badge: "bg-[var(--d-accent-soft)]", tag: "accent", label: "Positive" },
  info: { icon: Sparkles, iconClass: "text-[var(--d-muted)]", badge: "bg-[var(--d-raised)]", tag: "neutral", label: "Info" },
  warning: { icon: AlertTriangle, iconClass: "text-[var(--d-danger)]", badge: "bg-[var(--d-danger-soft)]", tag: "danger", label: "Warning" },
};

const CATEGORY_LABEL: Record<InsightCategory, string> = Object.fromEntries(INSIGHT_CATEGORIES.map((c) => [c.id, c.label])) as Record<InsightCategory, string>;

type ReadFilter = "all" | "unread" | "read";

function formatMilestoneValue(unit: Milestone["unit"], value: number): string {
  return unit === "usd" ? money(value, value >= 100 ? 0 : 2) : formatCount(Math.round(value));
}

/* ------------------------------------------------------------- insight row */

function InsightRow({ insight, unread, onRead }: { insight: Insight; unread: boolean; onRead: () => void }) {
  const tone = TONE_STYLE[insight.tone];
  const Icon = tone.icon;
  return (
    <li className={cx("flex items-start justify-between gap-3 py-3", !unread && "opacity-65")}>
      <div className="flex min-w-0 items-start gap-2.5">
        <span className={cx("mt-px grid size-7 shrink-0 place-items-center rounded-[6px]", tone.badge)}>
          <Icon className={cx("size-3.5", tone.iconClass)} strokeWidth={1.9} />
        </span>
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] font-semibold leading-snug text-[var(--d-text)]">
            {insight.title}
            {unread ? <span className="inline-block size-1.5 shrink-0 rounded-full bg-[var(--d-accent)]" aria-label="Unread" /> : null}
            <Tag tone={tone.tag}>{tone.label}</Tag>
          </p>
          <p className="mt-1 text-[11.5px] leading-relaxed text-[var(--d-muted)]">{insight.detail}</p>
          <p className="mt-1.5 text-[10.5px] text-[var(--d-subtle)]">{CATEGORY_LABEL[insight.category]}</p>
        </div>
      </div>
      {unread ? (
        <button
          type="button"
          onClick={onRead}
          className="inline-flex h-7 shrink-0 items-center gap-1 rounded-[6px] border border-[var(--d-line)] px-2 text-[10.5px] font-medium text-[var(--d-muted)] transition-colors hover:bg-[var(--d-raised)] hover:text-[var(--d-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--d-accent)]/40"
          aria-label={`Mark “${insight.title}” as read`}
        >
          <Check className="size-3" /> Mark read
        </button>
      ) : (
        <span className="shrink-0 text-[10.5px] text-[var(--d-subtle)]">Read</span>
      )}
    </li>
  );
}

/* ------------------------------------------------------------- page */

export function InsightsPage(props: PageProps) {
  const { derived, prefs } = props;
  const [readFilter, setReadFilter] = useState<ReadFilter>("all");
  const [category, setCategory] = useState<"all" | InsightCategory>("all");

  const enabled = prefs.notifications;
  const allowed = derived.insights.filter((insight) => enabled[insight.category] !== false);
  const seen = new Set(prefs.seen);
  const unread = allowed.filter((insight) => !seen.has(insight.id));
  const read = allowed.filter((insight) => seen.has(insight.id));
  const disabledAll = INSIGHT_CATEGORIES.every((c) => enabled[c.id] === false);
  const disabledCount = INSIGHT_CATEGORIES.filter((c) => enabled[c.id] === false).length;
  const hiddenByPrefs = derived.insights.length - allowed.length;

  const categoriesPresent = useMemo(() => {
    const set = new Set<InsightCategory>();
    for (const insight of allowed) set.add(insight.category);
    return INSIGHT_CATEGORIES.filter((c) => set.has(c.id));
  }, [allowed]);

  const visible = useMemo(
    () =>
      allowed.filter((insight) => {
        if (category !== "all" && insight.category !== category) return false;
        if (readFilter === "unread" && seen.has(insight.id)) return false;
        if (readFilter === "read" && !seen.has(insight.id)) return false;
        return true;
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [allowed, category, readFilter, prefs.seen],
  );

  const { diff } = derived;

  return (
    <div className="space-y-4 sm:space-y-5">
      <PageHeader
        page="insights"
        actions={
          <>
            <SourceTag source="calculated" />
            {unread.length > 0 ? (
              <button type="button" onClick={() => props.markSeen(unread.map((i) => i.id))} className={GHOST_BUTTON}>
                <CheckCheck className="size-3.5" /> Mark all as read
              </button>
            ) : null}
          </>
        }
      />

      {/* Summary strip */}
      <section className="dl-panel grid grid-cols-2 gap-px overflow-hidden bg-[var(--d-line)] sm:grid-cols-4" aria-label="Insight summary">
        <div className="bg-[var(--d-panel)] p-4 sm:px-5">
          <Metric label="Unread" value={formatCount(unread.length)} tone={unread.length > 0 ? "accent" : "default"} sub="Insights that need attention" size="md" />
        </div>
        <div className="bg-[var(--d-panel)] p-4 sm:px-5">
          <Metric label="In inbox" value={formatCount(allowed.length)} sub={`${formatCount(read.length)} marked read`} size="md" />
        </div>
        <div className="bg-[var(--d-panel)] p-4 sm:px-5">
          <Metric label="Categories on" value={`${formatCount(INSIGHT_CATEGORIES.length - disabledCount)} / ${formatCount(INSIGHT_CATEGORIES.length)}`} sub="Saved in this browser" size="md" />
        </div>
        <div className="bg-[var(--d-panel)] p-4 sm:px-5">
          <Metric
            label="Hidden by prefs"
            value={formatCount(hiddenByPrefs)}
            tone={hiddenByPrefs > 0 ? "muted" : "default"}
            sub={diff ? `${formatCount(Math.round(diff.days))} days tracked` : "Needs two snapshots"}
            size="md"
          />
        </div>
      </section>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,360px)] xl:items-start">
        {/* Inbox */}
        <div className="min-w-0 space-y-4">
          <Panel
            icon={Bell}
            kicker="Inbox"
            title="Insights from your saved data"
            aside={unread.length > 0 ? <Tag tone="accent">{formatCount(unread.length)} unread</Tag> : <Tag tone="muted">All read</Tag>}
          >
            {disabledAll ? (
              <EmptyState icon={BellOff} title="All notification categories are off">
                Turn one on in Notification preferences to see insights again.
              </EmptyState>
            ) : allowed.length === 0 ? (
              <EmptyState
                icon={Sparkles}
                title="No insights right now"
              >
                Insights appear when there is something real to say: a trend in your rent rate, a boost tier change, a passport tier close by or a sync problem.
                {hiddenByPrefs > 0 ? ` ${formatCount(hiddenByPrefs)} ${hiddenByPrefs === 1 ? "insight is" : "insights are"} hidden by your preferences.` : ""}
              </EmptyState>
            ) : (
              <>
                <div className="flex flex-wrap items-end gap-2.5">
                  <Segmented
                    label="Filter by read state"
                    value={readFilter}
                    onChange={setReadFilter}
                    options={[
                      { value: "all", label: `All (${formatCount(allowed.length)})` },
                      { value: "unread", label: `Unread (${formatCount(unread.length)})` },
                      { value: "read", label: `Read (${formatCount(read.length)})` },
                    ]}
                    size="sm"
                  />
                  <label className="min-w-[170px] flex-1 sm:max-w-[240px]">
                    <span className="sr-only">Filter by category</span>
                    <select value={category} onChange={(e) => setCategory(e.target.value as "all" | InsightCategory)} className={cx(INPUT, "h-8 text-[11.5px]")}>
                      <option value="all">All categories</option>
                      {categoriesPresent.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <span className="ml-auto pb-1 text-[10.5px] text-[var(--d-subtle)]">{formatCount(visible.length)} shown</span>
                </div>

                {visible.length === 0 ? (
                  <div className="mt-3.5">
                    <EmptyState icon={BellOff} title={unread.length === 0 && readFilter === "unread" ? "You are all caught up" : "No insights match these filters"}>
                      {unread.length === 0 && readFilter === "unread"
                        ? "Nothing new needs your attention. Switch to All to read earlier insights."
                        : "Pick a different category, or switch the read filter to see more."}
                    </EmptyState>
                  </div>
                ) : (
                  <ul className="mt-2 divide-y divide-[var(--d-line)]">
                    {visible.map((insight) => {
                      const isRead = seen.has(insight.id);
                      return <InsightRow key={insight.id} insight={insight} unread={!isRead} onRead={() => props.markSeen([insight.id])} />;
                    })}
                  </ul>
                )}

                <div className="mt-3.5">
                  <DataNote>
                    Insights are worked out from the numbers you saved. They are not live game alerts. Atlas Earth does not provide a public API for this dashboard.
                  </DataNote>
                </div>
              </>
            )}
          </Panel>

          <Panel icon={Target} kicker="Milestones" title="Next milestones" aside={<SourceTag source="estimated" />}>
            {derived.milestones.length === 0 ? (
              <EmptyState icon={Target} title="No milestones left">
                You passed every milestone in the tracked ranges.
              </EmptyState>
            ) : (
              <ul className="divide-y divide-[var(--d-line)]">
                {derived.milestones.map((milestone) => {
                  const eta = etaDate(milestone.etaDays);
                  return (
                    <li key={milestone.id} className="py-3 first:pt-0 last:pb-0">
                      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                        <span className="text-[12.5px] font-medium text-[var(--d-text)]">{milestone.label}</span>
                        <span className="tabular text-[11.5px] text-[var(--d-muted)]">
                          <span className="font-semibold text-[var(--d-text)]">{formatMilestoneValue(milestone.unit, milestone.current)}</span>
                          <span className="text-[var(--d-subtle)]"> / {formatMilestoneValue(milestone.unit, milestone.target)}</span>
                        </span>
                      </div>
                      <Bar className="mt-2" value={milestone.pct} />
                      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 text-[10.5px]">
                        <span className="tabular text-[10.5px] text-[var(--d-subtle)]">{Math.round(milestone.pct * 100)}% there</span>
                        <span className="tabular text-[var(--d-muted)]">
                          {milestone.etaDays === null ? (
                            "No ETA yet"
                          ) : milestone.etaDays === 0 ? (
                            "Reached"
                          ) : (
                            <>
                              {formatDuration(milestone.etaDays)}
                              {eta ? <span className="text-[var(--d-subtle)]"> · {eta.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}</span> : null}
                            </>
                          )}
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
            <p className="mt-3 text-[10.5px] leading-snug text-[var(--d-subtle)]">
              ETAs use your recent growth rate from saved snapshots. They are estimates.
            </p>
          </Panel>
        </div>

        {/* Side column */}
        <div className="min-w-0 space-y-4 xl:sticky xl:top-[4.5rem]">
          <Panel
            icon={Sparkles}
            kicker="Performance check"
            title="Since your first snapshot"
            aside={diff ? <Tag tone="muted">{formatCount(Math.round(diff.days))} days</Tag> : <Tag tone="muted">Needs 2 snapshots</Tag>}
          >
            {diff ? (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-x-4 gap-y-4">
                  <Metric
                    label="Rent rate change"
                    value={
                      <span className={cx("inline-flex items-center gap-1", diff.rateChangePct >= 0 ? "text-[var(--d-accent)]" : "text-[var(--d-danger)]")}>
                        {diff.rateChangePct >= 0 ? <TrendingUp className="size-4" /> : <TrendingDown className="size-4" />}
                        {diff.rateChangePct > 0 ? "+" : ""}
                        {diff.rateChangePct.toFixed(1)}%
                      </span>
                    }
                    sub={`${money(diff.rateBefore * 86_400, 2)} → ${money(diff.rateAfter * 86_400, 2)} / day`}
                    size="sm"
                  />
                  <Metric
                    label="Parcels gained"
                    value={`${diff.parcelsGained > 0 ? "+" : ""}${formatCount(diff.parcelsGained)}`}
                    sub={`Since ${shortDate(diff.from)}`}
                    tone={diff.parcelsGained > 0 ? "accent" : "default"}
                    size="sm"
                  />
                  <Metric
                    label="Rent earned"
                    value={money(diff.rentEarnedUsd)}
                    sub={`${money(diff.rentEarnedUsd / Math.max(1, diff.days))}/day average`}
                    size="sm"
                  />
                  <Metric
                    label="Net ROI"
                    value={diff.netCashRoi === null ? "—" : `${(diff.netCashRoi * 100).toFixed(0)}%`}
                    sub={diff.netCashRoi === null ? "Add your spend in Settings" : `${money(diff.breakEvenUsdRemaining ?? 0)} left to break even`}
                    size="sm"
                  />
                </div>
                <div className="border-t border-[var(--d-line)] pt-2.5">
                  <div className="flex items-center justify-between gap-3 text-[11px] text-[var(--d-muted)]">
                    <span>Rate change</span>
                    <Trend value={diff.rateChangePct} />
                  </div>
                  <p className="tabular mt-1 text-[10.5px] text-[var(--d-subtle)]">
                    Snapshots {dateTime(diff.from)} → {dateTime(diff.to)}
                  </p>
                </div>
              </div>
            ) : (
              <EmptyState icon={Sparkles} title="Save two portfolio updates">
                Then you will see rate changes, parcels gained and rent earned between them here.
              </EmptyState>
            )}
          </Panel>

          <Panel
            icon={Bell}
            kicker="Preferences"
            title="Notification preferences"
            aside={<Tag tone="muted">{formatCount(INSIGHT_CATEGORIES.length - disabledCount)} on</Tag>}
          >
            <ul className="divide-y divide-[var(--d-line)]">
              {INSIGHT_CATEGORIES.map((item) => {
                const on = enabled[item.id] !== false;
                return (
                  <li key={item.id} className="flex items-center justify-between gap-3 py-2">
                    <span className="min-w-0">
                      <span className="block text-[12px] font-medium text-[var(--d-text)]">{item.label}</span>
                    </span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={on}
                      aria-label={`${item.label} insights`}
                      onClick={() => props.updatePrefs({ notifications: { ...prefs.notifications, [item.id]: !on } })}
                      className={cx(
                        "relative inline-flex h-[20px] w-[36px] shrink-0 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--d-accent)]/40",
                        on ? "bg-[var(--d-accent)]" : "border border-[var(--d-line-2)] bg-[var(--d-raised)]",
                      )}
                    >
                      <span className={cx("block size-[14px] rounded-full bg-white shadow transition-transform", on ? "translate-x-[19px]" : "translate-x-[3px]")} />
                    </button>
                  </li>
                );
              })}
            </ul>
            <p className="mt-3 text-[10.5px] leading-snug text-[var(--d-subtle)]">
              Only categories you turn on appear in your inbox. Preferences are saved in this browser.
            </p>
          </Panel>
        </div>
      </div>
    </div>
  );
}
