/**
 * The Goal planner page: pick a parcels goal and a time, add up every free source, rent you convert and the challenge
 * ladder, and see whether you get there. If you are short, it shows what would close the gap.
 */
import { ArrowRight, Check, Clock, Coins, Layers, PiggyBank, Rocket, ShoppingCart, Target, TrendingUp } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  AD_BUCK_VALUE,
  AD_INTERVAL_MINUTES,
  BUCKS_PER_AD,
  LOGIN_BASE,
  LOGIN_CYCLE_DAYS,
  MAX_BUCKS_GOAL,
  PARCEL_PRICE_AB,
  PARCELS,
  WHEEL_SPIN_AB_AVG,
} from "../config/game";
import { AVG_MONTH_DAYS } from "../engine";
import { adsPerDay, LADDER_FREE_AB, LADDER_PASS_AB, packsFor, planGoal, type PlannerResult } from "../engine/planner";
import type { AppState } from "../models/types";
import { loadPlanner, savePlanner, type AdRegion, type PlannerSaved } from "../storage/planner";
import { formatCount } from "../utilities/money";
import { AppShell, BucksToolsNav, ProfileButton, ThemeButton } from "./app-shell";
import { PLANNER_GUIDE } from "./guides";
import { PageInfo } from "./page-info";
import { Chip, InfoTip, Segmented, Stepper, Switch, cx } from "./ui";

type SetApp = (changes: Partial<AppState>) => void;

const PARCEL_PRESETS = [150, 250, 365, 500, 1_000];
const MONTH_PRESETS = [3, 6, 12, 24];
const STEP_WIDTH = "w-[150px] sm:w-[152px]";

