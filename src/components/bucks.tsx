/**
 * The Atlas Bucks planner, built as a dashboard in the same shell as the rent calculator: a top bar, a control
 * sidebar, a headline answer with its chart and metric band, then the extras. On phones the answer comes first,
 * then the plan, then the extras.
 */
import { ArrowRight, Check, Coins, Gift, Layers, Plus, Rocket, SlidersHorizontal, TrendingUp, Undo2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AD_INTERVAL_MINUTES, BUCKS_PER_AD, BUCKS_RATE, LOGIN_BASE, LOGIN_CYCLE_DAYS, LOGIN_MILESTONES, MAX_BUCKS_GOAL } from "../config/game";
import { AVG_MONTH_DAYS, MONTH_DAYS } from "../engine";
import { bucksFor, bucksValue, daysToBucks, hoursToBucks, loginBonus, loginsBy, patienceMatch, project, ratePerDollar } from "../engine/bucks";
import type { AppState } from "../models/types";
import { formatCount, formatUsdNumber } from "../utilities/money";
import { AppShell, ThemeButton } from "./app-shell";
import { Chip, Segmented, Stepper, cx } from "./ui";

type Set = (changes: Partial<AppState>) => void;
type Mode = "goal" | "period";

const GOAL_PRESETS = [100, 500, 1_000, 2_500, 5_000, 10_000];
const PERIOD_PRESETS = [7, 14, 30, 60, 90];
const MAX_PERIOD = 3650;

const dayWord = (n: number) => `${formatCount(n)} ${n === 1 ? "day" : "days"}`;
const dateIn = (daysFromToday: number) => {
  const d = new Date();
  d.setDate(d.getDate() + daysFromToday);
  return d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", year: "numeric" });
};

/** The date a (part) number of days from now, so the chart axis agrees with the finish date. */
const dateAfter = (days: number) => new Date(Date.now() + days * 86_400_000).toLocaleDateString(undefined, { month: "short", day: "numeric" });

const shortDate = (daysFromToday: number) => {
  const d = new Date();
  d.setDate(d.getDate() + daysFromToday);
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
};

/** One answer for the current settings: days to the goal, or Atlas Bucks over the period. */
function outcome(state: AppState, mode: Mode, periodDays: number, overrides: { hours?: number; explorer?: boolean } = {}) {
  const hours = overrides.hours ?? state.bucksHoursPerDay;
  const explorer = overrides.explorer ?? state.explorerClub;
  const adsPerDay = bucksFor(hours, MONTH_DAYS).day;
  if (mode === "goal") {
    const needed = Math.max(0, state.bucksGoal - state.bucksOwned);
    const run = daysToBucks(needed, state.loginDay, explorer, adsPerDay);
    return { days: needed === 0 ? 0 : run.days, earned: run.fromLogin + run.fromAds, needed };
  }
  const p = project(periodDays, state.loginDay, explorer, adsPerDay, 1);
  return { days: periodDays, earned: p.total, needed: 0 };
}

/* ------------------------------------------------------------- primitives */

function Label({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cx("font-mono text-[9.5px] uppercase tracking-[0.16em] text-subtle", className)}>{children}</p>;
}

