import { ArrowUp, Award, ChevronDown, Globe, Map as MapIcon, Moon, Sparkles, Sun, Target, Zap } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { Amount, Chip, Group, IconButton, Panel, PanelHeader, Progress, Row, Segmented, Stepper, Switch, cx } from "./components/ui";
import { MAX_PARCELS, MAX_SRB_EVENTS_PER_MONTH, PARCELS, PASSPORT_TIERS, RATES, SRB_EVENT_HOURS, SRB_MULTIPLIER, SRB_PARCEL_CAP, type ParcelId } from "./config/game";
import { AVG_MONTH_DAYS, calculate, daysToReach, GOALS, PERIODS, SPANS, type PeriodId, type Results, type SpanId } from "./engine";
import type { AppState } from "./models/types";
import { loadState, saveState } from "./storage/persist";
import { formatAmount, formatCount, formatMultiplier, type Atto } from "./utilities/money";

type Set = (changes: Partial<AppState>) => void;

/** Every meaningful digit, never rounded to cents, so it matches working it out by hand. */
const money = (value: Atto): string => formatAmount(value);

const round = (value: number) => formatMultiplier(Number(value.toFixed(2)));

/** The SRB boost for this account: 50×, or the average once parcels past 150,000 only earn the ad boost. */
const srbBoost = (r: Results) => (r.srbCapped ? round(r.srbMultiplier) : formatMultiplier(SRB_MULTIPLIER));

const PERIOD_SHORT: Record<PeriodId, string> = { second: "Sec", hour: "Hour", day: "Day", week: "Week", month: "Month", year: "Year" };
const PERIOD_WORDS: Record<PeriodId, string> = {
  second: "every second",
  hour: "every hour",
  day: "every day",
  week: "every week",
  month: "every 30-day month",
  year: "every 365-day year",
};
const SPAN_SHORT: Record<SpanId, string> = { hour: "Hour", day: "Day", event: `Event · ${SRB_EVENT_HOURS} h` };
const SPAN_WORDS: Record<SpanId, string> = { hour: "every hour of the event", day: "every day of the event", event: `over the whole ${SRB_EVENT_HOURS}-hour event` };

/* ------------------------------------------------------------- headline */

function Metric({ label, value, tone, className }: { label: string; value: ReactNode; tone?: boolean; className?: string }) {
  return (
    <div className={cx("min-w-0 rounded-[6px] bg-inset px-4 py-3 shadow-[inset_0_0_0_1px_var(--c-line)]", className)}>
      <p className="eyebrow truncate">{label}</p>
      <p className={cx("mt-1.5 truncate text-[16px] font-semibold tracking-[-0.02em]", tone ? "tone-text" : "text-fg")}>
        {typeof value === "string" ? <Amount value={value} /> : value}
      </p>
    </div>
  );
}

