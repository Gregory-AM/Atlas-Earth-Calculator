import { Moon, Sun, Zap } from "lucide-react";
import { formatPrecise } from "./components/money";
import { Button, Card, CardHeader, NumberField, Toggle, cx } from "./components/ui";
import { EVENT_MAX_HOURS, bonusFactor, combinedMultiplier, factorToNumber, periods } from "./lib/calc";
import { AdsCard } from "./components/ads";
import { BadgeField } from "./components/passport";
import { PARCELS } from "./lib/config";
import { formatCount, formatMultiplier, formatReadable } from "./lib/money";
import { AppProvider, useApp } from "./lib/store";

/* ------------------------------------------------------------- inputs */

function AccountCard() {
  const { state, summary, setCount, patchBoost, earnings } = useApp();
  const { boost } = state;

  return (
    <Card>
      <CardHeader title="Your account" subtitle="Enter what the game shows. Everything updates instantly and is saved in this browser." />
      <div className="space-y-5 p-5">
        <div className="grid grid-cols-2 gap-3">
          {PARCELS.map((parcel) => (
            <NumberField
              key={parcel.id}
              label={`${parcel.label} parcels`}
              value={state.portfolio.counts[parcel.id]}
              onChange={(value) => setCount(parcel.id, value)}
              max={10_000_000}
              steppers
            />
          ))}
        </div>
        <div className="flex items-center justify-between rounded-lg border border-line bg-elevated/50 px-3 py-2">
          <span className="text-[12px] text-muted">Total parcels</span>
          <span className="font-mono text-[15px] tabular-nums text-fg">{formatCount(summary.totalParcels)}</span>
        </div>

        <BadgeField />

        <div className="space-y-3 border-t border-line pt-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="flex items-center gap-1.5 text-[12.5px] text-fg">
                <Zap className={cx("size-3.5", boost.enabled ? "text-accent" : "text-subtle")} /> Rent boost
              </p>
              <p className="text-[11px] text-muted">Turn on if you keep an ad boost running.</p>
            </div>
            <Toggle
              checked={boost.enabled}
              onChange={(enabled) => patchBoost((p) => ({ ...p, enabled, multiplier: enabled && p.multiplier <= 1 ? 30 : p.multiplier }))}
              label="Rent boost"
            />
          </div>
          {boost.enabled ? (
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2 grid grid-cols-2 gap-2">
                {[
                  { value: 30, label: "30× boost", note: "Regular ad boost", event: false },
                  { value: 50, label: "50× boost", note: "Super Rent Boost event", event: true },
                ].map((option) => {
                  const active = option.event ? boost.eventEnabled : !boost.eventEnabled && boost.multiplier === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      aria-pressed={active}
                      onClick={() =>
                        patchBoost((p) =>
                          option.event
                            ? { ...p, eventEnabled: true, eventMultiplier: option.value, multiplier: p.multiplier <= 1 || p.multiplier === 50 ? 30 : p.multiplier }
                            : { ...p, eventEnabled: false, multiplier: option.value },
                        )
                      }
                      className={cx(
                        "rounded-lg border px-3 py-2 text-left transition-colors",
                        active ? "border-accent bg-accent-soft" : "border-line hover:border-line-strong",
                      )}
                    >
                      <span className={cx("block font-mono text-[14px]", active ? "text-accent" : "text-fg")}>{option.label}</span>
                      <span className="block text-[10.5px] text-muted">{option.note}</span>
                    </button>
                  );
                })}
              </div>
              {boost.eventEnabled ? (
                <div className="col-span-2 space-y-1.5 rounded-lg border border-accent/40 bg-accent-soft/40 p-3">
                  <NumberField
                    label={`${formatMultiplier(boost.eventMultiplier)} boost lasts`}
                    value={boost.eventHours}
                    onChange={(eventHours) => patchBoost({ eventHours })}
                    min={0}
                    max={EVENT_MAX_HOURS}
                    decimals={1}
                    suffix="h"
                    steppers
                  />
                  <p className="text-[10.5px] leading-relaxed text-muted">
                    Usually about 32 hours. Type how long yours runs. After it ends, rent drops back to your regular boost below.
                  </p>
                </div>
              ) : null}
              <NumberField
                label={boost.eventEnabled ? "Boost after event" : "Or type another boost"}
                value={boost.multiplier}
                onChange={(multiplier) => patchBoost({ multiplier })}
                min={1}
                max={10_000}
                decimals={2}
                suffix="×"
                steppers
              />
              <NumberField
                label="Boosted hours / day"
                value={boost.hoursPerDay}
                onChange={(hoursPerDay) => patchBoost({ hoursPerDay })}
                min={0}
                max={24}
                decimals={1}
                suffix="h"
                steppers
              />
              <p className="col-span-2 text-[10.5px] leading-relaxed text-subtle">
                Pick 30× normally, or 50× during a Super Rent Boost event. If the game's Boost button shows a different number, type it. 24 h means you never let it run out.
                {boost.eventEnabled ? " Boosted hours apply after the event." : ""} Daily average{boost.eventEnabled ? " after the event" : ""}: {formatMultiplier(earnings.averageMultiplier)}.
              </p>
            </div>
          ) : null}
        </div>
      </div>
    </Card>
  );
}

/* ------------------------------------------------------------- results */

