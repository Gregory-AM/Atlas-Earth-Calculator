import { ArrowRight, Coins, ArrowUp, BookOpen, ChevronDown, Globe, PieChart, RotateCcw, Sparkles, Target } from "lucide-react";
import { RATES_URL, SiteFooter, SiteNav } from "./components/home";
import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { Amount, Chip, Group, InfoTip, Panel, Progress, Row, Segmented, Stepper, Switch, cx } from "./components/ui";
import { AD_INTERVAL_MINUTES, BUCKS_PER_AD, MAX_PARCELS, MAX_SRB_EVENTS_PER_MONTH, PARCELS, PASSPORT_TIERS, RATES, SRB_EVENT_HOURS, SRB_MULTIPLIER, SRB_PARCEL_CAP, type ParcelId } from "./config/game";
import { bucksFor } from "./engine/bucks";
import { AVG_MONTH_DAYS, daysToReach, GOALS, MONTH_DAYS, MONTH_NOTE, PERIODS, SPANS, type PeriodId, type Results, type SpanId } from "./engine";
import type { AppState } from "./models/types";
import { createDefaultState } from "./storage/state";
import { useAppState } from "./storage/useAppState";
import { formatAmount, formatCount, formatMultiplier, parseAtto, type Atto } from "./utilities/money";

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
  month: `every ${MONTH_DAYS}-day month`,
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

/* ------------------------------------------------------------- building blocks */

/**
 * One bite-sized card: a step number or icon, a title, one plain sentence saying what it's for, then
 * its content.
 */
function Block({
  step,
  icon,
  title,
  desc,
  aside,
  srb,
  children,
}: {
  step?: number;
  icon?: ReactNode;
  title: string;
  desc?: ReactNode;
  aside?: ReactNode;
  srb?: boolean;
  children?: ReactNode;
}) {
  return (
    <Panel className={cx("animate-fade-in", srb && "tone-srb")}>
      <div className="flex items-start justify-between gap-3 px-5 pb-4 pt-5">
        <div className="flex min-w-0 items-start gap-3">
          {step ? (
            <span className="tabular grid size-8 shrink-0 place-items-center rounded-[6px] bg-accent-soft font-mono text-[12.5px] font-semibold text-accent shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--c-accent)_28%,transparent)]">
              {step}
            </span>
          ) : (
            <span
              className={cx(
                "grid size-8 shrink-0 place-items-center rounded-[6px] shadow-[inset_0_0_0_1px_var(--c-line)] [&>svg]:size-[15px] [&>svg]:stroke-[1.75]",
                srb ? "bg-gold-soft text-gold" : "bg-elevated text-muted",
              )}
            >
              {icon}
            </span>
          )}
          <div className="min-w-0 pt-px">
            <h2 className="text-[14.5px] font-semibold leading-tight tracking-[-0.01em] text-fg">{title}</h2>
            {desc ? <p className="mt-1 text-[12.5px] leading-snug text-muted">{desc}</p> : null}
          </div>
        </div>
        {aside ? <div className="shrink-0">{aside}</div> : null}
      </div>
      {children}
    </Panel>
  );
}

const tileBase = "relative min-w-0 rounded-[6px] bg-inset px-3.5 py-3.5 sm:px-4 text-left shadow-[inset_0_0_0_1px_var(--c-line)]";
const goldTile = "bg-gold-soft shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--c-gold)_30%,transparent)]";

/** A small figure: label, value, and an optional line under it. Clickable tiles pick what the headline shows. */
function Tile({
  label,
  value,
  sub,
  tone,
  active,
  onClick,
  className,
}: {
  label: ReactNode;
  value: ReactNode;
  sub?: ReactNode;
  tone?: "gold" | "gradient";
  active?: boolean;
  onClick?: () => void;
  className?: string;
}) {
  const body = (
    <>
      <span className="eyebrow block truncate">{label}</span>
      <span className={cx("mt-2 block break-all text-[15px] font-semibold leading-tight tracking-[-0.025em] sm:text-[17px]", tone === "gold" ? "text-gold" : tone === "gradient" ? "tone-text" : "text-fg")}>
        {typeof value === "string" ? <Amount value={value} /> : value}
      </span>
      {sub ? <span className="tabular mt-1.5 block text-[11.5px] leading-snug text-subtle [overflow-wrap:anywhere]">{sub}</span> : null}
    </>
  );
  if (!onClick) return <div className={cx(tileBase, className)}>{body}</div>;
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cx(
        tileBase,
        "transition-[background-color,box-shadow] hover:bg-elevated focus-visible:bg-elevated",
        active && "bg-elevated shadow-[inset_0_0_0_1px_var(--tone,var(--c-accent)),0_0_0_3px_color-mix(in_oklab,var(--tone,var(--c-accent))_14%,transparent)]",
        className,
      )}
    >
      {body}
    </button>
  );
}

