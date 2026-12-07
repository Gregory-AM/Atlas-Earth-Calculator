import { Moon, Sun, Zap } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Button, Card, CardHeader, NumberField, Toggle, cx } from "./components/ui";
import { MAX_PARCELS, MAX_SRB_EVENTS_PER_MONTH, PARCELS, SRB_EVENT_HOURS, SRB_MULTIPLIER, SRB_PARCEL_CAP, type ParcelId } from "./config/game";
import { calculate, PERIODS, SPANS, type Results } from "./engine";
import type { AppState } from "./models/types";
import { loadState, saveState } from "./storage/persist";
import { formatAmount, formatCount, formatMultiplier, type Atto } from "./utilities/money";

type Set = (changes: Partial<AppState>) => void;

/** Every meaningful digit, never rounded to cents, so it matches working it out by hand. */
const money = (value: Atto): string => formatAmount(value);

const round = (value: number) => formatMultiplier(Number(value.toFixed(2)));

/** The SRB boost for this account: 50×, or the average once parcels past 150,000 only earn the ad boost. */
const srbBoost = (r: Results) => (r.srbCapped ? round(r.srbMultiplier) : formatMultiplier(SRB_MULTIPLIER));

/* ------------------------------------------------------------- inputs */

function AccountCard({ state, set, r }: { state: AppState; set: Set; r: Results }) {
  const tierRange = r.regular.tier.to === null ? `${formatCount(r.regular.tier.from)}+ parcels` : `${formatCount(r.regular.tier.from)}–${formatCount(r.regular.tier.to)} parcels`;
  const setCount = (id: ParcelId, value: number) => set({ counts: { ...state.counts, [id]: value } });

  return (
    <Card>
      <CardHeader title="Your account" subtitle="Enter what the game shows. Everything updates instantly and is saved in this browser." />
      <div className="space-y-5 p-5">
        <div className="grid grid-cols-2 gap-3">
          {PARCELS.map((parcel) => (
            <NumberField key={parcel.id} label={`${parcel.label} parcels`} value={state.counts[parcel.id]} onChange={(value) => setCount(parcel.id, value)} max={MAX_PARCELS} steppers />
          ))}
        </div>
        <div className="flex items-center justify-between rounded-lg border border-line bg-elevated/50 px-3 py-2">
          <span className="text-[12px] text-muted">Total parcels</span>
          <span className="font-mono text-[15px] tabular-nums text-fg">{formatCount(r.totalParcels)}</span>
        </div>

        <NumberField
          label="Location badges owned"
          value={state.badges}
          onChange={(badges) => set({ badges })}
          max={1_000_000}
          steppers
          hint={
            <>
              <span className={r.passport > 0 ? "text-accent" : undefined}>+{r.passport}% rent bonus</span>
              {r.nextPassport ? ` · +${r.nextPassport.percent}% at ${formatCount(r.nextPassport.minBadges)} badge${r.nextPassport.minBadges === 1 ? "" : "s"}` : " · top tier"}
            </>
          }
        />

        <div className="space-y-3 border-t border-line pt-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="flex items-center gap-1.5 text-[12.5px] text-fg">
                <Zap className={cx("size-3.5", state.boostEnabled ? "text-accent" : "text-subtle")} /> Rent boost
              </p>
              <p className="text-[11px] text-muted">Turn on if you keep an ad boost running.</p>
            </div>
            <Toggle checked={state.boostEnabled} onChange={(boostEnabled) => set({ boostEnabled })} label="Rent boost" />
          </div>
          {state.boostEnabled ? (
            <div className="grid grid-cols-2 gap-3">
              <div role="radiogroup" aria-label="Boost running now" className="col-span-2 grid grid-cols-2 gap-1 rounded-lg border border-line bg-elevated/50 p-1">
                {[
                  { srb: false, label: "Normal boost", value: r.regular.multiplier },
                  { srb: true, label: r.srbCapped ? "Super Rent Boost (avg)" : "Super Rent Boost", value: r.srbMultiplier },
                ].map((option) => {
                  const active = state.srbActive === option.srb;
                  return (
                    <button
                      key={option.label}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => set({ srbActive: option.srb })}
                      className={cx("rounded-md border px-3 py-1.5 text-left transition-colors", active ? "border-accent bg-accent-soft" : "border-transparent hover:border-line-strong")}
                    >
                      <span className={cx("block text-[11px]", active ? "text-fg" : "text-muted")}>{option.label}</span>
                      <span className={cx("block font-mono text-[15px] tabular-nums", active ? "text-accent" : "text-subtle")}>{round(option.value)}</span>
                    </button>
                  );
                })}
              </div>
              {state.srbActive ? (
                <p className="col-span-2 -mt-1 text-[10.5px] leading-relaxed text-muted">Pick this while a Super Rent Boost event is running. Your rent shows what the event earns, boosted the whole time.</p>
              ) : null}
              <div>
                <span className="font-mono text-[9.5px] uppercase tracking-[0.16em] text-subtle">Your ad boost</span>
                <div className="mt-1.5 flex items-center justify-center rounded-md border border-accent/40 bg-accent-soft/40 py-1.5" aria-label="Your ad boost">
                  <span className="text-[13px] font-medium tabular-nums text-accent">{formatMultiplier(r.regular.multiplier)}</span>
                </div>
              </div>
              <NumberField
                label="Boosted hours / day"
                value={state.boostedHoursPerDay}
                onChange={(boostedHoursPerDay) => set({ boostedHoursPerDay })}
                min={0}
                max={24}
                decimals={1}
                suffix="h"
                steppers
              />
              <p className="col-span-2 -mt-1 text-[10.5px] leading-relaxed text-muted">
                Set automatically from your parcel count: {tierRange} get {formatMultiplier(r.regular.multiplier)}. Each ad adds 1 hour.
              </p>
              <div className="col-span-2 border-t border-line pt-3">
                <NumberField
                  label="SRB events a month"
                  value={state.srbEventsPerMonth}
                  onChange={(srbEventsPerMonth) => set({ srbEventsPerMonth })}
                  min={0}
                  max={MAX_SRB_EVENTS_PER_MONTH}
                  steppers
                />
                <p className="mt-1.5 text-[10.5px] leading-relaxed text-subtle">
                  Each Super Rent Boost event lasts {SRB_EVENT_HOURS} hours ({formatCount(state.srbEventsPerMonth * SRB_EVENT_HOURS)} hours a month), counted as boosted the whole time at{" "}
                  {formatMultiplier(SRB_MULTIPLIER)} instead of your ad boost. Set 0 to leave them out.
                </p>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </Card>
  );
}

/* ------------------------------------------------------------- results */

function SrbNowCard({ r }: { r: Results }) {
  const { srb, normal, effective } = r.srbNow;
  return (
    <Card>
      <CardHeader
        title="Your rent during this Super Rent Boost"
        subtitle={`${r.srbCapped ? `${srbBoost(r)} average (${formatMultiplier(SRB_MULTIPLIER)} on your first ${formatCount(SRB_PARCEL_CAP)} parcels)` : formatMultiplier(SRB_MULTIPLIER)} for all ${SRB_EVENT_HOURS} hours${r.passport ? ` × +${r.passport}% passport` : ""}, in place of your ${formatMultiplier(r.regular.multiplier)} boost.`}
      />
      <div className="flex items-start justify-between gap-4 px-5 pt-5">
        <div className="min-w-0">
          <p className="font-mono text-[9.5px] uppercase tracking-[0.16em] text-subtle">This event ({SRB_EVENT_HOURS} h)</p>
          <p className="mt-1 font-mono text-[32px] leading-none tabular-nums tracking-tight text-fg">{money(srb.event)}</p>
          <p className="mt-1.5 font-mono text-[11px] text-subtle">
            {money(srb.hour)} an hour · {money(srb.day)} a day
          </p>
        </div>
        <div className="shrink-0 rounded-lg border border-accent/40 bg-accent-soft/40 px-3 py-2 text-right">
          <p className="font-mono text-[9.5px] uppercase tracking-[0.16em] text-subtle">Super Rent Boost</p>
          <p className="mt-1 font-mono text-[22px] leading-none tabular-nums text-accent">{srbBoost(r)}</p>
          {r.passport ? <p className="mt-1 font-mono text-[10px] text-subtle">{round(effective)} with passport</p> : null}
        </div>
      </div>
      <table className="mt-4 w-full">
        <thead>
          <tr className="border-y border-line">
            <th className="table-head px-5 py-2 text-left font-normal">Period</th>
            <th className="table-head px-3 py-2 text-right font-normal">Normal boost</th>
            <th className="table-head px-5 py-2 text-right font-normal">Super Rent Boost</th>
          </tr>
        </thead>
        <tbody>
          {SPANS.map((span) => (
            <tr key={span.id} className="border-b border-line last:border-0">
              <td className="px-5 py-2.5 text-[12px] text-muted">{span.label}</td>
              <td className="px-3 py-2.5 text-right font-mono text-[12px] tabular-nums text-subtle">{money(normal[span.id])}</td>
              <td className="px-5 py-2.5 text-right font-mono text-[13px] tabular-nums text-accent">{money(srb[span.id])}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="space-y-1 border-t border-line px-5 py-3 text-[10.5px] leading-relaxed text-subtle">
        <p>
          The event earns <span className="font-mono text-accent">{money(srb.event - normal.event)}</span> more than the same {SRB_EVENT_HOURS} hours on your normal boost routine.
        </p>
        {r.srbCapped ? (
          <p>
            Only your first {formatCount(SRB_PARCEL_CAP)} parcels earn {formatMultiplier(SRB_MULTIPLIER)}. The other {formatCount(r.totalParcels - SRB_PARCEL_CAP)} earn {formatMultiplier(r.regular.multiplier)}.
          </p>
        ) : null}
      </div>
    </Card>
  );
}

function RentCard({ state, r }: { state: AppState; r: Results }) {
  const boostOn = state.boostEnabled;
  if (boostOn && state.srbActive) return <SrbNowCard r={r} />;
  const passport = r.passport ? ` × +${r.passport}% passport` : "";
  const events = r.schedule.srbEnabled;
  const subtitle = !boostOn
    ? `No boost${r.passport ? `, +${r.passport}% passport` : ""}. Turn the boost on to include it.`
    : `${formatMultiplier(r.regular.multiplier)} boost for ${formatCount(state.boostedHoursPerDay)} h a day${passport}.`;

  return (
    <Card>
      <CardHeader title="Your rent" subtitle={subtitle} />
      <div className="flex items-start justify-between gap-4 px-5 pt-5">
        <div className="min-w-0">
          <p className="font-mono text-[9.5px] uppercase tracking-[0.16em] text-subtle">Per day</p>
          <p className="mt-1 break-all font-mono text-[28px] leading-none tabular-nums tracking-tight text-fg sm:text-[32px]">{money(r.withBoosts.day)}</p>
          <p className="mt-1.5 font-mono text-[11px] text-subtle">
            {money(r.withBoosts.month)} a 30-day month · {money(r.withBoosts.year)} a year
          </p>
        </div>
        <div className={cx("shrink-0 rounded-lg border px-3 py-2 text-right", boostOn ? "border-accent/40 bg-accent-soft/40" : "border-line")}>
          <p className="font-mono text-[9.5px] uppercase tracking-[0.16em] text-subtle">{boostOn ? "Ad boost" : "No boost"}</p>
          <p className={cx("mt-1 font-mono text-[22px] leading-none tabular-nums", boostOn ? "text-accent" : "text-fg")}>{formatMultiplier(boostOn ? r.regular.multiplier : 1)}</p>
          {r.passport ? <p className="mt-1 font-mono text-[10px] text-subtle">{round(boostOn ? r.boostedEffective : 1 + r.passport / 100)} with passport</p> : null}
        </div>
      </div>
      <table className="mt-4 w-full">
        <thead>
          <tr className="border-y border-line">
            <th className="table-head px-5 py-2 text-left font-normal">Period</th>
            {boostOn ? <th className="table-head px-3 py-2 text-right font-normal">No boost</th> : null}
            <th className="table-head px-5 py-2 text-right font-normal">{boostOn ? "With your boost" : "Rent"}</th>
          </tr>
        </thead>
        <tbody>
          {PERIODS.map((period) => (
            <tr key={period.id} className="border-b border-line last:border-0">
              <td className="px-5 py-2.5 text-[12px] text-muted">{period.label}</td>
              {boostOn ? <td className="px-3 py-2.5 text-right font-mono text-[12px] tabular-nums text-subtle">{money(r.noAds[period.id])}</td> : null}
              <td className="px-5 py-2.5 text-right font-mono text-[13px] tabular-nums text-fg">{money(r.withBoosts[period.id])}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {events ? (
        <table className="w-full">
          <thead>
            <tr className="border-y border-line">
              <th className="table-head px-5 py-2 text-left font-normal">Super Rent Boost · {srbBoost(r)}</th>
              <th className="table-head px-5 py-2 text-right font-normal">Earned during SRB</th>
            </tr>
          </thead>
          <tbody>
            {[
              { label: `One event (${SRB_EVENT_HOURS} h)`, value: r.srb.event },
              { label: `A month (${formatCount(r.srb.hoursPerMonth)} h)`, value: r.srb.month },
              { label: `A year (${formatCount(r.srb.hoursPerMonth * 12)} h)`, value: r.srb.year },
            ].map((row) => (
              <tr key={row.label} className="border-b border-line">
                <td className="px-5 py-2.5 text-[12px] text-muted">{row.label}</td>
                <td className="px-5 py-2.5 text-right font-mono text-[13px] tabular-nums text-accent">{money(row.value)}</td>
              </tr>
            ))}
            <tr>
              <td className="px-5 py-2.5 text-[12px] text-fg">Year with SRB events</td>
              <td className="px-5 py-2.5 text-right font-mono text-[13px] font-medium tabular-nums text-fg">{money(r.yearWithSrb)}</td>
            </tr>
          </tbody>
        </table>
      ) : null}
      {boostOn ? (
        <div className="space-y-1 border-t border-line px-5 py-3 text-[10.5px] leading-relaxed text-subtle">
          <p>
            {state.boostedHoursPerDay >= 24
              ? `Boost running all day: every second at ${formatMultiplier(r.regular.multiplier)}${r.passport ? ` × ${round(1 + r.passport / 100)} passport` : ""}.`
              : `Second and hour: while your boost is running. Day and longer: ${formatCount(state.boostedHoursPerDay)} boosted hours a day at ${formatMultiplier(r.regular.multiplier)}, the rest at 1×.`}
            {events ? ` SRB hours earn ${srbBoost(r)} in place of your normal boost; the year with SRB events adds ${money(r.srbExtraYear)}.` : ""}
          </p>
          {events && r.srbCapped ? (
            <p>
              Only your first {formatCount(SRB_PARCEL_CAP)} parcels earn {formatMultiplier(SRB_MULTIPLIER)} during an event. The other {formatCount(r.totalParcels - SRB_PARCEL_CAP)} earn{" "}
              {formatMultiplier(r.regular.multiplier)}.
            </p>
          ) : null}
        </div>
      ) : null}
    </Card>
  );
}

/* ------------------------------------------------------------- page */

export default function App() {
  const [state, setState] = useState<AppState>(loadState);
  const set: Set = (changes) => setState((s) => ({ ...s, ...changes }));
  const r = useMemo(() => calculate(state), [state]);
  const dark = state.theme !== "light";

  useEffect(() => saveState(state), [state]);
  useEffect(() => {
    document.documentElement.dataset.theme = state.theme;
  }, [state.theme]);

  return (
    <div className="min-h-screen bg-canvas">
      <div className="mx-auto w-full max-w-[1120px] animate-fade-in px-4 pb-16 pt-8 sm:px-6">
        <header className="mb-6 flex items-start justify-between gap-4">
          <div>
            <h1 className="text-[24px] font-normal tracking-tight text-fg sm:text-[28px]">Atlas Earth Rent Calculator</h1>
            <p className="mt-1 text-[12.5px] text-muted">How much your parcels earn per day, month and year. All figures are estimates.</p>
          </div>
          <Button size="icon" aria-label="Toggle light or dark theme" onClick={() => set({ theme: dark ? "light" : "dark" })}>
            {dark ? <Sun className="size-4" /> : <Moon className="size-4" />}
          </Button>
        </header>

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:items-start">
          <AccountCard state={state} set={set} r={r} />
          <div id="your-rent" className="scroll-mt-4 lg:sticky lg:top-6">
            <RentCard state={state} r={r} />
          </div>
        </div>

        {/* Phones: keep the answer in view while typing. Hidden where the results sit beside the inputs. */}
        <a
          href="#your-rent"
          className="fixed inset-x-3 bottom-3 z-20 flex items-center justify-between rounded-lg border border-line bg-surface/95 px-4 py-2.5 shadow-lg backdrop-blur lg:hidden"
        >
          {state.boostEnabled && state.srbActive ? (
            <>
              <span className="text-[11px] text-muted">
                SRB a day <span className="ml-1 font-mono text-[12.5px] tabular-nums text-fg">{money(r.srbNow.srb.day)}</span>
              </span>
              <span className="text-[11px] text-muted">
                This event <span className="ml-1 font-mono text-[14px] tabular-nums text-accent">{money(r.srbNow.srb.event)}</span>
              </span>
            </>
          ) : (
            <>
              <span className="text-[11px] text-muted">
                A day <span className="ml-1 font-mono text-[12.5px] tabular-nums text-fg">{money(r.withBoosts.day)}</span>
              </span>
              <span className="text-[11px] text-muted">
                A month <span className="ml-1 font-mono text-[14px] tabular-nums text-accent">{money(r.withBoosts.month)}</span>
              </span>
            </>
          )}
        </a>

        <footer className="mt-8 border-t border-line pt-5 pb-12 lg:pb-0">
          <div className="flex flex-col items-center justify-between gap-2 text-[12px] text-muted sm:flex-row">
            <p>
              Developed with <span role="img" aria-label="love">❤️</span> by{" "}
              <a href="https://gregoryam.com" target="_blank" rel="noopener noreferrer" className="font-medium text-fg underline-offset-4 transition-colors hover:text-accent hover:underline">
                GregoryAM
              </a>
            </p>
            <a href="https://gregoryam.com" target="_blank" rel="noopener noreferrer" className="font-mono text-[11px] text-subtle transition-colors hover:text-accent">
              gregoryam.com
            </a>
          </div>
          <p className="mt-3 text-center text-[10.5px] leading-relaxed text-subtle sm:text-left">
            Uses Atlas Earth's published base rates, your passport tiers and the ad boost for your parcel count. Actual in-game amounts may differ slightly. Not affiliated with Atlas Reality.
          </p>
        </footer>
      </div>
    </div>
  );
}
