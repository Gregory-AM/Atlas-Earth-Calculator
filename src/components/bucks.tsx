/**
 * The Atlas Bucks planner, built as a dashboard in the same shell as the rent calculator: a top bar, a control
 * sidebar, a headline answer with its chart and metric band, then the extras. On phones the answer comes first,
 * then the plan, then the extras.
 */
import { ArrowRight, Check, Coins, Gift, Layers, Plus, Rocket, SlidersHorizontal, Undo2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode, type TouchEvent } from "react";
import { AD_INTERVAL_MINUTES, BUCKS_PER_AD, BUCKS_RATE, LOGIN_BASE, LOGIN_CYCLE_DAYS, LOGIN_MILESTONES, MAX_BUCKS_GOAL } from "../config/game";
import { AVG_MONTH_DAYS, MONTH_DAYS } from "../engine";
import { bucksFor, bucksValue, daysToBucks, hoursToBucks, loginBonus, loginsBy, patienceMatch, project, ratePerDollar } from "../engine/bucks";
import type { AppState } from "../models/types";
import { formatCount, formatUsdNumber } from "../utilities/money";
import { AppShell, BucksToolsNav, ProfileButton, ThemeButton } from "./app-shell";
import { BUCKS_GUIDE } from "./guides";
import { PageInfo } from "./page-info";
import { Chip, InfoTip, Segmented, Stepper, cx } from "./ui";

type Set = (changes: Partial<AppState>) => void;
type Mode = "goal" | "period";

const GOAL_PRESETS = [100, 500, 1_000, 2_500, 5_000, 10_000];

const dayWord = (n: number) => `${formatCount(n)} ${n === 1 ? "day" : "days"}`;
const dateIn = (daysFromToday: number) => {
  const d = new Date();
  d.setDate(d.getDate() + daysFromToday);
  return d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", year: "numeric" });
};

/** The date a (part) number of days from now, so the chart axis agrees with the finish date. */
const dateAfter = (days: number) => new Date(Date.now() + days * 86_400_000).toLocaleDateString(undefined, { month: "short", day: "numeric" });

/**
 * One answer for the current settings: days until your balance reaches the goal or amount.
 * Your balance counts, so 100 AB already saved means fewer days to go.
 */
function outcome(state: AppState, overrides: { hours?: number; explorer?: boolean } = {}) {
  const hours = overrides.hours ?? state.bucksHoursPerDay;
  const explorer = overrides.explorer ?? state.explorerClub;
  const adsPerDay = bucksFor(hours, MONTH_DAYS).day;
  const needed = Math.max(0, Math.max(1, state.bucksGoal) - state.bucksOwned);
  const run = daysToBucks(needed, state.loginDay, explorer, adsPerDay);
  return { days: needed === 0 ? 0 : run.days, earned: needed, needed };
}

/* ------------------------------------------------------------- primitives */

function Label({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cx("font-mono text-[9.5px] uppercase tracking-[0.16em] text-subtle", className)}>{children}</p>;
}

/** A flat section: title and note on top, content below. No box around it. */
function Section({ title, note, info, aside, children, className }: { title: ReactNode; note?: ReactNode; info?: string; aside?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={className}>
      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-0.5">
            <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-fg">{title}</h2>
            {info ? <InfoTip text={info} /> : null}
          </div>
          {note ? <p className="mt-1 text-[12px] leading-snug text-muted">{note}</p> : null}
        </div>
        {aside ? <div className="shrink-0 pb-0.5">{aside}</div> : null}
      </div>
      <div className="mt-3.5">{children}</div>
    </section>
  );
}

/** The title of one group inside the plan panel. */
function GroupTitle({ title, info, aside }: { title: string; info?: string; aside?: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 pb-1">
      <div className="flex items-center gap-0">
        <h3 className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted">{title}</h3>
        {info ? <InfoTip text={info} /> : null}
      </div>
      {aside ? <span className="font-mono text-[10px] text-subtle tabular">{aside}</span> : null}
    </div>
  );
}

/** One figure in the hero strip: a small label and a value, split by hairlines. */
function HeroStat({ label, value, tone }: { label: string; value: ReactNode; tone?: boolean }) {
  return (
    <div className="min-w-0 sm:px-4 sm:first:pl-0 sm:last:pr-0">
      <dt className="truncate font-mono text-[8px] uppercase tracking-[0.1em] text-subtle sm:text-[9px] sm:tracking-[0.14em]">{label}</dt>
      <dd className={cx("mt-1.5 truncate text-[13px] font-semibold tracking-[-0.02em] tabular sm:text-[15px]", tone ? "text-gold" : "text-fg")}>{value}</dd>
    </div>
  );
}

/** The width of every stepper in the plan panel. */
const STEP_WIDTH = "w-[150px] sm:w-[152px]";

/* ------------------------------------------------------------- chart */

/**
 * Even gridline values from 0 up to `max`. The step is the smallest round number (1, 2, 2.5, 5 × a power of ten)
 * that keeps at most `maxGaps` gaps, so small amounts still get enough lines instead of two lines far apart.
 */
