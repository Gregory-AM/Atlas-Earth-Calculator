/**
 * The rent calculator. Inputs sit in one hairline panel on the left; the answer and the breakdown stack on the
 * right. On phones the answer comes first, then the inputs, then the breakdown, with a floating answer bar.
 */
import { ArrowRight, ArrowUp, BookOpen, ChevronDown, RotateCcw, Sparkles } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { RATES_URL, SiteFooter, SiteNav } from "./components/home";
import { Amount, Chip, InfoTip, Progress, Segmented, Stepper, Switch, cx } from "./components/ui";
import { MAX_PARCELS, MAX_SRB_EVENTS_PER_MONTH, PARCELS, PASSPORT_TIERS, RATES, SRB_EVENT_HOURS, SRB_MULTIPLIER, SRB_PARCEL_CAP, type ParcelId } from "./config/game";
import { AVG_MONTH_DAYS, daysToReach, GOALS, MONTH_DAYS, MONTH_NOTE, PERIODS, SPANS, type PeriodId, type Results, type SpanId } from "./engine";
import type { AppState } from "./models/types";
import { LoadedPlayer } from "./components/loaded-player";
import { playerUrl } from "./map/client";
import { forgetPlayer, rememberPlayer, savedPlayer, takePlayerLoad } from "./storage/player";
import { createDefaultState } from "./storage/state";
import { useAppState } from "./storage/useAppState";
import { formatAmount, formatCount, formatMultiplier, parseAtto, type Atto } from "./utilities/money";

type Set = (changes: Partial<AppState>) => void;

/** Every meaningful digit, never rounded to cents, so it matches working it out by hand. */
const money = (value: Atto): string => formatAmount(value);

const round = (value: number) => formatMultiplier(Number(value.toFixed(2)));

/** The avatar the proxy sends, or null when the player has none. */
const avatarUrl = (data: { avatarUrl?: string | null }): string | null => (typeof data.avatarUrl === "string" && data.avatarUrl ? data.avatarUrl : null);

/** The SRB boost for this account: 50×, or the average once parcels past 150,000 only earn the ad boost. */
const srbBoost = (r: Results) => (r.srbCapped ? round(r.srbMultiplier) : formatMultiplier(SRB_MULTIPLIER));

const PERIOD_SHORT: Record<PeriodId, string> = { second: "Sec", hour: "Hour", day: "Day", week: "Week", month: "Month", year: "Year" };
/** Shorter labels for phones, where six options share one row. */
const PERIOD_TINY: Record<PeriodId, string> = { second: "Sec", hour: "Hr", day: "Day", week: "Wk", month: "Mon", year: "Yr" };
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

/* ------------------------------------------------------------- primitives */

function Label({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cx("font-mono text-[9.5px] uppercase tracking-[0.16em] text-subtle", className)}>{children}</p>;
}

/** A card in the breakdown stack. */
function Card({ title, note, aside, children, className }: { title: ReactNode; note?: ReactNode; aside?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cx("panel rounded-[14px]", className)}>
      <div className="flex items-start justify-between gap-3 px-5 pt-5">
        <div className="min-w-0">
          <h2 className="text-[14px] font-semibold tracking-[-0.02em] text-fg">{title}</h2>
          {note ? <p className="mt-1 text-[11.5px] leading-snug text-muted">{note}</p> : null}
        </div>
        {aside ? <div className="shrink-0">{aside}</div> : null}
      </div>
      <div className="px-5 pb-5 pt-4">{children}</div>
    </section>
  );
}

/** One figure in a strip: a row on phones, a column with a hairline on wider screens. */
function Figure({ label, value, tone, className }: { label: ReactNode; value: ReactNode; tone?: boolean; className?: string }) {
  return (
    <div className={cx("flex min-w-0 items-baseline justify-between gap-4 py-2.5 sm:block sm:px-4 sm:py-3 sm:first:pl-0 sm:last:pr-0", className)}>
      <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-subtle">{label}</p>
      <p className={cx("text-[13.5px] font-semibold tracking-[-0.02em] tabular sm:mt-1", tone ? "tone-text" : "text-fg")}>
        {typeof value === "string" ? <Amount value={value} /> : value}
      </p>
    </div>
  );
}

/** The strip that holds a few figures. */
const figureStrip = "divide-y divide-line border-y border-line sm:grid sm:grid-cols-3 sm:divide-x sm:divide-y-0";

