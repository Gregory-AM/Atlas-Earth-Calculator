/**
 * Goals & milestones page: personal targets saved to the player's account, with progress bars
 * and estimated completion dates worked out from the player's own history.
 */
import { CalendarClock, Check, LoaderCircle, Pencil, Plus, Target, Trash2, X } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { createGoal, deleteGoal, updateGoal } from "../../backend/repository";
import type { Goal } from "../../backend/types";
import {
  GOAL_METRICS,
  etaDate,
  formatDuration,
  goalUnit,
  metricProgress,
  type GoalMetric,
  type GoalProgress,
  type ProgressContext,
} from "../../domain/analytics";
import { formatCount } from "../../utilities/money";
import {
  Bar,
  EmptyState,
  LinkButton,
  Metric,
  PageHeader,
  Panel,
  Segmented,
  Tag,
} from "./kit";
import type { PageProps } from "./props";
import {
  DataNote,
  FormField,
  GHOST_BUTTON,
  INPUT,
  PRIMARY_BUTTON,
  SourceTag,
  cx,
  money,
} from "./ui";

/* ------------------------------------------------------------- helpers */

const isUsd = (metric: GoalMetric): boolean => goalUnit(metric) === "usd";

/** Current and target values in the metric's own unit. USD uses the display currency. */
function displayValue(metric: GoalMetric, value: number): string {
  if (isUsd(metric)) return money(value, Math.abs(value) >= 100 ? 0 : 2);
  return formatCount(Math.round(value));
}

function formatEtaDate(date: Date | null): string {
  if (!date) return "—";
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function rateLabel(metric: GoalMetric, perDay: number | null): string | null {
  if (perDay === null || !Number.isFinite(perDay)) return null;
  const unit = isUsd(metric) ? "" : metric === "atlas_bucks" ? " AB" : metric === "legendary" ? " Legendary" : metric === "badges" ? " badges" : " parcels";
  if (isUsd(metric)) return `+${money(perDay, Math.abs(perDay) < 1 ? 4 : 2)}/day`;
  return `+${formatCount(Math.round(perDay * 100) / 100)}${unit}/day`;
}

function noEtaReason(metric: GoalMetric, ctx: ProgressContext): string {
  switch (metric) {
    case "parcels":
    case "legendary":
      return "Save two portfolio updates with more parcels, or log parcel additions, to get a growth rate.";
    case "rent_balance":
    case "lifetime_rent":
      return "Add your parcels and boost uptime so a rent rate can be calculated.";
    case "badges":
      return "Log at least two badges in Passport to get a badge collection rate.";
    case "atlas_bucks":
      return ctx.abPerDay === null ? "Log Atlas Bucks rollups or transactions to get a net flow rate." : "Your logged Atlas Bucks flow is not positive yet.";
  }
}

/* ------------------------------------------------------------- presets */

const PRESETS: { label: string; metric: GoalMetric; target: number }[] = [
  { label: "150 parcels", metric: "parcels", target: 150 },
  { label: "500 parcels", metric: "parcels", target: 500 },
  { label: "10 Legendary parcels", metric: "legendary", target: 10 },
  { label: "$10 rent balance", metric: "rent_balance", target: 10 },
  { label: "$100 lifetime rent", metric: "lifetime_rent", target: 100 },
  { label: "31 badges", metric: "badges", target: 31 },
  { label: "5,000 AB", metric: "atlas_bucks", target: 5000 },
];

const parseTarget = (text: string): number => {
  const cleaned = text.replace(/[,$\s]/g, "");
  if (cleaned === "") return Number.NaN;
  const n = Number(cleaned);
  return Number.isFinite(n) && n > 0 ? n : Number.NaN;
};

/* ------------------------------------------------------------- create form */

function CreateGoalForm({ props, onCreated }: { props: PageProps; onCreated: () => void }) {
  const [metric, setMetric] = useState<GoalMetric>("parcels");
  const [target, setTarget] = useState("");
  const [label, setLabel] = useState("");
  const [error, setError] = useState<string | null>(null);
  const busy = props.pending === "goal-create";
  const meta = GOAL_METRICS.find((m) => m.id === metric) ?? GOAL_METRICS[0];
  const usd = isUsd(metric);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    const value = parseTarget(target);
    if (Number.isNaN(value)) {
      setError(usd ? "Enter a target amount in dollars, greater than zero." : "Enter a target greater than zero.");
      return;
    }
    const ok = await props.run("goal-create", () => createGoal(props.uid, { metric, target: usd ? Math.round(value * 100) / 100 : Math.round(value), label: label.trim() || undefined }), "Goal saved");
    if (ok) {
      setTarget("");
      setLabel("");
      onCreated();
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <div className="flex flex-wrap gap-1.5" aria-label="Goal presets">
        {PRESETS.map((preset) => (
          <button
            key={preset.label}
            type="button"
            onClick={() => {
              setMetric(preset.metric);
              setTarget(String(preset.target));
              setLabel("");
              setError(null);
            }}
            className="h-7 rounded-[6px] border border-[var(--d-line)] bg-[var(--d-raised)] px-2.5 text-[11px] font-medium text-[var(--d-muted)] transition-colors hover:border-[var(--d-line-2)] hover:text-[var(--d-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--d-accent)]/40"
          >
            {preset.label}
          </button>
        ))}
      </div>

      <FormField label="Goal type" hint={meta.hint}>
        <select value={metric} onChange={(e) => setMetric(e.target.value as GoalMetric)} className={INPUT}>
          {GOAL_METRICS.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label}
            </option>
          ))}
        </select>
      </FormField>

      <div className="grid grid-cols-2 gap-3">
        <FormField label={usd ? "Target (USD)" : "Target"} hint={usd ? "Stored in US dollars; shown in your display currency." : "A whole number above zero."}>
          <input
            type="text"
            inputMode={usd ? "decimal" : "numeric"}
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            placeholder={usd ? "10.00" : String(meta.step * 10)}
            className={INPUT}
            aria-label="Goal target"
          />
        </FormField>
        <FormField label="Label (optional)" hint="Leave empty to name it for you.">
          <input type="text" value={label} maxLength={40} onChange={(e) => setLabel(e.target.value)} placeholder="e.g. Tier jump fund" className={INPUT} aria-label="Goal label" />
        </FormField>
      </div>

      {error ? (
        <p role="alert" className="rounded-[8px] border border-[var(--d-line-2)] bg-[var(--d-danger-soft)] px-3 py-2 text-[11.5px] leading-snug text-[var(--d-danger)]">
          {error}
        </p>
      ) : null}

      <button type="submit" disabled={busy} className={cx(PRIMARY_BUTTON, "w-full")}>
        {busy ? <LoaderCircle className="size-3.5 animate-spin" /> : <Plus className="size-3.5" />}
        Add goal
      </button>
    </form>
  );
}