/** A panel in the dashboard: a solid card with a ruled header. An icon tile and a gold top line match the season pass cards. */
function Card({ title, note, aside, icon, accent, children, className }: { title: ReactNode; note?: ReactNode; aside?: ReactNode; icon?: ReactNode; accent?: boolean; children: ReactNode; className?: string }) {
  return (
    <section className={cx("calc-card overflow-hidden", className)}>
      {accent ? <span aria-hidden className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-[var(--c-gold)] via-[var(--c-gold-2)] to-transparent" /> : null}
      <header className="flex items-start justify-between gap-3 border-b border-line px-5 py-4 sm:px-6">
        <div className="flex min-w-0 items-start gap-3">
          {icon ? (
            <span className="grid size-9 shrink-0 place-items-center rounded-[9px] bg-gold-soft text-gold shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--c-gold)_30%,transparent)] [&>svg]:size-4 [&>svg]:stroke-[1.8]">{icon}</span>
          ) : null}
          <div className="min-w-0">
            <h2 className="text-[14.5px] font-semibold tracking-[-0.02em] text-fg">{title}</h2>
            {note ? <p className="mt-0.5 text-[11.5px] leading-snug text-muted">{note}</p> : null}
          </div>
        </div>
        {aside ? <div className="shrink-0 pt-0.5">{aside}</div> : null}
      </header>
      <div className="p-4 sm:p-5">{children}</div>
    </section>
  );
}

/** One figure in the hero banner: a small label and a value in an inset tile. */
function HeroStat({ label, value, tone }: { label: string; value: ReactNode; tone?: boolean }) {
  return (
    <div className="min-w-0 rounded-[10px] bg-inset px-3.5 py-3 shadow-[inset_0_0_0_1px_var(--c-line)]">
      <dt className="truncate font-mono text-[9px] uppercase tracking-[0.14em] text-subtle">{label}</dt>
      <dd className={cx("mt-1.5 truncate text-[14px] font-semibold tracking-[-0.02em] tabular", tone ? "text-gold" : "text-fg")}>{value}</dd>
    </div>
  );
}

/** A numbered block in the control sidebar. */
function PlanSection({ step, title, note, children }: { step: string; title: string; note: string; children: ReactNode }) {
  return (
    <section>
      <div className="flex items-start gap-3 px-5 pb-1 pt-5">
        <span className="mt-px inline-flex h-[18px] min-w-[24px] shrink-0 items-center justify-center rounded-[3px] bg-inset px-1 font-mono text-[9.5px] font-medium tabular text-subtle shadow-[inset_0_0_0_1px_var(--c-line)]">
          {step}
        </span>
        <div className="min-w-0">
          <h3 className="text-[13px] font-semibold tracking-[-0.01em] text-fg">{title}</h3>
          <p className="mt-0.5 text-[11px] leading-snug text-muted">{note}</p>
        </div>
      </div>
      <div className="px-5 pb-4 pt-2">{children}</div>
    </section>
  );
}

/* ------------------------------------------------------------- chart */

/** Round tick values (1, 2, 5 × a power of ten) from 0 up to just past `max`. */
function niceTicks(max: number, count = 4): number[] {
  const rough = max / count;
  const mag = 10 ** Math.floor(Math.log10(Math.max(rough, 1)));
  const step = [1, 2, 5, 10].map((m) => m * mag).find((v) => v >= rough) ?? mag * 10;
  const ticks: number[] = [];
  for (let v = 0; v <= max + step * 0.999; v += step) ticks.push(v);
  return ticks;
}

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T | null>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => setWidth(el.clientWidth);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

/** `span` is how many days the chart covers: the time to the goal (can be part of a day), or the look-ahead period. */
function Chart({ state, mode, days, span, adsPerDay }: { state: AppState; mode: Mode; days: number; span: number; adsPerDay: number }) {
  const [box, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const full = useMemo(() => project(Math.max(1, days), state.loginDay, state.explorerClub, adsPerDay), [days, state.loginDay, state.explorerClub, adsPerDay]);

  const owned = state.bucksOwned;
  const showGoal = mode === "goal";
  const needed = Math.max(0, state.bucksGoal - state.bucksOwned);
  // In goal mode the chart stops at the goal, even when that is part-way through a day.
  const n = showGoal ? Math.max(span, 1 / 72) : Math.max(1, days);
  const proj = useMemo(() => {
    if (!showGoal) return full;
    // Ads alone finish the goal within the day: one ad every 20 minutes pays 2, so the balance climbs in steps.
    const adsNeeded = Math.ceil(needed / BUCKS_PER_AD);
    const adHours = AD_INTERVAL_MINUTES / 60;
    if (n <= 1 && adsNeeded > 0 && Math.abs((adsNeeded * adHours) / 24 - n) < 1e-6) {
      const points = Array.from({ length: adsNeeded + 1 }, (_, k) => ({ day: (k * adHours) / 24, total: Math.min(needed, k * BUCKS_PER_AD) }));
      return { ...full, points, markers: [], daily: [], total: needed, stepped: true };
    }
    if (n <= 1) {
      const points = Array.from({ length: 25 }, (_, i) => ({ day: (n * i) / 24, total: i === 24 ? needed : Math.min(needed, adsPerDay * ((n * i) / 24)) }));
      return { ...full, points, markers: [], daily: [], total: needed };
    }
    const points = full.points.filter((p) => p.day < n);
    points.push({ day: n, total: needed });
    const daily = [...full.daily];
    if (daily.length) daily[daily.length - 1] = needed - daily.slice(0, -1).reduce((a, b) => a + b, 0);
    return { ...full, points, daily, markers: full.markers.filter((mk) => mk.day <= n), total: needed };
  }, [showGoal, full, n, needed, adsPerDay, state.loginDay, state.explorerClub]);
  const end = owned + proj.total;
  const ticks = niceTicks(Math.max(end, showGoal ? state.bucksGoal : 0, 1));
  const top = ticks[ticks.length - 1];

  const H = width < 520 ? 170 : 190;
  // Bars are centered under their day's point, so the last one needs room to the right of the line's end.
  const m = { l: 40, r: proj.daily.length > 0 ? 36 : 12, t: 8, b: 22 };
  const iw = Math.max(1, width - m.l - m.r);
  const ih = H - m.t - m.b;
  const x = (d: number) => m.l + (d / n) * iw;
  const y = (v: number) => m.t + ih - (v / top) * ih;

  const stepped = "stepped" in proj && proj.stepped === true;
  // Stepped: hold the balance flat until each ad lands, then jump.
  const line = proj.points
    .map((p, i) => {
      const px = x(p.day).toFixed(1);
      const py = y(owned + p.total).toFixed(1);
      if (!i) return `M${px},${py}`;
      return stepped ? `L${px},${y(owned + proj.points[i - 1].total).toFixed(1)} L${px},${py}` : `L${px},${py}`;
    })
    .join(" ");
  const area = `${line} L${x(n).toFixed(1)},${y(0)} L${x(0).toFixed(1)},${y(0)} Z`;

  const barH = 34;
  // One width for every bar, narrow enough that the last (possibly partial) day's bar never touches the one before it.
  const dayW = iw / n;
  const lastFrac = Math.min(1, Math.max(0.05, n - (proj.daily.length - 1)));
  const bw = Math.max(4, Math.min(64, dayW * 0.7, dayW * lastFrac * 0.85));
  // The last bar also gives way to the one before it when its day is only a sliver.
  // The goal is reached on the last bar's day; light that bar up when it takes half a day or more of collecting.
  const finishDay = showGoal && proj.daily.length > 1 && n - (proj.daily.length - 1) >= 0.5 - 1e-9;
  const bwLast = Math.max(2, Math.min(bw, 2 * (dayW * lastFrac - bw / 2 - 1)));
  const best = Math.max(1, ...proj.daily);
  const counts = new Map<number, number>();
  proj.daily.forEach((v) => counts.set(v, (counts.get(v) ?? 0) + 1));
  const typical = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;
  const rawTicks = n <= 1 ? [0, 0.25, 0.5, 0.75, 1].map((f) => f * n) : Array.from(new Set([0, 1, 2, 3, 4].map((i) => Math.round((n * i) / 4))));
  // Drop date labels that would print on top of each other; the last one wins over its neighbour.
  const xTicks = rawTicks.reduce<number[]>((kept, d, i) => {
    if (!kept.length || x(d) - x(kept[kept.length - 1]) >= 56) kept.push(d);
    else if (i === rawTicks.length - 1) kept[kept.length - 1] = d;
    return kept;
  }, []);
  const hp = hover === null ? null : proj.points[hover];

  const onMove = (clientX: number) => {
    const rect = box.current?.getBoundingClientRect();
    if (!rect) return;
    const d = ((clientX - rect.left - m.l) / iw) * n;
    let best = 0;
    proj.points.forEach((p, i) => {
      if (Math.abs(p.day - d) < Math.abs(proj.points[best].day - d)) best = i;
    });
    setHover(best);
  };

  // On a phone the readout stays after the finger lifts; tapping anywhere else closes it.
  useEffect(() => {
    if (hover === null) return;
    const close = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setHover(null);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [hover, box]);

  const tipLeft = hp ? Math.min(Math.max(x(hp.day), 80), Math.max(80, width - 80)) : 0;

  return (
    <div>
      <div
        ref={box}
        className="relative w-full select-none"
        style={{ height: H, touchAction: "pan-y" }}
        onPointerMove={(e) => onMove(e.clientX)}
        onPointerLeave={(e) => e.pointerType === "mouse" && setHover(null)}
        onPointerDown={(e) => onMove(e.clientX)}
      >
        {width > 0 ? (
          <svg width={width} height={H} className="block overflow-visible" role="img" aria-label="Your Atlas Bucks balance day by day">
            <defs>
              <linearGradient id="bucks-fill" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor="var(--c-gold)" stopOpacity="0.28" />
                <stop offset="100%" stopColor="var(--c-gold)" stopOpacity="0" />
              </linearGradient>
            </defs>

            {ticks.map((t) => (
              <g key={t}>
                <line x1={m.l} x2={width - m.r} y1={y(t)} y2={y(t)} stroke="var(--c-line)" strokeWidth="1" />
                <text x={m.l - 10} y={y(t)} dy="0.32em" textAnchor="end" className="font-mono text-subtle" fill="currentColor" fontSize="10">
                  {formatCount(t)}
                </text>
              </g>
            ))}
            {xTicks.map((d, i) => (
              <text
                key={d}
                x={x(d)}
                y={H - 6}
                textAnchor={i === 0 ? "start" : i === xTicks.length - 1 ? "end" : "middle"}
                className="font-mono text-subtle"
                fill="currentColor"
                fontSize="10"
              >
                {n <= 1 ? (d === 0 ? "Now" : `+${formatSpan(d * 24)}`) : d === 0 ? "Today" : showGoal ? dateAfter(d) : shortDate(d - 1)}
              </text>
            ))}

            <path d={area} fill="url(#bucks-fill)" />

            {showGoal ? (
              <g>
                <line x1={m.l} x2={width - m.r} y1={y(state.bucksGoal)} y2={y(state.bucksGoal)} stroke="var(--c-gold)" strokeOpacity="0.55" strokeDasharray="5 5" />
              </g>
            ) : null}

            <line x1={m.l} x2={width - m.r} y1={y(owned)} y2={y(owned)} stroke="var(--c-accent)" strokeWidth="1.5" strokeLinecap="round" />

            <path d={line} fill="none" stroke="var(--c-gold)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
            {proj.markers.map((mk) => (
              <circle key={mk.day} cx={x(mk.day)} cy={y(owned + mk.total)} r="3.5" fill="var(--c-surface-solid)" stroke="var(--c-gold)" strokeWidth="1.5" />
            ))}
            <circle cx={x(0)} cy={y(owned)} r="4" fill="var(--c-accent)" />
            <circle cx={x(n)} cy={y(end)} r="4.5" fill="var(--c-gold)" />

            {hp ? (
              <g>
                <line x1={x(hp.day)} x2={x(hp.day)} y1={m.t} y2={y(0)} stroke="var(--c-fg)" strokeOpacity="0.2" />
                <circle cx={x(hp.day)} cy={y(owned + hp.total)} r="4.5" fill="var(--c-gold)" stroke="var(--c-fg)" strokeWidth="1.5" />
              </g>
            ) : null}
          </svg>
        ) : null}

        {hp ? (
          <div
            className="pointer-events-none absolute z-10 w-[156px] -translate-x-1/2 rounded-[8px] bg-surface-solid px-3 py-2 shadow-[0_8px_24px_-8px_rgba(0,0,0,0.6),inset_0_0_0_1px_var(--c-line-strong)]"
            style={{ left: tipLeft, top: 0 }}
          >
            <Label>{hp.day === 0 ? "Today" : n <= 1 ? `In ${formatSpan(hp.day * 24)}` : `Day ${formatCount(Math.ceil(hp.day))} · ${showGoal ? dateAfter(hp.day) : shortDate(Math.ceil(hp.day) - 1)}`}</Label>
            <p className="mt-1 text-[15px] font-semibold text-fg tabular">{formatCount(Math.round(owned + hp.total))}</p>
            <p className="text-[11px] text-muted tabular">{hp.total > 0 ? `+${formatCount(Math.round(hp.total))} earned so far` : "What you have"}</p>
            {hp.day > 0 && n > 1 && proj.daily[Math.ceil(hp.day - 1e-9) - 1] !== undefined ? (
              <p className="text-[11px] font-semibold text-gold tabular">+{formatCount(Math.round(proj.daily[Math.ceil(hp.day - 1e-9) - 1]))} that day</p>
            ) : null}
          </div>
        ) : null}
      </div>

      {proj.daily.length > 0 && width > 0 ? (
        <svg width={width} height={barH + 2} className="mt-2 block" role="img" aria-label="Atlas Bucks earned each day">
          {proj.daily.map((v, i) => {
            const day = i + 1;
            // Each bar is centered under its day's point on the line (the end of that day); the last day can be partial and ends at the goal.
            const h = Math.max(2, (v / best) * barH);
            // The last point sits at a part-day (the goal), so match by the day it falls in, not by an exact whole day.
            const active = hp !== null && hp.day > 0 && Math.ceil(hp.day - 1e-9) === day;
            const isLast = day === proj.daily.length && proj.daily.length > 1;
            // A last day that is only a sliver of a day sits on top of the bar before it: leave it out (the hover readout still has it).
            if (isLast && dayW * (n - (day - 1)) < bw / 2 + 3) return null;
            const w = isLast ? bwLast : bw;
            const finish = isLast && finishDay;
            return (
              <rect
                key={day}
                x={x(Math.min(day, n)) - w / 2}
                y={barH - h + 2}
                width={w}
                height={h}
                rx={Math.min(2, w / 2)}
                fill="var(--c-gold)"
                fillOpacity={active || finish ? 1 : v > typical ? 0.85 : 0.3}
                stroke={finish ? "var(--c-fg)" : "none"}
                strokeOpacity={0.5}
                strokeWidth={finish ? 1.5 : 0}
              />
            );
          })}
        </svg>
      ) : null}

      <div className="mt-5 flex flex-wrap items-center justify-between gap-x-5 gap-y-1.5 text-[10.5px] text-subtle tabular">
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-[2px] w-3.5 rounded-[1px] bg-accent" /> You have {formatCount(owned)}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-[2px] w-3.5 rounded-[1px] bg-gold" /> {showGoal ? "At your goal" : `Day ${formatCount(n)}`}: {formatCount(Math.round(end))}
          </span>
          {showGoal ? (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3.5 border-t border-dashed border-gold/70" /> Goal {formatCount(state.bucksGoal)}
            </span>
          ) : null}
          <span className="inline-flex items-center gap-1.5">
            <span className="size-1.5 rounded-[1px] border border-gold" /> Big login day
          </span>
        </div>
        {proj.daily.length > 0 ? (
          <span>
            {finishDay ? "Outlined bar: the day you reach it" : `Most days ${formatCount(Math.round(typical))}, best ${formatCount(Math.round(best))}`}
          </span>
        ) : null}
      </div>
    </div>
  );
}

/** The goal is met: the balance sits above the goal line, both filled in as complete. */
function DoneChart({ state }: { state: AppState }) {
  const [box, width] = useWidth<HTMLDivElement>();
  const owned = Math.max(state.bucksOwned, state.bucksGoal);
  const ticks = niceTicks(Math.max(owned, 1));
  const top = ticks[ticks.length - 1];
  const H = width < 520 ? 150 : 170;
  const m = { l: 40, r: 14, t: 12, b: 24 };
  const iw = Math.max(1, width - m.l - m.r);
  const ih = H - m.t - m.b;
  const y = (v: number) => m.t + ih - (v / top) * ih;
  const right = m.l + iw;
  return (
    <div>
      <div ref={box} className="w-full" style={{ height: H }}>
        {width > 0 ? (
          <svg width={width} height={H} className="block overflow-visible" role="img" aria-label="Your Atlas Bucks balance is above your goal">
            <defs>
              <linearGradient id="bucks-done" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor="var(--c-gold)" stopOpacity="0.3" />
                <stop offset="100%" stopColor="var(--c-gold)" stopOpacity="0.03" />
              </linearGradient>
            </defs>
            {ticks.map((t) => (
              <g key={t}>
                <line x1={m.l} x2={right} y1={y(t)} y2={y(t)} stroke="var(--c-line)" strokeWidth="1" />
                <text x={m.l - 10} y={y(t)} dy="0.32em" textAnchor="end" className="font-mono text-subtle" fill="currentColor" fontSize="10">
                  {formatCount(t)}
                </text>
              </g>
            ))}
            <text x={m.l} y={H - 6} className="font-mono text-subtle" fill="currentColor" fontSize="10">
              Today
            </text>
            <rect x={m.l} y={y(owned)} width={iw} height={y(0) - y(owned)} fill="url(#bucks-done)" />
            <line x1={m.l} x2={right} y1={y(owned)} y2={y(owned)} stroke="var(--c-gold)" strokeWidth="2" strokeLinecap="round" />
            <line x1={m.l} x2={right} y1={y(state.bucksGoal)} y2={y(state.bucksGoal)} stroke="var(--c-accent)" strokeOpacity="0.8" strokeDasharray="5 5" />
            <circle cx={right} cy={y(state.bucksGoal)} r="8" fill="var(--c-accent)" />
            <path d={`M${right - 3.5},${y(state.bucksGoal)} l2.5,2.5 l5,-5.5`} fill="none" stroke="#04140f" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        ) : null}
      </div>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[10.5px] text-subtle tabular">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-[2px] w-3.5 rounded-[1px] bg-gold" /> You have {formatCount(state.bucksOwned)}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3.5 border-t border-dashed border-accent/80" /> Goal {formatCount(state.bucksGoal)} · complete
        </span>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------- result */

/** The current time, refreshed every 20 seconds. */
function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 20_000);
    return () => window.clearInterval(id);
  }, []);
  return now;
}

const dateFmt: Intl.DateTimeFormatOptions = { weekday: "short", month: "short", day: "numeric", year: "numeric" };

function formatSpan(hours: number): string {
  const mins = Math.max(1, Math.round(hours * 60));
  const d = Math.floor(mins / 1440);
  const h = Math.floor((mins % 1440) / 60);
  const m = mins % 60;
  if (d > 0) return h > 0 ? `${d}d ${h}h` : `${d}d`;
  if (h > 0) return m > 0 ? `${h}h ${m}m` : `${h}h`;
  return `${m}m`;
}

/** The hero banner: the one answer for the current plan, with its progress bar and four key figures. */
function ResultHero({ state, mode, periodDays }: { state: AppState; mode: Mode; periodDays: number }) {
  const adsPerDay = bucksFor(state.bucksHoursPerDay, MONTH_DAYS).day;
  const out = outcome(state, mode, periodDays);
  useNow(); // re-renders every 20 seconds so the countdown keeps up
  // The finish time is fixed when the plan is set (or changed), so it holds still while the clock ticks.
  const plan = useMemo(() => {
    // Within one day's ads the wait is simply one ad every 20 minutes; longer plans spread the ads across each day.
    const adsNeeded = Math.ceil(out.needed / BUCKS_PER_AD);
    const hours = adsNeeded <= bucksFor(state.bucksHoursPerDay, MONTH_DAYS).adsPerDay ? (adsNeeded * AD_INTERVAL_MINUTES) / 60 : hoursToBucks(out.needed, state.loginDay, state.explorerClub, adsPerDay);
    return { hours, eta: new Date(Date.now() + hours * 3_600_000) };
  }, [out.needed, state.loginDay, state.explorerClub, adsPerDay]);
  const { eta, hours: planHours } = plan;
  const step = AD_INTERVAL_MINUTES / 60;
  const etaHours = Math.ceil(Math.max(0, (eta.getTime() - Date.now()) / 3_600_000) / step - 1e-9) * step;
  const done = mode === "goal" && out.needed === 0;
  const days = Math.max(1, out.days);
  const proj = useMemo(() => project(days, state.loginDay, state.explorerClub, adsPerDay, 1), [days, state.loginDay, state.explorerClub, adsPerDay]);
  const months = days >= 2 * AVG_MONTH_DAYS ? ` · ${(days / AVG_MONTH_DAYS).toFixed(1)} months` : "";

  const headline = mode === "goal" ? (done ? "Reached" : dayWord(out.days)) : formatCount(out.earned);
  const eyebrow = mode === "goal" ? (done ? `Goal of ${formatCount(state.bucksGoal)}` : `Until you have ${formatCount(state.bucksGoal)}`) : `Atlas Bucks in ${dayWord(periodDays)}`;
  const foot =
    mode === "goal"
      ? done
        ? `You have ${formatCount(state.bucksOwned)}, ${formatCount(state.bucksOwned - state.bucksGoal)} over.`
        : `Ready on ${eta.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", year: "numeric" })}${months}`
      : `You would have ${formatCount(state.bucksOwned + out.earned)} by ${dateIn(periodDays - 1)}.`;

  const goalMode = mode === "goal";
  // Logins that land before the goal is reached cover part of it; ads (2 each) cover the rest.
  const goalLogin = goalMode ? Math.min(out.needed, loginsBy(planHours, state.loginDay, state.explorerClub)) : 0;
  const shownAds = goalMode ? out.needed - goalLogin : proj.ads;
  const shownLogin = goalMode ? goalLogin : proj.login;
  const goalPct = goalMode ? Math.min(100, Math.round((state.bucksOwned / Math.max(1, state.bucksGoal)) * 100)) : 0;
  const share = Math.max(1, shownLogin + shownAds);
  const loginPct = Math.round((shownLogin / share) * 100);

  return (
    <section className="calc-card hero tone-srb animate-fade-in overflow-hidden p-5 sm:p-6">
      <span aria-hidden className="absolute inset-x-0 top-0 z-10 h-[2px] bg-gradient-to-r from-[var(--c-gold)] via-[var(--c-gold-2)] to-transparent" />
      <div className="relative z-10">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="inline-flex items-center gap-2">
            <span className="live-dot" />
            <Label className="text-muted">{goalMode ? "Days to your goal" : "Earned over time"}</Label>
          </span>
          <Label>{eyebrow}</Label>
        </div>

        {done ? (
          <>
            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-3">
              <span className="grid size-12 shrink-0 place-items-center rounded-full bg-gradient-to-b from-[var(--c-gold)] to-[var(--c-gold-2)] text-[#1a1304] shadow-[0_10px_24px_-10px_var(--c-gold)]">
                <Check className="size-6" strokeWidth={2.8} />
              </span>
              <div className="min-w-0">
                <p className="text-[40px] font-semibold leading-none tracking-[-0.05em] text-fg sm:text-[52px]">Goal reached</p>
                <p className="mt-2 text-[12.5px] leading-snug text-muted">{foot}</p>
              </div>
            </div>
            <div className="mt-5 h-1.5 overflow-hidden rounded-full bg-[var(--c-line-strong)]">
              <div className="h-full w-full rounded-full bg-gradient-to-r from-[var(--c-gold)] to-[var(--c-gold-2)]" />
            </div>
            <dl className="mt-5 grid grid-cols-3 gap-2">
              <HeroStat label="You have" value={formatCount(state.bucksOwned)} />
              <HeroStat label="Goal" value={formatCount(state.bucksGoal)} />
              <HeroStat label="Over by" value={formatCount(state.bucksOwned - state.bucksGoal)} tone />
            </dl>
          </>
        ) : (
          <>
            <div className="mt-4 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between sm:gap-8">
              <div className="min-w-0 flex-1">
                <p key={`${mode}-${headline}`} className="animate-num tone-text w-fit max-w-full break-all text-[50px] font-semibold leading-[0.9] tracking-[-0.05em] tabular sm:text-[68px]">
                  {headline}
                </p>
                <p className="mt-2.5 text-[12.5px] leading-snug text-muted sm:text-[13px]">{foot}</p>
              </div>
              <dl className="grid shrink-0 grid-cols-2 gap-2 sm:w-[320px] lg:w-[344px]">
                <HeroStat label="From login" value={formatCount(shownLogin)} />
                <HeroStat label="From ads" value={formatCount(shownAds)} />
                {goalMode ? (
                  <>
                    <HeroStat label="Time to goal" value={formatSpan(etaHours)} tone />
                    <HeroStat label="Ready on" value={eta.toLocaleDateString(undefined, dateFmt)} />
                  </>
                ) : (
                  <>
                    <HeroStat label="Per day" value={formatCount(Math.round(proj.total / days))} tone />
                    <HeroStat label="At the end" value={formatCount(state.bucksOwned + out.earned)} />
                  </>
                )}
              </dl>
            </div>

            {goalMode ? (
              <>
                <div className="mt-5 flex items-center justify-between gap-3 text-[11.5px] text-subtle">
                  <span><span className="font-semibold text-fg tabular">{formatCount(state.bucksOwned)} of {formatCount(state.bucksGoal)} AB</span> in your balance</span>
                  <span className="font-semibold text-gold tabular">{goalPct}%</span>
                </div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[var(--c-line-strong)]">
                  <div className="h-full rounded-full bg-gradient-to-r from-[var(--c-gold)] to-[var(--c-gold-2)] transition-[width] duration-500" style={{ width: `${Math.max(2, goalPct)}%` }} />
                </div>
              </>
            ) : (
              <>
                <div className="mt-5 flex h-1.5 gap-[2px] overflow-hidden rounded-full bg-[var(--c-line-strong)]">
                  <span className="h-full rounded-full bg-gradient-to-r from-[var(--c-gold)] to-[var(--c-gold-2)]" style={{ width: `${loginPct}%` }} />
                  <span className="h-full flex-1 rounded-full bg-gradient-to-r from-[var(--c-accent)] to-[var(--c-accent-2)]" />
                </div>
                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-subtle tabular">
                  <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full bg-gold" /> Login {loginPct}%</span>
                  <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full bg-accent" /> Ads {100 - loginPct}%</span>
                </div>
              </>
            )}
          </>
        )}
      </div>
    </section>
  );
}

function Result({ state, mode, periodDays }: { state: AppState; mode: Mode; periodDays: number }) {
  const adsPerDay = bucksFor(state.bucksHoursPerDay, MONTH_DAYS).day;
  const out = outcome(state, mode, periodDays);
  // The finish time is fixed when the plan is set (or changed), so it holds still while the clock ticks.
  const plan = useMemo(() => {
    // Within one day's ads the wait is simply one ad every 20 minutes; longer plans spread the ads across each day.
    const adsNeeded = Math.ceil(out.needed / BUCKS_PER_AD);
    const hours = adsNeeded <= bucksFor(state.bucksHoursPerDay, MONTH_DAYS).adsPerDay ? (adsNeeded * AD_INTERVAL_MINUTES) / 60 : hoursToBucks(out.needed, state.loginDay, state.explorerClub, adsPerDay);
    return { hours, eta: new Date(Date.now() + hours * 3_600_000) };
  }, [out.needed, state.loginDay, state.explorerClub, adsPerDay]);
  const { hours: planHours } = plan;
  const done = mode === "goal" && out.needed === 0;
  const days = Math.max(1, out.days);
  const proj = useMemo(() => project(days, state.loginDay, state.explorerClub, adsPerDay, 1), [days, state.loginDay, state.explorerClub, adsPerDay]);

  const perDay = Math.round(proj.total / days);
  const adsPerDayCount = bucksFor(state.bucksHoursPerDay, MONTH_DAYS).adsPerDay;
  // Goal mode stops at the goal, which can be part-way through a day: count only the ads watched until then.
  const goalMode = mode === "goal";
  // Logins that land before the goal is reached cover part of it; ads (2 each) cover the rest.
  const goalLogin = goalMode ? Math.min(out.needed, loginsBy(planHours, state.loginDay, state.explorerClub)) : 0;
  const adsToWatch = goalMode ? Math.ceil((out.needed - goalLogin) / BUCKS_PER_AD) : adsPerDayCount * days;
  const shownAds = goalMode ? out.needed - goalLogin : proj.ads;
  const shownLogin = goalMode ? goalLogin : proj.login;
  const overGoal = Math.max(0, shownAds + shownLogin - out.needed);
  // A big login day only counts if it lands before the goal is reached.
  const bigList = goalMode ? proj.markers.filter((mk) => mk.day * 24 <= planHours + 1e-6) : proj.markers;
  const bigDays = bigList.length;
  const bigExtra = bigList.reduce((sum, mk) => sum + mk.bucks - LOGIN_BASE[state.explorerClub ? "explorer" : "free"], 0);
  const details: { label: string; value: string; sub: string }[] =
    mode === "goal"
      ? [
          { label: "Still needed", value: formatCount(out.needed), sub: `${formatCount(state.bucksGoal)} goal − ${formatCount(state.bucksOwned)} you have` },
          { label: "Ads to watch", value: formatCount(adsToWatch), sub: `${formatCount(shownAds)} from ads` },
          { label: "Over the goal by", value: formatCount(overGoal), sub: "Left over at the end" },
          { label: "Big login days", value: formatCount(bigDays), sub: bigDays ? `+${formatCount(bigExtra)} extra` : "None before your goal" },
          { label: "Per week", value: formatCount(perDay * 7), sub: "At this pace" },
          { label: "Per day", value: formatCount(perDay), sub: `${formatCount(Math.round(proj.ads / days))} ads + ${formatCount(Math.round(proj.login / days))} login` },
        ]
      : [
          { label: "You will earn", value: formatCount(out.earned), sub: `In ${dayWord(periodDays)}` },
          { label: "You will have", value: formatCount(state.bucksOwned + out.earned), sub: `${formatCount(state.bucksOwned)} now + ${formatCount(out.earned)}` },
          { label: "Ads to watch", value: formatCount(adsToWatch), sub: `${formatCount(adsToWatch * BUCKS_PER_AD)} from ads` },
          { label: "Big login days", value: formatCount(bigDays), sub: bigDays ? `+${formatCount(bigExtra)} extra` : "None in this time" },
          { label: "Per week", value: formatCount(perDay * 7), sub: "At this pace" },
          { label: "Per day", value: formatCount(perDay), sub: `${formatCount(Math.round(proj.ads / days))} ads + ${formatCount(Math.round(proj.login / days))} login` },
        ];

  return (
    <>

      <Card
        title={done ? "Your balance" : "Balance over time"}
        note={done ? "Your goal line and your balance today." : goalMode ? "Day by day, up to your goal." : `Day by day, over ${dayWord(periodDays)}.`}
        aside={<Chip tone="gold">{done ? "Goal complete" : goalMode ? `${formatCount(state.bucksGoal)} goal` : `+${formatCount(out.earned)} AB`}</Chip>}
        icon={<TrendingUp />}
        accent
        className="tone-srb"
      >
        {done ? <DoneChart state={state} /> : <Chart state={state} mode={mode} days={days} span={mode === "goal" ? planHours / 24 : days} adsPerDay={adsPerDay} />}
      </Card>

      {!done ? (
        <>
          <section aria-label="Plan details" className="calc-card tone-srb overflow-hidden">
            <header className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5 sm:px-6">
              <div className="flex min-w-0 items-center gap-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-[9px] bg-gold-soft text-gold shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--c-gold)_30%,transparent)]">
                  <Layers className="size-4" strokeWidth={1.8} />
                </span>
                <div className="min-w-0">
                  <Label>Breakdown</Label>
                  <h2 className="text-[14.5px] font-semibold tracking-[-0.02em] text-fg">Plan details</h2>
                </div>
              </div>
              <Chip tone="gold">{goalMode ? `${formatCount(state.bucksGoal)} AB goal` : dayWord(periodDays)}</Chip>
            </header>
            <dl className="grid grid-cols-2 gap-px bg-[var(--c-line)] sm:grid-cols-3">
              {details.map((d) => (
                <div key={d.label} className="min-w-0 bg-[var(--c-surface-solid)] px-4 py-4">
                  <dt className="font-mono text-[9px] uppercase tracking-[0.15em] text-subtle">{d.label}</dt>
                  <dd className="mt-1.5 text-[15px] font-semibold tracking-[-0.02em] text-fg tabular">{d.value}</dd>
                  <p className="mt-1 text-[10.5px] leading-snug text-subtle">{d.sub}</p>
                </div>
              ))}
            </dl>
          </section>

          <p className="px-1 text-[11px] leading-relaxed text-subtle">
            {mode === "goal"
              ? "It counts the days to your goal, adding each day's login bonus and every ad you watch, minus what you already have."
              : "It totals what the login bonus and your ads pay over the days you pick, and your balance at the end."}
          </p>
        </>
      ) : null}
    </>
  );
}

/* ------------------------------------------------------------- plan + log */

const packMoney = (n: number) => `$${n.toLocaleString("en-US", { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })}`;

/** "Your patience just saved you $X": the pack the goal would have cost, crossed out. */
function PatienceCard({ state }: { state: AppState }) {
  const match = useMemo(() => patienceMatch(state.bucksGoal), [state.bucksGoal]);
  const out = outcome(state, "goal", 0);
  if (!match || out.needed === 0) return null;
  const { pack, count, saved } = match;
  const detail = `${count > 1 ? `${formatCount(count)} × the ${formatCount(pack.bucks)} AB pack` : `The ${formatCount(pack.bucks)} AB pack`}, earned free in ${dayWord(Math.max(1, out.days))}`;
  return (
    <section className="calc-card hero tone-srb animate-fade-in overflow-hidden p-5" aria-label={`Your patience just saved you ${packMoney(saved)}!`}>
      <span aria-hidden className="absolute inset-x-0 top-0 z-10 h-[2px] bg-gradient-to-r from-[var(--c-gold)] via-[var(--c-gold-2)] to-transparent" />
      <div className="relative z-10 flex items-center gap-4 sm:gap-5">
        <div className="patience-pack" aria-hidden="true">
          <span className="text-[14px] font-semibold leading-none tracking-[-0.02em] text-muted tabular">{formatCount(pack.bucks)}</span>
          <Label className="mt-1">AB</Label>
          {count > 1 ? (
            <span className="absolute -right-2 -top-2 rounded-[4px] bg-surface-solid px-2 py-0.5 text-[10.5px] font-semibold text-fg shadow-[inset_0_0_0_1px_var(--c-line-strong)] tabular">×{formatCount(count)}</span>
          ) : null}
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="patience-x" fill="none" strokeLinecap="round">
            <path pathLength="1" d="M8 8 L92 92" />
            <path pathLength="1" d="M92 8 L8 92" style={{ animationDelay: "0.5s" }} />
          </svg>
        </div>
        <div className="min-w-0">
          <Label>Your patience just saved you</Label>
          <p key={saved} className="animate-num mt-1 text-[30px] font-semibold leading-none tracking-[-0.045em] text-gold tabular sm:text-[38px]">
            {packMoney(saved)}
          </p>
          <p className="mt-2 text-[11px] leading-snug text-subtle">{detail}</p>
        </div>
      </div>
    </section>
  );
}

function Pill({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cx(
        "rounded-full px-2.5 py-1 text-[11.5px] font-semibold transition-all tabular active:scale-95",
        active ? "bg-gold-soft text-gold shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--c-gold)_45%,transparent)]" : "text-muted shadow-[inset_0_0_0_1px_var(--c-line)] hover:text-fg",
      )}
    >
      {children}
    </button>
  );
}

