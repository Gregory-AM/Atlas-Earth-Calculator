import { useState } from "react";
import { BoostControls } from "../components/boost";
import { BarSeriesChart } from "../components/charts";
import { PageHeader } from "../components/layout";
import { Kind, MoneyPair, formatPrecise } from "../components/money";
import { Card, CardHeader, Datum, Note, NumberField, Segmented } from "../components/ui";
import { averageFactor, boostedFactor, earnSeconds, periods } from "../lib/calc";
import { attoToNumber, formatMultiplier } from "../lib/money";
import { useApp } from "../lib/store";

const UNITS = [
  { value: "minute", label: "Minutes", seconds: 60 },
  { value: "hour", label: "Hours", seconds: 3600 },
  { value: "day", label: "Days", seconds: 86_400 },
  { value: "week", label: "Weeks", seconds: 604_800 },
] as const;
type Unit = (typeof UNITS)[number]["value"];

export default function EarningsPage() {
  const { state, summary, earnings, boostModel } = useApp();
  const prefs = { monthDays: state.settings.monthDays, yearDays: state.settings.yearDays };
  const [amount, setAmount] = useState(6);
  const [unit, setUnit] = useState<Unit>("hour");
  const boostOn = state.boost.enabled;

  const customSeconds = Math.round(amount * UNITS.find((u) => u.value === unit)!.seconds);
  const customBase = earnSeconds(summary.basePerSecond, customSeconds);
  const customBoosted = earnSeconds(summary.basePerSecond, customSeconds, boostedFactor(boostModel));
  const customModelled = earnSeconds(summary.basePerSecond, customSeconds, averageFactor(boostModel));

  const chart = (["day", "week", "month"] as const).map((id) => ({
    label: periods(prefs).find((p) => p.id === id)!.label.replace("Per ", ""),
    base: attoToNumber(earnings.base[id]),
    modelled: attoToNumber(earnings.modelled[id]),
    boosted: attoToNumber(earnings.boosted[id]),
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Calculator"
        title="Earnings calculator"
        description="Boosted rent / sec = base rent / sec × multiplier. Earnings = rent / sec × seconds. Values are exact to 1e-18 USD; the line beneath each is a rounded reading."
      />

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <Card>
          <CardHeader
            title="Earnings by period"
            subtitle={`${summary.totalParcels} parcels. Month = ${prefs.monthDays} days, year = ${prefs.yearDays} days.`}
            actions={<Kind tone="warn">estimates</Kind>}
          />
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px]">
              <thead>
                <tr className="border-b border-line">
                  <th className="table-head px-5 py-2.5 text-left font-normal">Period</th>
                  <th className="table-head px-4 py-2.5 text-right font-normal">Base (1×)</th>
                  <th className="table-head px-4 py-2.5 text-right font-normal">
                    Boosted ({boostOn ? formatMultiplier(earnings.multiplier) : "off"}, 24 h)
                  </th>
                  <th className="table-head px-4 py-2.5 text-right font-normal">
                    Modelled ({boostOn ? `${state.boost.hoursPerDay} h/day` : "off"})
                  </th>
                  <th className="table-head px-5 py-2.5 text-right font-normal">Extra from boost (model)</th>
                </tr>
              </thead>
              <tbody>
                {periods(prefs).map((period) => (
                  <tr key={period.id} className="border-b border-line transition-colors last:border-0 hover:bg-elevated/40">
                    <td className="px-5 py-3 text-[12px] text-muted">{period.label}</td>
                    <td className="px-4 py-3 text-right">
                      <MoneyPair value={earnings.base[period.id]} size="sm" />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <MoneyPair value={earnings.boosted[period.id]} size="sm" />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <MoneyPair value={earnings.modelled[period.id]} size="sm" accent={boostOn} />
                    </td>
                    <td className="px-5 py-3 text-right">
                      <MoneyPair value={earnings.modelled[period.id] - earnings.base[period.id]} size="sm" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <div className="grid content-start gap-4">
          <Card>
            <CardHeader title="Rent boost" subtitle="Shared with the Boost Manager and Dashboard." />
            <div className="p-5">
              <BoostControls />
            </div>
          </Card>
          <Card>
            <CardHeader title="Per-second rates" />
            <div className="px-5 py-2">
              <Datum label="Base rent / sec" value={formatPrecise(earnings.basePerSecond)} />
              <Datum label="Boosted rent / sec" value={formatPrecise(earnings.boostedPerSecond)} accent={boostOn} />
              <Datum label="Daily average multiplier" value={formatMultiplier(earnings.averageMultiplier)} />
            </div>
          </Card>
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader title="Custom duration" subtitle="Earnings over any length of time." />
          <div className="space-y-4 p-5">
            <div className="flex flex-wrap items-end gap-3">
              <NumberField label="Duration" value={amount} onChange={setAmount} min={0} max={100_000} decimals={2} className="w-40" steppers />
              <Segmented options={UNITS.map((u) => ({ value: u.value, label: u.label }))} value={unit} onChange={setUnit} />
            </div>
            <div>
              <Datum label="Base" hint={`${customSeconds.toLocaleString()} s`} value={<MoneyPair value={customBase} size="sm" />} />
              <Datum label="Boosted the whole time" value={<MoneyPair value={customBoosted} size="sm" />} />
              <Datum label="Using daily model" value={<MoneyPair value={customModelled} size="sm" />} />
              <Datum label="Boost gain (whole time)" value={<MoneyPair value={customBoosted - customBase} size="sm" accent />} />
            </div>
          </div>
        </Card>
        <Card>
          <CardHeader title="With vs without boost" subtitle="Day, week and month totals." />
          <div className="p-4">
            <BarSeriesChart
              data={chart}
              height={240}
              series={[
                { key: "base", label: "Base", color: "var(--c-subtle)" },
                { key: "modelled", label: "Modelled", color: "var(--c-accent)" },
                { key: "boosted", label: "Boosted 24 h", color: "#5b9cf0" },
              ]}
            />
          </div>
        </Card>
      </div>

      {!boostOn ? <Note>The boost is off, so the Boosted and Modelled columns equal base rent. Turn it on above and enter the multiplier Atlas Earth shows you.</Note> : null}
    </div>
  );
}
