import { CheckCircle2, Clock, Target } from "lucide-react";
import { useState } from "react";
import { DateTimeField, TextField } from "../components/fields";
import { PageHeader } from "../components/layout";
import { Kind, MoneyPair, formatPrecise } from "../components/money";
import { AmountField, Button, Card, CardHeader, Datum, Note, Progress, Segmented } from "../components/ui";
import { applyFactor, milestoneProgress, timeToEarn, type AccrualMode } from "../lib/calc";
import { useLive } from "../lib/live";
import { attoToPlainString, formatMultiplier, formatReadable, parseAtto } from "../lib/money";
import { hrefFor } from "../lib/routes";
import { useApp } from "../lib/store";
import { formatDateTime, formatDuration, formatLongDuration, formatRelative } from "../lib/time";

const MODES: { value: AccrualMode; label: string }[] = [
  { value: "none", label: "No boost" },
  { value: "modelled", label: "Daily model" },
  { value: "timer", label: "Boost timer" },
];

export default function Tracker() {
  const { state, summary, earnings, patchRent, addCollection } = useApp();
  const live = useLive();
  const [collected, setCollected] = useState("");
  const [note, setNote] = useState("");
  const boostOn = state.boost.enabled;

  const target = parseAtto(state.rent.target);
  const current = live.estimatedBalance;
  const remaining = target !== null && current !== null ? target - current : null;
  const etaMs = remaining !== null ? timeToEarn(remaining, summary.basePerSecond, live.forward) : null;
  const forwardRate = applyFactor(summary.basePerSecond, live.forward);
  const milestone = current !== null ? milestoneProgress(current) : null;
  const milestoneEta = milestone ? timeToEarn(milestone.next, summary.basePerSecond, live.forward) : null;

  const collectNow = () => {
    const now = Date.now();
    const amount = parseAtto(collected);
    if (amount !== null && amount > 0n) {
      addCollection({
        timestamp: now,
        amountAtto: attoToPlainString(amount),
        multiplier: boostOn ? state.boost.multiplier : 1,
        parcels: summary.totalParcels,
        notes: note.trim(),
      });
    }
    patchRent({ lastCollectedAt: new Date(now).toISOString(), balance: "0", balanceAt: new Date(now).toISOString() });
    setCollected("");
    setNote("");
  };

  const modeNote =
    live.mode === "none" || !boostOn
      ? "Accruing at base rent only."
      : live.mode === "modelled"
        ? `Accruing at the daily average ${formatMultiplier(earnings.averageMultiplier)} (${state.boost.hoursPerDay} h/day at ${formatMultiplier(earnings.multiplier)}).`
        : live.window
          ? `Boost counted only inside the recorded timer window (${formatDateTime(live.window.start)} – ${formatDateTime(live.window.end)}). Earlier boosts are not known.`
          : "No boost timer is running, so this accrues at base rent.";

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Accumulation"
        title="Rent tracker"
        description="Estimate what has built up since you last collected or last read your in-game balance. The in-game balance is the real figure; everything here is an estimate."
      />

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <Card className="overflow-hidden">
          <CardHeader title="Estimated balance now" subtitle="Updates live while this page is open." actions={<Kind tone="warn">estimate</Kind>} />
          <div className="relative p-6">
            <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_80%_at_80%_0%,var(--c-accent-soft),transparent_70%)]" />
            {current !== null ? (
              <div className="relative">
                <p className="font-mono text-[30px] leading-none tracking-tight tabular-nums text-fg sm:text-[40px]">{formatPrecise(current)}</p>
                <p className="mt-2 font-mono text-[11px] text-subtle">≈ {formatReadable(current)}</p>
                <div className="mt-5 grid gap-x-6 sm:grid-cols-2">
                  <Datum label="Entered in-game balance" value={live.balance !== null ? formatPrecise(live.balance) : "—"} hint="actual" />
                  <Datum label="Est. accrued since then" value={live.balance !== null ? formatPrecise(current - live.balance) : "—"} />
                  <Datum label="Est. since last collection" value={live.sinceCollection !== null ? formatPrecise(live.sinceCollection) : "—"} />
                  <Datum label="Accrual rate now" value={`${formatPrecise(forwardRate)}/s`} />
                </div>
              </div>
            ) : (
              <p className="relative text-[12.5px] text-muted">Enter your in-game rent balance or the time you last collected to start the estimate.</p>
            )}
          </div>
          <div className="border-t border-line px-6 py-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="font-mono text-[9.5px] uppercase tracking-[0.16em] text-subtle">Boost assumption</span>
              <Segmented size="sm" options={MODES} value={state.rent.accrualMode} onChange={(accrualMode) => patchRent({ accrualMode })} />
            </div>
            <p className="mt-2 text-[11px] text-muted">
              {modeNote}{" "}
              {!boostOn && live.mode !== "none" ? (
                <>
                  The boost is off in the <a className="text-accent hover:underline" href={hrefFor("boost")}>Boost Manager</a>.
                </>
              ) : null}
            </p>
          </div>
        </Card>

        <div className="grid content-start gap-4">
          <Card>
            <CardHeader title="In-game balance" subtitle="Copy the rent balance from the game and when you read it." />
            <div className="space-y-4 p-5">
              <AmountField
                label="Rent balance (USD)"
                prefix="$"
                value={state.rent.balance}
                placeholder="e.g. 0.4213"
                onChange={(balance) => patchRent({ balance, balanceAt: new Date().toISOString() })}
                hint={parseAtto(state.rent.balance) === null && state.rent.balance !== "" ? "Not a valid amount." : "Typing updates the 'as of' time to now."}
              />
              <DateTimeField
                label="Balance as of"
                value={live.balanceAt}
                onChange={(value) => patchRent({ balanceAt: value === null ? null : new Date(value).toISOString() })}
              />
            </div>
          </Card>

          <Card>
            <CardHeader title="Collection" icon={<CheckCircle2 className="size-3.5 text-subtle" />} />
            <div className="space-y-4 p-5">
              <DateTimeField
                label="Last collected"
                value={live.lastCollectedAt}
                onChange={(value) => patchRent({ lastCollectedAt: value === null ? null : new Date(value).toISOString() })}
                hint={live.lastCollectedAt ? `${formatRelative(live.lastCollectedAt, live.now)}` : "Not set"}
              />
              <div className="grid gap-3 sm:grid-cols-2">
                <AmountField label="Amount collected (optional)" prefix="$" value={collected} onChange={setCollected} placeholder="actual amount" />
                <TextField label="Note" value={note} onChange={setNote} placeholder="optional" />
              </div>
              <Button variant="primary" onClick={collectNow} icon={<CheckCircle2 className="size-3.5" />}>
                I collected now
              </Button>
              <p className="text-[10.5px] text-subtle">Sets the last collection to now and the balance to $0. An amount is saved to Earnings History as actual collected rent.</p>
            </div>
          </Card>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Next $1 payout milestone" icon={<Clock className="size-3.5 text-subtle" />} actions={<Kind tone="warn">estimate</Kind>} />
          <div className="space-y-3 p-5">
            {milestone ? (
              <>
                <div className="flex items-baseline justify-between">
                  <span className="text-[12px] text-muted">
                    ${milestone.reached.toString()} → ${(milestone.reached + 1n).toString()}
                  </span>
                  <span className="font-mono text-[12px] tabular-nums text-fg">{(milestone.progress * 100).toFixed(5)}%</span>
                </div>
                <Progress value={milestone.progress} />
                <Datum label="Still needed" value={formatPrecise(milestone.next)} />
                <Datum
                  label="Estimated time to reach"
                  value={milestoneEta === null ? "never at current rate" : formatLongDuration(milestoneEta)}
                />
                <Datum label="Estimated date" value={milestoneEta === null ? "—" : formatDateTime(live.now + milestoneEta)} />
              </>
            ) : (
              <p className="text-[12px] text-muted">Needs a balance or collection time.</p>
            )}
          </div>
        </Card>

        <Card>
          <CardHeader title="Time to a target balance" icon={<Target className="size-3.5 text-subtle" />} actions={<Kind tone="warn">estimate</Kind>} />
          <div className="space-y-3 p-5">
            <AmountField label="Target balance (USD)" prefix="$" value={state.rent.target} onChange={(value) => patchRent({ target: value })} />
            {target === null ? (
              <p className="text-[11px] text-danger">Enter a valid amount.</p>
            ) : current === null ? (
              <p className="text-[12px] text-muted">Needs a balance or collection time.</p>
            ) : remaining !== null && remaining <= 0n ? (
              <Note>Target reached — the estimate is {formatReadable(-remaining)} above it.</Note>
            ) : (
              <>
                <Datum label="Remaining" value={remaining !== null ? <MoneyPair value={remaining} size="sm" /> : "—"} />
                <Datum label="Time to reach" value={etaMs === null ? "never at current rate" : formatDuration(etaMs)} />
                <Datum label="Estimated date" value={etaMs === null ? "—" : formatDateTime(live.now + etaMs)} />
              </>
            )}
            <p className="text-[10.5px] text-subtle">Projects forward at {formatPrecise(forwardRate)}/s using the boost assumption above.</p>
          </div>
        </Card>
      </div>
    </div>
  );
}
