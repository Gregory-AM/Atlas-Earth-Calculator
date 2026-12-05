import { Download, RotateCcw, Settings2, Sparkles } from "lucide-react";
import { BarSeriesChart } from "../components/charts";
import { PageHeader } from "../components/layout";
import { MoneyPair, formatPrecise } from "../components/money";
import { Button, Card, CardHeader, Datum, Note, NumberField } from "../components/ui";
import { emptyCounts } from "../lib/calc";
import { PARCELS } from "../lib/config";
import { buildPortfolioCsv, downloadText } from "../lib/export";
import { formatCount } from "../lib/money";
import { hrefFor } from "../lib/routes";
import { EXAMPLE_COUNTS, useApp } from "../lib/store";

export default function Portfolio() {
  const { state, summary, setCount, setCounts, patchBonus } = useApp();
  const bonus = state.portfolio.bonus;

  const chart = summary.rows.map((row) => ({
    label: row.label,
    parcels: Number((row.shareOfParcels * 100).toFixed(2)),
    rent: Number((row.shareOfRent * 100).toFixed(2)),
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Parcels"
        title="My portfolio"
        description="Enter how many parcels you own of each rarity. Every page recalculates immediately."
        actions={
          <>
            <Button icon={<Sparkles className="size-3.5" />} onClick={() => setCounts(EXAMPLE_COUNTS)}>
              Example
            </Button>
            <Button icon={<RotateCcw className="size-3.5" />} onClick={() => setCounts(emptyCounts())}>
              Clear
            </Button>
            <Button
              icon={<Download className="size-3.5" />}
              onClick={() => downloadText("atlas-portfolio.csv", "text/csv", buildPortfolioCsv(state, summary))}
            >
              CSV
            </Button>
          </>
        }
      />

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader title="Parcels by rarity" subtitle="Counts are whole numbers. Use the field or the ± buttons." />
          <div className="divide-y divide-line">
            {summary.rows.map((row) => {
              const meta = PARCELS.find((parcel) => parcel.id === row.id)!;
              return (
                <div key={row.id} className="grid grid-cols-1 items-center gap-3 px-5 py-4 sm:grid-cols-[1fr_180px_1fr]">
                  <div>
                    <p className="flex items-center gap-2 text-[13px] text-fg">
                      <span className="size-2 rounded-full" style={{ background: meta.color }} />
                      {row.label}
                    </p>
                    <p className="mt-1 font-mono text-[10.5px] tabular-nums text-subtle">{formatPrecise(row.ratePerSecond)} / sec each</p>
                  </div>
                  <NumberField
                    label={`${row.label} count`}
                    value={row.count}
                    onChange={(value) => setCount(row.id, value)}
                    max={10_000_000}
                    steppers
                  />
                  <div className="text-right">
                    <MoneyPair value={row.perSecond} size="sm" />
                    <p className="mt-0.5 font-mono text-[9.5px] uppercase tracking-[0.12em] text-subtle">base / sec</p>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="flex items-center justify-between border-t border-line px-5 py-4">
            <span className="text-[12px] text-muted">Total parcels</span>
            <span className="font-mono text-[20px] tabular-nums text-fg">{formatCount(summary.totalParcels)}</span>
          </div>
        </Card>

        <div className="grid content-start gap-4">
          <Card>
            <CardHeader title="Total base rent" subtitle="Σ (count × rarity rate) × badge bonus. No ad boost applied." />
            <div className="p-5">
              <div className="flex justify-end">
                <MoneyPair value={summary.basePerSecond} size="lg" />
              </div>
              <p className="mt-1 text-right font-mono text-[10px] uppercase tracking-[0.14em] text-subtle">per second</p>
              <div className="mt-4 rounded-lg border border-line bg-elevated/50 p-3 font-mono text-[10.5px] leading-relaxed text-muted">
                {summary.rows.map((row, index) => (
                  <div key={row.id} className="flex justify-between gap-3">
                    <span>
                      {index === 0 ? "  " : "+ "}
                      {row.count} × {formatPrecise(row.ratePerSecond)}
                    </span>
                    <span className="tabular-nums">{formatPrecise(row.perSecond)}</span>
                  </div>
                ))}
                <div className="mt-1 flex justify-between gap-3 border-t border-line pt-1">
                  <span>= parcel rent / sec</span>
                  <span className="tabular-nums">{formatPrecise(summary.parcelPerSecond)}</span>
                </div>
                <div className="flex justify-between gap-3">
                  <span>× badge bonus (1 + {summary.bonusPercent}%)</span>
                  <span className="tabular-nums">+{formatPrecise(summary.basePerSecond - summary.parcelPerSecond)}</span>
                </div>
                <div className="mt-1 flex justify-between gap-3 border-t border-line pt-1 text-fg">
                  <span>= base / sec</span>
                  <span className="tabular-nums">{formatPrecise(summary.basePerSecond)}</span>
                </div>
              </div>
              <div className="mt-3">
                <Datum label="Base rent per day" value={formatPrecise(summary.basePerDay)} />
                <Datum
                  label="Average per parcel / sec"
                  value={summary.totalParcels ? formatPrecise(summary.basePerSecond / BigInt(summary.totalParcels)) : "—"}
                />
              </div>
            </div>
          </Card>

          <Card>
            <CardHeader
              title="Location badges"
              subtitle="Each badge adds a percentage to all of your rent. Enter how many you own in the game."
            />
            <div className="space-y-3 p-5">
              <div className="grid grid-cols-3 gap-3">
                <NumberField label="Badges owned" value={bonus.badges} onChange={(badges) => patchBonus({ badges })} max={1000} steppers />
                <NumberField label="% per badge" value={bonus.percentPerBadge} onChange={(percentPerBadge) => patchBonus({ percentPerBadge })} max={1000} decimals={2} suffix="%" />
                <NumberField label="Max bonus" value={bonus.maxPercent} onChange={(maxPercent) => patchBonus({ maxPercent })} max={1000} decimals={2} suffix="%" />
              </div>
              <Datum label="Rent bonus applied" value={`+${summary.bonusPercent}%`} accent={summary.bonusPercent > 0} />
              <p className="text-[10.5px] leading-relaxed text-subtle">
                Defaults follow the Atlas Earth FAQ: +5% per badge, up to +25% (5 badges). The bonus multiplies all rent, boosted or not.
              </p>
            </div>
          </Card>

          <Card>
            <CardHeader title="Share of parcels vs share of rent" subtitle="Percent of portfolio." />
            <div className="p-4">
              <BarSeriesChart
                data={chart}
                height={200}
                percent
                series={[
                  { key: "parcels", label: "Parcels %", color: "var(--c-subtle)" },
                  { key: "rent", label: "Rent %", color: "var(--c-accent)" },
                ]}
              />
            </div>
          </Card>

          <Note icon={<Settings2 className="size-3.5" />}>
            Rates are configurable in{" "}
            <a href={hrefFor("settings")} className="text-accent hover:underline">Settings</a> in case Atlas Earth changes its economy.
          </Note>
        </div>
      </div>
    </div>
  );
}