function Hero({
  state,
  set,
  r,
  period,
  setPeriod,
  span,
  setSpan,
  heroRef,
}: {
  state: AppState;
  set: Set;
  r: Results;
  period: PeriodId;
  setPeriod: (p: PeriodId) => void;
  span: SpanId;
  setSpan: (s: SpanId) => void;
  heroRef: RefObject<HTMLElement | null>;
}) {
  const boostOn = state.boostEnabled;
  const srbMode = boostOn && state.srbActive;
  const value = srbMode ? r.srbNow.srb[span] : r.withBoosts[period];
  const passport = r.passport ? ` · +${r.passport}% passport` : "";

  return (
    <section ref={heroRef} className={cx("panel hero animate-fade-in", srbMode ? "tone-srb" : "tone-normal")}>
      <div className="relative z-10 p-5 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="inline-flex items-center gap-2 rounded-[4px] bg-elevated py-1 pl-2.5 pr-3 text-[12px] font-medium text-muted shadow-[inset_0_0_0_1px_var(--c-line)]">
            <span className="live-dot" />
            {srbMode ? "Super Rent Boost running" : boostOn ? "Boost running" : "Your rent"}
          </p>
          {boostOn ? (
            <Segmented
              label="Boost running now"
              tone
              value={srbMode ? "srb" : "normal"}
              onChange={(mode) => set({ srbActive: mode === "srb" })}
              className="w-full sm:w-[280px]"
              options={[
                { value: "normal", label: `Normal · ${formatMultiplier(r.regular.multiplier)}` },
                {
                  value: "srb",
                  label: (
                    <span className="inline-flex items-center gap-1">
                      <Sparkles className="size-3.5" /> SRB · {srbBoost(r)}
                    </span>
                  ),
                },
              ]}
            />
          ) : (
            <Chip>No boost</Chip>
          )}
        </div>

        <div className="mt-8 sm:mt-11">
          <p className="eyebrow">{srbMode ? "Earned during the event" : "Estimated rent"}</p>
          <p key={value.toString()} className="animate-num mt-2 break-all text-[44px] font-semibold leading-[1] tracking-[-0.045em] text-fg sm:text-[68px]">
            <Amount value={money(value)} prefixClass="mr-[0.06em] inline-block -translate-y-[0.42em] text-[0.46em] font-medium tracking-normal text-muted" dimClass="text-subtle" />
          </p>
          <p className="mt-3 text-[13.5px] text-muted">
            {srbMode ? SPAN_WORDS[span] : PERIOD_WORDS[period]}
            {srbMode ? ` at ${srbBoost(r)}` : boostOn ? ` with your ${formatMultiplier(r.regular.multiplier)} boost` : ", no boost"}
            {passport}
          </p>
        </div>

        <div className="mt-7">
          {srbMode ? (
            <Segmented label="Show rent for" size="sm" value={span} onChange={setSpan} options={SPANS.map((s) => ({ value: s.id, label: SPAN_SHORT[s.id] }))} />
          ) : (
            <Segmented label="Show rent for" size="sm" value={period} onChange={setPeriod} options={PERIODS.map((p) => ({ value: p.id, label: PERIOD_SHORT[p.id] }))} />
          )}
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {srbMode ? (
            <>
              <Metric className="col-span-2 sm:col-span-1" label="Same time, normal boost" value={money(r.srbNow.normal[span])} />
              <Metric label="Super Rent Boost" value={srbBoost(r)} tone />
              <Metric label="With passport" value={round(r.srbNow.effective)} />
            </>
          ) : boostOn ? (
            <>
              <Metric className="col-span-2 sm:col-span-1" label="Without a boost" value={money(r.noAds[period])} />
              <Metric label="Your ad boost" value={formatMultiplier(r.regular.multiplier)} tone />
              <Metric label="With passport" value={round(r.boostedEffective)} />
            </>
          ) : (
            <>
              <Metric className="col-span-2 sm:col-span-1" label="Parcels" value={formatCount(r.totalParcels)} />
              <Metric label="Boost" value="Off" />
              <Metric label="Passport" value={`+${r.passport}%`} tone={r.passport > 0} />
            </>
          )}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------- account */

function passportProgress(badges: number): number {
  let current = PASSPORT_TIERS[0];
  let next: (typeof PASSPORT_TIERS)[number] | undefined;
  for (const tier of PASSPORT_TIERS) {
    if (badges >= tier.minBadges) current = tier;
    else {
      next = tier;
      break;
    }
  }
  if (!next) return 1;
  return (badges - current.minBadges) / (next.minBadges - current.minBadges);
}

function AccountPanel({ state, set, r }: { state: AppState; set: Set; r: Results }) {
  const tierRange = r.regular.tier.to === null ? `${formatCount(r.regular.tier.from)}+ parcels` : `${formatCount(r.regular.tier.from)}–${formatCount(r.regular.tier.to)} parcels`;
  const setCount = (id: ParcelId, value: number) => set({ counts: { ...state.counts, [id]: value } });
  const next = r.nextPassport;

  return (
    <Panel className="animate-fade-in">
      <PanelHeader icon={<MapIcon />} title="Parcels" aside={<Chip>{formatCount(r.totalParcels)} total</Chip>} />
      <Group>
        {PARCELS.map((parcel) => (
          <Row
            key={parcel.id}
            label={parcel.label}
            sub={`$${RATES[parcel.id]}/s`}
            leading={<span className="size-2.5 shrink-0 rounded-[2px]" style={{ background: parcel.color, boxShadow: `0 0 0 4px ${parcel.color}22, 0 0 12px ${parcel.color}66` }} />}
          >
            <Stepper label={`${parcel.label} parcels`} value={state.counts[parcel.id]} onChange={(value) => setCount(parcel.id, value)} max={MAX_PARCELS} />
          </Row>
        ))}
      </Group>

      <PanelHeader icon={<Award />} title="Passport" aside={<Chip tone={r.passport > 0 ? "accent" : "neutral"}>+{r.passport}% rent</Chip>} />
      <Group>
        <Row
          label="Location badges"
          sub={next ? `${formatCount(next.minBadges - state.badges)} more for +${next.percent}%` : "Top tier reached"}
        >
          <Stepper label="Location badges owned" value={state.badges} onChange={(badges) => set({ badges })} max={1_000_000} />
        </Row>
        <div className="px-4 pb-3.5 pt-1">
          <Progress value={passportProgress(state.badges)} />
        </div>
      </Group>

      <PanelHeader icon={<Zap />} title="Rent boost" aside={<Switch checked={state.boostEnabled} onChange={(boostEnabled) => set({ boostEnabled })} label="Rent boost" />} />
      {state.boostEnabled ? (
        <Group>
          <Row label="Your ad boost" sub={`Set from your parcel count: ${tierRange}`}>
            <Chip tone="accent" className="text-[13px]">
              {formatMultiplier(r.regular.multiplier)}
            </Chip>
          </Row>
          <Row label="Boosted hours a day" sub="Each ad adds 1 hour">
            <Stepper label="Boosted hours a day" value={state.boostedHoursPerDay} onChange={(boostedHoursPerDay) => set({ boostedHoursPerDay })} min={0} max={24} decimals={1} suffix="h" />
          </Row>
          <Row label="SRB events a month" sub={`${SRB_EVENT_HOURS} h each, fully boosted`}>
            <Stepper label="SRB events a month" value={state.srbEventsPerMonth} onChange={(srbEventsPerMonth) => set({ srbEventsPerMonth })} min={0} max={MAX_SRB_EVENTS_PER_MONTH} />
          </Row>
        </Group>
      ) : (
        <p className="px-5 pb-5 text-[12.5px] leading-relaxed text-muted">Turn on if you keep an ad boost running. Your boost is picked automatically from your parcel count.</p>
      )}
    </Panel>
  );
}

/* ------------------------------------------------------------- breakdown */

function ListRow({ label, sub, value, valueClass, active, onClick }: { label: ReactNode; sub?: ReactNode; value: ReactNode; valueClass?: string; active?: boolean; onClick?: () => void }) {
  const body = (
    <>
      <span className="min-w-0">
        <span className={cx("block text-[13.5px] font-medium", active ? "text-fg" : "text-muted")}>{label}</span>
      </span>
      <span className="min-w-0 text-right">
        <span className={cx("block break-all text-[14.5px] font-semibold tracking-[-0.01em]", valueClass ?? "text-fg")}>
          {typeof value === "string" ? <Amount value={value} /> : value}
        </span>
        {sub ? <span className="tabular mt-0.5 block break-all text-[11.5px] text-subtle">{sub}</span> : null}
      </span>
    </>
  );
  const base = "relative flex w-full items-center justify-between gap-4 px-4 py-3 text-left";
  if (!onClick) return <div className={base}>{body}</div>;
  return (
    <button type="button" onClick={onClick} aria-pressed={active} className={cx(
        base,
        "transition-colors hover:bg-elevated focus-visible:bg-elevated",
        active && "bg-elevated before:absolute before:inset-y-2.5 before:left-0 before:w-[2px] before:rounded-none before:bg-gradient-to-b before:from-[var(--tone,var(--c-accent))] before:to-[var(--tone-2,var(--c-accent-2))]",
      )}>
      {body}
    </button>
  );
}

function NormalBreakdown({ state, r, period, setPeriod }: { state: AppState; r: Results; period: PeriodId; setPeriod: (p: PeriodId) => void }) {
  const boostOn = state.boostEnabled;
  const events = r.schedule.srbEnabled;
  return (
    <>
      <Panel className="animate-fade-in">
        <PanelHeader icon={<Globe />} title="Every period" aside={boostOn ? <span className="text-[11.5px] text-subtle">With boost · without</span> : null} />
        <Group>
          {PERIODS.map((p) => (
            <ListRow
              key={p.id}
              label={p.label}
              value={money(r.withBoosts[p.id])}
              sub={boostOn ? `${money(r.noAds[p.id])} without` : undefined}
              active={period === p.id}
              onClick={() => setPeriod(p.id)}
            />
          ))}
        </Group>
      </Panel>

      {events ? (
        <Panel className="tone-srb animate-fade-in">
          <PanelHeader
            icon={<Sparkles className="text-gold" />}
            title="Super Rent Boost events"
            aside={
              <Chip tone="gold">
                {srbBoost(r)} · {formatCount(state.srbEventsPerMonth)}/mo
              </Chip>
            }
          />
          <Group>
            <ListRow label={`One event · ${SRB_EVENT_HOURS} h`} value={money(r.srb.event)} valueClass="text-gold" />
            <ListRow label={`A month · ${formatCount(r.srb.hoursPerMonth)} h`} value={money(r.srb.month)} valueClass="text-gold" />
            <ListRow label={`A year · ${formatCount(r.srb.hoursPerMonth * 12)} h`} value={money(r.srb.year)} valueClass="text-gold" />
          </Group>
          <div className="mx-3 mb-3 divide-y divide-[color-mix(in_oklab,var(--c-gold)_22%,transparent)] rounded-[6px] border border-[color-mix(in_oklab,var(--c-gold)_30%,transparent)] bg-gold-soft">
            <div className="px-4 py-3.5">
              <div className="flex items-center justify-between gap-4">
                <span className="text-[13.5px] font-semibold text-fg">Average month with SRB</span>
                <span className="break-all text-right text-[17px] font-semibold tabular-nums tone-text">{money(r.averageMonth)}</span>
              </div>
              <p className="mt-1 text-[11.5px] text-muted">A year ÷ 12 ({AVG_MONTH_DAYS.toFixed(2)} days), with your SRB events spread across it.</p>
            </div>
            <div className="px-4 py-3.5">
              <div className="flex items-center justify-between gap-4">
                <span className="text-[13.5px] font-semibold text-fg">Year with SRB events</span>
                <span className="break-all text-right text-[17px] font-semibold tabular-nums tone-text">{money(r.yearWithSrb)}</span>
              </div>
              <p className="mt-1 text-[11.5px] text-muted">{money(r.srbExtraYear)} more than a year on your normal boost.</p>
            </div>
          </div>
        </Panel>
      ) : null}

      <GoalsPanel r={r} boostOn={boostOn} />
    </>
  );
}

/** "3.4 days", "152 days", with months or years alongside once it gets long. */
function formatDays(days: number): { main: string; sub?: string } {
  if (days < 1) return { main: `${(days * 24).toFixed(1)} hours` };
  const main = days < 100 ? `${days.toFixed(1)} days` : `${formatCount(Math.round(days))} days`;
  if (days >= 365) return { main, sub: `${(days / 365).toFixed(1)} years` };
  if (days >= 2 * AVG_MONTH_DAYS) return { main, sub: `${(days / AVG_MONTH_DAYS).toFixed(1)} months` };
  return { main };
}

function GoalsPanel({ r, boostOn }: { r: Results; boostOn: boolean }) {
  const [custom, setCustom] = useState(20);
  const goals = [...GOALS.map((amount) => ({ amount, custom: false })), { amount: custom, custom: true }];
  const events = r.schedule.srbEnabled;

  return (
    <Panel className="animate-fade-in">
      <PanelHeader icon={<Target />} title="Days to reach" aside={<span className="text-[11.5px] text-subtle">{boostOn ? "With your boost" : "No boost"}</span>} />
      <Group>
        {goals.map((goal) => {
          const result = daysToReach(BigInt(Math.round(goal.amount * 100)) * 10n ** 16n, r.withBoosts.day, r.averageDay);
          const shown = result ? formatDays(result.days) : null;
          const label = goal.custom ? (
            <span className="flex items-center gap-1.5">
              <span>$</span>
              <Stepper label="Your goal in dollars" value={custom} onChange={setCustom} min={1} max={1_000_000} />
            </span>
          ) : (
            `$${formatCount(goal.amount)}`
          );
          return (
            <ListRow
              key={goal.custom ? "custom" : goal.amount}
              label={label}
              value={
                shown ? (
                  <span className="inline-flex items-center gap-1.5">
                    {result?.withSrb ? <Sparkles className="size-3.5 text-gold" aria-label="SRB events included" /> : null}
                    {shown.main}
                  </span>
                ) : (
                  "—"
                )
              }
              sub={shown?.sub}
            />
          );
        })}
      </Group>
      <p className="px-5 pb-5 text-[11.5px] leading-relaxed text-muted">
        {events ? (
          <>
            Goals under a month use your normal daily rent. Longer goals (<Sparkles className="inline size-3 text-gold" />) use your average day with SRB events included.
          </>
        ) : (
          "Based on your daily rent."
        )}
      </p>
    </Panel>
  );
}

function SrbBreakdown({ r, span, setSpan }: { r: Results; span: SpanId; setSpan: (s: SpanId) => void }) {
  const { srb, normal } = r.srbNow;
  return (
    <Panel className="tone-srb animate-fade-in">
      <PanelHeader icon={<Sparkles className="text-gold" />} title="Super Rent Boost vs normal" aside={<span className="text-[11.5px] text-subtle">SRB · normal</span>} />
      <Group>
        {SPANS.map((s) => (
          <ListRow key={s.id} label={s.label} value={money(srb[s.id])} valueClass="text-gold" sub={`${money(normal[s.id])} normal`} active={span === s.id} onClick={() => setSpan(s.id)} />
        ))}
      </Group>
      <div className="mx-3 mb-3 rounded-[6px] border border-[color-mix(in_oklab,var(--c-gold)_30%,transparent)] bg-gold-soft px-4 py-3.5">
        <p className="text-[11.5px] font-medium text-muted">This event earns you</p>
        <p className="mt-0.5 break-all text-[20px] font-semibold tabular-nums tone-text">+{money(srb.event - normal.event)}</p>
        <p className="mt-0.5 text-[11.5px] text-muted">more than the same {SRB_EVENT_HOURS} hours on your normal boost routine.</p>
      </div>
    </Panel>
  );
}

function HowItWorks({ state, r }: { state: AppState; r: Results }) {
  const boostOn = state.boostEnabled;
  const passportX = r.passport ? ` × ${round(1 + r.passport / 100)} passport` : "";
  const lines: string[] = [
    `Base rent: ${formatCount(r.totalParcels)} parcels at Atlas Earth's published rate for each rarity${passportX}.`,
    boostOn
      ? state.boostedHoursPerDay >= 24
        ? `Boost running all day: every second at ${formatMultiplier(r.regular.multiplier)}.`
        : `Second and hour: while your boost is running. Day and longer: ${formatCount(state.boostedHoursPerDay)} boosted hours a day at ${formatMultiplier(r.regular.multiplier)}, the rest at 1×.`
      : "No boost: every second at 1×.",
    `Your ad boost comes from your parcel count (US tiers: 30× up to 150 parcels, down to 2× from 1,501).`,
    `Super Rent Boost: ${formatMultiplier(SRB_MULTIPLIER)} in place of your ad boost for each ${SRB_EVENT_HOURS}-hour event, boosted the whole time.`,
  ];
  if (r.srbCapped) {
    lines.push(
      `Only your first ${formatCount(SRB_PARCEL_CAP)} parcels earn ${formatMultiplier(SRB_MULTIPLIER)} during an event. The other ${formatCount(r.totalParcels - SRB_PARCEL_CAP)} earn ${formatMultiplier(r.regular.multiplier)}, so your average is ${srbBoost(r)}.`,
    );
  }
  lines.push("A month is 30 days and a year is 365 days. Every digit is shown, never rounded to cents.");

  return (
    <details className="panel group animate-fade-in">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-4 [&::-webkit-details-marker]:hidden">
        <span className="text-[14px] font-semibold tracking-[-0.01em] text-fg">How it's worked out</span>
        <span className="grid size-7 place-items-center rounded-[5px] bg-elevated shadow-[inset_0_0_0_1px_var(--c-line)]">
          <ChevronDown className="size-3.5 text-muted transition-transform duration-300 group-open:rotate-180" />
        </span>
      </summary>
      <ul className="space-y-2 px-5 pb-5 text-[12.5px] leading-relaxed text-muted">
        {lines.map((line) => (
          <li key={line} className="flex gap-2.5">
            <span className="mt-[7px] size-1 shrink-0 rounded-none bg-[var(--c-accent)]" />
            <span>{line}</span>
          </li>
        ))}
      </ul>
    </details>
  );
}

/* ------------------------------------------------------------- page */

export default function App() {
  const [state, setState] = useState<AppState>(loadState);
  const set: Set = (changes) => setState((s) => ({ ...s, ...changes }));
  const r = useMemo(() => calculate(state), [state]);
  const [period, setPeriod] = useState<PeriodId>("day");
  const [span, setSpan] = useState<SpanId>("event");
  const dark = state.theme !== "light";
  const srbMode = state.boostEnabled && state.srbActive;

  const heroRef = useRef<HTMLElement | null>(null);
  const [heroVisible, setHeroVisible] = useState(true);

  useEffect(() => saveState(state), [state]);
  useEffect(() => {
    document.documentElement.dataset.theme = state.theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#060708" : "#f4f4f1");
  }, [state.theme, dark]);
  useEffect(() => {
    const hero = heroRef.current;
    if (!hero || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => setHeroVisible(entry.isIntersecting), { threshold: 0.15 });
    observer.observe(hero);
    return () => observer.disconnect();
  }, []);

  const barValue = srbMode ? r.srbNow.srb[span] : r.withBoosts[period];
  const barLabel = srbMode ? `SRB · ${SPAN_SHORT[span].toLowerCase()}` : `Per ${PERIOD_SHORT[period] === "Sec" ? "second" : PERIOD_SHORT[period].toLowerCase()}`;

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 bg-[color-mix(in_oklab,var(--c-canvas)_70%,transparent)] backdrop-blur-xl backdrop-saturate-150">
        <div className="mx-auto flex h-16 w-full max-w-[1180px] items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <img src="/favicon.svg" alt="" width={34} height={34} className="size-[34px] drop-shadow-[0_4px_12px_rgba(0,0,0,0.35)]" />
            <div className="leading-none">
              <p className="text-[15px] font-semibold tracking-[-0.02em] text-fg">Rent Calculator</p>
              <p className="eyebrow mt-1.5">for Atlas Earth</p>
            </div>
          </div>
          <div className="flex items-center gap-2.5">
            <span className="hidden items-center gap-1.5 text-[12px] text-subtle sm:inline-flex">
              <span className="size-1.5 rounded-[1px] bg-[var(--c-accent)]" />
              Saved on this device
            </span>
            <IconButton aria-label="Toggle light or dark theme" onClick={() => set({ theme: dark ? "light" : "dark" })}>
              {dark ? <Sun className="size-4" /> : <Moon className="size-4" />}
            </IconButton>
          </div>
        </div>
        <div className="hairline" />
      </header>

      <main className="mx-auto w-full max-w-[1180px] px-4 pb-28 pt-6 sm:px-6 sm:pt-12 lg:pb-16">
        <div className="mb-6 animate-fade-in sm:mb-9">
          <p className="eyebrow">Atlas Earth · rent estimator</p>
          <h1 className="mt-2.5 text-[27px] font-semibold leading-[1.08] tracking-[-0.04em] text-fg sm:text-[40px]">
            See exactly what your land earns<span className="text-[var(--c-accent)]">.</span>
          </h1>
          <p className="mt-3 hidden max-w-[560px] text-[14.5px] leading-relaxed text-muted sm:block">
            Enter your parcels, passport badges and boost. Every figure updates as you type, down to the last digit.
          </p>
        </div>
        <div className="grid gap-4 lg:grid-cols-[400px_minmax(0,1fr)] lg:items-start lg:gap-5">
          {/* Phones: the answer first, then the inputs, then the breakdown. Desktop: inputs on the left. */}
          <div className="contents lg:col-start-2 lg:row-start-1 lg:block lg:space-y-5">
            <div className="order-1">
              <Hero state={state} set={set} r={r} period={period} setPeriod={setPeriod} span={span} setSpan={setSpan} heroRef={heroRef} />
            </div>
            <div className="order-3 space-y-4 lg:space-y-5">
              {srbMode ? <SrbBreakdown r={r} span={span} setSpan={setSpan} /> : <NormalBreakdown state={state} r={r} period={period} setPeriod={setPeriod} />}
              <HowItWorks state={state} r={r} />
            </div>
          </div>
          <div className="order-2 lg:col-start-1 lg:row-start-1">
            <AccountPanel state={state} set={set} r={r} />
          </div>
        </div>

        <footer className="mt-14">
          <div className="hairline" />
          <div className="mt-6 flex flex-col items-center justify-between gap-3 text-[12.5px] text-muted sm:flex-row">
            <p className="flex items-center gap-2.5">
              <img src="/favicon.svg" alt="" width={20} height={20} className="size-5 opacity-80" />
              <span>
              Developed with <span role="img" aria-label="love">❤️</span> by{" "}
              <a href="https://gregoryam.com" target="_blank" rel="noopener noreferrer" className="font-semibold text-fg underline-offset-4 transition-colors hover:text-accent hover:underline">
                GregoryAM
              </a>
              </span>
            </p>
            <a href="https://gregoryam.com" target="_blank" rel="noopener noreferrer" className="text-[12px] text-subtle transition-colors hover:text-accent">
              gregoryam.com
            </a>
          </div>
          <p className="mx-auto mt-4 max-w-[720px] text-center text-[11.5px] leading-relaxed text-subtle sm:mx-0 sm:text-left">
            Estimates from Atlas Earth's published base rates, your passport tier and the ad boost for your parcel count. In-game amounts may differ slightly. Not affiliated with Atlas Reality.
          </p>
        </footer>
      </main>

      {/* Phones: once the headline scrolls away, keep the answer in a floating bar. */}
      <button
        type="button"
        onClick={() => heroRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })}
        aria-hidden={heroVisible}
        tabIndex={heroVisible ? -1 : 0}
        className={cx(
          "panel fixed inset-x-3 bottom-3 z-20 flex items-center justify-between gap-3 rounded-[10px] bg-surface-solid/90 py-2 pl-4 pr-2 text-left transition-all duration-300 lg:hidden",
          srbMode ? "tone-srb" : "tone-normal",
          heroVisible ? "pointer-events-none translate-y-[140%] opacity-0" : "translate-y-0 opacity-100",
        )}
      >
        <span className="min-w-0">
          <span className="block text-[11px] font-medium text-subtle">{barLabel}</span>
          <span className="tabular block truncate text-[17px] font-semibold tracking-[-0.02em] tone-text">{money(barValue)}</span>
        </span>
        <span className="grid size-10 shrink-0 place-items-center rounded-[6px] bg-gradient-to-br from-[var(--tone)] to-[var(--tone-2)] text-on-tone">
          <ArrowUp className="size-4" strokeWidth={2.4} />
        </span>
      </button>
    </div>
  );
}
