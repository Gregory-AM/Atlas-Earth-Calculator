import { CalendarClock, Play, RefreshCw, TimerReset, Trash2, Zap } from "lucide-react";
import { useState } from "react";
import { BoostControls } from "../components/boost";
import { DateTimeField } from "../components/fields";
import { PageHeader } from "../components/layout";
import { Kind, MoneyPair } from "../components/money";
import { Button, Card, CardHeader, Datum, Note, NumberField, Pill, cx } from "../components/ui";
import { earnMs, maintenancePlan, multiplierMilli, type Factor } from "../lib/calc";
import { BOOST_MAX_HOURS } from "../lib/config";
import { useLive } from "../lib/live";
import { formatCount, formatMultiplier } from "../lib/money";
import { useApp } from "../lib/store";
import { DAY_MS, HOUR_MS, MINUTE_MS, formatClock, formatDateTime, formatDuration, formatRelative } from "../lib/time";

function Ring({ fill, warn }: { fill: number; warn: boolean }) {
  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  return (
    <svg viewBox="0 0 128 128" className="size-36 -rotate-90">
      <circle cx="64" cy="64" r={radius} fill="none" stroke="var(--c-elevated)" strokeWidth="8" />
      <circle
        cx="64"
        cy="64"
        r={radius}
        fill="none"
        stroke={warn ? "var(--c-warn)" : "var(--c-accent)"}
        strokeWidth="8"
        strokeLinecap="round"
        strokeDasharray={circumference}
        strokeDashoffset={circumference * (1 - fill)}
        className="transition-[stroke-dashoffset] duration-700 ease-out"
      />
    </svg>
  );
}