function ActionButton({ onClick, primary, title, sub, icon }: { onClick: () => void; primary?: boolean; title: ReactNode; sub: string; icon: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cx(
        "flex min-w-0 flex-1 items-center gap-2.5 rounded-[10px] px-3 py-3 text-left transition-all duration-150 focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none active:scale-[0.98]",
        primary
          ? "bg-gradient-to-b from-[var(--c-gold)] to-[var(--c-gold-2)] text-on-tone shadow-[0_10px_24px_-14px_var(--c-gold)] hover:brightness-[1.04]"
          : "bg-inset text-fg shadow-[inset_0_0_0_1px_var(--c-line)] hover:bg-elevated hover:shadow-[inset_0_0_0_1px_var(--c-line-strong)]",
      )}
    >
      <span className={cx("grid size-8 shrink-0 place-items-center rounded-[8px]", primary ? "bg-black/10" : "bg-gold-soft text-gold")}>{icon}</span>
      <span className="min-w-0">
        <span className="block text-[14.5px] font-semibold leading-tight tracking-[-0.02em] tabular">{title}</span>
        <span className={cx("block truncate text-[10.5px] leading-snug", primary ? "opacity-65" : "text-subtle")}>{sub}</span>
      </span>
    </button>
  );
}

/** A label and a control, with a hairline above every row but the first. */
function Line({ label, sub, children }: { label: string; sub?: string; children: ReactNode }) {
  return (
    <div className="flex min-h-[50px] items-center justify-between gap-3 border-t border-line py-2 first:border-t-0">
      <div className="min-w-0">
        <p className="text-[12.5px] font-medium leading-tight text-fg">{label}</p>
        {sub ? <p className="mt-0.5 truncate text-[10.5px] text-subtle tabular">{sub}</p> : null}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

function PlanPanel({ state, set, mode, periodDays, setPeriodDays }: { state: AppState; set: Set; mode: Mode; periodDays: number; setPeriodDays: (n: number) => void }) {
  const [history, setHistory] = useState<{ bucksOwned: number; loginDay: number }[]>([]);
  const ads = bucksFor(state.bucksHoursPerDay, MONTH_DAYS);
  // The login day set is today's, already collected, so the button logs the next day's bonus.
  const nextDay = state.loginDay === LOGIN_CYCLE_DAYS ? 1 : state.loginDay + 1;
  const daily = loginBonus(nextDay, state.explorerClub);
  const baseOutcome = outcome(state, mode, periodDays);
  const withExplorer = outcome(state, mode, periodDays, { explorer: true });
  const explorerGain = mode === "goal" ? baseOutcome.days - withExplorer.days : withExplorer.earned - baseOutcome.earned;
  const apply = (changes: Partial<AppState>) => {
    setHistory((h) => [...h.slice(-49), { bucksOwned: state.bucksOwned, loginDay: state.loginDay }]);
    set(changes);
  };
  const undo = () => {
    const last = history[history.length - 1];
    if (!last) return;
    setHistory(history.slice(0, -1));
    set(last);
  };

  return (
    <>
      <div className="flex items-start justify-between gap-3 px-5 pb-3 pt-5">
        <div>
          <Label>Control panel</Label>
          <h2 className="mt-1.5 text-[15px] font-semibold tracking-[-0.02em] text-fg">Your plan</h2>
        </div>
        <span className="grid size-8 shrink-0 place-items-center rounded-[6px] bg-inset text-gold shadow-[inset_0_0_0_1px_var(--c-line)]">
          <Coins className="size-4" strokeWidth={1.7} />
        </span>
      </div>

      <div className="divide-y divide-line border-t border-line">
        <section className="px-5 py-5">
          <div className="flex items-end justify-between gap-3">
            <div>
              <Label>Your balance</Label>
              <p key={state.bucksOwned} className="animate-num mt-1.5 flex items-baseline gap-2 text-[30px] font-semibold leading-none tracking-[-0.045em] text-fg tabular">
                {formatCount(state.bucksOwned)}
                <Coins className="size-3.5 text-gold" />
              </p>
            </div>
            <button
              type="button"
              onClick={undo}
              disabled={history.length === 0}
              className="inline-flex h-8 items-center gap-1.5 rounded-[6px] px-2.5 text-[11.5px] font-medium text-muted transition-colors hover:text-fg hover:shadow-[inset_0_0_0_1px_var(--c-line)] disabled:pointer-events-none disabled:opacity-35"
            >
              <Undo2 className="size-3.5" /> Undo
            </button>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <ActionButton
              primary
              onClick={() => apply({ bucksOwned: Math.min(MAX_BUCKS_GOAL, state.bucksOwned + BUCKS_PER_AD) })}
              icon={<Plus className="size-3.5" strokeWidth={2.5} />}
              title={`+${BUCKS_PER_AD}`}
              sub="Watched an ad"
            />
            <ActionButton
              onClick={() => apply({ bucksOwned: Math.min(MAX_BUCKS_GOAL, state.bucksOwned + daily), loginDay: nextDay })}
              icon={<Gift className="size-3.5" />}
              title={`+${formatCount(daily)}`}
              sub={`Next daily · day ${nextDay}`}
            />
          </div>
        </section>

        {!state.explorerClub && explorerGain > 0 ? (
          <section className="px-5 py-4">
            <button
              type="button"
              onClick={() => set({ explorerClub: true })}
              className="group flex w-full items-center gap-3 rounded-[10px] bg-[linear-gradient(135deg,color-mix(in_oklab,var(--c-gold)_14%,transparent),transparent_70%)] px-3 py-3 text-left shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--c-gold)_38%,transparent)] transition-all hover:shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--c-gold)_70%,transparent),0_10px_24px_-18px_var(--c-gold)] focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none"
            >
              <span className="grid size-8 shrink-0 place-items-center rounded-[8px] bg-gold-soft text-gold shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--c-gold)_30%,transparent)]">
                <Gift className="size-4" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[12.5px] font-semibold leading-tight tracking-[-0.015em] text-fg">Join Explorer Club</span>
                <span className="mt-0.5 block truncate text-[10.5px] text-muted">{LOGIN_BASE.explorer} AB a day login</span>
              </span>
              <Chip tone="gold">{mode === "goal" ? `${formatCount(explorerGain)} d sooner` : `+${formatCount(explorerGain)}`}</Chip>
            </button>
          </section>
        ) : null}

        <PlanSection step="01" title="Account" note="Your daily login bonus rate.">
          <Segmented
            label="Account type"
            size="sm"
            value={state.explorerClub ? "explorer" : "free"}
            onChange={(v) => set({ explorerClub: v === "explorer" })}
            options={[
              { value: "free", label: `Free · ${LOGIN_BASE.free}/day` },
              { value: "explorer", label: `Explorer · ${LOGIN_BASE.explorer}/day` },
            ]}
          />
        </PlanSection>

        <PlanSection step="02" title={mode === "goal" ? "Goal" : "Look ahead"} note={mode === "goal" ? "The Atlas Bucks you want to reach." : "How many days to project."}>
          <div className="flex items-center justify-between gap-3">
            <Label>{mode === "goal" ? "Target" : "Days"}</Label>
            {mode === "goal" ? (
              <Stepper label="Atlas Bucks goal" value={state.bucksGoal} onChange={(bucksGoal) => set({ bucksGoal })} min={1} max={MAX_BUCKS_GOAL} step={BUCKS_PER_AD} />
            ) : (
              <Stepper label="Days to look ahead" value={periodDays} onChange={setPeriodDays} min={1} max={MAX_PERIOD} suffix="d" />
            )}
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {mode === "goal"
              ? GOAL_PRESETS.map((p) => (
                  <Pill key={p} active={state.bucksGoal === p} onClick={() => set({ bucksGoal: p })}>
                    {formatCount(p)}
                  </Pill>
                ))
              : PERIOD_PRESETS.map((p) => (
                  <Pill key={p} active={periodDays === p} onClick={() => setPeriodDays(p)}>
                    {p} days
                  </Pill>
                ))}
          </div>
        </PlanSection>

        <PlanSection step="03" title="Ad time and login" note="How much time you put in each day.">
          <div>
            <Line label="Balance" sub="Fix it if it drifts">
              <Stepper label="Atlas Bucks you have now" value={state.bucksOwned} onChange={(bucksOwned) => set({ bucksOwned })} min={0} max={MAX_BUCKS_GOAL} step={BUCKS_PER_AD} />
            </Line>
            <Line label="Ad time" sub={`${formatCount(ads.adsPerDay)} ads a day · 1 per ${AD_INTERVAL_MINUTES} min`}>
              <Stepper label="Hours a day you watch the Atlas Bucks ad" value={state.bucksHoursPerDay} onChange={(bucksHoursPerDay) => set({ bucksHoursPerDay })} min={0} max={24} decimals={1} suffix="h" />
            </Line>
            <Line label="Login day" sub={`Day ${state.loginDay} of ${LOGIN_CYCLE_DAYS} · collected today`}>
              <Stepper label="Login bonus day (1 to 90)" value={state.loginDay} onChange={(loginDay) => set({ loginDay })} min={1} max={LOGIN_CYCLE_DAYS} suffix={`/ ${LOGIN_CYCLE_DAYS}`} />
            </Line>
          </div>
        </PlanSection>

      </div>
    </>
  );
}

/* ------------------------------------------------------------- insights */

/** The saving card is built but switched off for now. */
const SHOW_SAVING = false;

/** Converting $1 in game gives 25, 33 or 40 Atlas Bucks, so collecting them free saves that many dollars of converting. */
function Saving({ state, mode, periodDays }: { state: AppState; mode: Mode; periodDays: number }) {
  const out = outcome(state, mode, periodDays);
  const amount = mode === "goal" ? Math.max(state.bucksGoal, state.bucksOwned) : state.bucksOwned + out.earned;
  const current = ratePerDollar(new Date());
  const rows = [
    { label: "Any time", rate: BUCKS_RATE.base, note: "Dollars you skip converting at the normal rate" },
    { label: "After the last Thursday", rate: BUCKS_RATE.monthEnd, note: "Each month, after the last SRB event" },
    { label: "December", rate: BUCKS_RATE.december, note: "After the last Thursday in December" },
  ];
  return (
    <Card title="Your saving" note="Every Atlas Buck you collect is a dollar you do not have to convert." aside={<Label>{formatCount(amount)} AB</Label>}>
      <div className="divide-y divide-line">
        {rows.map((r) => (
          <div key={r.label} className="flex items-center justify-between gap-3 py-2.5 first:pt-0">
            <div className="min-w-0">
              <p className="text-[12.5px] font-medium leading-tight text-fg">
                {r.label} · $1 = {r.rate} AB
              </p>
              <p className="mt-0.5 truncate text-[10.5px] text-subtle">{r.note}</p>
            </div>
            <div className="flex items-center gap-2">
              {r.rate === current ? <Chip tone="accent">Now</Chip> : null}
              <p className="text-[13px] font-semibold text-fg tabular">{formatUsdNumber(bucksValue(amount, r.rate))}</p>
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}

/** Ways to get there sooner, as side-by-side tiles. */
function Levers({ state, mode, periodDays }: { state: AppState; mode: Mode; periodDays: number }) {
  const base = outcome(state, mode, periodDays);
  const options: { title: string; sub: string; icon: ReactNode; result: ReturnType<typeof outcome> }[] = [];
  if (state.bucksHoursPerDay < 24) options.push({ title: "Watch every ad", sub: "24 h a day · 72 ads", icon: <Rocket className="size-4" />, result: outcome(state, mode, periodDays, { hours: 24 }) });
  if (state.bucksHoursPerDay <= 22) options.push({ title: "Two more hours a day", sub: `${state.bucksHoursPerDay + 2} h · 6 more ads`, icon: <Plus className="size-4" />, result: outcome(state, mode, periodDays, { hours: state.bucksHoursPerDay + 2 }) });
  const gain = (r: ReturnType<typeof outcome>) => (mode === "goal" ? base.days - r.days : r.earned - base.earned);
  const rows = options.map((o) => ({ ...o, gain: gain(o.result) })).filter((o) => o.gain > 0);
  const hidden = mode === "goal" && base.needed === 0;
  if (hidden || rows.length === 0) return null;
  return (
    <Card title="What would get you there sooner" note="Small changes to your daily habit." aside={<Chip tone="gold">Speed it up</Chip>} icon={<Rocket />} accent className="tone-srb">
      <div className="grid gap-3 sm:grid-cols-2">
        {rows.map((o) => (
          <div key={o.title} className="rounded-[10px] bg-inset p-4 shadow-[inset_0_0_0_1px_var(--c-line)]">
            <div className="flex items-center justify-between gap-2">
              <span className="grid size-8 place-items-center rounded-[8px] bg-gold-soft text-gold shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--c-gold)_30%,transparent)]">{o.icon}</span>
              <Chip tone="gold">{mode === "goal" ? `${formatCount(o.gain)} ${o.gain === 1 ? "day" : "days"} sooner` : `+${formatCount(o.gain)}`}</Chip>
            </div>
            <p className="mt-3 text-[13.5px] font-semibold leading-tight tracking-[-0.02em] text-fg">{o.title}</p>
            <p className="mt-1 text-[11px] text-subtle">{o.sub}</p>
          </div>
        ))}
      </div>
    </Card>
  );
}

/** Where you are in the 90-day login cycle, and the big days still to come. */
function LoginCycle({ state }: { state: AppState }) {
  const explorer = state.explorerClub;
  const day = state.loginDay;
  const pct = (d: number) => `${(d / LOGIN_CYCLE_DAYS) * 100}%`;
  // The next big day after the one already collected today.
  let next: { day: number; bucks: number; inDays: number } | null = null;
  for (let k = 1; k <= LOGIN_CYCLE_DAYS && !next; k++) {
    const d = ((day - 1 + k) % LOGIN_CYCLE_DAYS) + 1;
    const m = LOGIN_MILESTONES.find((x) => x.day === d);
    if (m) next = { day: d, bucks: explorer ? m.explorer : m.free, inDays: k };
  }
  return (
    <Card
      title={`Day ${day} of ${LOGIN_CYCLE_DAYS}`}
      note="Login bonus · collected today"
      icon={<Gift />}
      accent
      className="tone-srb"
      aside={
        next ? (
          <div className="text-right">
            <Label>Next big day</Label>
            <p className="mt-1 text-[12.5px] font-semibold text-gold tabular">
              Day {next.day} · +{formatCount(next.bucks)}
            </p>
            <p className="text-[10px] text-subtle">
              {next.inDays === 1 ? "Tomorrow" : `In ${formatCount(next.inDays)} days`} · {dateIn(next.inDays)}
            </p>
          </div>
        ) : undefined
      }
    >
      <div className="relative h-5">
        <div className="absolute inset-x-0 top-1/2 h-[3px] -translate-y-1/2 rounded-[2px] bg-inset shadow-[inset_0_0_0_1px_var(--c-line)]" />
        <div className="absolute left-0 top-1/2 h-[3px] -translate-y-1/2 rounded-[2px] bg-gold" style={{ width: pct(day) }} />
        {LOGIN_MILESTONES.map((m) => {
          const reached = m.day <= day;
          const isNext = next?.day === m.day;
          return (
            <span
              key={m.day}
              className={cx(
                "absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-[2px] border",
                reached ? "border-gold bg-gold" : isNext ? "border-gold bg-surface-solid shadow-[0_0_0_3px_var(--c-gold-soft)]" : "border-line-strong bg-surface-solid",
              )}
              style={{ left: pct(m.day) }}
            />
          );
        })}
        <span className="absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-[3px] border-2 border-surface-solid bg-accent" style={{ left: pct(day) }} />
      </div>

      <div className="mt-5 grid grid-cols-5 gap-1.5">
        {LOGIN_MILESTONES.map((m) => {
          const reached = m.day <= day;
          const isNext = next?.day === m.day;
          return (
            <div
              key={m.day}
              className={cx(
                "rounded-[6px] px-1.5 py-2 text-center shadow-[inset_0_0_0_1px_var(--c-line)]",
                isNext ? "bg-gold-soft shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--c-gold)_40%,transparent)]" : "bg-inset",
                reached && "opacity-50",
              )}
            >
              <Label>Day {m.day}</Label>
              <p className={cx("mt-1 text-[13px] font-semibold tracking-[-0.02em] tabular", isNext ? "text-gold" : "text-fg")}>{formatCount(explorer ? m.explorer : m.free)}</p>
            </div>
          );
        })}
      </div>
      <p className="mt-3 text-[10.5px] text-subtle">
        Every other day pays {formatCount(LOGIN_BASE[explorer ? "explorer" : "free"])} AB. After day {LOGIN_CYCLE_DAYS} the cycle starts over.
      </p>
    </Card>
  );
}

/* ------------------------------------------------------------- page */

export function BucksPage({ state, set, dark, onToggleTheme }: { state: AppState; set: Set; dark: boolean; onToggleTheme: () => void }) {
  const [mode, setMode] = useState<Mode>("goal");
  const [periodDays, setPeriodDays] = useState(30);
  // Phones show one screen at a time: the result, the plan inputs or the extra details.
  const [view, setView] = useState<"result" | "plan" | "details">("result");
  const pick = (next: typeof view) => {
    setView(next);
    window.scrollTo({ top: 0 });
  };
  const ads = bucksFor(state.bucksHoursPerDay, MONTH_DAYS);
  // The live answer for the floating bar, so it stays in view while the plan is edited.
  const result = outcome(state, mode, periodDays);
  const goalDone = mode === "goal" && result.needed === 0;
  const barLabel = mode === "goal" ? (goalDone ? `Goal of ${formatCount(state.bucksGoal)} AB` : `To ${formatCount(state.bucksGoal)} AB`) : `In ${dayWord(periodDays)}`;
  const barValue = mode === "goal" ? (goalDone ? "Goal reached" : dayWord(result.days)) : `+${formatCount(result.earned)} AB`;
  const barHidden = view === "result";
  // Tints the page background amber (see index.css) while this page is open.
  useEffect(() => {
    document.body.classList.add("bucks-page");
    return () => document.body.classList.remove("bucks-page");
  }, []);
  return (
    <AppShell page="bucks" dark={dark} onToggleTheme={onToggleTheme}>
      <main className="w-full pb-24 lg:pb-10">
        <div className="calc-shell calc-shell-full tone-srb">

          <div className="mx-auto w-full max-w-[1320px]">
          {/* Top bar: the page name, a live summary of the plan and the mode switch. Phones keep it compact. */}
          <header className="flex flex-wrap items-center justify-between gap-3 px-4 py-4 sm:gap-4 sm:px-6">
            <div className="flex min-w-0 items-center gap-3.5">
              <span className="grid size-10 shrink-0 place-items-center rounded-[10px] bg-gold-soft text-gold shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--c-gold)_30%,transparent)]">
                <Coins className="size-[18px]" strokeWidth={1.8} />
              </span>
              <div className="min-w-0">
                <Label>Atlas Bucks calculator</Label>
                <h1 className="mt-1 truncate text-[22px] font-semibold leading-none tracking-[-0.035em] text-fg sm:text-[26px]">Atlas Bucks planner</h1>
              </div>
            </div>
            <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:flex-nowrap">
              <span className="hidden h-9 items-center gap-1.5 rounded-[6px] bg-inset px-3 text-[12px] text-muted shadow-[inset_0_0_0_1px_var(--c-line)] tabular sm:inline-flex">
                <span className="font-semibold text-fg">{formatCount(state.bucksOwned)}</span> AB
              </span>
              <span className="hidden h-9 items-center gap-1.5 rounded-[6px] bg-inset px-3 text-[12px] text-muted shadow-[inset_0_0_0_1px_var(--c-line)] tabular md:inline-flex">
                Account <span className="font-semibold text-fg">{state.explorerClub ? "Explorer" : "Free"}</span>
              </span>
              <span className="hidden h-9 items-center gap-1.5 rounded-[6px] bg-inset px-3 text-[12px] text-muted shadow-[inset_0_0_0_1px_var(--c-line)] tabular xl:inline-flex">
                Ads <span className="font-semibold text-fg">{formatCount(ads.adsPerDay)}/day</span>
              </span>
              <Segmented
                label="What to work out"
                size="sm"
                value={mode}
                onChange={setMode}
                className="min-w-0 flex-1 sm:w-[260px] sm:flex-none"
                options={[
                  { value: "goal", label: "Reach a goal" },
                  { value: "period", label: "Earn over time" },
                ]}
              />
              <ThemeButton dark={dark} onToggleTheme={onToggleTheme} className="lg:hidden" />
            </div>
          </header>

          </div>

          {/* Phones: switch between the three screens. Sticks under the top of the screen. */}
          <nav aria-label="Atlas Bucks screens" className="sticky top-[env(safe-area-inset-top)] z-10 border-t border-line bg-[color-mix(in_oklab,var(--c-canvas)_88%,transparent)] px-4 py-2 backdrop-blur-md lg:hidden">
            <div role="tablist" className="grid grid-cols-3 gap-1 rounded-[8px] bg-inset p-1 shadow-[inset_0_0_0_1px_var(--c-line)]">
              {([
                { id: "result", label: "Result", icon: <Coins className="size-3.5" strokeWidth={1.9} /> },
                { id: "plan", label: "My plan", icon: <SlidersHorizontal className="size-3.5" strokeWidth={1.9} /> },
                { id: "details", label: "Details", icon: <Layers className="size-3.5" strokeWidth={1.9} /> },
              ] as const).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  id={`bucks-tab-${t.id}`}
                  aria-controls={`bucks-panel-${t.id}`}
                  aria-selected={view === t.id}
                  onClick={() => pick(t.id)}
                  className={cx(
                    "inline-flex h-10 items-center justify-center gap-1.5 rounded-[6px] text-[12.5px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40",
                    view === t.id ? "bg-fg text-[var(--c-canvas)]" : "text-muted hover:text-fg",
                  )}
                >
                  {t.icon} {t.label}
                </button>
              ))}
            </div>
          </nav>

          <div className="calc-body border-t border-line">
            <div className="mx-auto grid w-full max-w-[1320px] grid-cols-1 gap-4 p-4 sm:p-5 lg:grid-cols-[332px_minmax(0,1fr)] lg:items-start lg:gap-5">
              {/* The Result screen: the banner and the chart. Both share one tab panel; the wrapper has no box of its
                  own, so the banner can span the page on desktop. */}
              <div id="bucks-panel-result" role="tabpanel" aria-labelledby="bucks-tab-result" className="contents">
                <div className={cx("lg:col-span-2 lg:row-start-1", view !== "result" && "max-lg:hidden")}>
                  <ResultHero state={state} mode={mode} periodDays={periodDays} />
                </div>
                <div className={cx("min-w-0 space-y-4 lg:col-start-2 lg:row-start-2", view !== "result" && "max-lg:hidden")}>
                  <Result state={state} mode={mode} periodDays={periodDays} />
                  {mode === "goal" ? <PatienceCard state={state} /> : null}
                </div>
              </div>

              {/* The Details screen: ways to speed up and the login cycle. */}
              <div id="bucks-panel-details" role="tabpanel" aria-labelledby="bucks-tab-details" className={cx("min-w-0 space-y-4 lg:col-start-2 lg:row-start-3", view !== "details" && "max-lg:hidden")}>
                {SHOW_SAVING ? <Saving state={state} mode={mode} periodDays={periodDays} /> : null}
                <Levers state={state} mode={mode} periodDays={periodDays} />
                <LoginCycle state={state} />
              </div>

              {/* The control sidebar: all plan inputs in one column. */}
              <aside id="bucks-panel-plan" role="tabpanel" aria-labelledby="bucks-tab-plan" className={cx("dl-scroll border-t border-line lg:sticky lg:top-0 lg:col-start-1 lg:row-span-2 lg:row-start-2 lg:max-h-screen lg:self-start lg:overflow-y-auto lg:border-t-0 lg:border-r lg:bg-[color-mix(in_oklab,var(--c-canvas)_45%,var(--c-surface-solid))]", view !== "plan" && "max-lg:hidden")}>
                <PlanPanel state={state} set={set} mode={mode} periodDays={periodDays} setPeriodDays={setPeriodDays} />
              </aside>
            </div>
          </div>
        </div>
      </main>

      {/* Phones: the live result floats above the tab bar on every screen except Result. Tap it to go back. */}
      <button
        type="button"
        onClick={() => pick("result")}
        aria-label={`${barLabel}: ${barValue}. Show the result screen.`}
        aria-hidden={barHidden}
        tabIndex={barHidden ? -1 : 0}
        className={cx(
          "calc-shell tone-srb fixed inset-x-3 bottom-[calc(84px+env(safe-area-inset-bottom))] z-20 flex items-center justify-between gap-3 rounded-[12px] py-2 pl-4 pr-2 text-left transition-all duration-300 lg:hidden",
          barHidden ? "pointer-events-none translate-y-[140%] opacity-0" : "translate-y-0 opacity-100",
        )}
      >
        <span className="min-w-0">
          <span className="block font-mono text-[9.5px] uppercase tracking-[0.14em] text-subtle">{barLabel}</span>
          <span className="mt-0.5 block truncate text-[16px] font-semibold tracking-[-0.02em] tone-text tabular">{barValue}</span>
        </span>
        <span className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-[8px] bg-gradient-to-br from-[var(--tone)] to-[var(--tone-2)] px-3 text-[12px] font-semibold text-on-tone">
          Result <ArrowRight className="size-4" strokeWidth={2.4} />
        </span>
      </button>
    </AppShell>
  );
}
