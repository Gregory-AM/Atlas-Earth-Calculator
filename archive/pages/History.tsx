import { Download, History as HistoryIcon, Plus, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { AreaSeriesChart, BarSeriesChart } from "../components/charts";
import { DateTimeField, TextField } from "../components/fields";
import { PageHeader } from "../components/layout";
import { Kind, formatPrecise } from "../components/money";
import { AmountField, Button, Card, CardHeader, EmptyState, NumberField, Segmented, Stat } from "../components/ui";
import { bucketSeries, collectionAmount, cumulativeSeries, historyStats, type Granularity } from "../lib/calc";
import { buildCollectionsCsv, downloadText } from "../lib/export";
import { attoToPlainString, formatMultiplier, formatPercent, formatReadable, parseAtto } from "../lib/money";
import { useApp } from "../lib/store";
import { DAY_MS, formatDateTime, startOfDay } from "../lib/time";

type RangeId = "7" | "30" | "90" | "365" | "all" | "custom";
const RANGES: { value: RangeId; label: string }[] = [
  { value: "7", label: "7D" },
  { value: "30", label: "30D" },
  { value: "90", label: "90D" },
  { value: "365", label: "1Y" },
  { value: "all", label: "All" },
  { value: "custom", label: "Custom" },
];

export default function History() {
  const { state, summary, addCollection, removeCollection } = useApp();
  const [when, setWhen] = useState<number | null>(() => Date.now());
  const [amount, setAmount] = useState("");
  const [multiplier, setMultiplier] = useState(state.boost.enabled ? state.boost.multiplier : 1);
  const [parcels, setParcels] = useState(summary.totalParcels);
  const [notes, setNotes] = useState("");
  const [range, setRange] = useState<RangeId>("30");
  const [customFrom, setCustomFrom] = useState<number | null>(() => startOfDay(Date.now() - 30 * DAY_MS));
  const [customTo, setCustomTo] = useState<number | null>(() => Date.now());
  const [granularity, setGranularity] = useState<Granularity>("day");

  const parsedAmount = parseAtto(amount);
  const amountValid = parsedAmount !== null && parsedAmount > 0n;

  const { from, to } = useMemo(() => {
    const now = Date.now();
    if (range === "custom") {
      const a = customFrom ?? now - 30 * DAY_MS;
      const b = customTo ?? now;
      return { from: Math.min(a, b), to: Math.max(a, b) };
    }
    if (range === "all") {
      const first = state.collections.reduce((min, r) => Math.min(min, r.timestamp), now);
      const last = state.collections.reduce((max, r) => Math.max(max, r.timestamp), now);
      return { from: startOfDay(first), to: last };
    }
    return { from: startOfDay(now - (Number(range) - 1) * DAY_MS), to: now };
  }, [range, customFrom, customTo, state.collections]);

  const stats = useMemo(() => historyStats(state.collections, from, to, state.settings.monthDays), [state.collections, from, to, state.settings.monthDays]);
  const series = useMemo(() => bucketSeries(state.collections, granularity, from, to), [state.collections, granularity, from, to]);
  const lifetime = useMemo(() => {
    if (!state.collections.length) return [];
    const first = state.collections.reduce((min, r) => Math.min(min, r.timestamp), Date.now());
    const span = Date.now() - first;
    const g: Granularity = span > 400 * DAY_MS ? "month" : span > 90 * DAY_MS ? "week" : "day";
    const step = g === "month" ? 31 * DAY_MS : g === "week" ? 7 * DAY_MS : DAY_MS;
    return cumulativeSeries(bucketSeries(state.collections, g, first - step, Date.now()));
  }, [state.collections]);

  const rows = useMemo(
    () => state.collections.filter((r) => r.timestamp >= from && r.timestamp <= to).sort((a, b) => b.timestamp - a.timestamp),
    [state.collections, from, to],
  );

  const add = () => {
    if (!amountValid || when === null) return;
    addCollection({ timestamp: when, amountAtto: attoToPlainString(parsedAmount!), multiplier, parcels, notes: notes.trim() });
    setAmount("");
    setNotes("");
    setWhen(Date.now());
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="History"
        title="Earnings history"
        description="Record each rent collection from the game. These are actual amounts, kept separate from estimates."
        actions={
          <Button icon={<Download className="size-3.5" />} disabled={!state.collections.length} onClick={() => downloadText("atlas-collections.csv", "text/csv", buildCollectionsCsv(state))}>
            Export CSV
          </Button>
        }
      />

      <Card>
        <CardHeader title="Record a collection" icon={<Plus className="size-3.5 text-subtle" />} actions={<Kind>actual</Kind>} />
        <div className="grid gap-3 p-5 sm:grid-cols-2 lg:grid-cols-[1.3fr_1fr_0.7fr_0.7fr_1.3fr_auto] lg:items-end">
          <DateTimeField label="Collected at" value={when} onChange={setWhen} />
          <AmountField label="Amount (USD)" prefix="$" value={amount} onChange={setAmount} placeholder="e.g. 0.0731" />
          <NumberField label="Boost ×" value={multiplier} onChange={setMultiplier} min={1} max={10_000} decimals={2} />
          <NumberField label="Parcels" value={parcels} onChange={setParcels} max={10_000_000} />
          <TextField label="Notes" value={notes} onChange={setNotes} placeholder="optional" />
          <Button variant="primary" onClick={add} disabled={!amountValid || when === null} icon={<Plus className="size-3.5" />}>
            Add
          </Button>
        </div>
        {amount !== "" && !amountValid ? <p className="px-5 pb-4 text-[11px] text-danger">Enter an amount above zero.</p> : null}
      </Card>

      <div className="flex flex-wrap items-end justify-between gap-3">
        <Segmented options={RANGES} value={range} onChange={setRange} />
        {range === "custom" ? (
          <div className="flex flex-wrap gap-3">
            <DateTimeField label="From" value={customFrom} onChange={setCustomFrom} />
            <DateTimeField label="To" value={customTo} onChange={setCustomTo} />
          </div>
        ) : null}
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Stat label="Collected in range" value={formatReadable(stats.total)} secondary={formatPrecise(stats.total)} />
        <Stat label="Collections" value={String(stats.entries)} secondary={`${stats.activeDays} active days`} />
        <Stat label="Average / day" value={formatReadable(stats.averagePerDay)} secondary={`over ${stats.spanDays} days`} />
        <Stat label={`Average / ${state.settings.monthDays}-day month`} value={formatReadable(stats.averagePerMonth)} />
        <Stat label="Best day" value={stats.bestDay ? formatReadable(stats.bestDay.total) : "—"} secondary={stats.bestDay?.label ?? "no data"} />
        <Stat
          label="Growth"
          value={stats.growth === null ? "—" : `${stats.growth >= 0 ? "+" : ""}${formatPercent(stats.growth)}`}
          accent={stats.growth !== null && stats.growth > 0}
          secondary="2nd half vs 1st half of range"
        />
      </div>

      {state.collections.length === 0 ? (
        <Card>
          <EmptyState icon={<HistoryIcon className="size-4" />} title="No collections yet" description="Add your first rent collection above. Charts and averages build from these records." />
        </Card>
      ) : (
        <>
          <div className="grid gap-4 xl:grid-cols-2">
            <Card>
              <CardHeader
                title="Collected per period"
                actions={
                  <Segmented
                    size="sm"
                    value={granularity}
                    onChange={setGranularity}
                    options={[
                      { value: "day", label: "Daily" },
                      { value: "week", label: "Weekly" },
                      { value: "month", label: "Monthly" },
                    ]}
                  />
                }
              />
              <div className="p-4">
                <BarSeriesChart data={series} height={240} series={[{ key: "total", label: "Collected", color: "var(--c-accent)" }]} />
              </div>
            </Card>
            <Card>
              <CardHeader title="Lifetime earnings" subtitle="Cumulative collected since your first record." />
              <div className="p-4">
                <AreaSeriesChart data={lifetime} height={240} series={[{ key: "cumulative", label: "Cumulative", color: "var(--c-accent)" }]} />
              </div>
            </Card>
          </div>

          <Card>
            <CardHeader title="Records" subtitle={`${rows.length} in range`} />
            {rows.length ? (
              <div className="max-h-[480px] overflow-auto">
                <table className="w-full min-w-[640px]">
                  <thead className="sticky top-0 bg-surface">
                    <tr className="border-b border-line">
                      <th className="table-head px-5 py-2.5 text-left font-normal">Date</th>
                      <th className="table-head px-4 py-2.5 text-right font-normal">Amount</th>
                      <th className="table-head px-4 py-2.5 text-right font-normal">Boost</th>
                      <th className="table-head px-4 py-2.5 text-right font-normal">Parcels</th>
                      <th className="table-head px-4 py-2.5 text-left font-normal">Notes</th>
                      <th className="w-10" />
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((record) => (
                      <tr key={record.id} className="border-b border-line last:border-0 hover:bg-elevated/40">
                        <td className="px-5 py-2.5 text-[12px] text-muted">{formatDateTime(record.timestamp)}</td>
                        <td className="px-4 py-2.5 text-right font-mono text-[12px] tabular-nums text-fg" title={formatPrecise(collectionAmount(record))}>
                          {formatPrecise(collectionAmount(record))}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono text-[12px] text-muted">{formatMultiplier(record.multiplier)}</td>
                        <td className="px-4 py-2.5 text-right font-mono text-[12px] text-muted">{record.parcels}</td>
                        <td className="max-w-[240px] truncate px-4 py-2.5 text-[12px] text-muted">{record.notes}</td>
                        <td className="pr-3 text-right">
                          <Button size="icon" variant="ghost" aria-label="Delete record" onClick={() => removeCollection(record.id)}>
                            <Trash2 className="size-3.5" />
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="px-5 py-8 text-center text-[12px] text-subtle">No records in this range.</p>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