function Tiles({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx("mx-3 mb-3 grid gap-2", className ?? "grid-cols-2 sm:grid-cols-3")}>{children}</div>;
}

/* ------------------------------------------------------------- inputs: three steps */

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

function ParcelsStep({ state, set, r }: { state: AppState; set: Set; r: Results }) {
  const setCount = (id: ParcelId, value: number) => set({ counts: { ...state.counts, [id]: value } });
  return (
    <Block step={1} title="Your parcels" desc="How many of each rarity you own. Rarer parcels earn more." aside={<Chip>{formatCount(r.totalParcels)} total</Chip>}>
      <Group>
        {PARCELS.map((parcel) => (
          <Row
            key={parcel.id}
            label={parcel.label}
            sub={`$${RATES[parcel.id]}/s each`}
            leading={<span className="size-2.5 shrink-0 rounded-[2px]" style={{ background: parcel.color, boxShadow: `0 0 0 4px ${parcel.color}22, 0 0 12px ${parcel.color}66` }} />}
          >
            <Stepper label={`${parcel.label} parcels`} value={state.counts[parcel.id]} onChange={(value) => setCount(parcel.id, value)} max={MAX_PARCELS} />
          </Row>
        ))}
      </Group>
    </Block>
  );
}

function PassportStep({ state, set, r }: { state: AppState; set: Set; r: Results }) {
  const next = r.nextPassport;
  return (
    <Block step={2} title="Passport badges" desc="Location badges raise your passport tier and add a rent bonus." aside={<Chip tone={r.passport > 0 ? "accent" : "neutral"}>+{r.passport}%</Chip>}>
      <Group>
        <Row label="Badges owned" sub={next ? `${formatCount(next.minBadges - state.badges)} more for +${next.percent}%` : "Top tier reached"}>
          <Stepper label="Location badges owned" value={state.badges} onChange={(badges) => set({ badges })} max={1_000_000} />
        </Row>
        <div className="px-4 pb-3.5 pt-1">
          <Progress value={passportProgress(state.badges)} />
        </div>
      </Group>
    </Block>
  );
}

function BoostStep({ state, set, r }: { state: AppState; set: Set; r: Results }) {
  const tierRange = r.regular.tier.to === null ? `${formatCount(r.regular.tier.from)}+ parcels` : `${formatCount(r.regular.tier.from)}–${formatCount(r.regular.tier.to)} parcels`;
  return (
    <Block
      step={3}
      title="Rent boost"
      desc={state.boostEnabled ? "Ads multiply your rent while the boost runs." : "Turn on if you keep an ad boost running."}
      aside={<Switch checked={state.boostEnabled} onChange={(boostEnabled) => set({ boostEnabled })} label="Rent boost" />}
    >
      {state.boostEnabled ? (
        <Group>
          <Row label="Your ad boost" sub={`Set by your parcel count: ${tierRange}`}>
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
      ) : null}
    </Block>
  );
}

/* ------------------------------------------------------------- results */

function PeriodsBlock({ state, r, period, setPeriod }: { state: AppState; r: Results; period: PeriodId; setPeriod: (p: PeriodId) => void }) {
  const boostOn = state.boostEnabled;
  return (
    <Block icon={<Globe />} title="Rent by period" desc={boostOn ? "With your boost, and without it underneath. Tap one to show it above." : "Tap one to show it above."}>
      <Tiles>
        {PERIODS.map((p) => (
          <Tile
            key={p.id}
            label={p.id === "month" ? <>{p.label}<InfoTip text={MONTH_NOTE} /></> : p.label}
            value={money(r.withBoosts[p.id])}
            sub={boostOn ? `${money(r.noAds[p.id])} without` : undefined}
            active={period === p.id}
            onClick={() => setPeriod(p.id)}
          />
        ))}
      </Tiles>
    </Block>
  );
}

