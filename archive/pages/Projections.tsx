import { Copy, Plus, Trash2 } from "lucide-react";
import { useMemo } from "react";
import { ChartLegend, LineSeriesChart } from "../components/charts";
import { TextField } from "../components/fields";
import { PageHeader } from "../components/layout";
import { Kind, formatPrecise } from "../components/money";
import { Button, Card, CardHeader, Note, NumberField, Toggle, cx } from "../components/ui";
import { PROJECTION_HORIZONS, addCounts, rentPerSecond, emptyCounts, projectDays, totalCount, type BoostModel } from "../lib/calc";
import { PARCELS } from "../lib/config";
import { attoToNumber, formatMultiplier, formatReadable, type Atto } from "../lib/money";
import { makeId, useApp, type Scenario } from "../lib/store";

const COLORS = ["var(--c-accent)", "#5b9cf0", "#a688f5", "#e9b949", "#f472b6", "#2dd4bf", "#fb923c", "#94a3b8", "#c084fc", "#facc15", "#38bdf8", "#f87171", "#a3e635"];

interface Row {
  id: string;
  name: string;
  color: string;
  parcels: number;
  base: Atto;
  boost: BoostModel;
  totals: Atto[];
}

export default function Projections() {
  const { state, rates, setScenarios } = useApp();
  const counts = state.portfolio.counts;

  const rows: Row[] = useMemo(() => {
    const current: Row = {
      id: "__live",
      name: "Your current settings",
      color: "var(--c-fg)",
      parcels: totalCount(counts),
      base: rentPerSecond(counts, rates, state.portfolio.bonus),
      boost: { enabled: state.boost.enabled, multiplier: state.boost.multiplier, hoursPerDay: state.boost.hoursPerDay },
      totals: [],
    };
    const list = [
      current,
      ...state.scenarios.map((scenario, index) => {
        const merged = addCounts(counts, scenario.extra);
        return {
          id: scenario.id,
          name: scenario.name,
          color: COLORS[index % COLORS.length],
          parcels: totalCount(merged),
          base: rentPerSecond(merged, rates, state.portfolio.bonus),
          boost: { enabled: scenario.boostEnabled, multiplier: scenario.multiplier, hoursPerDay: scenario.hoursPerDay },
          totals: [],
        };
      }),
    ];
    for (const row of list) row.totals = PROJECTION_HORIZONS.map((days) => projectDays(row.base, row.boost, days));
    return list;
  }, [counts, rates, state.boost, state.scenarios, state.portfolio.bonus]);

  const chart = useMemo(() => {
    const points = [];
    for (let day = 0; day <= 365; day += 5) {
      const point: Record<string, number | string> = { label: `Day ${day}` };
      for (const row of rows) point[row.id] = attoToNumber(projectDays(row.base, row.boost, day));
      points.push(point);
    }
    return points;
  }, [rows]);

  const update = (id: string, patch: Partial<Scenario>) => setScenarios((list) => list.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  const add = (seed?: Partial<Scenario>) =>
    setScenarios((list) =>
      list.length >= 12
        ? list
        : [
            ...list,
            {
              id: makeId(),
              name: `Scenario ${list.length + 1}`,
              extra: emptyCounts(),
              boostEnabled: state.boost.enabled,
              multiplier: state.boost.multiplier,
              hoursPerDay: state.boost.hoursPerDay,
              ...seed,
            },
          ],
    );

  const baseline = rows[0];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Forecast"
        title="Financial projections"
        description="Compare how your rent could grow with extra parcels, different boost multipliers and different boost schedules. Every figure here is an estimate."
        actions={
          <Button variant="primary" icon={<Plus className="size-3.5" />} onClick={() => add()} disabled={state.scenarios.length >= 12}>
            Add scenario
          </Button>
        }
      />

      <Card>
        <CardHeader title="Projected earnings" subtitle="Cumulative rent from today. Δ is the difference from your current settings." actions={<Kind tone="warn">estimates</Kind>} />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px]">
            <thead>
              <tr className="border-b border-line">
                <th className="table-head px-5 py-2.5 text-left font-normal">Scenario</th>
                <th className="table-head px-3 py-2.5 text-right font-normal">Parcels</th>
                <th className="table-head px-3 py-2.5 text-right font-normal">Avg boost</th>
                {PROJECTION_HORIZONS.map((days) => (
                  <th key={days} className="table-head px-3 py-2.5 text-right font-normal">
                    {days} days
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-b border-line last:border-0 hover:bg-elevated/40">
                  <td className="px-5 py-3">
                    <span className="flex items-center gap-2 text-[12px] text-fg">
                      <span className="size-2 rounded-full" style={{ background: row.color }} />
                      {row.name}
                    </span>
                  </td>
                  <td className="px-3 py-3 text-right font-mono text-[12px] text-muted">{row.parcels}</td>
                  <td className="px-3 py-3 text-right font-mono text-[12px] text-muted">
                    {row.boost.enabled ? `${formatMultiplier(row.boost.multiplier)} · ${row.boost.hoursPerDay}h` : "1×"}
                  </td>
                  {row.totals.map((total, index) => {
                    const delta = total - baseline.totals[index];
                    return (
                      <td key={index} className="px-3 py-3 text-right">
                        <span className="block font-mono text-[12px] tabular-nums text-fg" title={formatPrecise(total)}>
                          {formatReadable(total)}
                        </span>
                        {row.id !== baseline.id ? (
                          <span className={cx("block font-mono text-[10px] tabular-nums", delta > 0n ? "text-accent" : delta < 0n ? "text-danger" : "text-subtle")}>
                            {delta > 0n ? "+" : delta < 0n ? "−" : "±"}
                            {formatReadable(delta < 0n ? -delta : delta)}
                          </span>
                        ) : null}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card>
        <CardHeader title="Cumulative rent over one year" />
        <div className="space-y-3 p-4">
          <LineSeriesChart data={chart} height={300} series={rows.map((row) => ({ key: row.id, label: row.name, color: row.color }))} />
          <ChartLegend items={rows.map((row) => ({ label: row.name, color: row.color }))} />
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
        {state.scenarios.map((scenario, index) => (
          <Card key={scenario.id}>
            <div className="flex items-center gap-2 border-b border-line px-4 py-3">
              <span className="size-2 shrink-0 rounded-full" style={{ background: COLORS[index % COLORS.length] }} />
              <TextField label="Scenario name" value={scenario.name} onChange={(name) => update(scenario.id, { name })} className="flex-1" maxLength={60} />
              <div className="flex gap-1 self-end">
                <Button size="icon" variant="ghost" aria-label="Duplicate scenario" onClick={() => add({ ...scenario, id: makeId(), name: `${scenario.name} copy` })}>
                  <Copy className="size-3.5" />
                </Button>
                <Button size="icon" variant="ghost" aria-label="Delete scenario" onClick={() => setScenarios((list) => list.filter((s) => s.id !== scenario.id))}>
                  <Trash2 className="size-3.5" />
                </Button>
              </div>
            </div>
            <div className="space-y-4 p-4">
              <div>
                <p className="font-mono text-[9.5px] uppercase tracking-[0.16em] text-subtle">Additional parcels purchased</p>
                <div className="mt-2 grid grid-cols-2 gap-3">
                  {PARCELS.map((parcel) => (
                    <NumberField
                      key={parcel.id}
                      label={parcel.label}
                      value={scenario.extra[parcel.id]}
                      onChange={(value) => update(scenario.id, { extra: { ...scenario.extra, [parcel.id]: value } })}
                      max={1_000_000}
                      steppers
                    />
                  ))}
                </div>
              </div>
              <div className="space-y-3 border-t border-line pt-4">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] text-fg">Rent boost</span>
                  <Toggle checked={scenario.boostEnabled} onChange={(boostEnabled) => update(scenario.id, { boostEnabled })} label="Scenario boost" />
                </div>
                <div className={cx("grid grid-cols-2 gap-3", !scenario.boostEnabled && "opacity-50")}>
                  <NumberField label="Multiplier" value={scenario.multiplier} onChange={(multiplier) => update(scenario.id, { multiplier })} min={1} max={10_000} decimals={2} suffix="×" />
                  <NumberField label="Hours / day" value={scenario.hoursPerDay} onChange={(hoursPerDay) => update(scenario.id, { hoursPerDay })} min={0} max={24} decimals={2} suffix="h" />
                </div>
              </div>
            </div>
          </Card>
        ))}
      </div>

      <Note>
        Projections hold rates constant and assume the scenario applies from today. They do not include rent from parcels bought later, events or changes to Atlas Earth’s economy.
      </Note>
    </div>
  );
}
