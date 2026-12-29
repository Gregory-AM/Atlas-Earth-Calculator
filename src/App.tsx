/**
 * The rent calculator: a statement-style result panel, with the inputs in one side panel and the
 * breakdown as flat ruled sections. Colour carries meaning: green for a normal boost, gold for a
 * Super Rent Boost, and each rarity keeps its own colour.
 */
import { ArrowRight, ArrowUpRight, Calculator, Check, Layers, RotateCcw, SlidersHorizontal, Sparkles } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode, type TouchEvent } from "react";
import { RATES_URL } from "./components/home";
import { AppShell, ProfileButton, ThemeButton } from "./components/app-shell";
import { CALCULATOR_GUIDE } from "./components/guides";
import { PageInfo } from "./components/page-info";
import { Amount, Chip, InfoTip, Progress, Segmented, Stepper, Switch, cx } from "./components/ui";
import { BOOST_REGIONS, MAX_PARCELS, MAX_SRB_EVENTS_PER_MONTH, PARCELS, PASSPORT_TIERS, RATES, SRB_EVENT_HOURS, SRB_MULTIPLIER, SRB_PARCEL_CAP, type ParcelId } from "./config/game";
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

const PERIOD_LABEL: Record<PeriodId, string> = { second: "Second", hour: "Hour", day: "Day", week: "Week", month: "Month", year: "Year" };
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

/** A flat section: title and note on top, content below. No box around it. */
function Section({ title, note, info, aside, children, className }: { title: string; note?: ReactNode; info?: string; aside?: ReactNode; children: ReactNode; className?: string }) {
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

/** The title of one group inside the input panel. */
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

/** One row in the input panel: label and note on the left, control on the right. */
function InputRow({ label, note, info, lead, children }: { label: ReactNode; note?: ReactNode; info?: string; lead?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex min-h-[52px] items-center justify-between gap-3 border-t border-line py-2 first:border-t-0">
      <div className="flex min-w-0 items-center gap-2.5">
        {lead}
        <div className="min-w-0">
          <p className="flex items-center text-[12.5px] font-medium text-fg">
            <span className="truncate">{label}</span>
            {info ? <InfoTip text={info} /> : null}
          </p>
          {note ? <p className="mt-0.5 truncate text-[10.5px] text-subtle">{note}</p> : null}
        </div>
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

/** A label and a value in a hairline strip. */
function Stat({ label, value, tone }: { label: ReactNode; value: ReactNode; tone?: boolean }) {
  return (
    <div className="min-w-0 px-2.5 first:pl-0 last:pr-0 sm:px-5">
      <dt className="truncate font-mono text-[8px] uppercase tracking-[0.1em] text-subtle sm:text-[9px] sm:tracking-[0.14em]">{label}</dt>
      <dd className={cx("mt-1.5 break-all text-[12.5px] font-semibold tracking-[-0.02em] tabular sm:text-[15px]", tone ? "text-tone" : "text-fg")}>
        {typeof value === "string" ? <Amount value={value} dimClass="opacity-40" /> : value}
      </dd>
    </div>
  );
}

/** Underline tabs: the active option gets a tone underline. Used for the period and SRB span choices. */
function UnderlineTabs<T extends string>({ options, value, onChange, label }: { options: { value: T; label: ReactNode }[]; value: T; onChange: (next: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex gap-1 border-b border-line">
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(option.value)}
            className={cx(
              "relative inline-flex min-h-[44px] min-w-0 flex-1 items-center justify-center whitespace-nowrap px-0.5 pb-2.5 pt-1 text-center text-[12px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/30 sm:min-h-0 sm:px-1 sm:text-[12.5px]",
              active ? "text-fg" : "text-muted hover:text-fg",
            )}
          >
            {option.label}
            {active ? <span aria-hidden className="absolute inset-x-2 -bottom-px h-[2px] rounded-[1px] bg-[var(--tone)]" /> : null}
          </button>
        );
      })}
    </div>
  );
}

/** A row in a flat ruled list. */
function ListRow({ active, onClick, left, right, label }: { active: boolean; onClick?: () => void; left: ReactNode; right: ReactNode; label: string }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      aria-label={label}
      onClick={onClick}
      className={cx(
        "group relative flex w-full items-center justify-between gap-4 px-3 py-3 text-left transition-colors first:rounded-t-[10px] last:rounded-b-[10px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent/30",
        active ? "bg-tone-soft" : "hover:bg-elevated/60",
        active && "shadow-[inset_2px_0_0_0_var(--tone)]",
      )}
    >
      {left}
      {right}
    </button>
  );
}

/* ------------------------------------------------------------- result */