const dayWord = (n: number) => `${formatCount(n)} ${n === 1 ? "day" : "days"}`;
const monthWord = (n: number) => `${formatCount(n)} ${n === 1 ? "month" : "months"}`;
const packMoney = (n: number) => `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const longDate = (d: Date) => d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", year: "numeric" });

/** Hours as "1 h 20 m" / "35 m". */
function formatHours(hours: number): string {
  const mins = Math.max(1, Math.round(hours * 60));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h > 0) return m > 0 ? `${h} h ${m} m` : `${h} h`;
  return `${m} m`;
}

/* ------------------------------------------------------------- primitives */

function Label({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cx("font-mono text-[9.5px] uppercase tracking-[0.16em] text-subtle", className)}>{children}</p>;
}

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

function Line({ label, sub, children }: { label: ReactNode; sub?: string; children: ReactNode }) {
  return (
    <div className="flex min-h-[52px] items-center justify-between gap-3 border-t border-line py-2 first:border-t-0">
      <div className="min-w-0">
        <p className="flex items-center gap-0.5 text-[12.5px] font-medium leading-tight text-fg">{label}</p>
        {sub ? <p className="mt-0.5 text-[10.5px] leading-snug text-subtle tabular">{sub}</p> : null}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

function Section({ title, note, info, aside, children }: { title: ReactNode; note?: ReactNode; info?: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-0.5">
            <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-fg">{title}</h2>
            {info ? <InfoTip text={info} /> : null}
          </div>
          {note ? <p className="mt-1 max-w-[60ch] text-[12px] leading-snug text-muted">{note}</p> : null}
        </div>
        {aside ? <div className="shrink-0 pb-0.5">{aside}</div> : null}
      </div>
      <div className="mt-3.5">{children}</div>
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
        "inline-flex min-h-[40px] items-center justify-center rounded-[6px] px-3 py-1.5 text-[12px] font-semibold transition-all tabular active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 sm:min-h-[32px] sm:px-2.5 sm:text-[11.5px]",
        active ? "bg-gold-soft text-gold shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--c-gold)_45%,transparent)]" : "text-muted shadow-[inset_0_0_0_1px_var(--c-line)] hover:text-fg",
      )}
    >
      {children}
    </button>
  );
}

/* ------------------------------------------------------------- chart */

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

/** Even gridline values from 0 up to `max`. */
function niceTicks(max: number, maxGaps = 4): number[] {
  const target = Math.max(max, 1) / maxGaps;
  const mag = 10 ** Math.floor(Math.log10(Math.max(target, 1)));
  const steps = [1, 2, 2.5, 5, 10].flatMap((m) => [(m * mag) / 10, m * mag]).sort((a, b) => a - b);
  const step = Math.max(1, steps.find((v) => v >= target) ?? mag * 10);
  const gaps = Math.max(1, Math.ceil(Math.max(max, 1) / step - 1e-9));
  return Array.from({ length: gaps + 1 }, (_, i) => Math.round(i * step * 100) / 100);
}

const dateAfter = (day: number, long: boolean) =>
  new Date(Date.now() + day * 86_400_000).toLocaleDateString(undefined, long ? { month: "short", year: "numeric" } : { month: "short", day: "numeric" });

/** The balance across the plan, with your goal as a dashed line. */
function BalanceChart({ result }: { result: PlannerResult }) {
  const [box, width] = useWidth<HTMLDivElement>();
  const H = width < 520 ? 180 : 210;
  const ticks = niceTicks(Math.max(result.targetAb, ...result.series.map((p) => p.balance), 1));
  const top = ticks[ticks.length - 1];
  const labelChars = Math.max(...ticks.map((t) => formatCount(t).length));
  const m = { l: Math.min(76, 18 + labelChars * 6.4), r: 16, t: 14, b: 26 };
  const iw = Math.max(1, width - m.l - m.r);
  const ih = H - m.t - m.b;
  const days = Math.max(1, result.days);
  const x = (day: number) => m.l + (day / days) * iw;
  const y = (v: number) => m.t + ih - (Math.min(v, top) / top) * ih;
  const line = result.series.map((p, i) => `${i ? "L" : "M"}${x(p.day).toFixed(1)},${y(p.balance).toFixed(1)}`).join(" ");
  const area = `${line} L${x(days).toFixed(1)},${y(0)} L${x(0).toFixed(1)},${y(0)} Z`;
  const last = result.series[result.series.length - 1];
  const long = days > 365;
  // At most five labels along the bottom, always including Today and the end.
  const labelIdx = result.series.length <= 5 ? result.series.map((_, i) => i) : [0, Math.round((result.series.length - 1) / 3), Math.round(((result.series.length - 1) * 2) / 3), result.series.length - 1];
  const goalY = y(result.targetAb);

  // Hover readout: the series point nearest the pointer.
  const [hover, setHover] = useState<number | null>(null);
  const hp = hover === null ? null : result.series[hover];
  const onMove = (clientX: number) => {
    const rect = box.current?.getBoundingClientRect();
    if (!rect) return;
    const px = clientX - rect.left;
    let best = 0;
    result.series.forEach((point, i) => {
      if (Math.abs(x(point.day) - px) < Math.abs(x(result.series[best].day) - px)) best = i;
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

  return (
    <div className="rounded-[6px] bg-inset p-3 shadow-[inset_0_0_0_1px_var(--c-line)] sm:p-5">
      <div
        ref={box}
        className="relative w-full select-none"
        style={{ height: H, touchAction: "pan-y" }}
        onPointerMove={(e) => onMove(e.clientX)}
        onPointerLeave={(e) => e.pointerType === "mouse" && setHover(null)}
        onPointerDown={(e) => onMove(e.clientX)}
      >
        {width > 0 ? (
          <svg width={width} height={H} className="block overflow-visible" role="img" aria-label="Your Atlas Bucks balance across the plan, against your goal">
            <defs>
              <linearGradient id="planner-fill" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor="var(--c-gold)" stopOpacity="0.14" />
                <stop offset="100%" stopColor="var(--c-gold)" stopOpacity="0.01" />
              </linearGradient>
            </defs>
            {ticks.filter((t) => t > 0).map((t) => (
              <line key={t} x1={m.l} x2={m.l + iw} y1={y(t)} y2={y(t)} stroke="var(--c-line)" strokeWidth="1" strokeOpacity="0.8" />
            ))}
            {ticks.map((t) => (
              <text key={t} x={m.l - 10} y={y(t)} dy="0.32em" textAnchor="end" className="font-mono text-subtle" fill="currentColor" fontSize="9.5">
                {formatCount(t)}
              </text>
            ))}
            {labelIdx.map((i) => {
              const point = result.series[i];
              const anchor = i === 0 ? "start" : i === result.series.length - 1 ? "end" : "middle";
              return (
                <text key={point.day} x={x(point.day)} y={H - 5} textAnchor={anchor} className="font-mono text-subtle" fill="currentColor" fontSize="9.5">
                  {point.day === 0 ? "Today" : dateAfter(point.day, long)}
                </text>
              );
            })}

            <path d={area} fill="url(#planner-fill)" />
            <line x1={m.l} x2={m.l + iw} y1={goalY} y2={goalY} stroke="var(--c-gold)" strokeOpacity="0.65" strokeWidth="1" strokeDasharray="3 5" />
            <text x={m.l + iw} y={Math.max(9, goalY - 6)} textAnchor="end" className="font-mono" fill="var(--c-gold)" fontSize="8.5" letterSpacing="0.08em">
              GOAL
            </text>
            <line x1={m.l} x2={m.l + iw} y1={y(0)} y2={y(0)} stroke="var(--c-line)" strokeWidth="1" />
            <line x1={m.l} x2={m.l + iw} y1={y(result.startingAb)} y2={y(result.startingAb)} stroke="var(--c-accent)" strokeWidth="1.25" strokeOpacity="0.9" />

            <path d={line} fill="none" stroke="var(--c-gold)" strokeWidth="2.25" strokeLinejoin="round" strokeLinecap="round" />
            <circle cx={x(0)} cy={y(result.startingAb)} r="5.5" fill="var(--c-accent)" fillOpacity="0.16" />
            <circle cx={x(0)} cy={y(result.startingAb)} r="3" fill="var(--c-accent)" />
            <circle cx={x(last.day)} cy={y(last.balance)} r="11" fill="var(--c-gold)" fillOpacity="0.12" />
            <circle cx={x(last.day)} cy={y(last.balance)} r="6.5" fill="var(--c-surface-solid)" />
            <circle cx={x(last.day)} cy={y(last.balance)} r="4.5" fill="var(--c-gold)" />

            {hp ? (
              <g>
                <line x1={x(hp.day)} x2={x(hp.day)} y1={m.t - 4} y2={y(0)} stroke="var(--c-fg)" strokeOpacity="0.22" strokeDasharray="2 3" />
                <circle cx={x(hp.day)} cy={y(hp.balance)} r="7.5" fill="var(--c-gold)" fillOpacity="0.18" />
                <circle cx={x(hp.day)} cy={y(hp.balance)} r="4.5" fill="var(--c-gold)" stroke="var(--c-surface-solid)" strokeWidth="2" />
              </g>
            ) : null}
          </svg>
        ) : null}

        {hp ? (
          <div
            className="pointer-events-none absolute z-10 w-[156px] -translate-x-1/2 rounded-[6px] bg-surface-solid px-3 py-2.5 shadow-[0_12px_30px_-12px_rgba(0,0,0,0.7),inset_0_0_0_1px_var(--c-line-strong)]"
            style={{ left: Math.min(Math.max(x(hp.day), 80), Math.max(80, width - 80)), top: 0 }}
          >
            <Label>{hp.day === 0 ? "Today" : `Day ${formatCount(hp.day)} · ${dateAfter(hp.day, long)}`}</Label>
            <p className="mt-1 text-[15px] font-semibold text-fg tabular">{formatCount(Math.round(hp.balance))} AB</p>
            <p className="text-[11px] text-muted tabular">
              {hp.balance > result.startingAb ? `+${formatCount(Math.round(hp.balance - result.startingAb))} since today` : "What you start with"}
            </p>
          </div>
        ) : null}
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-x-5 gap-y-1.5 text-[10.5px] text-subtle tabular">
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-[2px] w-3.5 rounded-[1px] bg-accent" /> You start with {formatCount(Math.round(result.startingAb))}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-[2px] w-3.5 rounded-[1px] bg-gold" /> Balance: {formatCount(Math.round(last.balance))} at the end
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3.5 border-t border-dashed border-gold/70" /> Goal {formatCount(result.targetAb)}
          </span>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------- result */

function HeroStat({ label, value, tone }: { label: string; value: ReactNode; tone?: boolean }) {
  return (
    <div className="min-w-0 sm:px-4 sm:first:pl-0 sm:last:pr-0">
      <dt className="truncate font-mono text-[8px] uppercase tracking-[0.1em] text-subtle sm:text-[9px] sm:tracking-[0.14em]">{label}</dt>
      <dd className={cx("mt-1.5 truncate text-[13px] font-semibold tracking-[-0.02em] tabular sm:text-[15px]", tone ? "text-gold" : "text-fg")}>{value}</dd>
    </div>
  );
}

function ResultHero({ result, saved }: { result: PlannerResult; saved: PlannerSaved }) {
  const goalWord = `${formatCount(saved.targetParcels)} ${saved.targetParcels === 1 ? "parcel" : "parcels"}`;
  const pct = Math.min(100, Math.round(result.progress * 100));
  const shortParcels = Math.floor(result.shortfall / PARCEL_PRICE_AB);
  const foot = result.reached
    ? result.daysToGoal === 0
      ? result.parcelsNeeded === 0
        ? `You already own at least ${goalWord}, so this goal is met. Pick a bigger target to plan your next parcels.`
        : `Your starting Atlas Bucks already cover the ${formatCount(result.parcelsNeeded)} extra ${result.parcelsNeeded === 1 ? "parcel" : "parcels"}.`
      : `At this pace you reach ${goalWord} on ${longDate(result.finishDate as Date)}, ${dayWord(Math.max(0, result.days - (result.daysToGoal ?? 0)))} before the end of your plan.`
    : result.daysToGoal !== null
      ? `At this pace you reach ${goalWord} on ${longDate(result.finishDate as Date)}. That is ${shortParcels > 0 ? `about ${formatCount(shortParcels)} parcel${shortParcels === 1 ? "" : "s"}` : "less than one parcel"} past your ${monthWord(saved.months)} plan.`
      : "At this pace the goal is more than 100 years away.";

  return (
    <section className="sp-panel animate-fade-in p-5 sm:p-7 lg:p-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="inline-flex items-center gap-2">
          <span className="size-1.5 rounded-[2px] bg-gold" />
          <Label className="text-muted">Goal · {goalWord}</Label>
        </span>
        {result.reached ? <Chip tone="accent">Goal reached</Chip> : <Chip tone="gold">Short by {formatCount(Math.ceil(result.shortfall))} AB</Chip>}
      </div>

      {result.reached ? (
        <>
          <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-3 sm:mt-8">
            <span className="grid size-11 shrink-0 place-items-center rounded-[6px] bg-gold text-on-tone shadow-[0_10px_24px_-10px_var(--c-gold)] sm:size-12">
              <Check className="size-5 sm:size-6" strokeWidth={2.8} />
            </span>
            <div className="min-w-0">
              <p className="text-[34px] font-semibold leading-none tracking-[-0.05em] text-fg sm:text-[52px]">Goal reached</p>
              <p className="mt-2.5 max-w-[62ch] text-[12.5px] leading-snug text-muted sm:text-[14px]">{foot}</p>
            </div>
          </div>
        </>
      ) : (
        <>
          <Label className="mt-6 sm:mt-8">Short at the end of {monthWord(saved.months)}</Label>
          <p className="mt-2.5 w-fit max-w-full text-wrap break-all text-[42px] font-semibold leading-[0.9] tracking-[-0.055em] text-fg tabular sm:text-[68px] xl:text-[76px]">
            {formatCount(Math.ceil(result.shortfall))}
            <span className="ml-2 text-[0.36em] font-medium tracking-normal text-muted sm:ml-3">AB</span>
          </p>
          <p className="mt-3.5 max-w-[62ch] text-[12.5px] leading-snug text-muted sm:mt-4 sm:text-[14px]">{foot}</p>
        </>
      )}

      <div className="mt-6 sm:mt-7">
        <div className="flex items-center justify-between gap-3 text-[11.5px] text-subtle">
          <span>
            {result.targetAb === 0 ? (
              <span className="font-semibold text-fg">No extra parcels needed</span>
            ) : (
              <>
                <span className="font-semibold text-fg tabular">{formatCount(Math.round(result.availableAb))} of {formatCount(result.targetAb)} AB</span> by {result.plannedDate.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}
              </>
            )}
          </span>
          <span className="font-semibold text-gold tabular">{pct}%</span>
        </div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-[2px] bg-[var(--c-line-strong)]">
          <div className="h-full rounded-[2px] bg-gold transition-[width] duration-500" style={{ width: `${Math.max(2, pct)}%` }} />
        </div>
      </div>

      <dl className="mt-6 grid grid-cols-2 gap-x-4 gap-y-4 border-t border-line pt-5 sm:grid-cols-4 sm:gap-0 sm:divide-x sm:divide-line">
        <HeroStat label="Extra parcels" value={`${formatCount(result.parcelsNeeded)}${result.parcelsNeeded > 0 ? ` · ${formatCount(result.targetAb)} AB` : ""}`} />
        <HeroStat label="Per day" value={`${formatCount(Math.round(result.perDayAb))} AB`} />
        <HeroStat label="At the end" value={`${formatCount(Math.round(result.availableAb))} AB`} />
        {result.reached ? (
          <HeroStat label="To spare" value={`${formatCount(Math.round(result.surplus))} AB`} tone />
        ) : (
          <HeroStat label="Short by" value={`${formatCount(Math.ceil(result.shortfall))} AB`} tone />
        )}
      </dl>
    </section>
  );
}

/** Where the Atlas Bucks come from: one row per source with its share of the end balance. */
function Breakdown({ result }: { result: PlannerResult }) {
  const rows = result.breakdown.filter((r) => r.total > 0.005);
  const total = Math.max(1, result.availableAb);
  return (
    <Section title="Where it comes from" note="Atlas Bucks you start with and what you collect over the plan." info="Where your Atlas Bucks come from over the plan: what you start with, and what you collect each day from ads, the login bonus, the challenge ladder and rent you convert." aside={<Chip tone="gold">{dayWord(result.days)}</Chip>}>
      <div className="overflow-hidden rounded-[6px] bg-inset shadow-[inset_0_0_0_1px_var(--c-line)]">
        {rows.length === 0 ? (
          <p className="px-4 py-5 text-[12.5px] text-muted">No Atlas Bucks yet. Add banked Atlas Bucks, rent to convert or a daily source.</p>
        ) : (
          rows.map((row) => {
            const share = Math.min(100, (row.total / total) * 100);
            return (
              <div key={row.key} className="border-t border-line px-4 py-3.5 first:border-t-0">
                <div className="flex items-baseline justify-between gap-4">
                  <div className="min-w-0">
                    <p className="truncate text-[12.5px] font-medium leading-tight text-fg">{row.label}</p>
                    <p className="mt-0.5 truncate text-[10.5px] text-subtle tabular">{row.note}</p>
                  </div>
                  <p className="shrink-0 text-[13px] font-semibold text-fg tabular">
                    {row.key === "banked" || row.key === "rent" ? "" : "+"}
                    {formatCount(Math.round(row.total))} AB
                  </p>
                </div>
                <div className="mt-2 h-1 overflow-hidden rounded-[2px] bg-[var(--c-line)]">
                  <span className="block h-full rounded-[2px] bg-gold/70" style={{ width: `${Math.max(2, share)}%` }} />
                </div>
              </div>
            );
          })
        )}
      </div>
    </Section>
  );
}

function Tile({ icon, title, sub, note }: { icon: ReactNode; title: string; sub: string; note?: string }) {
  return (
    <div className="rounded-[6px] bg-surface-solid p-4 shadow-[inset_0_0_0_1px_var(--c-line)]">
      <div className="flex items-center justify-between gap-2">
        <span className="grid size-8 place-items-center rounded-[6px] bg-gold-soft text-gold shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--c-gold)_30%,transparent)] [&>svg]:size-4">{icon}</span>
        {note ? <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-subtle">{note}</span> : null}
      </div>
      <p className="mt-3 text-[15px] font-semibold leading-tight tracking-[-0.02em] text-fg tabular">{title}</p>
      <p className="mt-1.5 text-[11px] leading-snug text-subtle">{sub}</p>
    </div>
  );
}

/** If you are short: the real options that close the gap. */
function GapOptions({ result, saved, state }: { result: PlannerResult; saved: PlannerSaved; state: AppState }) {
  if (result.reached) return null;
  const gap = Math.ceil(result.shortfall);
  const adValue = saved.adRegion === "us" ? AD_BUCK_VALUE.us : AD_BUCK_VALUE.international;
  const moreAds = Math.ceil(gap / (result.days * Math.max(1, adValue)));
  const moreRent = Math.ceil(gap / Math.max(1, saved.rentRate));
  const extraPerDay = Math.ceil(gap / result.days);
  const packs = packsFor(gap);
  const extraDays = result.daysToGoal !== null ? Math.max(0, result.daysToGoal - result.days) : null;
  const tiles: { key: string; icon: ReactNode; title: string; sub: string }[] = [];

  if (packs) {
    tiles.push({
      key: "packs",
      icon: <ShoppingCart />,
      title: packMoney(packs.totalPrice),
      sub: `${packs.packs.map((p) => `${p.count} × ${formatCount(p.pack.bucks)} AB`).join(" + ")} in web packs covers ${formatCount(gap)} AB.`,
    });
  }
  tiles.push({
    key: "rent",
    icon: <PiggyBank />,
    title: `$${formatCount(moreRent)} more rent`,
    sub: `Convert that much more rent at ${saved.rentRate} AB per $1.`,
  });
  if (moreAds <= 72) {
    tiles.push({
      key: "ads",
      icon: <Rocket />,
      title: `${formatCount(moreAds)} more ads a day`,
      sub: `About ${formatHours((moreAds * AD_INTERVAL_MINUTES) / 60)} a day on top of your ${formatCount(adsPerDay(state.bucksHoursPerDay))} ads.`,
    });
  }
  tiles.push({
    key: "other",
    icon: <Coins />,
    title: `${formatCount(extraPerDay)} more AB a day`,
    sub: "From badge income, the arcade, mini-games, surveys or wheel spins.",
  });
  if (extraDays !== null && extraDays > 0) {
    tiles.push({
      key: "time",
      icon: <Clock />,
      title: `${monthWord(Math.max(1, Math.ceil(extraDays / AVG_MONTH_DAYS)))} more`,
      sub: `At this pace the goal arrives on ${longDate(result.finishDate as Date)}, ${dayWord(extraDays)} after your plan ends.`,
    });
  }

  return (
    <Section title="Ways to close the gap" note={`Any one of these covers the ${formatCount(gap)} AB you are short.`} info="Each row is one way to cover the shortfall by the end of your plan: more ad time, more days, a pack you buy, or converting rent. Any one of them is enough." aside={<Chip tone="gold">Short by {formatCount(gap)} AB</Chip>}>
      <div className="grid gap-3 sm:grid-cols-2">
        {tiles.map((t) => (
          <Tile key={t.key} icon={t.icon} title={t.title} sub={t.sub} />
        ))}
      </div>
      <p className="mt-3 text-[11px] leading-relaxed text-subtle">
        Web pack prices are the real prices on the Atlas Earth website. Buying packs is optional; the other options use only free Atlas Bucks or rent you already earned.
      </p>
    </Section>
  );
}

/** If you are on track: how much room the plan leaves. */
function Headroom({ result, saved }: { result: PlannerResult; saved: PlannerSaved }) {
  if (!result.reached) return null;
  const early = result.daysToGoal !== null ? Math.max(0, result.days - result.daysToGoal) : 0;
  const extraParcels = Math.floor(result.surplus / PARCEL_PRICE_AB);
  return (
    <Section title="Room to spare" note="What your plan leaves at the end." info="What is left over once your plan covers the goal. It shows when you reach the goal, how many parcels or packs the spare Atlas Bucks cover, and the extra Atlas Bucks left at the end." aside={<Chip tone="accent">Goal reached</Chip>}>
      <div className="grid gap-3 sm:grid-cols-3">
        <Tile
          icon={<Target />}
          title={result.daysToGoal === 0 ? "Already reached" : longDate(result.finishDate as Date)}
          sub={result.daysToGoal === 0 ? "Your banked Atlas Bucks cover the goal today." : `The day your balance reaches ${formatCount(saved.targetParcels)} parcels at this pace.`}
        />
        <Tile icon={<Clock />} title={early > 0 ? dayWord(early) : "On the last day"} sub={early > 0 ? `Before your ${monthWord(saved.months)} plan ends.` : "Your plan reaches the goal right at the end."} />
        <Tile
          icon={<TrendingUp />}
          title={`${formatCount(Math.round(result.surplus))} AB left over`}
          sub={extraParcels > 0 ? `Enough for about ${formatCount(extraParcels)} more parcel${extraParcels === 1 ? "" : "s"}.` : "Less than one parcel more."}
        />
      </div>
    </Section>
  );
}

/* ------------------------------------------------------------- controls */

function PlanPanel({ state, setApp, saved, update }: { state: AppState; setApp: SetApp; saved: PlannerSaved; update: (changes: Partial<PlannerSaved>) => void }) {
  const ownedParcels = PARCELS.reduce((sum, parcel) => sum + state.counts[parcel.id], 0);
  const parcelsNeeded = Math.max(0, saved.targetParcels - ownedParcels);
  const targetAb = parcelsNeeded * PARCEL_PRICE_AB;
  const ads = adsPerDay(state.bucksHoursPerDay);
  const adValue = saved.adRegion === "us" ? AD_BUCK_VALUE.us : AD_BUCK_VALUE.international;
  const convertedAb = saved.rentUsd * saved.rentRate;

  return (
    <div>
      <div className="flex items-center justify-between gap-3 px-5 py-4 sm:px-6 sm:py-5">
        <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-fg">Your plan</h2>
        <span className="inline-flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.16em] text-subtle">
          <span className="size-1.5 rounded-[2px] bg-gold" /> Live
        </span>
      </div>

      <div className="space-y-6 border-t border-line px-5 py-5 sm:px-6">
        {/* Goal and time. */}
        <div>
          <GroupTitle title="Goal" info="Choose how many parcels you want to end with and how long you give yourself. Only the extra parcels you do not own yet are charged." aside={parcelsNeeded > 0 ? `${formatCount(targetAb)} AB` : "No extras needed"} />
          <Line
            label={
              <>
                Parcels you own
                <InfoTip text="This comes from your rent calculator, because the site keeps one set of numbers. It is not charged again. Tap the number to open the calculator and change your parcels." />
              </>
            }
            sub="From your rent calculator, not charged again"
          >
            <a
              href="/calculator/"
              aria-label={`Change the ${formatCount(ownedParcels)} parcels you own in the rent calculator`}
              title="Change your parcels in the rent calculator"
              className="inline-flex h-10 min-w-[86px] items-center justify-between gap-2 rounded-[6px] bg-surface-solid/70 px-3 text-[14px] font-semibold text-fg shadow-[inset_0_0_0_1px_var(--c-line)] transition-colors hover:bg-elevated hover:shadow-[inset_0_0_0_1px_var(--c-line-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 sm:h-9"
            >
              {formatCount(ownedParcels)}
              <ArrowRight className="size-3.5 text-subtle" />
            </a>
          </Line>
          <Line
            label={
              <>
                Target parcels
                <InfoTip text={`The total number of parcels you want to end with. The line below shows how many more you need to buy and what they cost (${PARCEL_PRICE_AB} AB each).`} />
              </>
            }
            sub={
              parcelsNeeded > 0
                ? `${formatCount(parcelsNeeded)} more to buy · ${PARCEL_PRICE_AB} AB each`
                : saved.targetParcels < ownedParcels
                  ? "You already own more than this"
                  : "You already own this many"
            }
          >
            <div className={STEP_WIDTH}>
              <Stepper label="Target parcels" value={saved.targetParcels} onChange={(targetParcels) => update({ targetParcels })} min={1} max={100_000} compact />
            </div>
          </Line>
          <div className="mt-2 flex flex-wrap gap-1.5 sm:gap-1">
            {PARCEL_PRESETS.map((p) => (
              <Pill key={p} active={saved.targetParcels === p} onClick={() => update({ targetParcels: p })}>
                {formatCount(p)}
              </Pill>
            ))}
          </div>
          <div className="mt-3">
            <Line
              label={
                <>
                  Time available
                  <InfoTip text="How many months you give yourself to reach the goal. A month counts as about 30 days. The quick picks set 3, 6, 12 or 24 months." />
                </>
              }
              sub={`About ${formatCount(Math.round(saved.months * AVG_MONTH_DAYS))} days`}
            >
              <div className={STEP_WIDTH}>
                <Stepper label="Months available" value={saved.months} onChange={(months) => update({ months })} min={1} max={120} suffix="mo" compact />
              </div>
            </Line>
            <div className="mt-2 flex flex-wrap gap-1.5 sm:gap-1">
              {MONTH_PRESETS.map((m) => (
                <Pill key={m} active={saved.months === m} onClick={() => update({ months: m })}>
                  {formatCount(m)} mo
                </Pill>
              ))}
            </div>
          </div>
        </div>

        {/* Starting Atlas Bucks. */}
        <div className="border-t border-line pt-5">
          <GroupTitle title="Starting Atlas Bucks" info="The Atlas Bucks you have now, plus any rent you plan to turn into Atlas Bucks." aside={`${formatCount(state.bucksOwned + convertedAb)} AB`} />
          <Line
            label={
              <>
                Banked now
                <InfoTip text="The Atlas Bucks in your account right now. This is the same number as the Atlas Bucks planner, so you only change it here once." />
              </>
            }
            sub="Counted first, like the Atlas Bucks planner"
          >
            <div className={STEP_WIDTH}>
              <Stepper label="Atlas Bucks you have now" value={state.bucksOwned} onChange={(bucksOwned) => setApp({ bucksOwned })} min={0} max={MAX_BUCKS_GOAL} step={BUCKS_PER_AD} compact />
            </div>
          </Line>
          <Line
            label={
              <>
                Rent to convert
                <InfoTip text="Rent you have earned and plan to turn into Atlas Bucks. Pick the rate below: 25 AB per $1 normally, 33 after the last Thursday of the month, 40 in December." />
              </>
            }
            sub={saved.rentUsd > 0 ? `Adds ${formatCount(convertedAb)} AB at ${saved.rentRate} AB per $1` : "Rent you keep in the game, in USD"}
          >
            <div className={STEP_WIDTH}>
              <Stepper label="Banked rent to convert in US dollars" value={saved.rentUsd} onChange={(rentUsd) => update({ rentUsd })} min={0} max={100_000} step={1} decimals={2} suffix="$" compact />
            </div>
          </Line>
          <div className="mt-3">
            <Segmented
              label="Rent conversion rate"
              value={String(saved.rentRate)}
              onChange={(v) => update({ rentRate: Number(v) })}
              size="sm"
              options={[
                { value: "25", label: "Standard · 25" },
                { value: "33", label: "Month end · 33" },
                { value: "40", label: "Year end · 40" },
              ]}
            />
            <p className="mt-2 text-[10.5px] leading-snug text-subtle">
              Converting gives up rent you could withdraw: 25 AB per $1 normally, 33 after the last Thursday of the month, 40 in December.
            </p>
          </div>
        </div>

        {/* Free every day. */}
        <div className="border-t border-line pt-5">
          <GroupTitle title="Free sources" info="What you collect each day without paying: ads, wheel spins, badge income, other free Atlas Bucks and the challenge ladder." aside={`${formatCount(ads * adValue)} AB a day from ads`} />
          <Line
            label={
              <>
                Ad time
                <InfoTip text={`How many hours a day you keep watching the Atlas Bucks ad. One ad is ready every ${AD_INTERVAL_MINUTES} minutes, so 24 h is ${Math.round((24 * 60) / AD_INTERVAL_MINUTES)} ads a day.`} />
              </>
            }
            sub={`${ads} ads a day · 1 every ${AD_INTERVAL_MINUTES} min`}
          >
            <div className={STEP_WIDTH}>
              <Stepper label="Hours a day you watch the Atlas Bucks ad" value={state.bucksHoursPerDay} onChange={(bucksHoursPerDay) => setApp({ bucksHoursPerDay })} min={0} max={24} decimals={1} suffix="h" compact />
            </div>
          </Line>
          <Line
            label={
              <>
                Ad value
                <InfoTip text={`One ad pays ${AD_BUCK_VALUE.us} AB in the United States and ${AD_BUCK_VALUE.international} AB in most other countries. Pick your region.`} />
              </>
            }
            sub="By your region"
          >
            <div className="w-[150px] sm:w-[152px]">
              <Segmented
                label="Ad value by region"
                value={saved.adRegion}
                onChange={(adRegion: AdRegion) => update({ adRegion })}
                size="sm"
                options={[
                  { value: "us", label: `US · ${AD_BUCK_VALUE.us} AB` },
                  { value: "international", label: `Intl · ${AD_BUCK_VALUE.international} AB` },
                ]}
              />
            </div>
          </Line>
          <Line
            label={
              <>
                Wheel spins
                <InfoTip text={`Wheel prizes are random. Long-run community data averages about ${WHEEL_SPIN_AB_AVG} AB a spin, so treat it as an average, not a guarantee.`} />
              </>
            }
            sub={`~${WHEEL_SPIN_AB_AVG} AB a spin, on average`}
          >
            <div className={STEP_WIDTH}>
              <Stepper label="Wheel spins a day" value={saved.wheelSpinsPerDay} onChange={(wheelSpinsPerDay) => update({ wheelSpinsPerDay })} min={0} max={50} compact />
            </div>
          </Line>
          <Line
            label={
              <>
                Badge income
                <InfoTip text="Bonus Atlas Bucks your badges pay each day. Enter the total from your city, state and country titles, or 0 if you are not sure." />
              </>
            }
            sub="AB a day from your titles"
          >
            <div className={STEP_WIDTH}>
              <Stepper label="Badge income in Atlas Bucks a day" value={saved.badgeAbPerDay} onChange={(badgeAbPerDay) => update({ badgeAbPerDay })} min={0} max={100_000} compact />
            </div>
          </Line>
          <Line
            label={
              <>
                Other free Atlas Bucks
                <InfoTip text="Any other free Atlas Bucks you collect in a day, such as the arcade, mini-games or surveys. Enter the average per day." />
              </>
            }
            sub="Arcade, mini-games and surveys a day"
          >
            <div className={STEP_WIDTH}>
              <Stepper label="Other free Atlas Bucks a day" value={saved.extraAbPerDay} onChange={(extraAbPerDay) => update({ extraAbPerDay })} min={0} max={100_000} compact />
            </div>
          </Line>
          <Line
            label={
              <>
                Free challenge ladder
                <InfoTip text={`The challenges page pays free Atlas Bucks as you finish tasks, about ${formatCount(LADDER_FREE_AB)} AB a month. Turn this on to count it.`} />
              </>
            }
            sub={`Free track · ${formatCount(LADDER_FREE_AB)} AB a month`}
          >
            <Switch checked={saved.ladderFree} onChange={(ladderFree) => update({ ladderFree })} label="Count the free challenge ladder" />
          </Line>
          <Line
            label={
              <>
                Premium challenge pass
                <InfoTip text={`The paid challenge pass track pays extra Atlas Bucks on top of the free track, about ${formatCount(LADDER_PASS_AB)} AB a month. Turn this on only if you plan to buy it.`} />
              </>
            }
            sub={`Pass rewards · ${formatCount(LADDER_PASS_AB)} AB a month`}
          >
            <Switch checked={saved.ladderPass} onChange={(ladderPass) => update({ ladderPass })} label="Count the premium challenge pass rewards" />
          </Line>
        </div>

        {/* Account and login. */}
        <div className="border-t border-line pt-5">
          <GroupTitle title="Account and login" info="Choose the free plan or Explorer Club, and set your login bonus day. Explorer Club pays a bigger daily login bonus on every day of the cycle." aside={`Day ${state.loginDay} of ${LOGIN_CYCLE_DAYS}`} />
          <Segmented
            label="Account type"
            value={state.explorerClub ? "explorer" : "free"}
            onChange={(v) => setApp({ explorerClub: v === "explorer" })}
            options={[
              { value: "free", label: `Free · ${LOGIN_BASE.free}/day` },
              { value: "explorer", label: `Explorer · ${LOGIN_BASE.explorer}/day` },
            ]}
          />
          <div className="mt-3">
            <Line
              label={
                <>
                  Login day
                  <InfoTip text={`The daily login bonus grows over a ${LOGIN_CYCLE_DAYS}-day cycle with bigger bonuses on milestone days, then starts again at day 1. Set this to the day you logged in today.`} />
                </>
              }
              sub="Today's bonus is already collected"
            >
              <div className={STEP_WIDTH}>
                <Stepper label="Login bonus day (1 to 90)" value={state.loginDay} onChange={(loginDay) => setApp({ loginDay })} min={1} max={LOGIN_CYCLE_DAYS} suffix={`/ ${LOGIN_CYCLE_DAYS}`} compact />
              </div>
            </Line>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------- page */

export function PlannerPage({ state, set: setApp, dark, onToggleTheme }: { state: AppState; set: SetApp; dark: boolean; onToggleTheme: () => void }) {
  const [saved, setSaved] = useState<PlannerSaved>(loadPlanner);
  useEffect(() => savePlanner(saved), [saved]);
  const update = (changes: Partial<PlannerSaved>) => setSaved((s) => ({ ...s, ...changes }));

  useEffect(() => {
    document.body.classList.add("planner-page");
    return () => document.body.classList.remove("planner-page");
  }, []);

  const ownedParcels = PARCELS.reduce((sum, parcel) => sum + state.counts[parcel.id], 0);
  const result = useMemo(
    () =>
      planGoal({
        ownedParcels,
        targetParcels: saved.targetParcels,
        months: saved.months,
        bankedAb: state.bucksOwned,
        explorerClub: state.explorerClub,
        loginDay: state.loginDay,
        adHoursPerDay: state.bucksHoursPerDay,
        adValue: saved.adRegion === "us" ? AD_BUCK_VALUE.us : AD_BUCK_VALUE.international,
        wheelSpinsPerDay: saved.wheelSpinsPerDay,
        badgeAbPerDay: saved.badgeAbPerDay,
        extraAbPerDay: saved.extraAbPerDay,
        ladderFree: saved.ladderFree,
        ladderPass: saved.ladderPass,
        rentUsd: saved.rentUsd,
        rentRate: saved.rentRate,
      }),
    [saved, ownedParcels, state.bucksOwned, state.explorerClub, state.loginDay, state.bucksHoursPerDay],
  );

  return (
    <AppShell page="planner" dark={dark} onToggleTheme={onToggleTheme}>
      <main className="w-full pb-20 lg:pb-12">
        <div className="calc-shell calc-shell-full tone-srb">
          <div className="calc-body">
            <div className="mx-auto w-full max-w-[1280px] px-4 pb-4 pt-4 sm:px-6 sm:pb-6 sm:pt-6 lg:px-8">
              <header className="flex flex-wrap items-end justify-between gap-4">
                <div className="min-w-0">
                  <Label className="hidden sm:block">Atlas Earth</Label>
                  <h1 className="truncate text-[22px] font-semibold leading-none tracking-[-0.04em] text-fg sm:mt-1.5 sm:text-[32px]">Goal planner</h1>
                  <p className="mt-2 hidden max-w-[62ch] text-[12.5px] text-muted sm:block">Pick a parcels goal and a time. See whether your Atlas Bucks get there, and what closes the gap if they do not.</p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <PageInfo guide={PLANNER_GUIDE} />
                  <ProfileButton />
                  <ThemeButton dark={dark} onToggleTheme={onToggleTheme} className="lg:hidden" />
                </div>
              </header>
            </div>

            <div className="mx-auto -mt-1 w-full max-w-[1280px] px-4 pb-4 sm:px-6 lg:px-8">
              <BucksToolsNav current="planner" />
            </div>

            <div className="mx-auto w-full max-w-[1280px] px-4 pb-8 pt-4 sm:px-6 sm:pt-6 lg:px-8 lg:pb-12">
              <div className="grid grid-cols-1 gap-x-7 gap-y-8 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)] lg:items-start xl:gap-x-9">
                {/* Results: first on phones, right column on wide screens. */}
                <div className="order-1 min-w-0 space-y-8 lg:col-start-2 lg:row-start-1 lg:space-y-9">
                  <ResultHero result={result} saved={saved} />
                  <Section title="Balance over time" note="Your Atlas Bucks from today to the end of the plan, against your goal." info="Your Atlas Bucks day by day until the end of the plan, against your goal line. Point at or tap the chart to see your balance on any day." aside={<Chip tone="gold">{formatCount(saved.targetParcels)} parcels</Chip>}>
                    <BalanceChart result={result} />
                  </Section>
                  <Breakdown result={result} />
                  <GapOptions result={result} saved={saved} state={state} />
                  <Headroom result={result} saved={saved} />
                  <p className="flex flex-wrap items-center gap-2 text-[11.5px] leading-relaxed text-subtle">
                    <Layers className="size-3.5 shrink-0" />
                    A single Atlas Bucks target with the exact finish date is on the
                    <a href="/bucks/" className="inline-flex items-center gap-1 font-medium text-fg underline-offset-2 hover:underline">
                      Atlas Bucks planner <ArrowRight className="size-3.5" />
                    </a>
                  </p>
                  <p className="text-[11px] leading-relaxed text-subtle">
                    Estimates use the game's published rates and the ladder on this site. Wheel prizes are random, badge income varies by title, and arcade, mini-game and survey rewards change, so treat those lines as averages. A month counts as {Math.round(AVG_MONTH_DAYS)} days.
                  </p>
                </div>

                {/* Plan controls: below the results on phones, sticky panel on wide screens. */}
                <aside className="order-2 min-w-0 lg:sticky lg:top-6 lg:col-start-1 lg:row-start-1">
                  <div className="sp-panel overflow-hidden">
                    <PlanPanel state={state} setApp={setApp} saved={saved} update={update} />
                  </div>
                </aside>
              </div>
            </div>
          </div>
        </div>
      </main>
    </AppShell>
  );
}
