/**
 * The rent calculator, built as a dashboard: a framed shell with a top bar, a control sidebar, a headline
 * answer, a metric strip and a bento grid of breakdown panels. On phones the answer comes first, then the
 * inputs, then the breakdown, with a floating answer bar.
 */
import { ArrowRight, BookOpen, Calculator, LayoutDashboard, Layers, ListChecks, PieChart, RotateCcw, SlidersHorizontal, Sparkles, Target, TrendingUp } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { RATES_URL } from "./components/home";
import { AppShell, ThemeButton } from "./components/app-shell";
import { Amount, Chip, InfoTip, Progress, Segmented, Stepper, Switch, cx } from "./components/ui";
import { MAX_PARCELS, MAX_SRB_EVENTS_PER_MONTH, PARCELS, PASSPORT_TIERS, RATES, SRB_EVENT_HOURS, SRB_MULTIPLIER, SRB_PARCEL_CAP, US_BOOST_TIERS, type ParcelId } from "./config/game";
import { AVG_MONTH_DAYS, daysToReach, GOALS, MONTH_DAYS, MONTH_NOTE, PERIODS, SPANS, type PeriodId, type Results, type SpanId } from "./engine";
import type { AppState } from "./models/types";
import { playerUrl } from "./leaderboard/client";
import { LoadedPlayer } from "./components/loaded-player";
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

/** A gold icon tile, matching the season pass and Atlas Bucks cards. */
const iconTile = "grid size-9 shrink-0 place-items-center rounded-[9px] bg-gold-soft text-gold shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--c-gold)_30%,transparent)] [&>svg]:size-4 [&>svg]:stroke-[1.8]";

/** The gold line along the top of every card. */
function TopLine() {
  return <span aria-hidden className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-[var(--c-gold)] via-[var(--c-gold-2)] to-transparent" />;
}