function niceTicks(max: number, maxGaps = 6): number[] {
  const target = Math.max(max, 1) / maxGaps;
  const mag = 10 ** Math.floor(Math.log10(Math.max(target, 1)));
  const steps = [1, 2, 2.5, 5, 10].flatMap((m) => [(m * mag) / 10, m * mag]).sort((a, b) => a - b);
  // Whole Atlas Bucks only, so the labels never show a fraction.
  const step = Math.max(1, steps.find((v) => v >= target) ?? mag * 10);
  const gaps = Math.max(1, Math.ceil(Math.max(max, 1) / step - 1e-9));
  return Array.from({ length: gaps + 1 }, (_, i) => Math.round(i * step * 100) / 100);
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

/** `span` is how many days the chart covers: the time to the goal or amount (can be part of a day). */
function Chart({ state, days, span, adsPerDay, targetWord }: { state: AppState; days: number; span: number; adsPerDay: number; targetWord: "goal" | "amount" }) {
  const [box, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const full = useMemo(() => project(Math.max(1, days), state.loginDay, state.explorerClub, adsPerDay), [days, state.loginDay, state.explorerClub, adsPerDay]);

  const start = state.bucksOwned;
  const needed = Math.max(0, state.bucksGoal - start);
  // The chart stops at the goal or amount, even when that is part-way through a day.
  const n = Math.max(span, 1 / 72);
  const proj = useMemo(() => {
    // Ads alone finish within the day: one ad every 20 minutes pays 2, so the line climbs in steps.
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
  }, [full, n, needed, adsPerDay, state.loginDay, state.explorerClub]);
  const end = start + proj.total;
  const ticks = niceTicks(Math.max(end, state.bucksGoal, 1));
  const top = ticks[ticks.length - 1];

  const H = width < 520 ? 176 : 200;
  // Leave room on the left for the longest balance label, so big numbers never run off the chart.
  const labelChars = Math.max(...ticks.map((t) => formatCount(t).length));
  // Bars are centered under their day's point, so the last one needs room to the right of the line's end.
  const m = { l: Math.min(76, 18 + labelChars * 6.4), r: proj.daily.length > 0 ? 36 : 16, t: 14, b: 24 };
  const iw = Math.max(1, width - m.l - m.r);
  const ih = H - m.t - m.b;
  const x = (d: number) => m.l + (d / n) * iw;
  const y = (v: number) => m.t + ih - (v / top) * ih;

  const stepped = "stepped" in proj && proj.stepped === true;
  // Stepped: hold the balance flat until each ad lands, then jump.
  const line = proj.points
    .map((p, i) => {
      const px = x(p.day).toFixed(1);
      const py = y(start + p.total).toFixed(1);
      if (!i) return `M${px},${py}`;
      return stepped ? `L${px},${y(start + proj.points[i - 1].total).toFixed(1)} L${px},${py}` : `L${px},${py}`;
    })
    .join(" ");
  const area = `${line} L${x(n).toFixed(1)},${y(0)} L${x(0).toFixed(1)},${y(0)} Z`;

  const barH = 30;
  // One width for every full-day bar. A short last day gets its own narrower bar below, so it never shrinks the others.
  const dayW = iw / n;
  const lastFrac = Math.min(1, Math.max(0.05, n - (proj.daily.length - 1)));
  const bw = Math.max(4, Math.min(64, dayW * 0.68));
  // The last bar gives way to the one before it when its day is only a sliver.
  // The goal is reached on the last bar's day; light that bar up when it takes half a day or more of collecting.
  const finishDay = proj.daily.length > 1 && n - (proj.daily.length - 1) >= 0.5 - 1e-9;
  const bwLast = Math.max(2, Math.min(bw, 2 * (dayW * lastFrac - bw / 2 - 1)));
  const best = Math.max(1, ...proj.daily);
  const counts = new Map<number, number>();
  proj.daily.forEach((v) => counts.set(v, (counts.get(v) ?? 0) + 1));
  const typical = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;
  // Evenly spaced time marks: whole days for longer spans, equal slices of the span for one day or less.
  const xCount = iw >= 230 ? 4 : iw >= 140 ? 2 : 1;
  let xTicks: number[];
  if (n <= 1) {
    xTicks = Array.from({ length: xCount + 1 }, (_, i) => (n * i) / xCount);
  } else {
    const stepDays = Math.max(1, Math.ceil(n / (xCount + 1)));
    xTicks = [];
    for (let d = 0; d < n - 1e-9; d += stepDays) xTicks.push(d);
    // Label the true end point too when it has room, so the last date matches the goal.
    if (x(n) - x(xTicks[xTicks.length - 1]) >= 46) xTicks.push(n);
  }
  const hp = hover === null ? null : proj.points[hover];
  // Short, even time marks for a goal inside one day, so five labels fit on a phone.
  const intradayMark = (hours: number) => {
    if (hours >= 1) return `+${Math.round(hours)}h`;
    return `+${Math.max(1, Math.round((hours * 60) / 5) * 5)}m`;
  };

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
                <stop offset="0%" stopColor="var(--c-gold)" stopOpacity="0.14" />
                <stop offset="100%" stopColor="var(--c-gold)" stopOpacity="0.01" />
              </linearGradient>
            </defs>

            {/* Faint horizontal rules only; the baseline is drawn below. */}
            {ticks.filter((t) => t > 0).map((t) => (
              <line key={t} x1={m.l} x2={m.l + iw} y1={y(t)} y2={y(t)} stroke="var(--c-line)" strokeWidth="1" strokeOpacity="0.8" />
            ))}
            {ticks.map((t) => (
              <text key={t} x={m.l - 10} y={y(t)} dy="0.32em" textAnchor="end" className="font-mono text-subtle" fill="currentColor" fontSize="9.5">
                {formatCount(t)}
              </text>
            ))}
            {xTicks.map((d, i) => (
              <text
                key={i}
                x={x(d)}
                y={H - 5}
                textAnchor={i === 0 ? "start" : i === xTicks.length - 1 ? "end" : "middle"}
                className="font-mono text-subtle"
                fill="currentColor"
                fontSize="9.5"
              >
                {n <= 1 ? (d === 0 ? "Now" : intradayMark(d * 24)) : d === 0 ? "Today" : dateAfter(d)}
              </text>
            ))}

            <path d={area} fill="url(#bucks-fill)" />

            <line x1={m.l} x2={m.l + iw} y1={y(state.bucksGoal)} y2={y(state.bucksGoal)} stroke="var(--c-gold)" strokeOpacity="0.6" strokeWidth="1" strokeDasharray="3 5" />

            <line x1={m.l} x2={m.l + iw} y1={y(0)} y2={y(0)} stroke="var(--c-line)" strokeWidth="1" />
            <line x1={m.l} x2={m.l + iw} y1={y(start)} y2={y(start)} stroke="var(--c-accent)" strokeWidth="1.25" strokeOpacity="0.9" />

            <path d={line} fill="none" stroke="var(--c-gold)" strokeWidth="2.25" strokeLinejoin="round" strokeLinecap="round" />
            {proj.markers.map((mk) => (
              <circle key={mk.day} cx={x(mk.day)} cy={y(start + mk.total)} r="3.5" fill="var(--c-surface-solid)" stroke="var(--c-gold)" strokeWidth="1.5" />
            ))}
            <circle cx={x(0)} cy={y(start)} r="5.5" fill="var(--c-accent)" fillOpacity="0.16" />
            <circle cx={x(0)} cy={y(start)} r="3" fill="var(--c-accent)" />
            <circle cx={x(n)} cy={y(end)} r="11" fill="var(--c-gold)" fillOpacity="0.12" />
            <circle cx={x(n)} cy={y(end)} r="6.5" fill="var(--c-surface-solid)" />
            <circle cx={x(n)} cy={y(end)} r="4.5" fill="var(--c-gold)" />

            {hp ? (
              <g>
                <line x1={x(hp.day)} x2={x(hp.day)} y1={m.t - 4} y2={y(0)} stroke="var(--c-fg)" strokeOpacity="0.22" strokeDasharray="2 3" />
                <circle cx={x(hp.day)} cy={y(start + hp.total)} r="7.5" fill="var(--c-gold)" fillOpacity="0.18" />
                <circle cx={x(hp.day)} cy={y(start + hp.total)} r="4.5" fill="var(--c-gold)" stroke="var(--c-surface-solid)" strokeWidth="2" />
              </g>
            ) : null}
          </svg>
        ) : null}

        {hp ? (
          <div
            className="pointer-events-none absolute z-10 w-[156px] -translate-x-1/2 rounded-[6px] bg-surface-solid px-3 py-2.5 shadow-[0_12px_30px_-12px_rgba(0,0,0,0.7),inset_0_0_0_1px_var(--c-line-strong)]"
            style={{ left: tipLeft, top: 0 }}
          >
            <Label>{hp.day === 0 ? "Today" : n <= 1 ? `In ${formatSpan(hp.day * 24)}` : `Day ${formatCount(Math.ceil(hp.day))} · ${dateAfter(hp.day)}`}</Label>
            <p className="mt-1 text-[15px] font-semibold text-fg tabular">{formatCount(Math.round(start + hp.total))}</p>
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
                rx={Math.min(3, w / 2)}
                fill="var(--c-gold)"
                fillOpacity={active || finish ? 1 : 0.3}
              />
            );
          })}
        </svg>
      ) : null}

      <div className="mt-5 flex flex-wrap items-center justify-between gap-x-5 gap-y-1.5 text-[10.5px] text-subtle tabular">
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-[2px] w-3.5 rounded-[1px] bg-accent" /> You have {formatCount(state.bucksOwned)}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-[2px] w-3.5 rounded-[1px] bg-gold" /> {targetWord === "goal" ? "At your goal" : "Balance then"}: {formatCount(Math.round(end))}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3.5 border-t border-dashed border-gold/70" /> {targetWord === "goal" ? "Goal" : "Amount"} {formatCount(state.bucksGoal)}
          </span>
          {proj.markers.length > 0 ? (
            <span className="inline-flex items-center gap-1.5">
              <span className="size-1.5 rounded-[2px] border border-gold" /> Big login day
            </span>
          ) : null}
        </div>
        {proj.daily.length > 0 ? (
          <span>
            {finishDay ? "Bright bar: the day you reach it" : `Most days ${formatCount(Math.round(typical))}, best ${formatCount(Math.round(best))}`}
          </span>
        ) : null}
      </div>
    </div>
  );
}