function BucksBlock({ state, set }: { state: AppState; set: Set }) {
  const b = bucksFor(state.bucksHoursPerDay, MONTH_DAYS);
  return (
    <Block
      icon={<Coins />}
      title="Atlas Bucks"
      desc={`Watch the Atlas Bucks ad every ${AD_INTERVAL_MINUTES} minutes. Each ad pays ${BUCKS_PER_AD} Atlas Bucks.`}
      aside={<Chip tone="gold">{formatCount(b.adsPerDay)} ads a day</Chip>}
    >
      <Group>
        <Row label="Hours a day you watch" sub={`24 h is ${formatCount(bucksFor(24, MONTH_DAYS).day)} Atlas Bucks a day`}>
          <Stepper label="Hours a day you watch the Atlas Bucks ad" value={state.bucksHoursPerDay} onChange={(bucksHoursPerDay) => set({ bucksHoursPerDay })} min={0} max={24} decimals={1} suffix="h" />
        </Row>
      </Group>
      <Tiles className="grid-cols-2">
        <Tile label="A day" value={formatCount(b.day)} tone="gold" sub="Atlas Bucks" />
        <Tile label="A week · 7 d" value={formatCount(b.week)} tone="gold" sub="Atlas Bucks" />
        <Tile label={<>{`A month · ${MONTH_DAYS} d`}<InfoTip text={MONTH_NOTE} /></>} value={formatCount(b.month)} tone="gold" sub="Atlas Bucks" />
        <Tile label="A year · 365 d" value={formatCount(b.year)} tone="gold" sub="Atlas Bucks" />
      </Tiles>
    </Block>
  );
}