/* ------------------------------------------------------------- goal row */

function GoalRow({ props, goal, index }: { props: PageProps; goal: Goal; index: number }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(String(goal.target));
  const [editError, setEditError] = useState<string | null>(null);
  const usd = isUsd(goal.metric);
  const progress: GoalProgress = metricProgress(goal.metric, goal.target, props.derived.progressCtx);
  const editKey = `goal-${goal.id}-edit`;
  const deleteKey = `goal-${goal.id}-del`;
  const editingBusy = props.pending === editKey;
  const deletingBusy = props.pending === deleteKey;
  const rate = rateLabel(goal.metric, progress.perDay);
  const eta = etaDate(progress.etaDays);

  const saveEdit = async (event: FormEvent) => {
    event.preventDefault();
    setEditError(null);
    const value = parseTarget(draft);
    if (Number.isNaN(value)) {
      setEditError(usd ? "Enter an amount greater than zero." : "Enter a whole number greater than zero.");
      return;
    }
    const ok = await props.run(editKey, () => updateGoal(props.uid, goal.id, { target: usd ? Math.round(value * 100) / 100 : Math.round(value) }), "Goal updated");
    if (ok) setEditing(false);
  };

  const remove = async () => {
    if (typeof window !== "undefined" && !window.confirm(`Delete the goal “${goal.label}”? Your history is not changed.`)) return;
    await props.run(deleteKey, () => deleteGoal(props.uid, goal.id), "Goal deleted");
  };

  return (
    <article className="rounded-[8px] border border-[var(--d-line)] bg-[var(--d-raised)] p-4" aria-label={`Goal ${index + 1}: ${goal.label}`}>
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="truncate text-[13px] font-semibold tracking-[-0.01em] text-[var(--d-text)]">{goal.label}</h3>
            {progress.achieved ? (
              <Tag tone="accent">
                <Check className="size-2.5" /> Achieved
              </Tag>
            ) : null}
          </div>
          <p className="mt-0.5 text-[11px] text-[var(--d-subtle)]">
            {GOAL_METRICS.find((m) => m.id === goal.metric)?.label ?? goal.metric}
            {goal.metric === "legendary" && !progress.achieved ? " · growth assumes a 5% Legendary drop rate" : ""}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {!editing ? (
            <button
              type="button"
              onClick={() => {
                setDraft(String(goal.target));
                setEditError(null);
                setEditing(true);
              }}
              className="grid size-7 place-items-center rounded-[6px] text-[var(--d-subtle)] transition-colors hover:bg-[var(--d-hover)] hover:text-[var(--d-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--d-accent)]/40"
              aria-label={`Edit target for ${goal.label}`}
              title="Edit target"
            >
              <Pencil className="size-3.5" />
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => void remove()}
            disabled={deletingBusy}
            className="grid size-7 place-items-center rounded-[6px] text-[var(--d-subtle)] transition-colors hover:bg-[var(--d-hover)] hover:text-[var(--d-danger)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--d-accent)]/40 disabled:opacity-50"
            aria-label={`Delete goal ${goal.label}`}
            title="Delete goal"
          >
            {deletingBusy ? <LoaderCircle className="size-3.5 animate-spin" /> : <Trash2 className="size-3.5" />}
          </button>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-end justify-between gap-x-3 gap-y-1">
        <p className="tabular text-[21px] font-semibold leading-none tracking-[-0.035em] text-[var(--d-text)]">
          {displayValue(goal.metric, progress.current)}
          <span className="ml-1.5 text-[12px] font-medium tracking-normal text-[var(--d-subtle)]">of {displayValue(goal.metric, progress.target)}</span>
        </p>
        <span className={cx("tabular text-[10.5px] font-medium", progress.achieved ? "text-[var(--d-accent)]" : "text-[var(--d-muted)]")}>
          {Math.round(progress.pct * 100)}%
        </span>
      </div>
      <Bar className="mt-2.5" value={progress.pct} color={progress.achieved ? "var(--d-accent)" : "var(--d-gold)"} />

      <dl className="mt-3.5 grid grid-cols-2 gap-x-4 gap-y-2.5 text-[11.5px] sm:grid-cols-3">
        <div className="min-w-0">
          <dt className="text-[10.5px] text-[var(--d-subtle)]">Remaining</dt>
          <dd className="tabular mt-1 truncate font-medium text-[var(--d-text)]">{progress.achieved ? "Nothing left" : displayValue(goal.metric, progress.remaining)}</dd>
        </div>
        <div className="min-w-0">
          <dt className="text-[10.5px] text-[var(--d-subtle)]">Growth rate</dt>
          <dd className="tabular mt-1 truncate font-medium text-[var(--d-text)]">{rate ?? "No rate yet"}</dd>
        </div>
        <div className="col-span-2 min-w-0 sm:col-span-1">
          <dt className="text-[10.5px] text-[var(--d-subtle)]">Estimated date</dt>
          <dd className="mt-1 flex min-w-0 flex-wrap items-center gap-x-1.5 text-[var(--d-text)]">
            {progress.achieved ? (
              <span className="inline-flex items-center gap-1 font-medium text-[var(--d-accent)]">
                <Check className="size-3.5" /> Reached
              </span>
            ) : progress.etaDays !== null && eta ? (
              <>
                <CalendarClock className="size-3.5 shrink-0 text-[var(--d-subtle)]" />
                <span className="tabular font-medium">{formatEtaDate(eta)}</span>
                <span className="tabular text-[var(--d-subtle)]">({formatDuration(progress.etaDays)})</span>
              </>
            ) : (
              <span className="text-[var(--d-subtle)]">Not enough history for an ETA</span>
            )}
          </dd>
        </div>
      </dl>

      {!progress.achieved && progress.etaDays === null ? (
        <p className="mt-2.5 border-t border-[var(--d-line)] pt-2.5 text-[11px] leading-snug text-[var(--d-subtle)]">{noEtaReason(goal.metric, props.derived.progressCtx)}</p>
      ) : null}

      {editing ? (
        <form onSubmit={saveEdit} className="mt-3.5 border-t border-[var(--d-line)] pt-3.5" noValidate>
          <div className="flex flex-wrap items-end gap-2">
            <FormField label={usd ? "New target (USD)" : "New target"} className="min-w-[140px] flex-1">
              <input
                type="text"
                inputMode={usd ? "decimal" : "numeric"}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                className={INPUT}
                aria-label={`New target for ${goal.label}`}
                autoFocus
              />
            </FormField>
            <button type="submit" disabled={editingBusy} className={PRIMARY_BUTTON}>
              {editingBusy ? <LoaderCircle className="size-3.5 animate-spin" /> : <Check className="size-3.5" />}
              Save
            </button>
            <button
              type="button"
              className={GHOST_BUTTON}
              onClick={() => {
                setEditing(false);
                setEditError(null);
              }}
            >
              <X className="size-3.5" /> Cancel
            </button>
          </div>
          {editError ? (
            <p role="alert" className="mt-2 rounded-[8px] border border-[var(--d-line-2)] bg-[var(--d-danger-soft)] px-3 py-2 text-[11.5px] text-[var(--d-danger)]">
              {editError}
            </p>
          ) : null}
        </form>
      ) : null}
    </article>
  );
}

/* ------------------------------------------------------------- page */

type GoalFilter = "all" | "active" | "achieved";
type GoalSort = "eta" | "progress" | "name";

const FILTER_OPTIONS: { value: GoalFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "active", label: "Active" },
  { value: "achieved", label: "Achieved" },
];