/** The goal or amount is met: the balance sits above the target line, both filled in as complete. */
function DoneChart({ state, targetWord = "Goal" }: { state: AppState; targetWord?: string }) {
  const [box, width] = useWidth<HTMLDivElement>();
  const owned = Math.max(state.bucksOwned, state.bucksGoal);
  const ticks = niceTicks(Math.max(owned, 1));
  const top = ticks[ticks.length - 1];
  const H = width < 520 ? 156 : 184;
  const labelChars = Math.max(...ticks.map((t) => formatCount(t).length));
  const m = { l: Math.min(76, 18 + labelChars * 6.4), r: 16, t: 16, b: 24 };
  const iw = Math.max(1, width - m.l - m.r);
  const ih = H - m.t - m.b;
  const y = (v: number) => m.t + ih - (v / top) * ih;
  const right = m.l + iw;
  return (
    <div>
      <div ref={box} className="w-full" style={{ height: H }}>
        {width > 0 ? (
          <svg width={width} height={H} className="block overflow-visible" role="img" aria-label="Your Atlas Bucks balance is above your target">
            {ticks.filter((t) => t > 0).map((t) => (
              <line key={t} x1={m.l} x2={right} y1={y(t)} y2={y(t)} stroke="var(--c-line)" strokeWidth="1" strokeOpacity="0.8" />
            ))}
            {ticks.map((t) => (
              <text key={t} x={m.l - 10} y={y(t)} dy="0.32em" textAnchor="end" className="font-mono text-subtle" fill="currentColor" fontSize="9.5">
                {formatCount(t)}
              </text>
            ))}
            <text x={m.l} y={H - 5} className="font-mono text-subtle" fill="currentColor" fontSize="9.5">
              Today
            </text>
            <rect x={m.l} y={y(owned)} width={iw} height={y(0) - y(owned)} fill="var(--c-gold)" fillOpacity="0.08" />
            <line x1={m.l} x2={right} y1={y(0)} y2={y(0)} stroke="var(--c-line)" strokeWidth="1" />
            <line x1={m.l} x2={right} y1={y(owned)} y2={y(owned)} stroke="var(--c-gold)" strokeWidth="2.25" strokeLinecap="round" />
            <line x1={m.l} x2={right} y1={y(state.bucksGoal)} y2={y(state.bucksGoal)} stroke="var(--c-accent)" strokeOpacity="0.8" strokeWidth="1" strokeDasharray="3 5" />
            <circle cx={right} cy={y(state.bucksGoal)} r="9.5" fill="var(--c-accent)" fillOpacity="0.18" />
            <circle cx={right} cy={y(state.bucksGoal)} r="8" fill="var(--c-accent)" stroke="var(--c-surface-solid)" strokeWidth="2" />
            <path d={`M${right - 3.5},${y(state.bucksGoal) + 1} l2.5,2.5 l5,-5.5`} fill="none" stroke="#04140f" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        ) : null}
      </div>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[10.5px] text-subtle tabular">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-[2px] w-3.5 rounded-[1px] bg-gold" /> You have {formatCount(state.bucksOwned)}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3.5 border-t border-dashed border-accent/80" /> {targetWord} {formatCount(state.bucksGoal)} · complete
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
function ResultHero({ state, mode }: { state: AppState; mode: Mode }) {
  const adsPerDay = bucksFor(state.bucksHoursPerDay, MONTH_DAYS).day;
  const goalMode = mode === "goal";
  const out = outcome(state);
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
  const done = out.needed === 0;
  const days = Math.max(1, out.days);
  const months = days >= 2 * AVG_MONTH_DAYS ? ` · ${(days / AVG_MONTH_DAYS).toFixed(1)} months` : "";
  const ready = eta.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", year: "numeric" });

  const headline = done ? "Reached" : dayWord(out.days);
  const eyebrow = done ? `${goalMode ? "Goal" : "Amount"} of ${formatCount(state.bucksGoal)}` : `Until you have ${formatCount(state.bucksGoal)}`;
  const foot = done
    ? `You have ${formatCount(state.bucksOwned)}, ${formatCount(state.bucksOwned - state.bucksGoal)} over.`
    : `Ready on ${ready}${months}`;

  // Logins that land before the goal or amount is reached cover part of it; ads (2 each) cover the rest.
  const goalLogin = Math.min(out.needed, loginsBy(planHours, state.loginDay, state.explorerClub));
  const shownAds = out.needed - goalLogin;
  const shownLogin = goalLogin;
  const goalPct = Math.min(100, Math.round((state.bucksOwned / Math.max(1, state.bucksGoal)) * 100));

  return (
    <section className="sp-panel animate-fade-in p-5 sm:p-7 lg:p-8">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="inline-flex items-center gap-2">
            <span className="size-1.5 rounded-[2px] bg-gold" />
            <Label className="text-muted">{goalMode ? "Days to your goal" : "Earn over time"}</Label>
          </span>
          <Label>{eyebrow}</Label>
        </div>

        {done ? (
          <>
            <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-3 sm:mt-8">
              <span className="grid size-11 shrink-0 place-items-center rounded-[6px] bg-gold text-on-tone shadow-[0_10px_24px_-10px_var(--c-gold)] sm:size-12">
                <Check className="size-5 sm:size-6" strokeWidth={2.8} />
              </span>
              <div className="min-w-0">
                <p className="text-[34px] font-semibold leading-none tracking-[-0.05em] text-fg sm:text-[52px]">{goalMode ? "Goal reached" : "Amount reached"}</p>
                <p className="mt-2.5 text-[12.5px] leading-snug text-muted sm:text-[14px]">{foot}</p>
              </div>
            </div>
            <div className="mt-6 h-1.5 overflow-hidden rounded-[2px] bg-[var(--c-line-strong)]">
              <div className="h-full w-full rounded-[2px] bg-gold" />
            </div>
            <dl className="mt-6 grid grid-cols-3 gap-4 border-t border-line pt-5 sm:divide-x sm:divide-line">
              <HeroStat label="You have" value={formatCount(state.bucksOwned)} />
              <HeroStat label={goalMode ? "Goal" : "Amount"} value={formatCount(state.bucksGoal)} />
              <HeroStat label="Over by" value={formatCount(state.bucksOwned - state.bucksGoal)} tone />
            </dl>
          </>
        ) : (
          <>
            <div className="mt-6 sm:mt-8">
              <Label>{goalMode ? "Time to goal" : "Time to earn it"}</Label>
            </div>
            <p key={`${mode}-${headline}`} className="animate-num -mb-[0.14em] mt-2.5 w-fit max-w-full break-all pb-[0.14em] text-[44px] font-semibold leading-[0.86] tracking-[-0.055em] text-fg tabular sm:text-[78px] xl:text-[86px]">
              {headline}
            </p>
            <p className="mt-3.5 text-[12.5px] leading-snug text-muted sm:mt-4 sm:text-[14px]">{foot}</p>

            <div className="mt-6 sm:mt-7">
              <div className="flex items-center justify-between gap-3 text-[11.5px] text-subtle">
                <span><span className="font-semibold text-fg tabular">{formatCount(state.bucksOwned)} of {formatCount(state.bucksGoal)} AB</span> in your balance</span>
                <span className="font-semibold text-gold tabular">{goalPct}%</span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-[2px] bg-[var(--c-line-strong)]">
                <div className="h-full rounded-[2px] bg-gold transition-[width] duration-500" style={{ width: `${Math.max(2, goalPct)}%` }} />
              </div>
            </div>

            <dl className="mt-6 grid grid-cols-2 gap-x-4 gap-y-4 border-t border-line pt-5 sm:grid-cols-4 sm:gap-0 sm:divide-x sm:divide-line">
              <HeroStat label="From login" value={formatCount(shownLogin)} />
              <HeroStat label="From ads" value={formatCount(shownAds)} />
              <HeroStat label={goalMode ? "Time to goal" : "Time to earn it"} value={formatSpan(etaHours)} tone />
              <HeroStat label="Ready on" value={eta.toLocaleDateString(undefined, dateFmt)} />
            </dl>
          </>
        )}
      </div>
    </section>
  );
}

function Result({ state, mode }: { state: AppState; mode: Mode }) {
  const adsPerDay = bucksFor(state.bucksHoursPerDay, MONTH_DAYS).day;
  const goalMode = mode === "goal";
  const out = outcome(state);
  // The finish time is fixed when the plan is set (or changed), so it holds still while the clock ticks.
  const plan = useMemo(() => {
    // Within one day's ads the wait is simply one ad every 20 minutes; longer plans spread the ads across each day.
    const adsNeeded = Math.ceil(out.needed / BUCKS_PER_AD);
    const hours = adsNeeded <= bucksFor(state.bucksHoursPerDay, MONTH_DAYS).adsPerDay ? (adsNeeded * AD_INTERVAL_MINUTES) / 60 : hoursToBucks(out.needed, state.loginDay, state.explorerClub, adsPerDay);
    return { hours, eta: new Date(Date.now() + hours * 3_600_000) };
  }, [out.needed, state.loginDay, state.explorerClub, adsPerDay]);
  const { hours: planHours } = plan;
  const done = out.needed === 0;
  const days = Math.max(1, out.days);
  const proj = useMemo(() => project(days, state.loginDay, state.explorerClub, adsPerDay, 1), [days, state.loginDay, state.explorerClub, adsPerDay]);
  const perDay = Math.round(proj.total / days);
  // Both modes stop when the goal or amount is reached, which can be part-way through a day: count only the ads watched until then.
  // Logins that land before that cover part of it; ads (2 each) cover the rest.
  const goalLogin = Math.min(out.needed, loginsBy(planHours, state.loginDay, state.explorerClub));
  const adsToWatch = Math.ceil((out.needed - goalLogin) / BUCKS_PER_AD);
  const shownAds = out.needed - goalLogin;
  const shownLogin = goalLogin;
  const overGoal = Math.max(0, shownAds + shownLogin - out.needed);
  // A big login day only counts if it lands before the goal or amount is reached.
  const bigList = proj.markers.filter((mk) => mk.day * 24 <= planHours + 1e-6);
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
          { label: "Still needed", value: formatCount(out.needed), sub: `${formatCount(state.bucksGoal)} amount − ${formatCount(state.bucksOwned)} you have` },
          { label: "Ads to watch", value: formatCount(adsToWatch), sub: `${formatCount(shownAds)} from ads` },
          { label: "Over the amount by", value: formatCount(overGoal), sub: "Left over at the end" },
          { label: "Big login days", value: formatCount(bigDays), sub: bigDays ? `+${formatCount(bigExtra)} extra` : "None before your amount" },
          { label: "Per week", value: formatCount(perDay * 7), sub: "At this pace" },
          { label: "Per day", value: formatCount(perDay), sub: `${formatCount(Math.round(proj.ads / days))} ads + ${formatCount(Math.round(proj.login / days))} login` },
        ];

  return (
    <>
      <Section
        title={done ? "Your balance" : goalMode ? "Balance over time" : "Earnings over time"}
        note={done ? "Your target line and your balance today." : goalMode ? "Day by day, up to your goal." : "Your balance plus what you earn, day by day."}
        info="Your Atlas Bucks day by day until you reach your goal. Big login days are marked. Point at or tap the chart to see your balance on any day."
        aside={<Chip tone="gold">{done ? (goalMode ? "Goal complete" : "Amount reached") : goalMode ? `${formatCount(state.bucksGoal)} goal` : `Earn ${formatCount(state.bucksGoal)} AB`}</Chip>}
      >
        <div className="rounded-[6px] bg-inset p-3 shadow-[inset_0_0_0_1px_var(--c-line)] sm:p-5">
          {done ? (
            <DoneChart state={state} targetWord={goalMode ? "Goal" : "Amount"} />
          ) : (
            <Chart state={state} days={days} span={planHours / 24} adsPerDay={adsPerDay} targetWord={goalMode ? "goal" : "amount"} />
          )}
        </div>
      </Section>

      {!done ? (
        <>
          <Section
            title="Plan details"
            note="How your plan adds up."
            info="What you still need, how many ads to watch, the big login days before your goal, and your pace each week and day."
            aside={<Chip tone="gold">{goalMode ? `${formatCount(state.bucksGoal)} AB goal` : `Earn ${formatCount(state.bucksGoal)} AB`}</Chip>}
          >
            <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-[6px] bg-[var(--c-line)] shadow-[inset_0_0_0_1px_var(--c-line)] sm:grid-cols-3">
              {details.map((d) => (
                <div key={d.label} className="min-w-0 bg-[var(--c-surface-solid)] px-4 py-4">
                  <dt className="font-mono text-[9px] uppercase tracking-[0.15em] text-subtle">{d.label}</dt>
                  <dd className="mt-1.5 text-[15px] font-semibold tracking-[-0.02em] text-fg tabular">{d.value}</dd>
                  <p className="mt-1 text-[10.5px] leading-snug text-subtle">{d.sub}</p>
                </div>
              ))}
            </dl>
          </Section>

          <p className="text-[11.5px] leading-relaxed text-subtle">
            {mode === "goal"
              ? "It counts the days to your goal, adding each day's login bonus and every ad you watch, minus what you already have."
              : "It counts the days until your balance reaches that amount, adding each day's login bonus and every ad you watch, minus what you already have."}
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
  const out = outcome(state);
  if (!match || out.needed === 0) return null;
  const { pack, count, saved } = match;
  const detail = `${count > 1 ? `${formatCount(count)} × the ${formatCount(pack.bucks)} AB pack` : `The ${formatCount(pack.bucks)} AB pack`}, earned free in ${dayWord(Math.max(1, out.days))}`;
  return (
    <section className="sp-panel animate-fade-in p-5 sm:p-6" aria-label={`Your patience just saved you ${packMoney(saved)}!`}>
      <div className="flex items-center gap-4 sm:gap-5">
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
          <Label className="flex items-center gap-0">
            Your patience just saved you
            <InfoTip text="This is what your Atlas Bucks goal would cost in web packs. By waiting and earning them, you get them for free instead." />
          </Label>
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
        "inline-flex min-h-[40px] items-center justify-center rounded-[6px] px-3 py-1.5 text-[12px] font-semibold transition-all tabular active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 sm:min-h-[32px] sm:rounded-[6px] sm:px-2 sm:text-[11.5px]",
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
        "flex min-w-0 flex-1 items-center gap-2.5 rounded-[6px] px-3 py-3 text-left transition-all duration-150 focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none active:scale-[0.98]",
        primary
          ? "bg-gold text-on-tone shadow-[0_10px_24px_-14px_var(--c-gold)] hover:brightness-[1.04]"
          : "bg-inset text-fg shadow-[inset_0_0_0_1px_var(--c-line)] hover:bg-elevated hover:shadow-[inset_0_0_0_1px_var(--c-line-strong)]",
      )}
    >
      <span className={cx("grid size-8 shrink-0 place-items-center rounded-[6px]", primary ? "bg-black/10" : "bg-gold-soft text-gold")}>{icon}</span>
      <span className="min-w-0">
        <span className="block text-[14.5px] font-semibold leading-tight tracking-[-0.02em] tabular">{title}</span>
        <span className={cx("block truncate text-[10.5px] leading-snug", primary ? "opacity-65" : "text-subtle")}>{sub}</span>
      </span>
    </button>
  );
}

/** A label and a control, with a hairline above every row but the first. */
function Line({ label, sub, children }: { label: ReactNode; sub?: string; children: ReactNode }) {
  return (
    <div className="flex min-h-[52px] items-center justify-between gap-3 border-t border-line py-2 first:border-t-0">
      <div className="min-w-0">
        <p className="flex items-center gap-0.5 truncate text-[12.5px] font-medium leading-tight text-fg">{label}</p>
        {sub ? <p className="mt-0.5 truncate text-[10.5px] text-subtle tabular">{sub}</p> : null}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

function PlanPanel({ state, set, mode }: { state: AppState; set: Set; mode: Mode }) {
  const [history, setHistory] = useState<{ bucksOwned: number; loginDay: number }[]>([]);
  const ads = bucksFor(state.bucksHoursPerDay, MONTH_DAYS);
  // The login day set is today's, already collected, so the button logs the next day's bonus.
  const nextDay = state.loginDay === LOGIN_CYCLE_DAYS ? 1 : state.loginDay + 1;
  const daily = loginBonus(nextDay, state.explorerClub);
  const baseOutcome = outcome(state);
  const withExplorer = outcome(state, { explorer: true });
  const explorerGain = baseOutcome.days - withExplorer.days;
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
    <div>
      <div className="flex items-center justify-between gap-3 px-5 py-4 sm:px-6 sm:py-5">
        <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-fg">Your plan</h2>
        <span className="inline-flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.16em] text-subtle">
          <span className="size-1.5 rounded-[2px] bg-gold" /> Live
        </span>
      </div>

      <div className="space-y-6 border-t border-line px-5 py-5 sm:px-6">
        {/* Balance and the two quick actions. */}
        <div>
            <GroupTitle title="Balance" info="The Atlas Bucks you have right now. It counts toward your goal. If it drifts from the game, fix it under Ad time and login." aside={`${formatCount(state.bucksOwned)} AB`} />
            <div className="flex items-end justify-between gap-3">
              <p key={state.bucksOwned} className="animate-num flex items-baseline gap-2 text-[28px] font-semibold leading-none tracking-[-0.045em] text-fg tabular">
                {formatCount(state.bucksOwned)}
                <Coins className="size-3.5 text-gold" />
              </p>
              <button
                type="button"
                onClick={undo}
                disabled={history.length === 0}
                className="inline-flex h-10 items-center gap-1.5 rounded-[6px] px-3 text-[12px] font-medium text-muted transition-colors hover:bg-elevated hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 disabled:pointer-events-none disabled:opacity-35 sm:h-8 sm:px-2.5 sm:text-[11.5px]"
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
          {!state.explorerClub && explorerGain > 0 ? (
          <button
            type="button"
            onClick={() => set({ explorerClub: true })}
            className="group mt-3 flex w-full items-center gap-3 rounded-[6px] bg-gold-soft px-3 py-3 text-left shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--c-gold)_30%,transparent)] transition-shadow hover:shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--c-gold)_60%,transparent),0_10px_24px_-18px_var(--c-gold)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
          >
            <span className="grid size-8 shrink-0 place-items-center rounded-[6px] bg-gold-soft text-gold shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--c-gold)_30%,transparent)]">
              <Gift className="size-4" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[12.5px] font-semibold leading-tight tracking-[-0.015em] text-fg">Join Explorer Club</span>
              <span className="mt-0.5 block truncate text-[10.5px] text-muted">{LOGIN_BASE.explorer} AB a day login</span>
            </span>
            <Chip tone="gold">{formatCount(explorerGain)} d sooner</Chip>
          </button>
        ) : null}
        </div>

        {/* Account type. */}
        <div className="border-t border-line pt-5">
          <GroupTitle title="Account" info="Switch between the free plan and Explorer Club. Explorer Club pays a bigger daily login bonus, with bigger milestone days too." aside="Login bonus" />
          <Segmented
            label="Account type"
            value={state.explorerClub ? "explorer" : "free"}
            onChange={(v) => set({ explorerClub: v === "explorer" })}
            options={[
              { value: "free", label: `Free · ${LOGIN_BASE.free}/day` },
              { value: "explorer", label: `Explorer · ${LOGIN_BASE.explorer}/day` },
            ]}
          />
        </div>

        {/* Goal or amount to earn, with quick picks. */}
        <div className="border-t border-line pt-5">
          <GroupTitle
            title={mode === "goal" ? "Goal" : "Amount to earn"}
            info={mode === "goal" ? "The Atlas Bucks you want to have. Pick a quick number or type your own. The days until you reach it update as you change it." : "The amount of Atlas Bucks you want to earn. The days until your balance reaches it update as you change it."}
            aside={`${formatCount(state.bucksGoal)} AB`}
          />
          <div className="flex min-h-[48px] items-center justify-between gap-3 border-t border-line py-2 first:border-t-0">
            <p className="text-[12.5px] font-medium text-fg">{mode === "goal" ? "Target" : "Earn"}</p>
            <div className={STEP_WIDTH}>
              <Stepper label={mode === "goal" ? "Atlas Bucks goal" : "Atlas Bucks to earn"} value={state.bucksGoal} onChange={(bucksGoal) => set({ bucksGoal })} min={1} max={MAX_BUCKS_GOAL} step={BUCKS_PER_AD} compact />
            </div>
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5 sm:gap-1">
            {GOAL_PRESETS.map((p) => (
              <Pill key={p} active={state.bucksGoal === p} onClick={() => set({ bucksGoal: p })}>
                {formatCount(p)}
              </Pill>
            ))}
          </div>
        </div>

        {/* Ad time and login day. */}
        <div className="border-t border-line pt-5">
          <GroupTitle title="Ad time and login" info="How many hours a day you keep watching ads, and where you are in the daily login bonus cycle." aside={`${formatCount(ads.adsPerDay)} ads/day`} />
          <div>
            <Line label="Balance" sub="Fix it if it drifts">
              <div className={STEP_WIDTH}>
                <Stepper label="Atlas Bucks you have now" value={state.bucksOwned} onChange={(bucksOwned) => set({ bucksOwned })} min={0} max={MAX_BUCKS_GOAL} step={BUCKS_PER_AD} compact />
              </div>
            </Line>
            <Line
              label={
                <>
                  Ad time
                  <InfoTip text={`An ad is ready every ${AD_INTERVAL_MINUTES} minutes and pays ${BUCKS_PER_AD} AB. Set the hours a day you keep watching. 24 h is ${bucksFor(24, MONTH_DAYS).adsPerDay} ads a day.`} />
                </>
              }
              sub={`${formatCount(ads.adsPerDay)} ads a day · 1 per ${AD_INTERVAL_MINUTES} min`}
            >
              <div className={STEP_WIDTH}>
                <Stepper label="Hours a day you watch the Atlas Bucks ad" value={state.bucksHoursPerDay} onChange={(bucksHoursPerDay) => set({ bucksHoursPerDay })} min={0} max={24} decimals={1} suffix="h" compact />
              </div>
            </Line>
            <Line
              label={
                <>
                  Login day
                  <InfoTip text={`The daily login bonus grows over a ${LOGIN_CYCLE_DAYS}-day cycle with bigger bonuses on milestone days, then starts again at day 1. Set this to the day you logged in today. Next login: day ${nextDay}, +${formatCount(daily)} AB.`} />
                </>
              }
              sub={`Day ${state.loginDay} of ${LOGIN_CYCLE_DAYS} · collected today`}
            >
              <div className={STEP_WIDTH}>
                <Stepper label="Login bonus day (1 to 90)" value={state.loginDay} onChange={(loginDay) => set({ loginDay })} min={1} max={LOGIN_CYCLE_DAYS} suffix={`/ ${LOGIN_CYCLE_DAYS}`} compact />
              </div>
            </Line>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------- insights */

/** The saving card is built but switched off for now. */
const SHOW_SAVING = false;

/** Converting $1 in game gives 25, 33 or 40 Atlas Bucks, so collecting them free saves that many dollars of converting. */
function Saving({ state }: { state: AppState }) {
  const amount = Math.max(state.bucksGoal, state.bucksOwned);
  const current = ratePerDollar(new Date());
  const rows = [
    { label: "Any time", rate: BUCKS_RATE.base, note: "Dollars you skip converting at the normal rate" },
    { label: "After the last Thursday", rate: BUCKS_RATE.monthEnd, note: "Each month, after the last SRB event" },
    { label: "December", rate: BUCKS_RATE.december, note: "After the last Thursday in December" },
  ];
  return (
    <Section title="Your saving" note="Every Atlas Buck you collect is a dollar you do not have to convert." aside={<Label>{formatCount(amount)} AB</Label>}>
      <div className="rounded-[6px] bg-surface-solid px-4 shadow-[inset_0_0_0_1px_var(--c-line)]">
        {rows.map((r) => (
          <div key={r.label} className="flex items-center justify-between gap-3 border-t border-line py-3 first:border-t-0">
            <div className="min-w-0">
              <p className="text-[12.5px] font-medium leading-tight text-fg">
                {r.label} · $1 = {r.rate} AB
              </p>
              <p className="mt-0.5 truncate text-[10.5px] text-subtle">{r.note}</p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {r.rate === current ? <Chip tone="accent">Now</Chip> : null}
              <p className="text-[13px] font-semibold text-fg tabular">{formatUsdNumber(bucksValue(amount, r.rate))}</p>
            </div>
          </div>
        ))}
      </div>
    </Section>
  );
}

/** Ways to get there sooner, as side-by-side tiles. */
function Levers({ state, mode }: { state: AppState; mode: Mode }) {
  const base = outcome(state);
  const options: { title: string; sub: string; icon: ReactNode; result: ReturnType<typeof outcome> }[] = [];
  if (state.bucksHoursPerDay < 24) options.push({ title: "Watch every ad", sub: "24 h a day · 72 ads", icon: <Rocket className="size-4" />, result: outcome(state, { hours: 24 }) });
  if (state.bucksHoursPerDay <= 22) options.push({ title: "Two more hours a day", sub: `${state.bucksHoursPerDay + 2} h · 6 more ads`, icon: <Plus className="size-4" />, result: outcome(state, { hours: state.bucksHoursPerDay + 2 }) });
  const gain = (r: ReturnType<typeof outcome>) => base.days - r.days;
  const rows = options.map((o) => ({ ...o, gain: gain(o.result) })).filter((o) => o.gain > 0);
  const hidden = mode === "goal" && base.needed === 0;
  if (hidden || rows.length === 0) return null;
  return (
    <Section title="What would get you there sooner" note="Small changes to your daily habit." info="Shows how many days you save by watching ads for more hours a day. It uses the same plan, with only your ad time changed." aside={<Chip tone="gold">Speed it up</Chip>}>
      <div className="grid gap-3 sm:grid-cols-2">
        {rows.map((o) => (
          <div key={o.title} className="rounded-[6px] bg-surface-solid p-4 shadow-[inset_0_0_0_1px_var(--c-line)]">
            <div className="flex items-center justify-between gap-2">
              <span className="grid size-8 place-items-center rounded-[6px] bg-gold-soft text-gold shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--c-gold)_30%,transparent)]">{o.icon}</span>
              <Chip tone="gold">{formatCount(o.gain)} {o.gain === 1 ? "day" : "days"} sooner</Chip>
            </div>
            <p className="mt-3 text-[13.5px] font-semibold leading-tight tracking-[-0.02em] text-fg">{o.title}</p>
            <p className="mt-1 text-[11px] text-subtle">{o.sub}</p>
          </div>
        ))}
      </div>
    </Section>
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
    <Section
      title={`Day ${day} of ${LOGIN_CYCLE_DAYS}`}
      note="Login bonus · collected today"
      info="The daily login bonus grows over a 90-day cycle and pays more on the big days. This shows where you are today and which big day comes next."
      aside={
        next ? (
          <div className="text-right">
            <Label>Next big day</Label>
            <p className="mt-1 text-[12px] font-semibold text-gold tabular">
              Day {next.day} · +{formatCount(next.bucks)}
            </p>
            <p className="text-[10px] text-subtle">
              {next.inDays === 1 ? "Tomorrow" : `In ${formatCount(next.inDays)} days`} · {dateIn(next.inDays)}
            </p>
          </div>
        ) : undefined
      }
    >
      <div className="rounded-[6px] bg-inset p-4 shadow-[inset_0_0_0_1px_var(--c-line)] sm:p-5">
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
      </div>
    </Section>
  );
}

/* ------------------------------------------------------------- page */

export function BucksPage({ state, set, dark, onToggleTheme }: { state: AppState; set: Set; dark: boolean; onToggleTheme: () => void }) {
  const [mode, setMode] = useState<Mode>("goal");
  // Phones show one screen at a time: the result, the plan inputs or the extra details.
  type View = "result" | "plan" | "details";
  const viewFromHash = (): View => (window.location.hash === "#plan" ? "plan" : window.location.hash === "#details" ? "details" : "result");
  const [view, setView] = useState<View>(viewFromHash);
  const pick = (next: View) => {
    setView(next);
    // Keep the chosen screen in the address, so a refresh stays on it.
    const hash = next === "result" ? "" : `#${next}`;
    window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}${hash}`);
    window.scrollTo({ top: 0 });
  };
  // A horizontal swipe moves between the three phone screens, like a native app.
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const onTouchStart = (event: TouchEvent) => {
    if (window.matchMedia("(min-width: 1024px)").matches) return;
    if ((event.target as HTMLElement).closest("input, select, textarea")) return;
    const point = event.touches[0];
    swipe.current = { x: point.clientX, y: point.clientY };
  };
  const onTouchEnd = (event: TouchEvent) => {
    const start = swipe.current;
    swipe.current = null;
    if (!start) return;
    const point = event.changedTouches[0];
    const dx = point.clientX - start.x;
    const dy = point.clientY - start.y;
    if (Math.abs(dx) < 64 || Math.abs(dx) < Math.abs(dy) * 1.6) return;
    const order: View[] = ["result", "plan", "details"];
    const next = order[order.indexOf(view) + (dx < 0 ? 1 : -1)];
    if (next) pick(next);
  };
  // The live answer for the floating bar, so it stays in view while the plan is edited.
  const result = outcome(state);
  const doneNow = result.needed === 0;
  const barLabel = mode === "goal" ? (doneNow ? `Goal of ${formatCount(state.bucksGoal)} AB` : `To ${formatCount(state.bucksGoal)} AB`) : (doneNow ? `Amount of ${formatCount(state.bucksGoal)} AB` : `To earn ${formatCount(state.bucksGoal)} AB`);
  const barValue = doneNow ? (mode === "goal" ? "Goal reached" : "Amount reached") : dayWord(result.days);
  const barHidden = view === "result";
  // Tints the page background amber (see index.css) while this page is open.
  useEffect(() => {
    document.body.classList.add("bucks-page");
    return () => document.body.classList.remove("bucks-page");
  }, []);
  return (
    <AppShell page="bucks" dark={dark} onToggleTheme={onToggleTheme}>
      <main className="w-full pb-20 lg:pb-12">
        <div className="calc-shell calc-shell-full tone-srb">
          <div className="calc-body">
            <div className="mx-auto w-full max-w-[1280px] px-4 pb-4 pt-4 sm:px-6 sm:pb-6 sm:pt-6 lg:px-8">
              <header className="flex flex-wrap items-end justify-between gap-4">
                <div className="min-w-0">
                  <Label className="hidden sm:block">Atlas Earth</Label>
                  <h1 className="truncate text-[22px] font-semibold leading-none tracking-[-0.04em] text-fg sm:mt-1.5 sm:text-[32px]">Atlas Bucks</h1>
                  <p className="mt-2 hidden text-[12.5px] text-muted sm:block">Plan your balance, your goal and your daily ads.</p>
                </div>
                <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:flex-nowrap">
                  <p className="hidden items-center gap-2.5 font-mono text-[10.5px] uppercase tracking-[0.12em] text-subtle tabular xl:flex">
                    <span>
                      <span className="font-semibold text-fg">{formatCount(state.bucksOwned)}</span> AB
                    </span>
                    <span aria-hidden className="size-1 rounded-[2px] bg-line-strong" />
                    <span>
                      Account <span className="font-semibold text-fg">{state.explorerClub ? "Explorer" : "Free"}</span>
                    </span>
                  </p>
                  <Segmented
                    label="What to work out"
                    value={mode}
                    onChange={setMode}
                    className="min-w-0 flex-1 sm:w-[260px] sm:flex-none"
                    options={[
                      { value: "goal", label: "Reach a goal" },
                      { value: "period", label: "Earn over time" },
                    ]}
                  />
                  <PageInfo guide={BUCKS_GUIDE} />
                  <ProfileButton />
                  <ThemeButton dark={dark} onToggleTheme={onToggleTheme} className="lg:hidden" />
                </div>
              </header>
            </div>

            <div className="mx-auto -mt-1 w-full max-w-[1280px] px-4 pb-4 sm:px-6 lg:px-8">
              <BucksToolsNav current="bucks" />
            </div>

            {/* Phones: three screens, like app tabs. Sticks to the top when you scroll. */}
            <nav aria-label="Atlas Bucks screens" className="sticky top-[env(safe-area-inset-top)] z-30 border-y border-line bg-[color-mix(in_oklab,var(--c-canvas)_88%,transparent)] backdrop-blur-md lg:hidden">
              <div className="mx-auto w-full max-w-[1280px] px-4 py-2.5 sm:px-6">
                <div role="tablist" aria-label="Atlas Bucks screens" className="grid grid-cols-3 gap-1 rounded-[6px] bg-inset p-1 shadow-[inset_0_0_0_1px_var(--c-line)]">
                  {([
                    { id: "result", label: "Result", icon: <Coins className="size-3.5" strokeWidth={1.9} /> },
                    { id: "plan", label: "Plan", icon: <SlidersHorizontal className="size-3.5" strokeWidth={1.9} /> },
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
                        "inline-flex h-11 items-center justify-center gap-1.5 rounded-[6px] text-[12.5px] font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 active:scale-[0.98]",
                        view === t.id
                          ? "bg-gold-soft text-gold shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--c-gold)_34%,transparent)]"
                          : "text-muted hover:text-fg",
                      )}
                    >
                      {t.icon} {t.label}
                    </button>
                  ))}
                </div>
              </div>
            </nav>

            <div className="mx-auto w-full max-w-[1280px] px-4 pb-8 pt-4 sm:px-6 sm:pt-6 lg:px-8 lg:pb-12">
              <div
                className="grid grid-cols-1 gap-x-7 gap-y-8 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)] lg:items-start xl:gap-x-9"
                onTouchStart={onTouchStart}
                onTouchEnd={onTouchEnd}
              >
                {/* Result screen on phones, top of the right column on wide screens. */}
                <div
                  id="bucks-panel-result"
                  role="tabpanel"
                  aria-labelledby="bucks-tab-result"
                  className={cx("order-1 min-w-0 space-y-8 lg:col-start-2 lg:row-start-1 lg:space-y-9", view !== "result" && "max-lg:hidden")}
                >
                  <ResultHero state={state} mode={mode} />
                  <Result state={state} mode={mode} />
                  {mode === "goal" ? <PatienceCard state={state} /> : null}
                </div>

                {/* Plan screen on phones, sticky plan panel on wide screens. */}
                <aside
                  id="bucks-panel-plan"
                  role="tabpanel"
                  aria-labelledby="bucks-tab-plan"
                  className={cx("order-2 min-w-0 lg:sticky lg:top-6 lg:col-start-1 lg:row-start-1", view !== "plan" && "max-lg:hidden")}
                >
                  <div className="sp-panel overflow-hidden">
                    <PlanPanel state={state} set={set} mode={mode} />
                  </div>
                </aside>

                {/* Details screen on phones, lower half of the right column on wide screens. */}
                <div
                  id="bucks-panel-details"
                  role="tabpanel"
                  aria-labelledby="bucks-tab-details"
                  className={cx("order-3 min-w-0 space-y-8 lg:col-start-2 lg:row-start-2 lg:space-y-9", view !== "details" && "max-lg:hidden")}
                >
                  {SHOW_SAVING ? <Saving state={state} /> : null}
                  <Levers state={state} mode={mode} />
                  <LoginCycle state={state} />
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Phones: the live result floats above the tab bar on the Plan and Details screens. Tap it to go back to Result. */}
      <button
        type="button"
        onClick={() => pick("result")}
        aria-label={`${barLabel}: ${barValue}. Show the result screen.`}
        aria-hidden={barHidden}
        tabIndex={barHidden ? -1 : 0}
        className={cx(
          "sp-panel fixed inset-x-3 bottom-[calc(84px+env(safe-area-inset-bottom))] z-20 flex items-center justify-between gap-3 rounded-[12px] py-3 pl-4 pr-2.5 text-left shadow-[0_18px_40px_-20px_rgba(0,0,0,0.7)] transition-all duration-300 lg:hidden",
          barHidden ? "pointer-events-none translate-y-[140%] opacity-0" : "translate-y-0 opacity-100",
        )}
      >
        <span className="min-w-0">
          <span className="block font-mono text-[9px] uppercase tracking-[0.14em] text-subtle">{barLabel}</span>
          <span className="mt-0.5 block truncate text-[16px] font-semibold tracking-[-0.02em] text-gold tabular">{barValue}</span>
        </span>
        <span className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-[6px] bg-gold px-3.5 text-[12px] font-semibold text-on-tone">
          Result <ArrowRight className="size-4" strokeWidth={2.4} />
        </span>
      </button>
    </AppShell>
  );
}