function SrbEventsBlock({ state, r }: { state: AppState; r: Results }) {
  return (
    <Block
      srb
      icon={<Sparkles />}
      title="Super Rent Boost events"
      desc={`${formatCount(state.srbEventsPerMonth)} a month, ${SRB_EVENT_HOURS} hours each at ${srbBoost(r)}.`}
      aside={<Chip tone="gold">{srbBoost(r)}</Chip>}
    >
      <Tiles>
        <Tile label={`One event · ${SRB_EVENT_HOURS} h`} value={money(r.srb.event)} tone="gold" />
        <Tile label={`A month · ${formatCount(r.srb.hoursPerMonth)} h`} value={money(r.srb.month)} tone="gold" />
        <Tile label={`A year · ${formatCount(r.srb.hoursPerMonth * 12)} h`} value={money(r.srb.year)} tone="gold" className="col-span-2 sm:col-span-1" />
      </Tiles>
      <Tiles className="grid-cols-1 sm:grid-cols-2">
        <Tile className={goldTile} label="Average month with SRB" value={money(r.averageMonth)} tone="gradient" sub={`A year ÷ 12 (${AVG_MONTH_DAYS.toFixed(2)} days)`} />
        <Tile className={goldTile} label="Year with SRB events" value={money(r.yearWithSrb)} tone="gradient" sub={`${money(r.srbExtraYear)} more than without`} />
      </Tiles>
    </Block>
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

function GoalsBlock({ r }: { r: Results }) {
  const [custom, setCustom] = useState(20);
  const events = r.schedule.srbEnabled;
  const reach = (amount: number) => {
    const result = daysToReach(BigInt(Math.round(amount * 100)) * 10n ** 16n, r.withBoosts.day, r.averageDay);
    if (!result) return { value: "—" as ReactNode, sub: undefined };
    const shown = formatDays(result.days);
    return {
      value: (
        <span className="inline-flex items-center gap-1.5">
          {result.withSrb ? <Sparkles className="size-3.5 shrink-0 text-gold" aria-label="SRB events included" /> : null}
          {shown.main}
        </span>
      ) as ReactNode,
      sub: shown.sub,
    };
  };
  const mine = reach(custom);

  return (
    <Block
      icon={<Target />}
      title="Time to reach a goal"
      desc={
        events ? (
          <>
            Short goals use your daily rent. Longer ones (<Sparkles className="inline size-3 text-gold" />) include your SRB events.
          </>
        ) : (
          "Based on your daily rent."
        )
      }
    >
      <Tiles className="grid-cols-2 sm:grid-cols-4">
        {GOALS.map((amount) => {
          const goal = reach(amount);
          return <Tile key={amount} label={`$${formatCount(amount)}`} value={goal.value} sub={goal.sub} />;
        })}
        <div className={cx(tileBase, "bg-accent-soft px-2.5 shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--c-accent)_30%,transparent)]")}>
          <span className="eyebrow block">Your goal · $</span>
          <span className="mt-1.5 block">
            <Stepper compact label="Your goal in dollars" value={custom} onChange={setCustom} min={1} max={1_000_000} />
          </span>
          <span className="mt-2 block text-[14.5px] font-semibold tracking-[-0.01em] text-fg">{mine.value}</span>
          {mine.sub ? <span className="tabular mt-0.5 block text-[11.5px] text-subtle">{mine.sub}</span> : null}
        </div>
      </Tiles>
    </Block>
  );
}

/** Each rarity's share of your daily rent. Boosts and passport scale every parcel alike, so shares follow base rent. */
function RentByRarity({ state, r }: { state: AppState; r: Results }) {
  const parts = PARCELS.map((parcel) => ({ ...parcel, base: BigInt(state.counts[parcel.id]) * (parseAtto(RATES[parcel.id]) ?? 0n) }));
  const total = parts.reduce((sum, part) => sum + part.base, 0n);
  if (total === 0n) return null;
  const rows = parts.map((part) => ({ ...part, day: (r.withBoosts.day * part.base) / total, share: (Number(part.base) / Number(total)) * 100 }));
  const pct = (share: number) => (share === 0 ? "0%" : share < 0.01 ? "<0.01%" : share < 1 ? `${share.toFixed(2)}%` : `${share.toFixed(1)}%`);

  return (
    <Block icon={<PieChart />} title="Where your rent comes from" desc="Each rarity's share of your daily rent.">
      <div className="mx-5 mb-4 flex h-2 gap-[2px] overflow-hidden rounded-[2px]">
        {rows
          .filter((row) => row.share > 0)
          .map((row) => (
            <span key={row.id} title={`${row.label} ${pct(row.share)}`} className="h-full transition-[flex-grow] duration-500" style={{ flexGrow: Math.max(row.share, 0.6), background: row.color }} />
          ))}
      </div>
      <Tiles className="grid-cols-2 sm:grid-cols-4">
        {rows.map((row) => (
          <Tile
            key={row.id}
            label={
              <span className="flex items-center gap-1.5">
                <span className="size-2 rounded-[2px]" style={{ background: row.color }} />
                {row.label}
              </span>
            }
            value={money(row.day)}
            sub={pct(row.share)}
          />
        ))}
      </Tiles>
    </Block>
  );
}

function SrbBreakdown({ r, span, setSpan }: { r: Results; span: SpanId; setSpan: (s: SpanId) => void }) {
  const { srb, normal } = r.srbNow;
  return (
    <Block srb icon={<Sparkles />} title="This event vs your normal boost" desc="Gold is what the event pays, with your normal boost underneath. Tap one to show it above.">
      <Tiles>
        {SPANS.map((s, i) => (
          <Tile
            key={s.id}
            label={s.label}
            value={money(srb[s.id])}
            tone="gold"
            sub={`${money(normal[s.id])} normal`}
            active={span === s.id}
            onClick={() => setSpan(s.id)}
            className={i === 2 ? "col-span-2 sm:col-span-1" : undefined}
          />
        ))}
      </Tiles>
      <Tiles className="grid-cols-1">
        <Tile className={goldTile} label="Extra from this event" value={`+${money(srb.event - normal.event)}`} tone="gradient" sub={`More than the same ${SRB_EVENT_HOURS} hours on your normal boost.`} />
      </Tiles>
    </Block>
  );
}

function RatesLink() {
  return (
    <a href={RATES_URL} className="panel group flex items-center justify-between gap-4 p-5 transition-transform hover:-translate-y-0.5">
      <span className="flex items-center gap-3">
        <span className="grid size-8 shrink-0 place-items-center rounded-[6px] bg-elevated text-muted shadow-[inset_0_0_0_1px_var(--c-line)]">
          <BookOpen className="size-[15px]" strokeWidth={1.75} />
        </span>
        <span>
          <span className="block text-[14.5px] font-semibold tracking-[-0.01em] text-fg">Rates and tiers</span>
          <span className="mt-0.5 block text-[12.5px] text-muted">Every rate, boost tier and passport bonus, with yours marked.</span>
        </span>
      </span>
      <ArrowRight className="size-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5" />
    </a>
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
  lines.push(`A month is the current one (${MONTH_DAYS} days) and a year is 365 days. Every digit is shown, never rounded to cents.`);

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
  const { state, set, r, dark, toggleTheme } = useAppState();
  const [period, setPeriod] = useState<PeriodId>("day");
  const [span, setSpan] = useState<SpanId>("event");
  const srbMode = state.boostEnabled && state.srbActive;

  const heroRef = useRef<HTMLElement | null>(null);
  const [heroVisible, setHeroVisible] = useState(true);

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
      <SiteNav page="calculator" dark={dark} onToggleTheme={toggleTheme} />

      <main className="mx-auto w-full max-w-[1180px] px-4 pb-28 pt-6 sm:px-6 sm:pt-10 lg:pb-20">
        <div className="mb-6 flex animate-fade-in items-end justify-between gap-4 sm:mb-8">
          <div>
          <p className="eyebrow">Calculator</p>
          <h1 className="mt-2.5 text-[26px] font-semibold leading-[1.08] tracking-[-0.04em] text-fg sm:text-[36px]">
            Run your numbers<span className="text-[var(--c-accent)]">.</span>
          </h1>
          <p className="mt-2.5 hidden max-w-[560px] text-[14.5px] leading-relaxed text-muted sm:block">
            Every figure updates as you type and is saved on this device.
          </p>
          </div>
          <button
            type="button"
            onClick={() => {
              if (window.confirm("Reset all parcels, badges and boost settings to the defaults?")) set({ ...createDefaultState(), theme: state.theme });
            }}
            className="inline-flex h-9 shrink-0 items-center gap-2 rounded-[6px] bg-elevated px-3 text-[12.5px] font-medium text-muted shadow-[inset_0_0_0_1px_var(--c-line)] transition-colors hover:text-fg"
          >
            <RotateCcw className="size-3.5" /> Reset
          </button>
        </div>
        <div className="grid gap-4 lg:grid-cols-[400px_minmax(0,1fr)] lg:items-start lg:gap-5">
          {/* Phones: the answer first, then the three input steps, then the breakdown. Desktop: inputs on the left. */}
          <div className="contents lg:col-start-2 lg:row-start-1 lg:block lg:space-y-5">
            <div className="order-1">
              <Hero state={state} set={set} r={r} period={period} setPeriod={setPeriod} span={span} setSpan={setSpan} heroRef={heroRef} />
            </div>
            <div className="order-3 space-y-4 lg:space-y-5">
              {srbMode ? (
                <SrbBreakdown r={r} span={span} setSpan={setSpan} />
              ) : (
                <>
                  <PeriodsBlock state={state} r={r} period={period} setPeriod={setPeriod} />
                  {r.schedule.srbEnabled ? <SrbEventsBlock state={state} r={r} /> : null}
                  <GoalsBlock r={r} />
                </>
              )}
              <BucksBlock state={state} set={set} />
              <RentByRarity state={state} r={r} />
              <HowItWorks state={state} r={r} />
              <RatesLink />
            </div>
          </div>
          <div className="order-2 space-y-4 lg:col-start-1 lg:row-start-1 lg:space-y-5">
            <ParcelsStep state={state} set={set} r={r} />
            <PassportStep state={state} set={set} r={r} />
            <BoostStep state={state} set={set} r={r} />
          </div>
        </div>
      </main>
      <SiteFooter />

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