const SORT_OPTIONS: { value: GoalSort; label: string }[] = [
  { value: "eta", label: "Soonest ETA" },
  { value: "progress", label: "Progress" },
  { value: "name", label: "Name" },
];

export function GoalsPage(props: PageProps) {
  const { goals, derived, go } = props;
  const [filter, setFilter] = useState<GoalFilter>("all");
  const [sort, setSort] = useState<GoalSort>("eta");
  const rows = useMemo(() => goals.map((goal) => ({ goal, progress: metricProgress(goal.metric, goal.target, derived.progressCtx) })), [goals, derived.progressCtx]);
  const achieved = rows.filter((r) => r.progress.achieved).length;
  const active = rows.length - achieved;
  const upcoming = rows
    .filter((r) => !r.progress.achieved && r.progress.etaDays !== null)
    .sort((a, b) => (a.progress.etaDays ?? Infinity) - (b.progress.etaDays ?? Infinity))[0];

  const visible = useMemo(() => {
    const filtered = rows.filter((r) => (filter === "all" ? true : filter === "active" ? !r.progress.achieved : r.progress.achieved));
    return [...filtered].sort((a, b) => {
      if (sort === "progress") return b.progress.pct - a.progress.pct;
      if (sort === "name") return a.goal.label.localeCompare(b.goal.label);
      return (a.progress.etaDays ?? Infinity) - (b.progress.etaDays ?? Infinity) || b.progress.pct - a.progress.pct;
    });
  }, [rows, filter, sort]);

  return (
    <div className="space-y-4 sm:space-y-5">
      <PageHeader page="goals" actions={<SourceTag source="estimated" />} />

      {/* Summary band */}
      <section className="dl-panel grid grid-cols-2 gap-px overflow-hidden bg-[var(--d-line)] lg:grid-cols-4" aria-label="Goal summary">
        <div className="min-w-0 bg-[var(--d-panel)] p-4 sm:p-5">
          <Metric label="Goals" value={formatCount(goals.length)} source="account" sub={goals.length === 0 ? "No goals yet" : "Saved to your account"} />
        </div>
        <div className="min-w-0 bg-[var(--d-panel)] p-4 sm:p-5">
          <Metric label="Active" value={formatCount(active)} sub="Not reached yet" />
        </div>
        <div className="min-w-0 bg-[var(--d-panel)] p-4 sm:p-5">
          <Metric label="Achieved" value={formatCount(achieved)} tone={achieved > 0 ? "accent" : "default"} sub={achieved > 0 ? "Reached or passed" : "None reached yet"} />
        </div>
        <div className="min-w-0 bg-[var(--d-panel)] p-4 sm:p-5">
          <Metric
            label="Next ETA"
            value={upcoming && upcoming.progress.etaDays !== null ? formatDuration(upcoming.progress.etaDays) : "—"}
            tone="gold"
            source="estimated"
            sub={upcoming ? upcoming.goal.label : "Set a goal with a growth rate"}
          />
        </div>
      </section>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,400px)] xl:items-start">
        <Panel
          icon={Target}
          kicker="Targets"
          title="Your goals"
          aside={goals.length > 0 ? <Tag tone="accent">{formatCount(active)} active</Tag> : <Tag tone="muted">None yet</Tag>}
        >
          {goals.length === 0 ? (
            <EmptyState icon={Target} title="No goals yet">
              Goal example: reach 150 parcels, collect 31 badges or save 5,000 Atlas Bucks. Progress and estimated dates come from your saved history. Pick a preset on the right to add your first goal.
            </EmptyState>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Segmented options={FILTER_OPTIONS} value={filter} onChange={setFilter} label="Filter goals" size="sm" />
                <div className="flex items-center gap-2">
                  <span className="text-[10.5px] text-[var(--d-subtle)]">Sort</span>
                  <Segmented options={SORT_OPTIONS} value={sort} onChange={setSort} label="Sort goals" size="sm" />
                </div>
              </div>
              {visible.length === 0 ? (
                <div className="mt-4">
                  <EmptyState icon={Target} title={filter === "achieved" ? "No achieved goals yet" : "No active goals"}>
                    {filter === "achieved" ? "Reach a goal and it moves here." : "All your goals are reached. Add a new target to keep going."}{" "}
                    <button type="button" onClick={() => setFilter("all")} className="font-medium text-[var(--d-accent)] hover:underline">
                      Show all goals
                    </button>
                  </EmptyState>
                </div>
              ) : (
                <div className="mt-3.5 space-y-3">
                  {visible.map(({ goal }, index) => (
                    <GoalRow key={goal.id} props={props} goal={goal} index={index} />
                  ))}
                </div>
              )}
            </>
          )}
        </Panel>

        <div className="min-w-0 space-y-4 xl:sticky xl:top-[72px]">
          <Panel icon={Plus} kicker="New target" title="Add a goal" aside={<Tag tone="muted">Saved to account</Tag>}>
            <CreateGoalForm props={props} onCreated={() => undefined} />
            <p className="mt-3 text-[10.5px] leading-snug text-[var(--d-subtle)]">
              Goals are private to your account and sync with Firestore. Active goals also appear on the Overview.{" "}
              <button type="button" onClick={() => go("overview")} className="font-medium text-[var(--d-accent)] hover:underline">
                Open overview
              </button>{" "}
              ·{" "}
              <LinkButton label="Insights" onClick={() => go("insights")} className="inline-flex align-baseline text-[10.5px]" />
            </p>
          </Panel>

          <Panel kicker="Method" title="How the dates are estimated">
            <ul className="space-y-2.5 text-[11.5px] leading-snug text-[var(--d-muted)]">
              <li className="flex gap-2">
                <span className="mt-1.5 size-1 shrink-0 rounded-full bg-[var(--d-accent)]" />
                <span>Parcels and Legendary parcels use your parcel growth between saved snapshots. Legendary growth uses the 5% drop rate.</span>
              </li>
              <li className="flex gap-2">
                <span className="mt-1.5 size-1 shrink-0 rounded-full bg-[var(--d-accent)]" />
                <span>Rent balance and lifetime rent grow by your current estimated rent per day.</span>
              </li>
              <li className="flex gap-2">
                <span className="mt-1.5 size-1 shrink-0 rounded-full bg-[var(--d-accent)]" />
                <span>Badges use the rate you logged in Passport. Atlas Bucks use your net flow over the last 30 days of logged events.</span>
              </li>
              <li className="flex gap-2">
                <span className="mt-1.5 size-1 shrink-0 rounded-full bg-[var(--d-gold)]" />
                <span>A goal with no positive growth rate shows no date. Nothing is invented.</span>
              </li>
            </ul>
            <div className="mt-3.5">
              <DataNote>ETAs are estimates, not promises. Game changes, boost uptime and your own purchases can move the date.</DataNote>
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}