export default function BoostManager() {
  const { state, summary, earnings, patchBoost } = useApp();
  const live = useLive();
  const { schedule } = live;
  const { boost } = state;
  const [remH, setRemH] = useState(5);
  const [remM, setRemM] = useState(30);

  const base = summary.basePerSecond;
  const multMilli = boost.enabled ? multiplierMilli(boost.multiplier) : 1000n;
  const boostedF: Factor = { num: multMilli, den: 1000n };
  const extraF: Factor = { num: multMilli - 1000n, den: 1000n };

  const remainingEarnings = earnMs(base, schedule.remainingMs, boostedF);
  const remainingExtra = earnMs(base, schedule.remainingMs, extraF);
  const lostPerHour = earnMs(base, HOUR_MS, extraF);
  const lostNext24 = earnMs(base, Math.max(0, DAY_MS - schedule.remainingMs), extraF);

  const plan = maintenancePlan(boost.activeHours, boost.durationHours, boost.refreshThresholdHours);
  const startNow = () => patchBoost({ startedAt: new Date().toISOString() });
  const setRemaining = () => {
    const remainingMs = Math.min(boost.durationHours * HOUR_MS, remH * HOUR_MS + remM * MINUTE_MS);
    const started = Date.now() - (boost.durationHours * HOUR_MS - remainingMs);
    patchBoost({ startedAt: new Date(started).toISOString() });
  };

  const status = !schedule.hasStart ? "no timer" : schedule.active ? (schedule.refreshDue ? "refresh due" : "active") : "expired";

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Boost"
        title="Boost manager"
        description={`Track your rent boost timer and model how you keep it running. Atlas Earth boosts last up to ${BOOST_MAX_HOURS} hours. This page only records times you enter; it never interacts with the game.`}
      />

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader
            title="Boost timer"
            icon={<Zap className="size-3.5 text-subtle" />}
            actions={
              <Pill tone={status === "active" ? "accent" : status === "refresh due" ? "warn" : status === "expired" ? "danger" : "neutral"}>
                {status}
              </Pill>
            }
          />
          <div className="grid gap-6 p-5 md:grid-cols-[auto_1fr] md:items-center">
            <div className="relative mx-auto grid place-items-center">
              <Ring fill={schedule.fill} warn={schedule.refreshDue} />
              <div className="absolute text-center">
                <p className="font-mono text-[20px] tabular-nums text-fg">{schedule.hasStart ? formatDuration(schedule.remainingMs) : "—"}</p>
                <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-subtle">remaining</p>
              </div>
            </div>
            <div>
              <Datum label="Activated / last refreshed" value={schedule.startedAt ? formatDateTime(schedule.startedAt) : "—"} />
              <Datum label="Expires" value={schedule.endsAt ? `${formatClock(schedule.endsAt)} · ${formatRelative(schedule.endsAt, live.now)}` : "—"} />
              <Datum
                label="Next recommended refresh"
                hint={`at ${formatCount(boost.refreshThresholdHours)} h left`}
                value={schedule.refreshAt ? (schedule.refreshDue ? (schedule.active ? "now" : "expired — reactivate") : `${formatClock(schedule.refreshAt)} · ${formatRelative(schedule.refreshAt, live.now)}`) : "—"}
              />
              <Datum label="Multiplier" value={boost.enabled ? formatMultiplier(boost.multiplier) : "boost off (1×)"} />
              <div className="mt-4 flex flex-wrap gap-2">
                <Button variant="primary" onClick={startNow} icon={schedule.hasStart ? <RefreshCw className="size-3.5" /> : <Play className="size-3.5" />}>
                  {schedule.hasStart ? "Refreshed now" : "Activated now"}
                </Button>
                {schedule.hasStart ? (
                  <Button variant="ghost" onClick={() => patchBoost({ startedAt: null })} icon={<Trash2 className="size-3.5" />}>
                    Clear timer
                  </Button>
                ) : null}
              </div>
            </div>
          </div>
          <div className="grid gap-4 border-t border-line p-5 md:grid-cols-2">
            <DateTimeField
              label="Time boost activated / refreshed"
              value={schedule.startedAt}
              onChange={(value) => patchBoost({ startedAt: value === null ? null : new Date(value).toISOString() })}
            />
            <div>
              <span className="font-mono text-[9.5px] uppercase tracking-[0.16em] text-subtle">Or enter time remaining in game</span>
              <div className="mt-1.5 flex items-end gap-2">
                <NumberField label="Hours" value={remH} onChange={setRemH} min={0} max={48} className="w-20" />
                <NumberField label="Minutes" value={remM} onChange={setRemM} min={0} max={59} className="w-20" />
                <Button onClick={setRemaining} icon={<TimerReset className="size-3.5" />}>Set</Button>
              </div>
            </div>
          </div>
        </Card>

        <div className="grid content-start gap-4">
          <Card>
            <CardHeader title="Boost value" actions={<Kind tone="warn">estimates</Kind>} />
            <div className="px-5 py-2">
              {!boost.enabled ? (
                <p className="py-3 text-[12px] text-muted">Turn the boost on below and enter your multiplier to see what it is worth.</p>
              ) : (
                <>
                  <Datum label="Est. earnings in remaining boost" value={<MoneyPair value={remainingEarnings} size="sm" />} />
                  <Datum label="…of which extra from boost" value={<MoneyPair value={remainingExtra} size="sm" accent />} />
                  <Datum label="Lost per hour if it expires" value={<MoneyPair value={lostPerHour} size="sm" />} />
                  <Datum label="Lost over next 24 h if not refreshed" value={<MoneyPair value={lostNext24} size="sm" />} />
                </>
              )}
            </div>
          </Card>
          <Card>
            <CardHeader title="Boost settings" />
            <div className="space-y-4 p-5">
              <BoostControls />
              <div className="grid grid-cols-2 gap-3 border-t border-line pt-4">
                <NumberField
                  label="Boost duration"
                  value={boost.durationHours}
                  onChange={(durationHours) =>
                    patchBoost((p) => ({ ...p, durationHours, refreshThresholdHours: Math.min(p.refreshThresholdHours, durationHours) }))
                  }
                  min={0.25}
                  max={BOOST_MAX_HOURS}
                  decimals={2}
                  suffix="h"
                  hint={`Max ${BOOST_MAX_HOURS} h`}
                />
                <NumberField
                  label="Refresh when left"
                  value={boost.refreshThresholdHours}
                  onChange={(refreshThresholdHours) => patchBoost({ refreshThresholdHours })}
                  min={0}
                  max={boost.durationHours}
                  decimals={2}
                  suffix="h"
                  hint={`Every ${formatDuration(schedule.refreshIntervalMs)}`}
                />
              </div>
            </div>
          </Card>
        </div>
      </div>

      <Card>
        <CardHeader
          title="Maintenance planner"
          icon={<CalendarClock className="size-3.5 text-subtle" />}
          subtitle="If you refresh every time the timer drops to the threshold while you are awake, how many hours a day is the boost running?"
        />
        <div className="grid gap-6 p-5 lg:grid-cols-[280px_1fr]">
          <div className="space-y-3">
            <NumberField
              label="Hours per day you can refresh"
              value={boost.activeHours}
              onChange={(activeHours) => patchBoost({ activeHours })}
              min={0}
              max={24}
              decimals={1}
              suffix="h"
              steppers
            />
            <Button
              variant="primary"
              onClick={() => patchBoost({ hoursPerDay: Number(plan.coverageHours.toFixed(2)) })}
              disabled={Math.abs(plan.coverageHours - boost.hoursPerDay) < 0.005}
            >
              Use {formatCount(plan.coverageHours)} h/day in estimates
            </Button>
          </div>
          <div>
            <div className="flex h-8 overflow-hidden rounded-md border border-line bg-elevated">
              {Array.from({ length: 24 }, (_, hour) => (
                <div
                  key={hour}
                  title={`Hour ${hour}`}
                  className={cx("flex-1 border-r border-canvas/40 last:border-0 transition-colors", hour < plan.coverageHours ? (hour < boost.activeHours ? "bg-accent/80" : "bg-accent/35") : "")}
                />
              ))}
            </div>
            <div className="mt-1 flex justify-between font-mono text-[9px] text-subtle">
              <span>0 h</span>
              <span>12 h</span>
              <span>24 h</span>
            </div>
            <div className="mt-3 grid gap-x-6 sm:grid-cols-3">
              <Datum label="Boosted hours / day" value={`${formatCount(plan.coverageHours)} h`} accent />
              <Datum label="Refreshes / day" value={formatCount(plan.refreshesPerDay)} />
              <Datum label="Refresh interval" value={formatDuration(plan.intervalHours * HOUR_MS)} />
            </div>
            <p className="mt-3 text-[11px] text-muted">
              Bright cells: hours you refresh. Faded: the boost keeps running for up to {formatCount(boost.durationHours)} h after your last refresh. Current model: {formatCount(boost.hoursPerDay)} h/day, daily average {formatMultiplier(earnings.averageMultiplier)}.
            </p>
          </div>
        </div>
      </Card>

      {!boost.enabled ? <Note>The boost is off, so no page applies a multiplier. The timer still tracks times you enter.</Note> : null}
    </div>
  );
}