function Result({ state, set, r, period, setPeriod, span, setSpan }: { state: AppState; set: Set; r: Results; period: PeriodId; setPeriod: (p: PeriodId) => void; span: SpanId; setSpan: (s: SpanId) => void }) {
  const boostOn = state.boostEnabled;
  const srbMode = boostOn && state.srbActive;
  const value = srbMode ? r.srbNow.srb[span] : r.withBoosts[period];

  return (
    <section aria-label="Estimated rent" className={cx("sp-panel animate-fade-in p-5 sm:p-7 lg:p-8", srbMode ? "tone-srb" : "tone-normal")}>
      <div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="inline-flex items-center gap-2">
            <span className="size-1.5 rounded-[2px] bg-[var(--tone)]" />
            <Label className="flex items-center gap-0 text-muted">
              {srbMode ? "Super Rent Boost running" : boostOn ? "Boost running" : "No boost"}
              <InfoTip text="Normal shows your usual rent with your ad boost. SRB shows the rent during a Super Rent Boost event, for an hour, a day or the whole event. Switch between them to compare." />
            </Label>
          </span>
          {boostOn ? (
            <Segmented
              label="Boost running now"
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

        <div className="mt-6 sm:mt-8">
          <Label>{srbMode ? "Earned during the event" : "Estimated rent"}</Label>
        </div>
        <p key={value.toString()} className="animate-num -mb-[0.1em] mt-2.5 w-fit max-w-full break-all pb-[0.1em] text-[44px] font-semibold leading-[0.86] tracking-[-0.055em] text-fg tabular sm:text-[78px] xl:text-[86px]">
          <Amount value={money(value)} dimClass="opacity-40" />
        </p>
        <p className="mt-3.5 text-[12.5px] leading-snug text-muted sm:mt-4 sm:text-[14px]">
          {srbMode ? SPAN_WORDS[span] : PERIOD_WORDS[period]}
          {srbMode ? ` at ${srbBoost(r)}` : boostOn ? ` with your ${formatMultiplier(r.regular.multiplier)} boost` : ", no boost"}
          {r.passport ? `, +${r.passport}% passport` : ""}
        </p>

        <div key={srbMode ? "srb" : "normal"} className="mt-7 animate-slide-in sm:mt-8">
          {srbMode ? (
            <UnderlineTabs label="Show rent for" value={span} onChange={setSpan} options={SPANS.map((s) => ({ value: s.id, label: SPAN_SHORT[s.id] }))} />
          ) : (
            <UnderlineTabs
              label="Show rent for"
              value={period}
              onChange={setPeriod}
              options={PERIODS.map((p) => ({
                value: p.id,
                label: (
                  <>
                    <span className="sm:hidden">{PERIOD_TINY[p.id]}</span>
                    <span className="hidden sm:inline">{PERIOD_LABEL[p.id]}</span>
                  </>
                ),
              }))}
            />
          )}
        </div>

        <dl className="mt-5 grid grid-cols-3 divide-x divide-line sm:mt-6">
          {srbMode ? (
            <>
              <Stat label="Same time, normal" value={money(r.srbNow.normal[span])} />
              <Stat label="Super Rent Boost" value={srbBoost(r)} tone />
              <Stat label="With passport" value={round(r.srbNow.effective)} />
            </>
          ) : boostOn ? (
            <>
              <Stat label="Without a boost" value={money(r.noAds[period])} />
              <Stat label="Your ad boost" value={formatMultiplier(r.regular.multiplier)} tone />
              <Stat label="With passport" value={round(r.boostedEffective)} />
            </>
          ) : (
            <>
              <Stat label="Parcels" value={formatCount(r.totalParcels)} />
              <Stat label="Boost" value="Off" />
              <Stat label="Passport" value={`+${r.passport}%`} tone={r.passport > 0} />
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

/** A parcel bracket as text: the first tier starts at 0, so it reads 0–150. */
function tierRange(from: number, to: number | null): string {
  const start = from <= 1 ? 0 : from;
  return to === null ? `${formatCount(start)}+` : `${formatCount(start)}–${formatCount(to)}`;
}

const STEP_WIDTH = "w-[150px] sm:w-[152px]";

function ParcelsGroup({ state, set, r }: { state: AppState; set: Set; r: Results }) {
  const setCount = (id: ParcelId, value: number) => set({ counts: { ...state.counts, [id]: value } });
  return (
    <div>
      <GroupTitle title="Parcels" info="Type how many parcels you own of each rarity. Every parcel earns rent every second, and rarer parcels earn more. Tap the + and − buttons or type the number." aside={`${formatCount(r.totalParcels)} total`} />
      {PARCELS.map((parcel) => (
        <InputRow
          key={parcel.id}
          label={parcel.label}
          note={`$${RATES[parcel.id]}/s`}
          info={`${parcel.label} parcels earn $${RATES[parcel.id]} a second each, before boosts and passport bonuses. Enter how many ${parcel.label} parcels you own.`}
          lead={<span className="size-2.5 shrink-0 rounded-[2px]" style={{ background: parcel.color }} />}
        >
          <div className={STEP_WIDTH}>
            <Stepper label={`${parcel.label} parcels`} value={state.counts[parcel.id]} onChange={(value) => setCount(parcel.id, value)} max={MAX_PARCELS} compact />
          </div>
        </InputRow>
      ))}
    </div>
  );
}

function PassportGroup({ state, set, r }: { state: AppState; set: Set; r: Results }) {
  const next = r.nextPassport;
  return (
    <div>
      <GroupTitle title="Passport" info="City, state and country badges raise your passport tier. Each tier adds a bonus to all your rent." aside={r.passport > 0 ? `+${r.passport}%` : "No bonus yet"} />
      <InputRow
        label="Badges owned"
        note={next ? `${formatCount(next.minBadges - state.badges)} more for +${next.percent}%` : "Top tier reached"}
        info="Enter how many location badges you own. The bonus starts at +5% with 1 badge and reaches +25% at 101 badges. It multiplies your rent once on top of your boost."
      >
        <div className={STEP_WIDTH}>
          <Stepper label="Location badges owned" value={state.badges} onChange={(badges) => set({ badges })} max={1_000_000} compact />
        </div>
      </InputRow>
      <div className="pt-3">
        <Progress value={passportProgress(state.badges)} />
      </div>
    </div>
  );
}

function BoostGroup({ state, set, r }: { state: AppState; set: Set; r: Results }) {
  const tiers = r.tiers;
  const index = Math.max(0, tiers.findIndex((tier) => tier.minParcels === r.regular.tier.from));
  const current = tiers[index];
  const next = tiers[index + 1];
  const toNext = next ? next.minParcels - r.totalParcels : 0;
  const progress = next ? (r.totalParcels - current.minParcels) / Math.max(1, next.minParcels - current.minParcels) : 1;
  const tierText = tierRange(r.regular.tier.from, r.regular.tier.to);

  return (
    <div>
      <GroupTitle title="Ad boost" info="Watching an ad starts a rent boost. How big it is comes from how many parcels you own and where you are. Set how many hours a day you keep it running." aside={r.boostRegion.short} />
      <InputRow label="Location" note="Sets the ad boost tier table" info="Pick the country group you play in. Each group has its own ad boost tiers. Your current tier is shown below.">
        <select
          aria-label="Location for the ad boost tiers"
          value={state.boostRegion}
          onChange={(e) => set({ boostRegion: e.target.value })}
          className="h-9 w-[168px] max-w-[55vw] rounded-[6px] bg-inset px-2 text-[12px] font-medium text-fg shadow-[inset_0_0_0_1px_var(--c-line)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
        >
          {BOOST_REGIONS.map((region) => (
            <option key={region.id} value={region.id}>
              {region.label}
            </option>
          ))}
        </select>
      </InputRow>
      <InputRow label="Rent boost" note={state.boostEnabled ? "Ads multiply your rent while one runs." : "Rent counts at 1× the whole time."} info="Turn this off to see your rent with no ad boost at all. Leave it on to include the boost while you keep ads running.">
        <Switch checked={state.boostEnabled} onChange={(boostEnabled) => set({ boostEnabled })} label="Rent boost" />
      </InputRow>
      {state.boostEnabled ? (
        <>
          <InputRow label="Your ad boost" note={`Set by your parcel count: ${tierText} parcels`} info="This is the boost you get at your current parcel count and location. It changes by itself when your parcels change.">
            <span className="rounded-[6px] bg-accent-soft px-2.5 py-1 text-[12.5px] font-semibold text-accent shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--c-accent)_30%,transparent)] tabular">
              {formatMultiplier(r.regular.multiplier)}
            </span>
          </InputRow>
          <InputRow label="Boosted hours a day" note="Each ad adds 1 hour" info="How many hours a day you keep your boost running. One ad adds one hour, so the most is 24 hours (72 ads). Time without a boost counts at 1×.">
            <div className={STEP_WIDTH}>
              <Stepper label="Boosted hours a day" value={state.boostedHoursPerDay} onChange={(boostedHoursPerDay) => set({ boostedHoursPerDay })} min={0} max={24} decimals={1} suffix="h" compact />
            </div>
          </InputRow>
          <InputRow label="SRB events a month" note={`${SRB_EVENT_HOURS} h each, fully boosted`} info={`Super Rent Boost events pay ${formatMultiplier(SRB_MULTIPLIER)} instead of your normal boost for ${SRB_EVENT_HOURS} hours each. Two a month is normal. Set 0 to leave them out of your year total.`}>
            <div className={STEP_WIDTH}>
              <Stepper label="SRB events a month" value={state.srbEventsPerMonth} onChange={(srbEventsPerMonth) => set({ srbEventsPerMonth })} min={0} max={MAX_SRB_EVENTS_PER_MONTH} compact />
            </div>
          </InputRow>
          <div className="mt-4 rounded-[6px] bg-inset px-4 py-3.5 shadow-[inset_0_0_0_1px_var(--c-line)]">
            {next ? (
              <>
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                  <p className="text-[12px] font-medium text-fg">
                    {formatCount(toNext)} more {toNext === 1 ? "parcel" : "parcels"} to {formatMultiplier(next.multiplier)} at {formatCount(next.minParcels)}
                  </p>
                  <p className="font-mono text-[10px] text-subtle tabular">
                    {formatCount(r.totalParcels)} / {formatCount(next.minParcels)}
                  </p>
                </div>
                <Progress value={Math.max(0, Math.min(1, progress))} className="mt-2.5" />
                <p className="mt-2 text-[10.5px] leading-snug text-subtle">
                  {next.multiplier < current.multiplier
                    ? `At ${formatCount(next.minParcels)} parcels your boost drops from ${formatMultiplier(current.multiplier)} to ${formatMultiplier(next.multiplier)}. Buy past it in one go if you can.`
                    : `At ${formatCount(next.minParcels)} parcels your boost rises from ${formatMultiplier(current.multiplier)} to ${formatMultiplier(next.multiplier)}.`}
                </p>
              </>
            ) : (
              <p className="text-[12px] text-muted">Top boost tier: {formatMultiplier(current.multiplier)} from {formatCount(current.minParcels)} parcels.</p>
            )}
          </div>
        </>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------- breakdown */

/** One tappable card per period: label, current rent, and the rent without a boost. */
function PeriodsTable({ state, r, period, setPeriod }: { state: AppState; r: Results; period: PeriodId; setPeriod: (p: PeriodId) => void }) {
  const boostOn = state.boostEnabled;
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3">
      {PERIODS.map((p) => {
        const active = period === p.id;
        const value = money(r.withBoosts[p.id]);
        // Long figures (cents per second) step down one size so they stay inside the card.
        const valueSize = value.length > 12 ? "text-[13px] sm:text-[15px]" : "text-[17px] sm:text-[20px]";
        return (
          <button
            key={p.id}
            type="button"
            aria-pressed={active}
            onClick={() => setPeriod(p.id)}
            className={cx(
              "group flex min-h-[108px] flex-col justify-between gap-3 rounded-[6px] p-4 text-left transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 active:scale-[0.98]",
              active
                ? "bg-tone-soft shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--tone)_45%,transparent)]"
                : "bg-surface-solid shadow-[inset_0_0_0_1px_var(--c-line),inset_0_1px_0_var(--c-edge-top)] hover:shadow-[inset_0_0_0_1px_var(--c-line-strong)]",
            )}
          >
            <span className="flex w-full items-center justify-between gap-2">
              <span className={cx("flex items-center gap-1.5 text-[12.5px] font-medium", active ? "text-fg" : "text-muted group-hover:text-fg")}>
                {p.label}
                {p.id === "month" ? <InfoTip text={MONTH_NOTE} /> : null}
              </span>
              <span
                className={cx(
                  "grid size-4 shrink-0 place-items-center rounded-[4px] transition-colors",
                  active ? "bg-[var(--tone)] text-on-tone" : "shadow-[inset_0_0_0_1px_var(--c-line-strong)]",
                )}
              >
                {active ? <Check className="size-2.5" strokeWidth={3.2} /> : null}
              </span>
            </span>
            <span className="block w-full">
              <span className={cx("block break-all font-semibold leading-[1.05] tracking-[-0.03em] tabular", valueSize, active ? "text-tone" : "text-fg")}>
                <Amount value={value} dimClass="opacity-40" />
              </span>
              {boostOn ? (
                <span className="mt-1.5 flex flex-wrap items-baseline gap-x-1.5 text-[10.5px] text-subtle tabular">
                  <span className="font-mono text-[8.5px] uppercase tracking-[0.12em]">Without boost</span>
                  <Amount value={money(r.noAds[p.id])} dimClass="opacity-60" />
                </span>
              ) : null}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function SrbSpanTable({ r, span, setSpan }: { r: Results; span: SpanId; setSpan: (s: SpanId) => void }) {
  const { srb, normal } = r.srbNow;
  return (
    <div className="overflow-hidden rounded-[6px] bg-inset shadow-[inset_0_0_0_1px_var(--c-line)]">
      {SPANS.map((s) => {
        const active = span === s.id;
        return (
          <ListRow
            key={s.id}
            active={active}
            onClick={() => setSpan(s.id)}
            label={`Show ${s.label.toLowerCase()} SRB rent`}
            left={<span className={cx("text-[13px]", active ? "font-medium text-fg" : "text-muted group-hover:text-fg")}>{s.label}</span>}
            right={
              <span className="shrink-0 text-right">
                <span className={cx("block text-[13.5px] font-semibold tabular", active ? "text-tone" : "text-gold")}>
                  <Amount value={money(srb[s.id])} dimClass="opacity-40" />
                </span>
                <span className="mt-0.5 block text-[10.5px] text-subtle tabular">
                  <Amount value={money(normal[s.id])} dimClass="text-subtle" /> normal
                </span>
              </span>
            }
          />
        );
      })}
    </div>
  );
}

/** The gold SRB panel: a tinted surface with the event figures. */
function SrbPanel({ state, r, span, setSpan, srbMode }: { state: AppState; r: Results; span: SpanId; setSpan: (s: SpanId) => void; srbMode: boolean }) {
  const rows: { label: string; value: Atto }[] = [
    { label: "One event", value: r.srb.event },
    { label: "A month", value: r.srb.month },
    { label: "A year", value: r.srb.year },
  ];
  const { srb, normal } = r.srbNow;
  return (
    <section className="tone-srb sp-panel p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-[6px] bg-gold-soft text-gold shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--c-gold)_30%,transparent)]">
            <Sparkles className="size-4" />
          </span>
          <div className="min-w-0">
            <h2 className="flex items-center gap-0 text-[14px] font-semibold tracking-[-0.015em] text-fg">
              Super Rent Boost
              <InfoTip text={`During a Super Rent Boost event, a running ad boost pays ${formatMultiplier(SRB_MULTIPLIER)} instead of your normal boost for ${SRB_EVENT_HOURS} hours. Only your first ${formatCount(SRB_PARCEL_CAP)} parcels earn ${formatMultiplier(SRB_MULTIPLIER)}. This panel shows what one event, an average month and a year pay.`} />
            </h2>
            <p className="mt-1 text-[11.5px] leading-snug text-muted">
              {formatCount(state.srbEventsPerMonth)} a month, {SRB_EVENT_HOURS} hours each, at {srbBoost(r)}.
            </p>
          </div>
        </div>
        <span className="shrink-0 rounded-[6px] bg-gold-soft px-2.5 py-1 text-[12px] font-semibold text-gold shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--c-gold)_30%,transparent)] tabular">
          {srbBoost(r)}
        </span>
      </div>

      {srbMode ? (
        <div className="mt-5">
          <SrbSpanTable r={r} span={span} setSpan={setSpan} />
          <div className="mt-3 flex items-baseline justify-between gap-3 px-1">
            <span className="text-[12px] text-muted">Extra from this event</span>
            <span className="text-[13px] font-semibold text-gold tabular">
              +<Amount value={money(srb.event - normal.event)} dimClass="opacity-40" />
            </span>
          </div>
        </div>
      ) : (
        <>
          <dl className="mt-5 grid grid-cols-3 divide-x divide-line border-y border-line py-4">
            {rows.map((row) => (
              <div key={row.label} className="min-w-0 px-2.5 first:pl-0 last:pr-0 sm:px-4">
                <dt className="truncate font-mono text-[8px] uppercase tracking-[0.1em] text-subtle sm:text-[9px] sm:tracking-[0.14em]">{row.label}</dt>
                <dd className="mt-1.5 break-all text-[12.5px] font-semibold tracking-[-0.02em] text-fg tabular sm:text-[15px]">
                  <Amount value={money(row.value)} dimClass="opacity-40" />
                </dd>
              </div>
            ))}
          </dl>
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            <div className="flex items-baseline justify-between gap-3 rounded-[6px] px-1">
              <span className="text-[12px] text-muted">Average month with SRB</span>
              <span className="text-[13px] font-semibold text-gold tabular">
                <Amount value={money(r.averageMonth)} dimClass="opacity-40" />
              </span>
            </div>
            <div className="flex items-baseline justify-between gap-3 rounded-[6px] px-1">
              <span className="text-[12px] text-muted">Year with SRB events</span>
              <span className="text-[13px] font-semibold text-gold tabular">
                <Amount value={money(r.yearWithSrb)} dimClass="opacity-40" />
              </span>
            </div>
          </div>
          <p className="mt-2 px-1 text-[11px] text-subtle tabular">
            +<Amount value={money(r.srbExtraYear)} dimClass="opacity-50" /> more a year than without events.
          </p>
        </>
      )}
    </section>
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

function GoalsSection({ r }: { r: Results }) {
  const [custom, setCustom] = useState(20);
  const events = r.schedule.srbEnabled;
  const reach = (amount: number) => daysToReach(BigInt(Math.round(amount * 100)) * 10n ** 16n, r.withBoosts.day, r.averageDay);
  const mine = reach(custom);
  const shown = mine ? formatDays(mine.days) : null;
  const rows = GOALS.map((amount) => ({ amount, result: reach(amount) }));
  const longest = Math.max(1e-9, ...rows.map((row) => row.result?.days ?? 0));

  return (
    <Section title="Time to a goal" note={events ? "Long goals count your SRB events." : "Based on your daily rent."} info="Pick a dollar amount to see how long your daily rent takes to reach it. Tap a row to try that amount. Long goals count your SRB events." className="tone-srb">
      <div className="rounded-[6px] bg-inset p-4 shadow-[inset_0_0_0_1px_var(--c-line)]">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <Label>Your goal</Label>
            <div className="mt-2 flex items-center gap-2">
              <span className="text-[16px] font-medium text-subtle">$</span>
              <div className="w-[128px]">
                <Stepper label="Your goal in dollars" value={custom} onChange={setCustom} min={1} max={1_000_000} compact />
              </div>
            </div>
          </div>
          <div className="min-w-0 text-left sm:text-right">
            <Label>Ready in</Label>
            <p key={custom} className="animate-num mt-1.5 flex items-center gap-2 text-[26px] font-semibold leading-none tracking-[-0.04em] text-fg tabular sm:justify-end sm:text-[30px]">
              {mine?.withSrb ? <Sparkles className="size-4 shrink-0 text-gold" aria-label="SRB events included" /> : null}
              {shown ? shown.main : "—"}
            </p>
            <p className="mt-1.5 text-[10.5px] text-muted">{mine && shown ? `${readyOn(mine.days)}${shown.sub ? ` · ${shown.sub}` : ""}` : "Add parcels to see this."}</p>
          </div>
        </div>
      </div>

      <div className="mt-3">
        {rows.map(({ amount, result }) => {
          const info = result ? formatDays(result.days) : null;
          const active = custom === amount;
          return (
            <button
              key={amount}
              type="button"
              onClick={() => setCustom(amount)}
              aria-pressed={active}
              className={cx("group grid w-full grid-cols-[3.5rem_minmax(0,1fr)_auto] items-center gap-3 rounded-[6px] px-2 py-2.5 text-left transition-colors hover:bg-elevated/60", active && "bg-gold-soft")}
            >
              <span className="text-[12px] font-semibold text-fg tabular">${formatCount(amount)}</span>
              <span className="h-1 overflow-hidden rounded-[2px] bg-[var(--c-line)]">
                <span
                  className={cx(
                    "block h-full rounded-[2px] transition-[width] duration-500",
                    active ? "bg-gold" : "bg-[color-mix(in_oklab,var(--c-gold)_40%,transparent)]",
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
    </Section>
  );
}

/** Each rarity's share of your daily rent. Boosts and passport scale every parcel alike, so shares follow base rent. */
function RaritySection({ state, r }: { state: AppState; r: Results }) {
  const parts = PARCELS.map((parcel) => ({ ...parcel, base: BigInt(state.counts[parcel.id]) * (parseAtto(RATES[parcel.id]) ?? 0n) }));
  const total = parts.reduce((sum, part) => sum + part.base, 0n);
  if (total === 0n) return null;
  const rows = parts.map((part) => ({ ...part, day: (r.withBoosts.day * part.base) / total, share: (Number(part.base) / Number(total)) * 100 }));
  const pct = (share: number) => (share === 0 ? "0%" : share < 0.01 ? "<0.01%" : share < 1 ? `${share.toFixed(2)}%` : `${share.toFixed(1)}%`);

  return (
    <Section title="Where your rent comes from" note="Each rarity's share of your daily rent." info="Each rarity's share of your daily rent. Boosts and badges raise every parcel by the same factor, so the shares follow how many parcels of each rarity you own.">
      <div className="flex h-2 gap-[2px] overflow-hidden rounded-[2px]">
        {rows
          .filter((row) => row.share > 0)
          .map((row) => (
            <span key={row.id} title={`${row.label} ${pct(row.share)}`} className="h-full min-w-[3px] transition-[flex-grow] duration-500" style={{ flexGrow: Math.max(row.share, 0.6), flexBasis: 0, background: row.color }} />
          ))}
      </div>
      <div className="mt-3">
        {rows.map((row) => (
          <div key={row.id} className="flex min-h-[44px] items-center justify-between gap-3 border-t border-line py-2.5 first:border-t-0">
            <span className="flex min-w-0 items-center gap-2.5 text-[12.5px] text-muted">
              <span className="size-2.5 shrink-0 rounded-[2px]" style={{ background: row.color }} />
              {row.label}
            </span>
            <span className="flex shrink-0 items-baseline gap-3">
              <span className="text-[10.5px] text-subtle tabular">{pct(row.share)}</span>
              <span className="text-[13px] font-semibold text-fg tabular">
                <Amount value={money(row.day)} dimClass="opacity-40" />
              </span>
            </span>
          </div>
        ))}
      </div>
    </Section>
  );
}

/** The method: one numbered row for each step behind the answer. */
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
        `Your ad boost comes from your parcel count (${r.boostRegion.label} tiers: ${formatMultiplier(r.tiers[0].multiplier)} up to ${formatCount((r.tiers[1]?.minParcels ?? 2) - 1)} parcels, down to ${formatMultiplier(r.tiers[r.tiers.length - 1].multiplier)} from ${formatCount(r.tiers[r.tiers.length - 1].minParcels)}).`,
    `Super Rent Boost: ${formatMultiplier(SRB_MULTIPLIER)} in place of your ad boost for each ${SRB_EVENT_HOURS}-hour event, boosted the whole time.`,
  ];
  if (r.srbCapped) {
    lines.push(
      `Only your first ${formatCount(SRB_PARCEL_CAP)} parcels earn ${formatMultiplier(SRB_MULTIPLIER)} during an event. The other ${formatCount(r.totalParcels - SRB_PARCEL_CAP)} earn ${formatMultiplier(r.regular.multiplier)}, so your average is ${srbBoost(r)}.`,
    );
  }
  lines.push(`A month is the current one (${MONTH_DAYS} days) and a year is 365 days. Every digit is shown, never rounded to cents.`);

  return (
    <Section title="How it's worked out" note="The steps behind the number above, with your current inputs." info="The same calculation as the answer at the top, written out step by step using your parcels and settings.">
      <ol className="rounded-[6px] bg-inset px-4 shadow-[inset_0_0_0_1px_var(--c-line)] sm:px-5">
        {lines.map((line, index) => (
          <li key={line} className="flex items-start gap-3.5 border-t border-line py-3.5 first:border-t-0">
            <span className="mt-[3px] font-mono text-[9.5px] tabular text-gold">{String(index + 1).padStart(2, "0")}</span>
            <span className="text-[12.5px] leading-relaxed text-muted">{line}</span>
          </li>
        ))}
      </ol>
    </Section>
  );
}

function RatesLink() {
  return (
    <a
      href={RATES_URL}
      className="sp-panel group flex items-center justify-between gap-4 px-5 py-4 transition-shadow hover:shadow-[inset_0_0_0_1px_var(--c-line-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
    >
      <span className="min-w-0">
        <span className="block text-[13.5px] font-semibold tracking-[-0.015em] text-fg">Rates and tiers</span>
        <span className="mt-0.5 block text-[12px] leading-snug text-muted">Every rate, boost tier and passport bonus, with yours marked.</span>
      </span>
      <ArrowUpRight className="size-4 shrink-0 text-subtle transition-all group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-gold" />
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
  const hasParcels = r.totalParcels > 0;
  // Phones work like an app: one screen at a time (the result, the numbers or the details). Wide screens show all three.
  type View = "rent" | "numbers" | "details";
  const viewFromHash = (): View => (window.location.hash === "#numbers" ? "numbers" : window.location.hash === "#details" ? "details" : "rent");
  const [view, setView] = useState<View>(viewFromHash);
  const pick = (next: View) => {
    setView(next);
    // Keep the chosen screen in the address, so a refresh stays on it.
    const hash = next === "rent" ? "" : `#${next}`;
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
    const order: View[] = ["rent", "numbers", "details"];
    const next = order[order.indexOf(view) + (dx < 0 ? 1 : -1)];
    if (next) pick(next);
  };
  // On a wide screen the inputs are already beside the answer: put the cursor in the first parcel box instead.
  const goNumbers = () => {
    if (window.matchMedia("(max-width: 1023px)").matches) {
      pick("numbers");
      return;
    }
    const first = document.querySelector<HTMLInputElement>('input[aria-label="Common parcels"]');
    first?.scrollIntoView({ block: "center" });
    first?.focus({ preventScroll: true });
  };
  // The live result floats above the bottom tab bar on the Numbers and Details screens.
  const barHidden = view === "rent";
  const barValue = srbMode ? r.srbNow.srb[span] : r.withBoosts[period];
  const barLabel = srbMode ? `SRB · ${SPAN_SHORT[span].toLowerCase()}` : `Per ${PERIOD_LABEL[period].toLowerCase()}`;

  return (
    <AppShell page="calculator" dark={dark} onToggleTheme={toggleTheme}>
      <main className="w-full pb-20 lg:pb-12">
        <div className="calc-shell calc-shell-full tone-normal">
          {/* Top bar: the page name and a quiet summary of the numbers. */}
          <div className="calc-body">
            <div className="mx-auto w-full max-w-[1280px] px-4 pb-4 pt-4 sm:px-6 sm:pb-6 sm:pt-6 lg:px-8">
              <header className="flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <Label className="hidden sm:block">Atlas Earth</Label>
                  <h1 className="truncate text-[22px] font-semibold leading-none tracking-[-0.04em] text-fg sm:mt-1.5 sm:text-[32px]">Rent calculator</h1>
                  <p className="mt-2 hidden text-[12.5px] text-muted sm:block">See what your parcels earn per second, day and year.</p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <p className="hidden items-center gap-2.5 font-mono text-[10.5px] uppercase tracking-[0.12em] text-subtle tabular xl:flex">
                    <span>
                      <span className="font-semibold text-fg">{formatCount(r.totalParcels)}</span> parcels
                    </span>
                    <span aria-hidden className="size-1 rounded-[2px] bg-line-strong" />
                    <span>
                      Boost <span className="font-semibold text-fg">{state.boostEnabled ? formatMultiplier(r.regular.multiplier) : "off"}</span>
                    </span>
                    <span aria-hidden className="size-1 rounded-[2px] bg-line-strong" />
                    <span>
                      Passport <span className="font-semibold text-fg">+{r.passport}%</span>
                    </span>
                  </p>
                  <PageInfo guide={CALCULATOR_GUIDE} />
                  <ProfileButton />
                  <ThemeButton dark={dark} onToggleTheme={toggleTheme} className="lg:hidden" />
                  <button
                    type="button"
                    aria-label="Reset all parcels, badges and boost settings"
                    title="Reset all numbers"
                    onClick={() => {
                      if (window.confirm("Reset all parcels, badges and boost settings to the defaults?")) set({ ...createDefaultState(), theme: state.theme });
                    }}
                    className="inline-flex h-9 items-center gap-2 rounded-[6px] px-2.5 text-[12px] font-medium text-muted shadow-[inset_0_0_0_1px_var(--c-line)] transition-colors hover:bg-elevated hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 sm:px-3.5"
                  >
                    <RotateCcw className="size-3.5" />
                    <span className="hidden sm:inline">Reset</span>
                  </button>
                </div>
              </header>

              {loaded ? (
                <div className="mt-5">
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

            {/* Phones: three screens, like app tabs. Sticks to the top when you scroll. */}
            <nav aria-label="Calculator screens" className="sticky top-[env(safe-area-inset-top)] z-30 border-y border-line bg-[color-mix(in_oklab,var(--c-canvas)_88%,transparent)] backdrop-blur-md lg:hidden">
              <div className="mx-auto w-full max-w-[1280px] px-4 py-2.5 sm:px-6">
                <div role="tablist" aria-label="Calculator screens" className="grid grid-cols-3 gap-1 rounded-[6px] bg-inset p-1 shadow-[inset_0_0_0_1px_var(--c-line)]">
                  {([
                    { id: "rent", label: "Rent", icon: <Calculator className="size-3.5" strokeWidth={1.9} /> },
                    { id: "numbers", label: "Numbers", icon: <SlidersHorizontal className="size-3.5" strokeWidth={1.9} /> },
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
                {/* Rent screen on phones, top of the right column on wide screens. */}
                <div
                  id="calc-panel-rent"
                  role="tabpanel"
                  aria-labelledby="calc-tab-rent"
                  className={cx("order-1 min-w-0 space-y-8 lg:col-start-2 lg:row-start-1 lg:space-y-9", view !== "rent" && "max-lg:hidden")}
                >
                  <Result state={state} set={set} r={r} period={period} setPeriod={setPeriod} span={span} setSpan={setSpan} />
                  {!hasParcels ? (
                    <div className="sp-panel flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between sm:gap-5 sm:p-6">
                      <div className="min-w-0">
                        <p className="text-[13.5px] font-semibold tracking-[-0.01em] text-fg">Start with your parcels</p>
                        <p className="mt-1 text-[12px] leading-snug text-muted">Type how many of each rarity you own. The rent updates as you type.</p>
                      </div>
                      <button
                        type="button"
                        onClick={goNumbers}
                        className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-[6px] bg-fg px-4 text-[13px] font-semibold text-[var(--c-canvas)] transition-all hover:opacity-85 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                      >
                        Add parcels <ArrowRight className="size-4" strokeWidth={2.4} />
                      </button>
                    </div>
                  ) : null}
                  {srbMode ? (
                    <SrbPanel state={state} r={r} span={span} setSpan={setSpan} srbMode />
                  ) : (
                    <Section
                      title="Rent by period"
                      note="Tap a period to show it in the answer."
                      info="Your rent for each period with your current boost and badges. Tap a card to show that period in the big answer at the top."
                      aside={<Chip tone={state.boostEnabled ? "accent" : "neutral"}>{state.boostEnabled ? "Boost on" : "No boost"}</Chip>}
                    >
                      <PeriodsTable state={state} r={r} period={period} setPeriod={setPeriod} />
                    </Section>
                  )}
                </div>

                {/* Numbers screen on phones, sticky input panel on wide screens. */}
                <aside
                  id="calc-panel-numbers"
                  role="tabpanel"
                  aria-labelledby="calc-tab-numbers"
                  className={cx("order-2 min-w-0 lg:sticky lg:top-6 lg:col-start-1 lg:row-start-1", view !== "numbers" && "max-lg:hidden")}
                >
                  <div className="sp-panel overflow-hidden">
                    <div className="flex items-center justify-between gap-3 px-5 py-4 sm:px-6">
                      <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-fg">Your numbers</h2>
                      <span className="inline-flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.16em] text-subtle">
                        <span className="size-1.5 rounded-[2px] bg-gold" /> Live
                      </span>
                    </div>
                    <div className="space-y-5 border-t border-line px-5 py-4 sm:px-6">
                      <ParcelsGroup state={state} set={set} r={r} />
                      <div className="border-t border-line pt-5">
                        <PassportGroup state={state} set={set} r={r} />
                      </div>
                      <div className="border-t border-line pt-5">
                        <BoostGroup state={state} set={set} r={r} />
                      </div>
                    </div>
                  </div>
                </aside>

                {/* Details screen on phones, lower half of the right column on wide screens. */}
                <div
                  id="calc-panel-details"
                  role="tabpanel"
                  aria-labelledby="calc-tab-details"
                  className={cx("order-3 min-w-0 space-y-8 lg:col-start-2 lg:row-start-2 lg:space-y-9", view !== "details" && "max-lg:hidden")}
                >
                  {!srbMode && r.schedule.srbEnabled ? <SrbPanel state={state} r={r} span={span} setSpan={setSpan} srbMode={false} /> : null}
                  <GoalsSection r={r} />
                  {hasParcels ? (
                    <RaritySection state={state} r={r} />
                  ) : (
                    <Section title="Where your rent comes from" note="Each rarity's share of your daily rent." info="Each rarity's share of your daily rent. Boosts and badges raise every parcel by the same factor, so the shares follow how many parcels of each rarity you own.">
                      <p className="text-[12.5px] text-muted">Add your parcels under Your numbers to see rent by rarity.</p>
                    </Section>
                  )}
                  <HowItWorks state={state} r={r} />
                  <RatesLink />
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Phones: the live result floats above the tab bar on the Numbers and Details screens. Tap it to go back to Rent. */}
      <button
        type="button"
        onClick={() => pick("rent")}
        aria-label={`${barLabel}: ${money(barValue)}. Show the rent screen.`}
        aria-hidden={barHidden}
        tabIndex={barHidden ? -1 : 0}
        className={cx(
          "sp-panel fixed inset-x-3 bottom-[calc(84px+env(safe-area-inset-bottom))] z-20 flex items-center justify-between gap-3 rounded-[12px] py-3 pl-4 pr-2.5 text-left shadow-[0_18px_40px_-20px_rgba(0,0,0,0.7)] transition-all duration-300 lg:hidden",
          barHidden ? "pointer-events-none translate-y-[140%] opacity-0" : "translate-y-0 opacity-100",
        )}
      >
        <span className="min-w-0">
          <span className="block font-mono text-[9px] uppercase tracking-[0.14em] text-subtle">{barLabel}</span>
          <span className="mt-0.5 block truncate text-[16px] font-semibold tracking-[-0.02em] text-fg tabular">
            <Amount value={money(barValue)} dimClass="opacity-40" />
          </span>
        </span>
        <span className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-[6px] bg-fg px-3.5 text-[12px] font-semibold text-[var(--c-canvas)]">
          Rent <ArrowRight className="size-4" strokeWidth={2.4} />
        </span>
      </button>
    </AppShell>
  );
}