function RentCard() {
  const { state, earnings, summary, boostModel } = useApp();
  const boostOn = state.boost.enabled;
  const effective = combinedMultiplier(state.portfolio.bonus, boostModel);
  const { prefs } = useApp();
  const list = periods(prefs);
  const { boost } = state;
  const eventOn = boostOn && boost.eventEnabled;
  const passport = summary.bonusPercent ? ` × +${summary.bonusPercent}% passport` : "";
  const round = (value: number) => formatMultiplier(Number(value.toFixed(4)));
  const regular = `${formatMultiplier(boost.multiplier)} for ${formatCount(boost.hoursPerDay)} h a day`;
  const subtitle = !boostOn
    ? `No boost${summary.bonusPercent ? `, +${summary.bonusPercent}% passport (${round(effective)})` : ""}. Turn the boost on to include it.`
    : eventOn
      ? `${formatMultiplier(boost.eventMultiplier)} for the first ${formatCount(boost.eventHours)} h${passport} (${round(boost.eventMultiplier * factorToNumber(bonusFactor(state.portfolio.bonus)))} effective), then ${regular}.`
      : `${formatMultiplier(boost.multiplier)} boost for ${formatCount(boost.hoursPerDay)} h a day${passport} = ${round(effective)} effective${boost.hoursPerDay < 24 ? " (daily average)" : ""}.`;

  return (
    <Card>
      <CardHeader
        title="Your rent"
        subtitle={subtitle}
      />
      <div className="px-5 pt-5">
        <p className="font-mono text-[9.5px] uppercase tracking-[0.16em] text-subtle">Per day</p>
        <p className="mt-1 font-mono text-[32px] leading-none tabular-nums tracking-tight text-fg">{formatReadable(earnings.modelled.day)}</p>
        <p className="mt-1.5 font-mono text-[11px] text-subtle">
          {formatReadable(earnings.modelled.month)} {prefs.monthName ? "this month" : "a month"} · {formatReadable(earnings.modelled.year)} {prefs.yearName ? "this year" : "a year"}
        </p>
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
          {list.map((period) => (
            <tr key={period.id} className="border-b border-line last:border-0">
              <td className="px-5 py-2.5 text-[12px] text-muted">{period.label}</td>
              {boostOn ? (
                <td className="px-3 py-2.5 text-right font-mono text-[11.5px] tabular-nums text-subtle" title={formatPrecise(earnings.base[period.id])}>
                  {formatPrecise(earnings.base[period.id])}
                </td>
              ) : null}
              <td className="px-5 py-2.5 text-right" title={formatPrecise(earnings.modelled[period.id])}>
                <span className="block font-mono text-[12.5px] tabular-nums text-fg">{formatPrecise(earnings.modelled[period.id])}</span>
                <span className="block font-mono text-[10px] tabular-nums text-subtle">≈ {formatReadable(earnings.modelled[period.id])}</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {eventOn ? (
        <p className="border-t border-line px-5 py-3 text-[10.5px] text-subtle">
          Each period starts with the {formatMultiplier(boost.eventMultiplier)} event: periods of {formatCount(boost.eventHours)} h or less are fully boosted at{" "}
          {formatMultiplier(boost.eventMultiplier)}; longer periods count {formatCount(boost.eventHours)} h at {formatMultiplier(boost.eventMultiplier)} and the rest at your regular boost.
        </p>
      ) : boostOn && state.boost.hoursPerDay < 24 ? (
        <p className="border-t border-line px-5 py-3 text-[10.5px] text-subtle">
          While the boost is running you earn {formatPrecise(earnings.boostedPerSecond)} per second. The table averages boosted and unboosted hours over the day.
        </p>
      ) : null}
    </Card>
  );
}

/* ------------------------------------------------------------- page */

function Page() {
  const { state, patchSettings, storageError } = useApp();
  const dark = state.settings.theme !== "light";

  return (
    <div className="min-h-screen bg-canvas">
      <div className="mx-auto w-full max-w-[1120px] animate-fade-in px-4 pb-16 pt-8 sm:px-6">
        <header className="mb-6 flex items-start justify-between gap-4">
          <div>
            <h1 className="text-[24px] font-normal tracking-tight text-fg sm:text-[28px]">Atlas Earth Rent Calculator</h1>
            <p className="mt-1 text-[12.5px] text-muted">How much your parcels earn, down to the smallest fraction of a cent. All figures are estimates.</p>
          </div>
          <Button size="icon" aria-label="Toggle light or dark theme" onClick={() => patchSettings({ theme: dark ? "light" : "dark" })}>
            {dark ? <Sun className="size-4" /> : <Moon className="size-4" />}
          </Button>
        </header>

        {storageError ? <p className="mb-4 text-[12px] text-warn">{storageError}</p> : null}

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
          <AccountCard />
          <RentCard />
        </div>

        <div className="mt-4">
          <AdsCard />
        </div>

        <footer className="mt-8 border-t border-line pt-5">
          <div className="flex flex-col items-center justify-between gap-2 text-[12px] text-muted sm:flex-row">
            <p>
              Developed with <span role="img" aria-label="love">❤️</span> by{" "}
              <a
                href="https://gregoryam.com"
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-fg underline-offset-4 transition-colors hover:text-accent hover:underline"
              >
                GregoryAM
              </a>
            </p>
            <a
              href="https://gregoryam.com"
              target="_blank"
              rel="noopener noreferrer"
              className="font-mono text-[11px] text-subtle transition-colors hover:text-accent"
            >
              gregoryam.com
            </a>
          </div>
          <p className="mt-3 text-center text-[10.5px] leading-relaxed text-subtle sm:text-left">
            Uses Atlas Earth's published base rates and your passport tiers. Your boost is the number you type in. Actual in-game amounts may differ slightly. Not affiliated with Atlas Reality.
          </p>
        </footer>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <AppProvider>
      <Page />
    </AppProvider>
  );
}
