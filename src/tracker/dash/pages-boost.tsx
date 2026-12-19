/**
 * Boost page: the current ad boost multiplier, a manual boost timer and multiplier override,
 * rent with and without the boost, missed rent, logged boost days and the country tier table.
 *
 * Atlas Earth gives no live boost data to this site, so the timer, the manual multiplier and the
 * boost-day log are all entered by the player. Calculated figures use the saved portfolio.
 */
import { Clock, History, Info, LoaderCircle, Play, RotateCcw, Square, Timer, Zap } from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { recordBoostSession } from "../../backend/repository";
import { US_BOOST_TIERS } from "../../config/game";
import { boostLogsFromEvents } from "../../domain/analytics";
import { formatCount } from "../../utilities/money";
import { BarChart } from "./charts";
import {
  EmptyState,
  LABEL,
  Metric,
  PageHeader,
  Panel,
  Segmented,
  SortHeader,
  TABLE_WRAP,
  TD_CLASS,
  TH_CLASS,
  Tag,
  useSort,
} from "./kit";
import type { PageProps } from "./props";
import {
  DataNote,
  FormField,
  FormNote,
  GHOST_BUTTON,
  INPUT,
  PRIMARY_BUTTON,
  SourceTag,
  actionError,
  cx,
  money,
  shortDate,
  shortMoney,
} from "./ui";

const pad = (n: number): string => String(n).padStart(2, "0");