/** A numbered block in the inputs panel. */
function InputSection({ step, title, note, aside, children }: { step: string; title: string; note: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <div>
      <div className="flex items-start justify-between gap-3 px-5 pb-1 pt-5">
        <div className="flex min-w-0 items-start gap-3">
          <span className="mt-px font-mono text-[10px] tabular text-subtle">{step}</span>
          <div className="min-w-0">
            <h2 className="text-[13.5px] font-semibold tracking-[-0.015em] text-fg">{title}</h2>
            <p className="mt-0.5 text-[11.5px] leading-snug text-muted">{note}</p>
          </div>
        </div>
        {aside ? <div className="shrink-0">{aside}</div> : null}
      </div>
      <div className="px-5 pb-4 pt-2">{children}</div>
    </div>
  );
}

/** A label and a control, with a hairline above every row but the first. */
function InputRow({ label, note, lead, children }: { label: ReactNode; note?: ReactNode; lead?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex min-h-[52px] items-center justify-between gap-3 border-t border-line py-2 first:border-t-0">
      <div className="flex min-w-0 items-center gap-2.5">
        {lead}
        <div className="min-w-0">
          <p className="truncate text-[12.5px] font-medium text-fg">{label}</p>
          {note ? <p className="mt-0.5 truncate text-[10.5px] text-subtle">{note}</p> : null}
        </div>
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

/* ------------------------------------------------------------- answer */

function Answer({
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

  return (
    <section ref={heroRef} className={cx("panel rounded-[14px]", srbMode ? "tone-srb" : "tone-normal")}>
      <div className="p-5 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="inline-flex items-center gap-2">
            <span className="live-dot" />
            <Label className="text-muted">{srbMode ? "Super Rent Boost running" : boostOn ? "Boost running" : "No boost"}</Label>
          </span>
          {boostOn ? (
            <Segmented
              label="Boost running now"
              tone
              value={srbMode ? "srb" : "normal"}
              onChange={(mode) => set({ srbActive: mode === "srb" })}
              className="w-full sm:w-[268px]"
              options={[
                { value: "normal", label: `Normal ${formatMultiplier(r.regular.multiplier)}` },
                {
                  value: "srb",
                  label: (
                    <span className="inline-flex items-center gap-1">
                      <Sparkles className="size-3.5" /> SRB {srbBoost(r)}
                    </span>
                  ),
                },
              ]}
            />
          ) : null}
        </div>

        <div className="mt-8">
          <Label>{srbMode ? "Earned during the event" : "Estimated rent"}</Label>
        </div>
        <p key={value.toString()} className="animate-num mt-3 break-all text-[42px] font-semibold leading-[0.95] tracking-[-0.05em] text-fg sm:text-[68px]">
          <Amount value={money(value)} prefixClass="mr-[0.04em] inline-block -translate-y-[0.44em] text-[0.44em] font-medium tracking-normal text-muted" dimClass="text-subtle" />
        </p>
        <p className="mt-3 text-[12.5px] text-muted">
          {srbMode ? SPAN_WORDS[span] : PERIOD_WORDS[period]}
          {srbMode ? ` at ${srbBoost(r)}` : boostOn ? ` with your ${formatMultiplier(r.regular.multiplier)} boost` : ", no boost"}
          {r.passport ? `, +${r.passport}% passport` : ""}
        </p>

        {/* The options change with the mode, so they slide in from the right and settle. */}
        <div key={srbMode ? "srb" : "normal"} className="mt-7 animate-slide-in">
          {srbMode ? (
            <Segmented label="Show rent for" size="sm" value={span} onChange={setSpan} options={SPANS.map((s) => ({ value: s.id, label: SPAN_SHORT[s.id] }))} />
          ) : (
            <Segmented
              label="Show rent for"
              size="sm"
              value={period}
              onChange={setPeriod}
              options={PERIODS.map((p) => ({
                value: p.id,
                label: (
                  <>
                    <span className="sm:hidden">{PERIOD_TINY[p.id]}</span>
                    <span className="hidden sm:inline">{PERIOD_SHORT[p.id]}</span>
                  </>
                ),
              }))}
            />
          )}
        </div>

        <div className={cx("mt-5", figureStrip)}>
          {srbMode ? (
            <>
              <Figure label="Same time, normal" value={money(r.srbNow.normal[span])} />
              <Figure label="Super Rent Boost" value={srbBoost(r)} tone />
              <Figure label="With passport" value={round(r.srbNow.effective)} />
            </>
          ) : boostOn ? (
            <>
              <Figure label="Without a boost" value={money(r.noAds[period])} />
              <Figure label="Your ad boost" value={formatMultiplier(r.regular.multiplier)} tone />
              <Figure label="With passport" value={round(r.boostedEffective)} />
            </>
          ) : (
            <>
              <Figure label="Parcels" value={formatCount(r.totalParcels)} />
              <Figure label="Boost" value="Off" />
              <Figure label="Passport" value={`+${r.passport}%`} tone={r.passport > 0} />
            </>
          )}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------- inputs */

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
    <InputSection step="01" title="Your parcels" note="How many of each rarity you own." aside={<Label className="pt-1">{formatCount(r.totalParcels)} total</Label>}>
      <div>
        {PARCELS.map((parcel) => (
          <InputRow
            key={parcel.id}
            label={parcel.label}
            note={`$${RATES[parcel.id]}/s`}
            lead={<span className="size-2 shrink-0 rounded-[1px]" style={{ background: parcel.color }} />}
          >
            <div className="w-[150px]">
              <Stepper label={`${parcel.label} parcels`} value={state.counts[parcel.id]} onChange={(value) => setCount(parcel.id, value)} max={MAX_PARCELS} compact />
            </div>
          </InputRow>
        ))}
      </div>
    </InputSection>
  );
}

function PassportStep({ state, set, r }: { state: AppState; set: Set; r: Results }) {
  const next = r.nextPassport;
  return (
    <InputSection
      step="02"
      title="Passport badges"
      note="Location badges add a rent bonus."
      aside={<Label className="pt-1 text-accent">{r.passport > 0 ? `+${r.passport}%` : "None yet"}</Label>}
    >
      <InputRow label="Badges owned" note={next ? `${formatCount(next.minBadges - state.badges)} more for +${next.percent}%` : "Top tier reached"}>
        <div className="w-[150px]">
          <Stepper label="Location badges owned" value={state.badges} onChange={(badges) => set({ badges })} max={1_000_000} compact />
        </div>
      </InputRow>
      <div className="pt-3">
        <Progress value={passportProgress(state.badges)} />
      </div>
    </InputSection>
  );
}

function BoostStep({ state, set, r }: { state: AppState; set: Set; r: Results }) {
  const tierRange = r.regular.tier.to === null ? `${formatCount(r.regular.tier.from)}+` : `${formatCount(r.regular.tier.from)}–${formatCount(r.regular.tier.to)}`;
  return (
    <InputSection
      step="03"
      title="Ad boost"
      note={state.boostEnabled ? "Ads multiply your rent while it runs." : "Turn on if you keep a boost running."}
      aside={<Switch checked={state.boostEnabled} onChange={(boostEnabled) => set({ boostEnabled })} label="Rent boost" />}
    >
      {state.boostEnabled ? (
        <div>
          <InputRow label="Your ad boost" note={`Set by your parcel count: ${tierRange} parcels`}>
            <Chip tone="accent">{formatMultiplier(r.regular.multiplier)}</Chip>
          </InputRow>
          <InputRow label="Boosted hours a day" note="Each ad adds 1 hour">
            <div className="w-[150px]">
              <Stepper label="Boosted hours a day" value={state.boostedHoursPerDay} onChange={(boostedHoursPerDay) => set({ boostedHoursPerDay })} min={0} max={24} decimals={1} suffix="h" compact />
            </div>
          </InputRow>
          <InputRow label="SRB events a month" note={`${SRB_EVENT_HOURS} h each, fully boosted`}>
            <div className="w-[150px]">
              <Stepper label="SRB events a month" value={state.srbEventsPerMonth} onChange={(srbEventsPerMonth) => set({ srbEventsPerMonth })} min={0} max={MAX_SRB_EVENTS_PER_MONTH} compact />
            </div>
          </InputRow>
        </div>
      ) : (
        <p className="text-[11.5px] leading-relaxed text-subtle">Your rent still counts, at 1× the whole time.</p>
      )}
    </InputSection>
  );
}

/* ------------------------------------------------------------- breakdown */

function PeriodsBlock({ state, r, period, setPeriod }: { state: AppState; r: Results; period: PeriodId; setPeriod: (p: PeriodId) => void }) {
  const boostOn = state.boostEnabled;
  return (
    <Card title="Rent by period" note="Tap a row to show it in the answer." aside={boostOn ? <Label className="pt-1">Boost on</Label> : <Label className="pt-1">No boost</Label>}>
      <div className="divide-y divide-line border-y border-line">
        {PERIODS.map((p) => {
          const active = period === p.id;
          return (
            <button
              key={p.id}
              type="button"
              aria-pressed={active}
              onClick={() => setPeriod(p.id)}
              className={cx("group grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-2 py-2.5 text-left transition-colors", active ? "bg-elevated" : "hover:bg-elevated/60")}
            >
              <span className={cx("flex min-w-0 items-center gap-2 text-[12.5px]", active ? "text-fg" : "text-muted group-hover:text-fg")}>
                {p.label}
                {p.id === "month" ? <InfoTip text={MONTH_NOTE} /> : null}
              </span>
              <span className="min-w-0 text-right">
                <span className="block text-[13px] font-semibold tracking-[-0.01em] text-fg tabular">
                  <Amount value={money(r.withBoosts[p.id])} dimClass="text-subtle" />
                </span>
                {boostOn ? (
                  <span className="mt-0.5 block text-[10px] text-subtle tabular">
                    <Amount value={money(r.noAds[p.id])} dimClass="text-subtle" /> without
                  </span>
                ) : null}
              </span>
            </button>
          );
        })}
      </div>
    </Card>
  );
}

function SrbEventsBlock({ state, r }: { state: AppState; r: Results }) {
  return (
    <Card
      className="tone-srb"
      title="Super Rent Boost events"
      note={`${formatCount(state.srbEventsPerMonth)} a month, ${SRB_EVENT_HOURS} hours each.`}
      aside={<Chip tone="gold">{srbBoost(r)}</Chip>}
    >
      <div className={figureStrip}>
        <Figure label="One event" value={money(r.srb.event)} />
        <Figure label={`A month · ${formatCount(r.srb.hoursPerMonth)} h`} value={money(r.srb.month)} />
        <Figure label={`A year · ${formatCount(r.srb.hoursPerMonth * 12)} h`} value={money(r.srb.year)} />
      </div>
      <div className="mt-4 space-y-2">
        <div className="flex items-baseline justify-between gap-3 rounded-[8px] bg-gold-soft px-3.5 py-2.5 shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--c-gold)_24%,transparent)]">
          <span className="text-[11.5px] text-muted">Average month with SRB</span>
          <span className="text-[13px] font-semibold text-gold tabular">
            <Amount value={money(r.averageMonth)} />
          </span>
        </div>
        <div className="flex items-baseline justify-between gap-3 rounded-[8px] bg-gold-soft px-3.5 py-2.5 shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--c-gold)_24%,transparent)]">
          <span className="text-[11.5px] text-muted">Year with SRB events</span>
          <span className="text-[13px] font-semibold text-gold tabular">
            <Amount value={money(r.yearWithSrb)} />
          </span>
        </div>
        <p className="pt-1 text-[10.5px] text-subtle">
          +<Amount value={money(r.srbExtraYear)} /> more than a year without events.
        </p>
      </div>
    </Card>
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

/** The calendar day a goal lands on, counting from today. */
const readyOn = (days: number) => {
  if (days < 1) return "Today";
  const d = new Date();
  d.setDate(d.getDate() + Math.ceil(days));
  return d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", year: days >= 300 ? "numeric" : undefined });
};

function GoalsBlock({ r }: { r: Results }) {
  const [custom, setCustom] = useState(20);
  const events = r.schedule.srbEnabled;
  const reach = (amount: number) => daysToReach(BigInt(Math.round(amount * 100)) * 10n ** 16n, r.withBoosts.day, r.averageDay);
  const mine = reach(custom);
  const shown = mine ? formatDays(mine.days) : null;
  const rows = GOALS.map((amount) => ({ amount, result: reach(amount) }));
  const longest = Math.max(1e-9, ...rows.map((row) => row.result?.days ?? 0));

  return (
    <Card
      title="Time to a goal"
      note={events ? "Long goals count your SRB events." : "Based on your daily rent."}
    >
      <div className="rounded-[8px] bg-inset px-4 py-3.5 shadow-[inset_0_0_0_1px_var(--c-line)]">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <Label>Your goal</Label>
            <div className="mt-2 flex items-center gap-2">
              <span className="text-[18px] font-semibold text-muted">$</span>
              <Stepper label="Your goal in dollars" value={custom} onChange={setCustom} min={1} max={1_000_000} />
            </div>
          </div>
          <div className="min-w-0 text-left sm:text-right">
            <Label>Ready in</Label>
            <p key={custom} className="animate-num mt-1.5 flex items-center gap-2 text-[26px] font-semibold leading-none tracking-[-0.04em] text-fg tabular sm:justify-end sm:text-[30px]">
              {mine?.withSrb ? <Sparkles className="size-4 shrink-0 text-gold" aria-label="SRB events included" /> : null}
              {shown ? shown.main : "—"}
            </p>
            <p className="mt-1.5 text-[10.5px] text-muted">
              {mine && shown ? `${readyOn(mine.days)}${shown.sub ? ` · ${shown.sub}` : ""}` : "Add parcels to see this."}
            </p>
          </div>
        </div>
      </div>

      <div className="mt-4 border-t border-line pt-3">
        <Label className="px-1 pb-2">Along the way</Label>
        {rows.map(({ amount, result }) => {
          const info = result ? formatDays(result.days) : null;
          const active = custom === amount;
          return (
            <button
              key={amount}
              type="button"
              onClick={() => setCustom(amount)}
              aria-pressed={active}
              className={cx("group grid w-full grid-cols-[3rem_minmax(0,1fr)_auto] items-center gap-3 rounded-[6px] px-1.5 py-2 text-left transition-colors hover:bg-elevated", active && "bg-elevated")}
            >
              <span className="text-[12px] font-semibold text-fg tabular">${formatCount(amount)}</span>
              <span className="h-1 overflow-hidden rounded-full bg-[var(--c-line)]">
                <span
                  className={cx("block h-full rounded-full transition-[width] duration-500", active ? "bg-accent" : "bg-[color-mix(in_oklab,var(--c-accent)_40%,transparent)]")}
                  style={{ width: `${result ? Math.max(3, (result.days / longest) * 100) : 0}%` }}
                />
              </span>
              <span className="flex items-center justify-end gap-1.5 text-right text-[11.5px] font-medium text-muted group-hover:text-fg tabular">
                {result?.withSrb ? <Sparkles className="size-3 shrink-0 text-gold" aria-label="SRB events included" /> : null}
                {info ? info.main : "—"}
              </span>
            </button>
          );
        })}
      </div>
    </Card>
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
    <Card title="Where your rent comes from" note="Each rarity's share of your daily rent.">
      <div className="flex h-1.5 gap-[2px] overflow-hidden">
        {rows
          .filter((row) => row.share > 0)
          .map((row) => (
            <span key={row.id} title={`${row.label} ${pct(row.share)}`} className="h-full min-w-[3px] transition-[flex-grow] duration-500" style={{ flexGrow: Math.max(row.share, 0.6), flexBasis: 0, background: row.color }} />
          ))}
      </div>
      <div className="mt-4 divide-y divide-line border-t border-line">
        {rows.map((row) => (
          <div key={row.id} className="flex items-center justify-between gap-3 py-2">
            <span className="flex min-w-0 items-center gap-2 text-[12px] text-muted">
              <span className="size-1.5 shrink-0 rounded-[1px]" style={{ background: row.color }} />
              {row.label}
            </span>
            <span className="flex items-baseline gap-3">
              <span className="text-[10.5px] text-subtle tabular">{pct(row.share)}</span>
              <span className="text-[12.5px] font-semibold text-fg tabular">
                <Amount value={money(row.day)} dimClass="text-subtle" />
              </span>
            </span>
          </div>
        ))}
      </div>
    </Card>
  );
}

function SrbBreakdown({ r, span, setSpan }: { r: Results; span: SpanId; setSpan: (s: SpanId) => void }) {
  const { srb, normal } = r.srbNow;
  return (
    <Card
      className="tone-srb"
      title="This event vs your normal boost"
      note="Gold is what the event pays, with your normal boost underneath."
      aside={<Chip tone="gold">{srbBoost(r)}</Chip>}
    >
      <div className="divide-y divide-line border-y border-line">
        {SPANS.map((s) => {
          const active = span === s.id;
          return (
            <button
              key={s.id}
              type="button"
              aria-pressed={active}
              onClick={() => setSpan(s.id)}
              className={cx("grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-2 py-2.5 text-left transition-colors", active ? "bg-elevated" : "hover:bg-elevated/60")}
            >
              <span className={cx("text-[12.5px]", active ? "text-fg" : "text-muted")}>{s.label}</span>
              <span className="text-right">
                <span className="block text-[13px] font-semibold text-gold tabular">
                  <Amount value={money(srb[s.id])} />
                </span>
                <span className="mt-0.5 block text-[10px] text-subtle tabular">
                  <Amount value={money(normal[s.id])} dimClass="text-subtle" /> normal
                </span>
              </span>
            </button>
          );
        })}
      </div>
      <div className="mt-4 flex items-baseline justify-between gap-3 rounded-[8px] bg-gold-soft px-3.5 py-2.5 shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--c-gold)_24%,transparent)]">
        <span className="text-[11.5px] text-muted">Extra from this event</span>
        <span className="text-[13px] font-semibold text-gold tabular">
          +<Amount value={money(srb.event - normal.event)} />
        </span>
      </div>
    </Card>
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
    <details className="panel group rounded-[14px]">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-4 [&::-webkit-details-marker]:hidden">
        <span className="text-[13.5px] font-semibold tracking-[-0.01em] text-fg">How it's worked out</span>
        <span className="grid size-7 place-items-center rounded-[6px] text-muted shadow-[inset_0_0_0_1px_var(--c-line)]">
          <ChevronDown className="size-3.5 transition-transform duration-300 group-open:rotate-180" />
        </span>
      </summary>
      <ul className="space-y-2.5 px-5 pb-5 text-[12.5px] leading-relaxed text-muted">
        {lines.map((line) => (
          <li key={line} className="flex gap-2.5">
            <span className="mt-[7px] size-1 shrink-0 bg-accent" />
            <span>{line}</span>
          </li>
        ))}
      </ul>
    </details>
  );
}

function RatesLink() {
  return (
    <a
      href={RATES_URL}
      className="group flex items-center justify-between gap-4 rounded-[14px] px-5 py-4 shadow-[inset_0_0_0_1px_var(--c-line)] transition-colors hover:shadow-[inset_0_0_0_1px_var(--c-line-strong)]"
    >
      <span className="flex min-w-0 items-center gap-3">
        <BookOpen className="size-4 shrink-0 text-muted" strokeWidth={1.6} />
        <span className="min-w-0">
          <span className="block text-[13px] font-semibold tracking-[-0.01em] text-fg">Rates and tiers</span>
          <span className="mt-0.5 block text-[11.5px] leading-snug text-muted">Every rate, boost tier and passport bonus, with yours marked.</span>
        </span>
      </span>
      <ArrowRight className="size-4 shrink-0 text-subtle transition-transform group-hover:translate-x-0.5" />
    </a>
  );
}

/* ------------------------------------------------------------- page */

/** How often the calculator reads a followed player's numbers again while the page is open. */
const PLAYER_REFRESH_MS = 30_000;

/** True when two rarity counts are the same, so a player's own edits can be told from the loaded numbers. */
const sameCounts = (a: Record<ParcelId, number>, b: Record<ParcelId, number>) => PARCELS.every((parcel) => a[parcel.id] === b[parcel.id]);

export default function App() {
  const { state, set, r, dark, toggleTheme } = useAppState();
  // Numbers handed over by the map page: read once, then put into the parcel rows.
  const [loaded, setLoaded] = useState(() => takePlayerLoad());
  // The latest values, so the refresh timer always reads the current numbers.
  const stateNow = useRef(state);
  stateNow.current = state;
  const loadedNow = useRef(loaded);
  loadedNow.current = loaded;
  // Numbers come from Atlas Earth until the player asks to type their own.
  /**
   * Reads one player's real numbers from the proxy and puts them in the parcel rows.
   * `previous` is the server snapshot saved for a remembered player, used before this page holds the player.
   * The rows are left alone when the player has typed different numbers by hand, so edits are never lost,
   * even after a page refresh.
   */
  const findPlayer = async (id: string, previous: { counts: Record<ParcelId, number>; badges: number | null } | null = null) => {
    try {
      const response = await fetch(playerUrl(id, true), { credentials: "include", cache: "no-store" });
      if (!response.ok) return;
      const data = (await response.json()) as {
        name: string | null;
        avatarUrl: string | null;
        parcels: number | null;
        rarities: Record<ParcelId, number> | null;
        badges: number | null;
        accrued: string | null;
        at: number | null;
      };
      if (!data.parcels || !data.rarities) return;
      const followed = loadedNow.current;
      // The numbers the server sent last time: the player already followed, or the snapshot from the last visit.
      const known = followed?.id === id ? followed : previous;
      // With no earlier snapshot, hand edits cannot be told apart, so the saved inputs stay as they are.
      const untouched =
        known !== null &&
        sameCounts(stateNow.current.counts, known.counts) &&
        (known.badges === null || stateNow.current.badges === known.badges);
      // A server that does not send badges leaves the passport step as the player set it.
      const badges = typeof data.badges === "number" && Number.isFinite(data.badges) ? Math.max(0, Math.floor(data.badges)) : null;
      if (untouched) set(badges === null ? { counts: data.rarities } : { counts: data.rarities, badges });
      rememberPlayer(id, data.name, { counts: data.rarities, badges });
      setLoaded({
        id,
        name: data.name,
        avatar: avatarUrl(data),
        parcels: data.parcels,
        counts: data.rarities,
        badges,
        accrued: typeof data.accrued === "string" ? data.accrued : null,
        readAt: typeof data.at === "number" && Number.isFinite(data.at) ? data.at : Date.now(),
      });
    } catch {
      // Nothing loads: the rows stay as they are.
    }
  };
  useEffect(() => {
    if (loaded) {
      set(loaded.badges === null ? { counts: loaded.counts } : { counts: loaded.counts, badges: loaded.badges });
      if (loaded.id) rememberPlayer(loaded.id, loaded.name, { counts: loaded.counts, badges: loaded.badges });
      return;
    }
    // A player this browser follows: read their numbers again, so a parcel bought since the last visit shows up.
    const saved = savedPlayer();
    if (saved) void findPlayer(saved.id, saved.numbers);
    // Runs once: the handover is already used up after this.
  }, []);
  // While a player is followed, read their numbers again every so often and as soon as this page comes back
  // to the front (a player sets down a parcel in the game, then returns to the calculator).
  const followedId = loaded?.id ?? null;
  useEffect(() => {
    if (!followedId) return;
    let lastFetch = Date.now();
    const refresh = () => {
      if (document.visibilityState !== "visible" || Date.now() - lastFetch < 3000) return;
      lastFetch = Date.now();
      void findPlayer(followedId);
    };
    const timer = window.setInterval(refresh, PLAYER_REFRESH_MS);
    const back = () => refresh();
    document.addEventListener("visibilitychange", back);
    window.addEventListener("focus", back);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", back);
      window.removeEventListener("focus", back);
    };
  }, [followedId]);
  const { period, span } = state;
  const setPeriod = (period: PeriodId) => set({ period });
  const setSpan = (span: SpanId) => set({ span });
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

  // The floating bar gives way to the footer: nothing should sit over it.
  const [footerVisible, setFooterVisible] = useState(false);
  useEffect(() => {
    const footer = document.querySelector("footer");
    if (!footer || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => setFooterVisible(entry.isIntersecting), { threshold: 0 });
    observer.observe(footer);
    return () => observer.disconnect();
  }, []);
  const barHidden = heroVisible || footerVisible;

  const barValue = srbMode ? r.srbNow.srb[span] : r.withBoosts[period];
  const barLabel = srbMode ? `SRB · ${SPAN_SHORT[span].toLowerCase()}` : `Per ${PERIOD_SHORT[period] === "Sec" ? "second" : PERIOD_SHORT[period].toLowerCase()}`;

  return (
    <div className="min-h-screen">
      <SiteNav page="calculator" dark={dark} onToggleTheme={toggleTheme} />

      <main className="mx-auto w-full max-w-[1160px] px-5 pb-28 pt-10 sm:px-8 sm:pt-14 lg:pb-20">
        <div className="flex animate-fade-in flex-wrap items-end justify-between gap-5">
          <div>
            <div className="flex items-center gap-3">
              <span className="inline-flex size-1.5 rounded-full bg-accent" />
              <Label className="text-muted">Rent calculator</Label>
            </div>
            <h1 className="mt-4 text-[32px] font-semibold leading-[1.02] tracking-[-0.05em] text-fg sm:text-[44px]">Run your numbers.</h1>
            <p className="mt-3 max-w-[480px] text-[13.5px] leading-relaxed text-muted">Open the map, tap your parcel, then choose Use in calculator. Every figure updates as you type.</p>
          </div>
          <button
            type="button"
            onClick={() => {
              if (window.confirm("Reset all parcels, badges and boost settings to the defaults?")) set({ ...createDefaultState(), theme: state.theme });
            }}
            className="inline-flex h-9 shrink-0 items-center gap-2 rounded-[7px] px-3.5 text-[12px] font-medium text-muted shadow-[inset_0_0_0_1px_var(--c-line)] transition-colors hover:text-fg hover:shadow-[inset_0_0_0_1px_var(--c-line-strong)] focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none"
          >
            <RotateCcw className="size-3.5" /> Reset
          </button>
        </div>

        <LoadedPlayer
          loaded={loaded}
          perSecond={money(r.withBoosts.second)}
          rate={r.withBoosts.second}
          onClear={() => {
            setLoaded(null);
            forgetPlayer();
          }}
        />

        <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)] lg:items-start lg:gap-6">
          {/* Phones: the answer first, then the three input steps, then the breakdown. Desktop: inputs on the left. */}
          <div className="contents lg:col-start-2 lg:row-start-1 lg:block lg:space-y-5">
            <div className="order-1">
              <Answer state={state} set={set} r={r} period={period} setPeriod={setPeriod} span={span} setSpan={setSpan} heroRef={heroRef} />
            </div>
            <div className="order-3 space-y-4 pt-1 lg:space-y-5 lg:pt-0">
              {srbMode ? (
                <SrbBreakdown r={r} span={span} setSpan={setSpan} />
              ) : (
                <>
                  <PeriodsBlock state={state} r={r} period={period} setPeriod={setPeriod} />
                  {r.schedule.srbEnabled ? <SrbEventsBlock state={state} r={r} /> : null}
                  <GoalsBlock r={r} />
                </>
              )}
              <RentByRarity state={state} r={r} />
              <HowItWorks state={state} r={r} />
              <RatesLink />
            </div>
          </div>

          <div className="order-2 lg:sticky lg:top-24 lg:col-start-1 lg:row-start-1">
            <div className="mb-2.5 flex items-center justify-between gap-3 px-1">
              <Label className="text-muted">Your numbers</Label>
            </div>
            <div className="panel divide-y divide-line rounded-[14px]">
              <ParcelsStep state={state} set={set} r={r} />
              <PassportStep state={state} set={set} r={r} />
              <BoostStep state={state} set={set} r={r} />
            </div>
            <p className="mt-3 px-1 text-[10.5px] leading-relaxed text-subtle">Saved in this browser. No account, nothing to sign up for.</p>
          </div>
        </div>
      </main>

      <SiteFooter />

      {/* Phones: once the answer scrolls away, keep it in a floating bar. */}
      <button
        type="button"
        onClick={() => heroRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })}
        aria-hidden={barHidden}
        tabIndex={barHidden ? -1 : 0}
        className={cx(
          "panel fixed inset-x-3 bottom-3 z-20 flex items-center justify-between gap-3 rounded-[12px] bg-surface-solid/92 py-2 pl-4 pr-2 text-left transition-all duration-300 lg:hidden",
          srbMode ? "tone-srb" : "tone-normal",
          barHidden ? "pointer-events-none translate-y-[140%] opacity-0" : "translate-y-0 opacity-100",
        )}
      >
        <span className="min-w-0">
          <span className="block font-mono text-[9.5px] uppercase tracking-[0.14em] text-subtle">{barLabel}</span>
          <span className="mt-0.5 block truncate text-[16px] font-semibold tracking-[-0.02em] tone-text tabular">{money(barValue)}</span>
        </span>
        <span className="grid size-9 shrink-0 place-items-center rounded-[7px] bg-gradient-to-br from-[var(--tone)] to-[var(--tone-2)] text-on-tone">
          <ArrowUp className="size-4" strokeWidth={2.4} />
        </span>
      </button>
    </div>
  );
}