/** A panel in the breakdown grid: a solid card with a gold top line, an icon tile and a ruled header. */
function Card({ title, note, aside, icon, tone, children, className }: { title: ReactNode; note?: ReactNode; aside?: ReactNode; icon?: ReactNode; tone?: "srb" | "normal"; children: ReactNode; className?: string }) {
  return (
    <section className={cx("calc-card overflow-hidden", tone === "srb" ? "tone-srb" : "tone-normal", className)}>
      <TopLine />
      <header className="flex items-start justify-between gap-3 border-b border-line px-5 py-4 sm:px-6">
        <div className="flex min-w-0 items-start gap-3">
          {icon ? <span className={iconTile}>{icon}</span> : null}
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
function HeroStat({ label, value, tone }: { label: ReactNode; value: ReactNode; tone?: boolean }) {
  return (
    <div className="min-w-0 rounded-[10px] bg-inset px-3.5 py-3 shadow-[inset_0_0_0_1px_var(--c-line)]">
      <dt className="truncate font-mono text-[9px] uppercase tracking-[0.14em] text-subtle">{label}</dt>
      <dd className={cx("mt-1.5 break-all text-[14px] font-semibold tracking-[-0.02em] tabular", tone ? "tone-text" : "text-fg")}>
        {typeof value === "string" ? <Amount value={value} dimClass="opacity-40" /> : value}
      </dd>
    </div>
  );
}

/** A numbered block in the control sidebar. */
function InputSection({ step, title, note, aside, children }: { step: string; title: string; note: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section>
      <div className="flex items-start justify-between gap-3 px-5 pb-1 pt-5">
        <div className="flex min-w-0 items-start gap-3">
          <span className="mt-px inline-flex h-[18px] min-w-[24px] shrink-0 items-center justify-center rounded-[3px] bg-gold-soft px-1 font-mono text-[9.5px] font-medium tabular text-gold shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--c-gold)_30%,transparent)]">
            {step}
          </span>
          <div className="min-w-0">
            <h2 className="text-[13px] font-semibold tracking-[-0.01em] text-fg">{title}</h2>
            <p className="mt-0.5 text-[11px] leading-snug text-muted">{note}</p>
          </div>
        </div>
        {aside ? <div className="shrink-0">{aside}</div> : null}
      </div>
      <div className="px-5 pb-4 pt-2">{children}</div>
    </section>
  );
}

/** A label and a control, with a hairline above every row but the first. */
function InputRow({ label, note, lead, children }: { label: ReactNode; note?: ReactNode; lead?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex min-h-[50px] items-center justify-between gap-3 border-t border-line py-2 first:border-t-0">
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

/** A row in a selectable list, used by the period tables. */
function rowClass(active: boolean) {
  return cx("group relative flex w-full items-center justify-between gap-3 px-2.5 py-2.5 text-left transition-colors", active ? "bg-accent-soft" : "hover:bg-elevated");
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
}: {
  state: AppState;
  set: Set;
  r: Results;
  period: PeriodId;
  setPeriod: (p: PeriodId) => void;
  span: SpanId;
  setSpan: (s: SpanId) => void;
}) {
  const boostOn = state.boostEnabled;
  const srbMode = boostOn && state.srbActive;
  const value = srbMode ? r.srbNow.srb[span] : r.withBoosts[period];

  return (
    <section className={cx("calc-card hero animate-fade-in overflow-hidden p-5 sm:p-6", srbMode ? "tone-srb" : "tone-normal")}>
      <span aria-hidden className="absolute inset-x-0 top-0 z-10 h-[2px] bg-gradient-to-r from-[var(--tone)] via-[var(--tone-2)] to-transparent" />
      <div className="relative z-10">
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

        <div className="mt-5">
          <Label>{srbMode ? "Earned during the event" : "Estimated rent"}</Label>
        </div>
        <p key={value.toString()} className="animate-num tone-text mt-2.5 w-fit max-w-full break-all text-[46px] font-semibold leading-[0.9] tracking-[-0.05em] sm:text-[68px]">
          <Amount value={money(value)} dimClass="opacity-40" />
        </p>
        <p className="mt-2.5 text-[12.5px] leading-snug text-muted sm:text-[13px]">
          {srbMode ? SPAN_WORDS[span] : PERIOD_WORDS[period]}
          {srbMode ? ` at ${srbBoost(r)}` : boostOn ? ` with your ${formatMultiplier(r.regular.multiplier)} boost` : ", no boost"}
          {r.passport ? `, +${r.passport}% passport` : ""}
        </p>

        {/* The options change with the mode, so they slide in from the right and settle. */}
        <div key={srbMode ? "srb" : "normal"} className="mt-6 animate-slide-in">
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

        <dl className="mt-5 grid grid-cols-1 gap-2 sm:grid-cols-3">
          {srbMode ? (
            <>
              <HeroStat label="Same time, normal" value={money(r.srbNow.normal[span])} />
              <HeroStat label="Super Rent Boost" value={srbBoost(r)} tone />
              <HeroStat label="With passport" value={round(r.srbNow.effective)} />
            </>
          ) : boostOn ? (
            <>
              <HeroStat label="Without a boost" value={money(r.noAds[period])} />
              <HeroStat label="Your ad boost" value={formatMultiplier(r.regular.multiplier)} tone />
              <HeroStat label="With passport" value={round(r.boostedEffective)} />
            </>
          ) : (
            <>
              <HeroStat label="Parcels" value={formatCount(r.totalParcels)} />
              <HeroStat label="Boost" value="Off" />
              <HeroStat label="Passport" value={`+${r.passport}%`} tone={r.passport > 0} />
            </>
          )}
        </dl>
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
      aside={<Label className="pt-1 text-gold">{r.passport > 0 ? `+${r.passport}%` : "None yet"}</Label>}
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

/** A parcel bracket as text: the first tier starts at 0, so it reads 0–150. */
function tierRange(from: number, to: number | null): string {
  const start = from <= 1 ? 0 : from;
  return to === null ? `${formatCount(start)}+` : `${formatCount(start)}–${formatCount(to)}`;
}

function BoostStep({ state, set, r }: { state: AppState; set: Set; r: Results }) {
  const tierRangeText = tierRange(r.regular.tier.from, r.regular.tier.to);
  return (
    <InputSection
      step="03"
      title="Ad boost"
      note={state.boostEnabled ? "Ads multiply your rent while it runs." : "Turn on if you keep a boost running."}
      aside={<Switch checked={state.boostEnabled} onChange={(boostEnabled) => set({ boostEnabled })} label="Rent boost" />}
    >
      {state.boostEnabled ? (
        <div>
          <InputRow label="Your ad boost" note={`Set by your parcel count: ${tierRangeText} parcels`}>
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

/** The full ad boost ladder, with your tier marked and the jump to the next one counted down. */
function TierBlock({ r }: { r: Results }) {
  const tiers = US_BOOST_TIERS;
  const index = Math.max(0, tiers.findIndex((tier) => tier.minParcels === r.regular.tier.from));
  const current = tiers[index];
  const next = tiers[index + 1];
  const toNext = next ? next.minParcels - r.totalParcels : 0;
  const progress = next ? (r.totalParcels - current.minParcels) / Math.max(1, next.minParcels - current.minParcels) : 1;
  const top = tiers[0].multiplier;

  return (
    <Card
      title="Boost tiers"
      note="Your ad boost by parcel count. Your tier is marked."
      icon={<Layers />}
      aside={<Chip tone="accent">Your tier · {formatMultiplier(current.multiplier)}</Chip>}
    >
      {next ? (
        <div className="mb-4 rounded-[10px] bg-inset px-4 py-3.5 shadow-[inset_0_0_0_1px_var(--c-line)]">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <p className="text-[12.5px] font-medium text-fg">
              {formatCount(toNext)} more {toNext === 1 ? "parcel" : "parcels"} to {formatMultiplier(next.multiplier)} at {formatCount(next.minParcels)}
            </p>
            <p className="text-[11px] text-subtle tabular">
              {formatCount(r.totalParcels)} / {formatCount(next.minParcels)}
            </p>
          </div>
          <Progress value={Math.max(0, Math.min(1, progress))} className="mt-2.5" />
          <p className="mt-2 text-[10.5px] leading-snug text-subtle">
            {next.multiplier < current.multiplier
              ? `At ${formatCount(next.minParcels)} parcels your boost drops from ${formatMultiplier(current.multiplier)} to ${formatMultiplier(next.multiplier)}. Save Atlas Bucks and buy past it in one go.`
              : `At ${formatCount(next.minParcels)} parcels your boost rises from ${formatMultiplier(current.multiplier)} to ${formatMultiplier(next.multiplier)}.`}
          </p>
        </div>
      ) : (
        <div className="mb-4 rounded-[10px] bg-inset px-4 py-3.5 text-[11.5px] text-muted shadow-[inset_0_0_0_1px_var(--c-line)]">
          You are in the top boost tier: {formatMultiplier(current.multiplier)} from {formatCount(current.minParcels)} parcels.
        </div>
      )}
      <ul className="grid gap-x-8 gap-y-1 lg:grid-cols-2">
        {tiers.map((tier, i) => {
          const active = i === index;
          const nextFrom = tiers[i + 1]?.minParcels;
          return (
            <li
              key={tier.minParcels}
              className={cx(
                "-mx-2.5 flex items-center gap-3 rounded-[6px] px-2.5 py-2",
                active && "bg-accent-soft shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--c-accent)_35%,transparent)]",
              )}
            >
              <span className={cx("tabular w-[92px] shrink-0 text-[12px]", active ? "font-semibold text-fg" : "text-muted")}>
                {tierRange(tier.minParcels, nextFrom === undefined ? null : nextFrom - 1)}
              </span>
              <span className="relative h-1.5 min-w-0 flex-1 overflow-hidden rounded-[2px] bg-inset shadow-[inset_0_0_0_1px_var(--c-line)]">
                <span
                  className={cx(
                    "absolute inset-y-0 left-0 rounded-[2px]",
                    active ? "bg-gradient-to-r from-[var(--c-accent-2)] to-[var(--c-accent)]" : "bg-[var(--c-line-strong)]",
                  )}
                  style={{ width: `${Math.max(6, (tier.multiplier / top) * 100)}%` }}
                />
              </span>
              <span className={cx("tabular w-10 shrink-0 text-right text-[12.5px] font-semibold", active ? "text-accent" : "text-fg")}>
                {formatMultiplier(tier.multiplier)}
              </span>
              <span className="w-9 shrink-0 text-right">
                {active ? <span className="rounded-[3px] bg-accent px-1.5 py-px text-[9px] font-semibold uppercase tracking-[0.08em] text-on-tone">You</span> : null}
              </span>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

function PeriodsBlock({ state, r, period, setPeriod }: { state: AppState; r: Results; period: PeriodId; setPeriod: (p: PeriodId) => void }) {
  const boostOn = state.boostEnabled;
  return (
    <Card
      title="Rent by period"
      note="Tap a row to show it in the answer."
      icon={<TrendingUp />}
      aside={<Chip tone={boostOn ? "accent" : "neutral"}>{boostOn ? "Boost on" : "No boost"}</Chip>}
    >
      <div className="-mx-2.5 divide-y divide-line">
        {PERIODS.map((p) => {
          const active = period === p.id;
          return (
            <button key={p.id} type="button" aria-pressed={active} onClick={() => setPeriod(p.id)} className={rowClass(active)}>
              <span className="min-w-0">
                <span className={cx("flex items-center gap-1.5 text-[12.5px] font-medium", active ? "text-fg" : "text-muted group-hover:text-fg")}>
                  {p.label}
                  {p.id === "month" ? <InfoTip text={MONTH_NOTE} /> : null}
                </span>
                {boostOn ? (
                  <span className="mt-0.5 block text-[10px] text-subtle tabular">
                    <Amount value={money(r.noAds[p.id])} dimClass="text-subtle" /> without
                  </span>
                ) : null}
              </span>
              <span className="min-w-0 text-right">
                <span className={cx("block text-[12.5px] font-semibold tracking-[-0.01em] tabular", active ? "text-gold" : "text-fg")}>
                  <Amount value={money(r.withBoosts[p.id])} dimClass="text-subtle" />
                </span>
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
      tone="srb"
      title="Super Rent Boost events"
      note={`${formatCount(state.srbEventsPerMonth)} a month, ${SRB_EVENT_HOURS} hours each.`}
      icon={<Sparkles />}
      aside={<Chip tone="gold">{srbBoost(r)}</Chip>}
    >
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <HeroStat label="One event" value={money(r.srb.event)} />
        <HeroStat label={`A month · ${formatCount(r.srb.hoursPerMonth)} h`} value={money(r.srb.month)} />
        <HeroStat label={`A year · ${formatCount(r.srb.hoursPerMonth * 12)} h`} value={money(r.srb.year)} />
      </div>
      <div className="mt-4 space-y-2">
        <div className="flex items-baseline justify-between gap-3 rounded-[8px] bg-gold-soft px-3.5 py-2.5 shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--c-gold)_24%,transparent)]">
          <span className="text-[11.5px] text-muted">Average month with SRB</span>
          <span className="text-[12.5px] font-semibold text-gold tabular">
            <Amount value={money(r.averageMonth)} />
          </span>
        </div>
        <div className="flex items-baseline justify-between gap-3 rounded-[8px] bg-gold-soft px-3.5 py-2.5 shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--c-gold)_24%,transparent)]">
          <span className="text-[11.5px] text-muted">Year with SRB events</span>
          <span className="text-[12.5px] font-semibold text-gold tabular">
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
    <Card tone="srb" title="Time to a goal" note={events ? "Long goals count your SRB events." : "Based on your daily rent."} icon={<Target />}>
      <div className="rounded-[10px] bg-inset px-4 py-3.5 shadow-[inset_0_0_0_1px_var(--c-line)]">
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
            <p key={custom} className="animate-num tone-text mt-1.5 flex items-center gap-2 text-[26px] font-semibold leading-none tracking-[-0.04em] tabular sm:justify-end sm:text-[30px]">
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
              className={cx("group grid w-full grid-cols-[3rem_minmax(0,1fr)_auto] items-center gap-3 rounded-[4px] px-1.5 py-2 text-left transition-colors hover:bg-elevated", active && "bg-elevated")}
            >
              <span className="text-[12px] font-semibold text-fg tabular">${formatCount(amount)}</span>
              <span className="h-1 overflow-hidden rounded-full bg-[var(--c-line)]">
                <span
                  className={cx(
                    "block h-full rounded-full transition-[width] duration-500",
                    active ? "bg-gradient-to-r from-[var(--c-gold)] to-[var(--c-gold-2)]" : "bg-[color-mix(in_oklab,var(--c-gold)_40%,transparent)]",
                  )}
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
    <Card title="Where your rent comes from" note="Each rarity's share of your daily rent." icon={<PieChart />}>
      <div className="flex h-2 gap-[2px] overflow-hidden rounded-full">
        {rows
          .filter((row) => row.share > 0)
          .map((row) => (
            <span key={row.id} title={`${row.label} ${pct(row.share)}`} className="h-full min-w-[3px] transition-[flex-grow] duration-500" style={{ flexGrow: Math.max(row.share, 0.6), flexBasis: 0, background: row.color }} />
          ))}
      </div>
      <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
        {rows.map((row) => (
          <div key={row.id} className="flex items-center justify-between gap-3 rounded-[10px] bg-inset px-3.5 py-3 shadow-[inset_0_0_0_1px_var(--c-line)]">
            <span className="flex min-w-0 items-center gap-2 text-[12px] text-muted">
              <span className="size-2 shrink-0 rounded-[2px]" style={{ background: row.color }} />
              {row.label}
            </span>
            <span className="flex items-baseline gap-3">
              <span className="text-[10.5px] text-subtle tabular">{pct(row.share)}</span>
              <span className="text-[13px] font-semibold text-fg tabular">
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
      tone="srb"
      title="This event vs your normal boost"
      note="Gold is what the event pays, with your normal boost underneath."
      icon={<Sparkles />}
      aside={<Chip tone="gold">{srbBoost(r)}</Chip>}
    >
      <div className="-mx-2.5 divide-y divide-line">
        {SPANS.map((s) => {
          const active = span === s.id;
          return (
            <button key={s.id} type="button" aria-pressed={active} onClick={() => setSpan(s.id)} className={rowClass(active)}>
              <span className={cx("text-[12.5px]", active ? "font-medium text-fg" : "text-muted")}>{s.label}</span>
              <span className="text-right">
                <span className="block text-[12.5px] font-semibold text-gold tabular">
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
        <span className="text-[12.5px] font-semibold text-gold tabular">
          +<Amount value={money(srb.event - normal.event)} />
        </span>
      </div>
    </Card>
  );
}

/** The method, always open: one numbered row for each step behind the answer. */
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
    <Card title="How it's worked out" note="The steps behind the number above, with your current inputs." icon={<ListChecks />}>
      <ol className="divide-y divide-line">
        {lines.map((line, index) => (
          <li key={line} className="flex items-start gap-3.5 py-3 first:pt-0 last:pb-0">
            <span className="mt-[3px] font-mono text-[9.5px] tabular text-gold">{String(index + 1).padStart(2, "0")}</span>
            <span className="text-[12px] leading-relaxed text-muted">{line}</span>
          </li>
        ))}
      </ol>
    </Card>
  );
}

function RatesLink() {
  return (
    <a
      href={RATES_URL}
      className="calc-card group flex items-center justify-between gap-4 overflow-hidden px-5 py-4 transition-shadow hover:shadow-[inset_0_0_0_1px_var(--c-line-strong)]"
    >
      <TopLine />
      <span className="flex min-w-0 items-center gap-3">
        <span className={cx(iconTile, "size-10 rounded-[10px]")}>
          <BookOpen />
        </span>
        <span className="min-w-0">
          <span className="block text-[13.5px] font-semibold tracking-[-0.015em] text-fg">Rates and tiers</span>
          <span className="mt-0.5 block text-[11.5px] leading-snug text-muted">Every rate, boost tier and passport bonus, with yours marked.</span>
        </span>
      </span>
      <ArrowRight className="size-4 shrink-0 text-subtle transition-transform group-hover:translate-x-0.5" />
    </a>
  );
}

/* ------------------------------------------------------------- dashboard KPIs */

const PERIOD_KPI: Record<PeriodId, string> = { second: "Second", hour: "Hour", day: "Day", week: "Week", month: "Month", year: "Year" };

/** The metric strip: rent at every period in one band. Each cell jumps the answer to that period. */
function KpiStrip({ state, r, period, setPeriod }: { state: AppState; r: Results; period: PeriodId; setPeriod: (p: PeriodId) => void }) {
  const srb = r.schedule.srbEnabled;
  return (
    <section aria-label="Rent at a glance" className="calc-card tone-normal overflow-hidden">
      <TopLine />
      <div className="flex items-center justify-between gap-3 px-4 pb-1 pt-3.5 sm:px-5">
        <Label>Rent at a glance</Label>
        <Label>Tap a period</Label>
      </div>
      <div className="mt-2 grid grid-cols-2 gap-px bg-[var(--c-line)] sm:grid-cols-3 xl:grid-cols-6">
        {PERIODS.map((p) => {
          const active = period === p.id;
          const showSrbYear = p.id === "year" && srb;
          const value = showSrbYear ? r.yearWithSrb : r.withBoosts[p.id];
          return (
            <button
              key={p.id}
              type="button"
              aria-pressed={active}
              onClick={() => setPeriod(p.id)}
              data-active={active}
              className="calc-cell relative min-w-0 bg-[var(--c-surface-solid)] px-4 py-3.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent/40"
            >
              <span className="flex items-center justify-between gap-2">
                <span className={cx("font-mono text-[9px] uppercase tracking-[0.15em]", active ? "text-fg" : "text-subtle")}>{PERIOD_KPI[p.id]}</span>
                {showSrbYear ? (
                  <span className="rounded-[3px] bg-gold-soft px-1.5 py-px font-mono text-[8px] uppercase tracking-[0.08em] text-gold">SRB</span>
                ) : active ? (
                  <span className="size-1.5 rounded-[2px] bg-gradient-to-br from-[var(--tone)] to-[var(--tone-2)]" />
                ) : null}
              </span>
              <span className={cx("mt-2 block break-all text-[14.5px] font-semibold leading-tight tracking-[-0.03em] tabular", active ? "tone-text" : "text-fg")}>
                <Amount value={money(value)} dimClass="text-subtle" />
              </span>
              <span className="mt-1.5 block truncate text-[10px] text-subtle">
                {showSrbYear ? "Includes events" : p.id === "second" || p.id === "hour" ? (state.boostEnabled ? "Boosted rate" : "No boost") : state.boostEnabled ? "With boost" : "No boost"}
              </span>
            </button>
          );
        })}
      </div>
    </section>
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

  // Phones show one screen at a time: the result, the inputs or the breakdown. Wide screens show them together.
  const [view, setView] = useState<"rent" | "numbers" | "details">("rent");
  const pick = (next: typeof view) => {
    setView(next);
    window.scrollTo({ top: 0 });
  };
  const [detail, setDetail] = useState<"periods" | "rarity" | "method">("periods");
  // The result stays in a floating bar on the input and detail screens, so a tap brings it back to Rent.
  const barHidden = view === "rent";

  const barValue = srbMode ? r.srbNow.srb[span] : r.withBoosts[period];
  const barLabel = srbMode ? `SRB · ${SPAN_SHORT[span].toLowerCase()}` : `Per ${PERIOD_SHORT[period] === "Sec" ? "second" : PERIOD_SHORT[period].toLowerCase()}`;
  const hasParcels = r.totalParcels > 0;

  return (
    <AppShell page="calculator" dark={dark} onToggleTheme={toggleTheme}>
      <main className="w-full pb-24 lg:pb-10">
        <div className="calc-shell calc-shell-full tone-normal">
          <div className="mx-auto w-full max-w-[1320px]">
          {/* Top bar: the page name and a live summary of the numbers. Phones keep it compact. */}
          <header className="flex items-center justify-between gap-3 px-4 py-4 sm:px-6">
            <div className="flex min-w-0 items-center gap-3.5">
              <span className={cx(iconTile, "size-10 rounded-[10px]")}>
                <LayoutDashboard className="size-[18px]!" />
              </span>
              <div className="min-w-0">
                <Label>Rent calculator</Label>
                <h1 className="mt-1 truncate text-[22px] font-semibold leading-none tracking-[-0.035em] text-fg sm:text-[26px]">Rent overview</h1>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <ThemeButton dark={dark} onToggleTheme={toggleTheme} className="lg:hidden" />
              <span className="hidden h-9 items-center gap-1.5 rounded-[6px] bg-inset px-3 text-[12px] text-muted shadow-[inset_0_0_0_1px_var(--c-line)] tabular sm:inline-flex">
                <span className="font-semibold text-fg">{formatCount(r.totalParcels)}</span> parcels
              </span>
              <span className="hidden h-9 items-center gap-1.5 rounded-[6px] bg-inset px-3 text-[12px] text-muted shadow-[inset_0_0_0_1px_var(--c-line)] tabular sm:inline-flex">
                Boost <span className="font-semibold text-fg">{state.boostEnabled ? formatMultiplier(r.regular.multiplier) : "off"}</span>
              </span>
              <span className="hidden h-9 items-center gap-1.5 rounded-[6px] bg-inset px-3 text-[12px] text-muted shadow-[inset_0_0_0_1px_var(--c-line)] tabular md:inline-flex">
                Passport <span className="font-semibold text-fg">+{r.passport}%</span>
              </span>
              <button
                type="button"
                aria-label="Reset all parcels, badges and boost settings"
                title="Reset all numbers"
                onClick={() => {
                  if (window.confirm("Reset all parcels, badges and boost settings to the defaults?")) set({ ...createDefaultState(), theme: state.theme });
                }}
                className="grid size-9 shrink-0 place-items-center gap-2 rounded-[8px] text-[12px] font-medium text-muted shadow-[inset_0_0_0_1px_var(--c-line)] transition-colors hover:text-fg hover:shadow-[inset_0_0_0_1px_var(--c-line-strong)] focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none sm:inline-flex sm:w-auto sm:px-3.5"
              >
                <RotateCcw className="size-3.5" />
                <span className="hidden sm:inline">Reset</span>
              </button>
            </div>
          </header>

          {loaded ? (
            <div className="border-t border-line px-4 py-3 sm:px-6">
              <LoadedPlayer
                loaded={loaded}
                perSecond={money(r.withBoosts.second)}
                rate={r.withBoosts.second}
                onClear={() => {
                  setLoaded(null);
                  forgetPlayer();
                }}
              />
            </div>
          ) : null}
          </div>

          {/* Phones: switch between the three screens. Sticks under the top of the screen. */}
          <nav aria-label="Calculator screens" className="sticky top-[env(safe-area-inset-top)] z-10 border-t border-line bg-[color-mix(in_oklab,var(--c-canvas)_88%,transparent)] px-4 py-2 backdrop-blur-md lg:hidden">
            <div role="tablist" className="grid grid-cols-3 gap-1 rounded-[8px] bg-inset p-1 shadow-[inset_0_0_0_1px_var(--c-line)]">
              {([
                { id: "rent", label: "Rent", icon: <Calculator className="size-3.5" strokeWidth={1.9} /> },
                { id: "numbers", label: "My numbers", icon: <SlidersHorizontal className="size-3.5" strokeWidth={1.9} /> },
                { id: "details", label: "Details", icon: <Layers className="size-3.5" strokeWidth={1.9} /> },
              ] as const).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  id={`calc-tab-${t.id}`}
                  aria-controls={`calc-panel-${t.id}`}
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
          <div className="mx-auto grid w-full max-w-[1320px] grid-cols-1 lg:grid-cols-[332px_minmax(0,1fr)] lg:items-start">
            {/* Phones: the answer and metrics first, then the inputs, then the breakdown. Desktop: inputs on the left. */}
            <div className="contents lg:col-start-2 lg:row-start-1 lg:block lg:divide-y lg:divide-line">
              <div id="calc-panel-rent" role="tabpanel" aria-labelledby="calc-tab-rent" className={cx("order-1 p-4 sm:p-5", view !== "rent" && "max-lg:hidden")}>
                <Answer state={state} set={set} r={r} period={period} setPeriod={setPeriod} span={span} setSpan={setSpan} />
              </div>
              <div className={cx("order-2 px-4 pb-4 sm:px-5 sm:pb-5 lg:py-5", view !== "rent" && "max-lg:hidden")}>
                <KpiStrip state={state} r={r} period={period} setPeriod={setPeriod} />
              </div>
              <div className={cx("order-2 px-4 pb-4 sm:px-5 sm:pb-5 lg:py-5", view !== "rent" && "max-lg:hidden")}>
                <TierBlock r={r} />
              </div>
              <div id="calc-panel-details" role="tabpanel" aria-labelledby="calc-tab-details" className={cx("order-4 space-y-4 p-4 pt-1 sm:p-5 sm:pt-1 lg:space-y-4 lg:p-5", view !== "details" && "max-lg:hidden")}>
                <div role="tablist" aria-label="Rent details" className="flex gap-1 overflow-x-auto rounded-[8px] bg-inset p-1 shadow-[inset_0_0_0_1px_var(--c-line)] [scrollbar-width:none]">
                  {([
                    { id: "periods", label: srbMode ? "SRB event" : "Periods & goals" },
                    { id: "rarity", label: "By rarity" },
                    { id: "method", label: "How it works" },
                  ] as const).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      role="tab"
                      aria-selected={detail === t.id}
                      onClick={() => setDetail(t.id)}
                      className={cx(
                        "h-9 flex-1 whitespace-nowrap rounded-[6px] px-4 text-[12.5px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40",
                        detail === t.id ? "bg-fg text-[var(--c-canvas)]" : "text-muted hover:text-fg",
                      )}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
                {detail === "periods" ? (
                  srbMode ? (
                    <SrbBreakdown r={r} span={span} setSpan={setSpan} />
                  ) : (
                    <>
                      <div className={cx("grid gap-4", r.schedule.srbEnabled && "md:grid-cols-2")}>
                        <PeriodsBlock state={state} r={r} period={period} setPeriod={setPeriod} />
                        {r.schedule.srbEnabled ? <SrbEventsBlock state={state} r={r} /> : null}
                      </div>
                      <GoalsBlock r={r} />
                    </>
                  )
                ) : null}
                {detail === "rarity" ? (
                  hasParcels ? <RentByRarity state={state} r={r} /> : <p className="calc-card px-5 py-8 text-center text-[13px] text-muted">Add your parcels under My numbers to see rent by rarity.</p>
                ) : null}
                {detail === "method" ? (
                  <>
                    <HowItWorks state={state} r={r} />
                    <RatesLink />
                  </>
                ) : null}
              </div>
            </div>

            {/* The control sidebar: all inputs in one column. */}
            <aside id="calc-panel-numbers" role="tabpanel" aria-labelledby="calc-tab-numbers" className={cx("order-3 border-t border-line lg:sticky lg:top-0 lg:col-start-1 lg:row-start-1 lg:border-t-0 lg:border-r lg:bg-[color-mix(in_oklab,var(--c-canvas)_45%,var(--c-surface-solid))]", view !== "numbers" && "max-lg:hidden")}>
              <div className="flex items-start justify-between gap-3 px-5 pb-3 pt-5">
                <div className="flex items-start gap-3">
                  <span className={iconTile}>
                    <SlidersHorizontal />
                  </span>
                  <div>
                    <Label>Control panel</Label>
                    <h2 className="mt-1.5 text-[15px] font-semibold tracking-[-0.02em] text-fg">Your numbers</h2>
                  </div>
                </div>
              </div>
              <div className="divide-y divide-line border-t border-line">
                <ParcelsStep state={state} set={set} r={r} />
                <PassportStep state={state} set={set} r={r} />
                <BoostStep state={state} set={set} r={r} />
              </div>
            </aside>
          </div>
          </div>
        </div>
      </main>

      {/* Phones: the live result floats above the tab bar on every screen except Rent. Tap it to go back. */}
      <button
        type="button"
        onClick={() => pick("rent")}
        aria-label={`${barLabel}: ${money(barValue)}. Show the rent screen.`}
        aria-hidden={barHidden}
        tabIndex={barHidden ? -1 : 0}
        className={cx(
          "calc-shell fixed inset-x-3 bottom-[calc(84px+env(safe-area-inset-bottom))] z-20 flex items-center justify-between gap-3 rounded-[12px] py-2 pl-4 pr-2 text-left transition-all duration-300 lg:hidden",
          srbMode ? "tone-srb" : "tone-normal",
          barHidden ? "pointer-events-none translate-y-[140%] opacity-0" : "translate-y-0 opacity-100",
        )}
      >
        <span className="min-w-0">
          <span className="block font-mono text-[9.5px] uppercase tracking-[0.14em] text-subtle">{barLabel}</span>
          <span className="mt-0.5 block truncate text-[16px] font-semibold tracking-[-0.02em] tone-text tabular">{money(barValue)}</span>
        </span>
        <span className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-[8px] bg-gradient-to-br from-[var(--tone)] to-[var(--tone-2)] px-3 text-[12px] font-semibold text-on-tone">
          Rent <ArrowRight className="size-4" strokeWidth={2.4} />
        </span>
      </button>
    </AppShell>
  );
}