function localToday(): string {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function dayKey(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return `${pad(h)}:${pad(m)}:${pad(s)}`;
}

/* ------------------------------------------------------------- manual boost controls */

function ManualBoostControls({ props, now }: { props: PageProps; now: number }) {
  const { derived, prefs } = props;
  const [manual, setManual] = useState(() => (prefs.manualBoostMultiplier !== null ? String(prefs.manualBoostMultiplier) : ""));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setManual(prefs.manualBoostMultiplier !== null ? String(prefs.manualBoostMultiplier) : "");
  }, [prefs.manualBoostMultiplier]);

  const active = prefs.boostEndsAt !== null && prefs.boostEndsAt > now;
  const remainingMs = prefs.boostEndsAt !== null ? Math.max(0, prefs.boostEndsAt - now) : 0;

  const applyManual = () => {
    const text = manual.trim();
    if (text === "") {
      setError(null);
      props.updatePrefs({ manualBoostMultiplier: null });
      return;
    }
    const n = Number(text.replace(",", "."));
    if (!Number.isFinite(n) || n < 1 || n > 100) {
      setError("Enter a multiplier between 1 and 100, or leave the field empty to use the tier table.");
      return;
    }
    setError(null);
    props.updatePrefs({ manualBoostMultiplier: Math.round(n * 100) / 100 });
  };

  const useTier = () => {
    setManual("");
    setError(null);
    props.updatePrefs({ manualBoostMultiplier: null });
  };

  const startBoost = () => {
    props.updatePrefs({ boostEndsAt: Date.now() + 3_600_000 });
  };

  const stopBoost = () => {
    props.updatePrefs({ boostEndsAt: null });
  };

  return (
    <div className="space-y-3">
      {/* Manual multiplier */}
      <div className="dl-raised p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className={LABEL}>Current multiplier</span>
          <Tag tone={derived.usingManualBoost ? "gold" : "accent"}>{derived.usingManualBoost ? "Manual override" : "From tier table"}</Tag>
        </div>
        <p className="tabular mt-2 text-[22px] font-semibold leading-none tracking-[-0.03em] text-[var(--d-text)]">
          {derived.boost}×
          <span className="ml-2 text-[11px] font-medium tracking-normal text-[var(--d-muted)]">
            {derived.usingManualBoost ? `manual · tier table says ${derived.tierBoost}×` : `at ${formatCount(derived.total)} parcels`}
          </span>
        </p>
        <div className="mt-3 flex flex-wrap items-end gap-2">
          <FormField label="Set multiplier by hand" hint="1–100. Blank = automatic from the tier table." className="min-w-[150px] flex-1">
            <input
              type="text"
              inputMode="decimal"
              value={manual}
              onChange={(e) => setManual(e.target.value)}
              placeholder={String(derived.tierBoost)}
              aria-label="Manual boost multiplier"
              className={INPUT}
            />
          </FormField>
          <button type="button" onClick={applyManual} className={PRIMARY_BUTTON}>
            Apply
          </button>
        </div>
        {derived.usingManualBoost ? (
          <button
            type="button"
            onClick={useTier}
            className="mt-2 inline-flex items-center gap-1.5 rounded-[4px] text-[11.5px] font-medium text-[var(--d-muted)] transition-colors hover:text-[var(--d-accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--d-accent)]/40"
          >
            <RotateCcw className="size-3" /> Use the tier table ({derived.tierBoost}×)
          </button>
        ) : null}
        {error ? (
          <div className="mt-2">
            <FormNote error={error} ok={null} />
          </div>
        ) : null}
      </div>

      {/* Manual boost timer */}
      <div className="dl-raised p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className={LABEL}>Boost timer</span>
          <Tag tone={active ? "accent" : "neutral"}>
            <span className={active ? "size-1.5 rounded-full bg-[var(--d-accent)]" : "size-1.5 rounded-full bg-[var(--d-subtle)]"} />
            {active ? "Active" : "Not boosted"}
          </Tag>
        </div>
        <p className="tabular mt-2 text-[26px] font-semibold leading-none tracking-[-0.03em] text-[var(--d-text)]">{prefs.boostEndsAt !== null ? formatCountdown(remainingMs) : "--:--:--"}</p>
        <p className="mt-1.5 text-[11px] leading-snug text-[var(--d-muted)]">
          {prefs.boostEndsAt === null
            ? "Start the timer when you watch an ad boost. Each ad adds about one hour."
            : active
              ? `Boost ends at ${new Date(prefs.boostEndsAt).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}.`
              : "The boost timer has ended. Start it again after your next ad."}
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" onClick={startBoost} className={GHOST_BUTTON}>
            <Play className="size-3.5" /> {prefs.boostEndsAt !== null ? "Restart 1-hour boost" : "Start 1-hour boost"}
          </button>
          {prefs.boostEndsAt !== null ? (
            <button type="button" onClick={stopBoost} className={GHOST_BUTTON}>
              <Square className="size-3.5" /> Stop
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------- boost day form */

function BoostForm({ uid, defaultMultiplier, run }: { uid: string; defaultMultiplier: number; run: PageProps["run"] }) {
  const [date, setDate] = useState(localToday);
  const [hours, setHours] = useState("8");
  const [multiplier, setMultiplier] = useState(String(defaultMultiplier));
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const h = Number(hours.replace(",", "."));
    const m = Number(multiplier.replace(",", "."));
    if (!Number.isFinite(h) || h <= 0 || h > 24) {
      setError("Enter boosted hours between 0 and 24.");
      setOk(null);
      return;
    }
    if (!Number.isFinite(m) || m < 1 || m > 100) {
      setError("Enter the boost multiplier between 1 and 100.");
      setOk(null);
      return;
    }
    setBusy(true);
    setError(null);
    setOk(null);
    try {
      const saved = await run(
        "boost",
        () => recordBoostSession(uid, { date: date || localToday(), hours: Math.round(h * 100) / 100, multiplier: Math.round(m * 100) / 100, note: note.trim() || undefined }),
        "Boost day saved",
      );
      if (saved) {
        setHours("");
        setNote("");
        setOk("Boost day added to your history.");
      }
    } catch (err) {
      setError(actionError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <FormField label="Date">
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} aria-label="Boost day date" className={INPUT} />
        </FormField>
        <FormField label="Hours boosted" hint="0–24, e.g. 18.5">
          <input type="text" inputMode="decimal" value={hours} onChange={(e) => setHours(e.target.value)} placeholder="8" aria-label="Hours boosted" className={INPUT} />
        </FormField>
        <FormField label="Multiplier" hint="The rate you saw in the game">
          <input type="text" inputMode="decimal" value={multiplier} onChange={(e) => setMultiplier(e.target.value)} aria-label="Boost multiplier" className={INPUT} />
        </FormField>
      </div>
      <FormField label="Note" hint="Optional. For example: SRB weekend or missed the morning ads.">
        <input type="text" value={note} maxLength={280} onChange={(e) => setNote(e.target.value)} placeholder="Add context" className={INPUT} />
      </FormField>
      <FormNote error={error} ok={ok} />
      <button type="submit" disabled={busy} className={PRIMARY_BUTTON}>
        {busy ? <LoaderCircle className="size-3.5 animate-spin" /> : <Zap className="size-3.5" />}
        Save boost day
      </button>
    </form>
  );
}

/* ------------------------------------------------------------- page */

type RangeKey = "14" | "30" | "all";

export function BoostPage(props: PageProps) {
  const { uid, profile, derived, prefs } = props;
  const info = derived.boostInfo;
  const [now, setNow] = useState(() => Date.now());
  const [range, setRange] = useState<RangeKey>("14");

  // One-second tick only while a boost end time is set; stops by itself when the boost ends.
  useEffect(() => {
    const endsAt = prefs.boostEndsAt;
    if (endsAt === null) return;
    setNow(Date.now());
    if (Date.now() >= endsAt) return;
    const id = window.setInterval(() => {
      const t = Date.now();
      setNow(t);
      if (t >= endsAt) window.clearInterval(id);
    }, 1000);
    return () => window.clearInterval(id);
  }, [prefs.boostEndsAt]);

  const active = prefs.boostEndsAt !== null && prefs.boostEndsAt > now;

  const logs = useMemo(() => boostLogsFromEvents(props.events), [props.events]);
  const { sorted: sortedLogs, sortKey, dir, toggle } = useSort(logs, { date: (log) => log.date.getTime(), hours: (log) => log.hours, multiplier: (log) => log.multiplier }, "date", "desc");

  const dayBuckets = useMemo(() => {
    const days = range === "all" ? 30 : Number(range);
    const today = new Date();
    const buckets: { key: string; label: string; short: string; hours: number }[] = [];
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
      buckets.push({
        key: dayKey(d),
        label: d.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
        short: d.toLocaleDateString("en-US", { day: "numeric" }),
        hours: 0,
      });
    }
    const index = new Map(buckets.map((b, i) => [b.key, i]));
    for (const log of logs) {
      const at = index.get(dayKey(log.date));
      if (at !== undefined) buckets[at].hours += log.hours;
    }
    return buckets;
  }, [logs, range]);

  const chartData =
    range === "all"
      ? logs.map((log) => ({
          label: shortDate(log.date),
          sub: shortDate(log.date),
          value: log.hours,
          color: log.multiplier >= 50 ? "var(--d-gold)" : "var(--d-accent)",
        }))
      : dayBuckets.map((b) => ({ label: b.label, value: b.hours, sub: b.short }));
  const hasChart = chartData.some((d) => d.value > 0);
  const usTiers = profile.countryCode === "US" ? US_BOOST_TIERS : [];

  const heroCells: { key: string; label: string; value: string; sub: string; tone: "default" | "accent" | "gold" }[] = [
    { key: "with", label: "With ad boost", value: money(info.withBoostPerDay, 2), sub: "Estimated per day", tone: "accent" },
    { key: "without", label: "Without ad boost", value: money(info.withoutBoostPerDay, 2), sub: "Per day at 1×", tone: "default" },
    { key: "extra", label: "Extra from boost", value: money(info.boostUpliftPerDay, 2), sub: "Per day added by ads", tone: "gold" },
    { key: "hours", label: "Boosted hours", value: `${info.hoursBoostedPerDay.toFixed(1)} h`, sub: `of 24 h · ${Math.round(info.uptimePct)}% uptime`, tone: "default" },
  ];

  return (
    <div className="space-y-4 sm:space-y-5">
      <PageHeader
        page="boost"
        actions={
          <>
            <Tag tone="accent">
              <Zap className="size-2.5" /> {derived.boost}× now
            </Tag>
            <Tag tone={derived.usingManualBoost ? "gold" : "neutral"}>{derived.usingManualBoost ? "Manual multiplier" : "Tier table"}</Tag>
          </>
        }
      />

      {/* Current boost position */}
      <section className="dl-panel overflow-hidden" aria-label="Current boost">
        <div className="grid lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
          <div className="border-b border-[var(--d-line)] p-5 sm:p-6 lg:border-b-0 lg:border-r">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-2">
                <span className={LABEL}>Current ad boost</span>
                <span className={cx("size-1.5 rounded-full", active ? "bg-[var(--d-accent)]" : "bg-[var(--d-subtle)]")} />
                <span className="text-[11px] text-[var(--d-muted)]">{active ? "Boost timer running" : prefs.boostEndsAt !== null ? "Boost timer ended" : "Boost timer not started"}</span>
              </span>
              <span className="tabular text-[10.5px] text-[var(--d-subtle)]">
                Uptime {Math.round(info.uptimePct)}% · latest snapshot
              </span>
            </div>
            <p className="tabular mt-3 text-[38px] font-semibold leading-[0.95] tracking-[-0.045em] text-[var(--d-text)] sm:text-[46px]">
              {derived.boost}×<span className="ml-2 align-middle text-[13px] font-medium tracking-normal text-[var(--d-muted)]">ad boost</span>
            </p>
            <dl className="mt-4 grid grid-cols-2 gap-x-5 gap-y-2.5 sm:grid-cols-4">
              {[
                { label: "Boost timer", value: prefs.boostEndsAt !== null ? (active ? formatCountdown(prefs.boostEndsAt - now) : "Ended") : "--:--:--" },
                { label: "Multiplier source", value: derived.usingManualBoost ? "Manual" : "Tier table" },
                { label: "Tier multiplier", value: `${derived.tierBoost}×` },
                { label: "Passport bonus", value: `+${profile.passportBonusPct}%` },
              ].map((item) => (
                <div key={item.label} className="min-w-0">
                  <dt className="text-[10.5px] text-[var(--d-subtle)]">{item.label}</dt>
                  <dd className="tabular mt-1 truncate text-[12.5px] font-semibold text-[var(--d-text)]">{item.value}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-3 text-[11px] leading-snug text-[var(--d-subtle)]">
              {derived.tier ? `Tier: ${formatCount(derived.tier.minParcels)}${derived.nextTier ? `–${formatCount(derived.nextTier.atParcels - 1)}` : "+"} parcels in ${profile.countryCode}` : `No tier row for ${profile.countryCode}`}
              {derived.nextTier ? ` · next ${derived.nextTier.nextMultiplier}× at ${formatCount(derived.nextTier.atParcels)} parcels` : " · top tier"}.
            </p>
          </div>
          <div className="grid grid-cols-2">
            {heroCells.map((cell, index) => (
              <div
                key={cell.key}
                className={cx(
                  "min-w-0 p-4 sm:p-5",
                  index % 2 === 0 && "border-r border-[var(--d-line)]",
                  index < 2 && "border-b border-[var(--d-line)]",
                )}
              >
                <Metric label={cell.label} value={cell.value} sub={cell.sub} tone={cell.tone} />
              </div>
            ))}
          </div>
        </div>
      </section>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,380px)] xl:items-start">
        <div className="space-y-4">
          {/* Performance */}
          <Panel
            icon={Zap}
            kicker="Performance"
            title="Boost economics"
            aside={
              <div className="flex items-center gap-1.5">
                <SourceTag source="calculated" />
              </div>
            }
          >
            <div className="grid grid-cols-2 gap-x-5 gap-y-4 sm:grid-cols-3">
              <Metric
                label="Missed per day"
                value={money(info.missedPerDay, 2)}
                tone={info.missedPerDay > 0 ? "gold" : "default"}
                sub={`${money(info.missedPerWeek, 2)} per week at ${derived.boost}×`}
              />
              <Metric label="Logged boost days" value={formatCount(info.loggedSessions)} sub={`${info.loggedHours.toFixed(1)} h in total`} />
              <Metric
                label="Avg boosted hours"
                value={info.averageHoursPerDay === null ? "—" : `${info.averageHoursPerDay.toFixed(1)} h`}
                sub={info.trackedDays === null ? "Needs a logged boost day" : `per day over ${formatCount(Math.round(info.trackedDays))} tracked days`}
              />
              <Metric label="Extra earned while logged" value={shortMoney(info.boostEarningsLogged)} tone="accent" sub="Over running at 1×" />
              <Metric label="Top logged multiplier" value={info.topMultiplier === null ? "—" : `${info.topMultiplier}×`} sub="Highest in your boost log" />
              <Metric label="SRB event uplift" value={shortMoney(info.srbUpliftPerEvent)} tone="gold" sub={`Extra per ${derived.srb.hours} h Super Rent Boost`} />
            </div>
            <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
              <DataNote icon={Info}>
                With and without boost use your saved parcels, passport bonus and the boost uptime from your latest snapshot. Missed rent assumes the unboosted hours of the day would have earned at {derived.boost}×. All values are estimates, not live game data.
              </DataNote>
              <div className="flex items-center justify-between gap-3 rounded-[8px] border border-[var(--d-line)] bg-[var(--d-raised)] px-3.5 py-2.5">
                <span className="text-[11px] leading-snug text-[var(--d-muted)]">Estimated rent per boosted hour</span>
                <span className="tabular shrink-0 text-[12.5px] font-semibold text-[var(--d-text)]">{money(info.withBoostPerDay / 24, 6)}</span>
              </div>
            </div>
          </Panel>

          {/* History */}
          <Panel
            icon={History}
            kicker="Boost log"
            title="Boosted hours over time"
            aside={
              <div className="flex flex-wrap items-center gap-1.5">
                <SourceTag source="entered" />
                <Segmented
                  options={[
                    { value: "14", label: "14D" },
                    { value: "30", label: "30D" },
                    { value: "all", label: "All logs" },
                  ]}
                  value={range}
                  onChange={setRange}
                  label="Boost chart range"
                  size="sm"
                />
              </div>
            }
          >
            {logs.length === 0 ? (
              <EmptyState icon={Zap} title="No boost days logged yet">
                After a day of boosting, log the hours and the multiplier. Your boost history, average uptime and extra rent then show here.
              </EmptyState>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className={LABEL}>{range === "all" ? "Hours per logged boost day" : `Boosted hours per day · last ${range} days`}</p>
                  <Tag tone="muted">{formatCount(info.loggedSessions)} days</Tag>
                </div>
                <div className="mt-2">
                  {hasChart ? (
                    <BarChart data={chartData} height={168} formatValue={(v) => `${v.toFixed(1)} h`} label="Boosted hours over time" color="var(--d-accent)" />
                  ) : (
                    <EmptyState>
                      {range === "all"
                        ? "No boost days are in this view yet."
                        : `No boost days in the last ${range} days. Your older entries still count in the totals above; choose All logs to see them.`}
                    </EmptyState>
                  )}
                </div>
                <p className="mt-1.5 text-[10.5px] leading-snug text-[var(--d-subtle)]">
                  Bars show the hours you logged for each day. Gold bars in All logs mark SRB sessions at 50× or more. Hover a bar to inspect it.
                </p>

                <div className="mt-4 border-t border-[var(--d-line)] pt-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className={LABEL}>Logged boost days</p>
                    <span className="text-[10.5px] text-[var(--d-subtle)]">Select a column to sort</span>
                  </div>
                  <div className={`${TABLE_WRAP} mt-2`}>
                    <table className="w-full min-w-[360px] border-separate border-spacing-0 text-left">
                      <thead className="bg-[var(--d-raised)]">
                        <tr>
                          <SortHeader label="Date" active={sortKey === "date"} dir={dir} onClick={() => toggle("date")} align="left" />
                          <SortHeader label="Hours" active={sortKey === "hours"} dir={dir} onClick={() => toggle("hours")} />
                          <SortHeader label="Multiplier" active={sortKey === "multiplier"} dir={dir} onClick={() => toggle("multiplier")} />
                        </tr>
                      </thead>
                      <tbody>
                        {sortedLogs.slice(0, 12).map((log) => (
                          <tr key={log.id}>
                            <td className={`${TD_CLASS} whitespace-nowrap text-[var(--d-muted)]`}>{shortDate(log.date)}</td>
                            <td className={`${TD_CLASS} tabular text-right font-medium`}>{log.hours.toFixed(log.hours % 1 === 0 ? 0 : 1)} h</td>
                            <td className={`${TD_CLASS} text-right`}>
                              <Tag tone={log.multiplier >= 50 ? "gold" : "accent"}>{log.multiplier}×</Tag>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {sortedLogs.length > 12 ? (
                    <p className="mt-2 text-[10.5px] text-[var(--d-subtle)]">Showing the first 12 of {formatCount(sortedLogs.length)} logged boost entries. Change the sort to see others.</p>
                  ) : null}
                </div>
              </>
            )}
          </Panel>

          {/* Tier table */}
          <Panel icon={Clock} kicker="Tier table" title={`Boost tiers · ${profile.countryCode}`} aside={<Tag tone="accent">{derived.boost}× now</Tag>}>
            {usTiers.length > 0 ? (
              <>
                <div className={TABLE_WRAP}>
                  <table className="w-full min-w-[320px] border-separate border-spacing-0 text-left">
                    <thead className="bg-[var(--d-raised)]">
                      <tr>
                        <th scope="col" className={TH_CLASS}>
                          Parcels
                        </th>
                        <th scope="col" className={`${TH_CLASS} text-right`}>
                          Ad boost multiplier
                        </th>
                        <th scope="col" className={`${TH_CLASS} text-right`}>
                          Status
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {usTiers.map((row, index) => {
                        const next = usTiers[index + 1];
                        const current = derived.tier?.minParcels === row.minParcels;
                        return (
                          <tr key={row.minParcels} className={current ? "bg-[var(--d-accent-soft)]" : undefined}>
                            <td className={cx(TD_CLASS, "tabular", current ? "font-semibold text-[var(--d-text)]" : "text-[var(--d-muted)]")}>
                              {formatCount(row.minParcels)}
                              {next ? `–${formatCount(next.minParcels - 1)}` : "+"}
                            </td>
                            <td className={cx(TD_CLASS, "tabular text-right", current ? "font-semibold text-[var(--d-accent)]" : "text-[var(--d-muted)]")}>{row.multiplier}×</td>
                            <td className={`${TD_CLASS} text-right`}>{current ? <Tag tone="accent">Your tier</Tag> : null}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <p className="mt-3 text-[10.5px] leading-snug text-[var(--d-subtle)]">
                  Built-in United States table. Other countries can be set in the read-only boost-tier config; the US table is the fallback.
                </p>
              </>
            ) : (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <Metric
                    label="Current tier"
                    value={`${derived.boost}×`}
                    sub={derived.tier ? `${formatCount(derived.tier.minParcels)}${derived.nextTier ? `–${formatCount(derived.nextTier.atParcels - 1)}` : "+"} parcels` : "Manual multiplier"}
                    tone="accent"
                  />
                  <Metric
                    label="Next tier"
                    value={derived.nextTier ? `${derived.nextTier.nextMultiplier}×` : "No next tier"}
                    sub={derived.nextTier ? `${formatCount(derived.nextTier.parcelsToNext)} parcels away` : "Top tier or no table for this country"}
                  />
                </div>
                <p className="text-[10.5px] leading-snug text-[var(--d-subtle)]">
                  The built-in tier table covers the United States. For other countries, enter the multiplier the game shows on your Boost screen. The other figures update to match it.
                </p>
              </div>
            )}
          </Panel>
        </div>

        {/* Controls */}
        <div className="space-y-4 xl:sticky xl:top-[72px]">
          <Panel icon={Timer} kicker="Controls" title="Manual boost controls" aside={<SourceTag source="entered" />}>
            <ManualBoostControls props={props} now={now} />
          </Panel>

          <Panel icon={Zap} kicker="Log data" title="Log boost day" aside={<SourceTag source="entered" />}>
            <BoostForm key={uid} uid={uid} defaultMultiplier={derived.boost} run={props.run} />
          </Panel>

          <p className="flex items-start gap-2 px-1 text-[11px] leading-snug text-[var(--d-subtle)]">
            <Info className="mt-px size-3.5 shrink-0" />
            <span>
              The game does not share live boost data with this site. The multiplier, the timer and each boost day are entered by you; the rent figures are calculated from your saved
              portfolio. The timer keeps running while this page is open{active ? " and is active now" : ""}.
            </span>
          </p>
        </div>
      </div>
    </div>
  );
}
