import { useId } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatAxisUsd, formatUsdNumber } from "../lib/money";

const AXIS_TICK = { fill: "var(--c-subtle)", fontSize: 10 };
const GRID = "var(--c-line)";

export interface SeriesDef {
  key: string;
  label: string;
  color: string;
}

type Row = object;
type ValueFormat = (value: number) => string;
const percentFormat: ValueFormat = (value) => `${value.toFixed(value < 10 ? 2 : 1)}%`;

interface TooltipEntry {
  name?: string | number;
  value?: string | number;
  color?: string;
  dataKey?: string | number;
}

function MoneyTooltip({
  active,
  payload,
  label,
  format = formatUsdNumber,
}: {
  active?: boolean;
  payload?: TooltipEntry[];
  label?: string | number;
  format?: ValueFormat;
}) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="rounded-lg border border-line-strong bg-surface/95 px-3 py-2 shadow-2xl backdrop-blur">
      <p className="font-mono text-[9.5px] uppercase tracking-[0.14em] text-subtle">{label}</p>
      <div className="mt-1.5 space-y-1">
        {payload.map((entry, index) => (
          <div key={`${entry.dataKey}-${index}`} className="flex items-center justify-between gap-5">
            <span className="flex items-center gap-1.5 text-[11px] text-muted">
              <span
                className="size-1.5 rounded-full"
                style={{ background: entry.color ?? "var(--c-accent)" }}
              />
              {entry.name}
            </span>
            <span className="font-mono text-[11.5px] tabular-nums text-fg">
              {format(Number(entry.value ?? 0))}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function Axes({ xKey, format = formatAxisUsd }: { xKey: string; format?: ValueFormat }) {
  return (
    <>
      <CartesianGrid stroke={GRID} strokeDasharray="2 4" vertical={false} />
      <XAxis
        dataKey={xKey}
        tick={AXIS_TICK}
        tickLine={false}
        axisLine={false}
        minTickGap={22}
        dy={6}
      />
      <YAxis
        tick={AXIS_TICK}
        tickLine={false}
        axisLine={false}
        width={52}
        tickFormatter={(value: number) => format(value)}
      />
    </>
  );
}

export function BarSeriesChart({
  data,
  series,
  height = 240,
  xKey = "label",
  stacked = false,
  percent = false,
}: {
  data: Row[];
  series: SeriesDef[];
  height?: number;
  xKey?: string;
  stacked?: boolean;
  percent?: boolean;
}) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barGap={2}>
        {Axes({ xKey, format: percent ? percentFormat : formatAxisUsd })}
        <Tooltip
          cursor={{ fill: "var(--c-elevated)" }}
          content={<MoneyTooltip format={percent ? percentFormat : formatUsdNumber} />}
          wrapperStyle={{ outline: "none" }}
        />
        {series.map((entry) => (
          <Bar
            key={entry.key}
            dataKey={entry.key}
            name={entry.label}
            stackId={stacked ? "stack" : undefined}
            fill={entry.color}
            radius={[3, 3, 0, 0]}
            maxBarSize={38}
          />
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}

export function AreaSeriesChart({
  data,
  series,
  height = 240,
  xKey = "label",
}: {
  data: Row[];
  series: SeriesDef[];
  height?: number;
  xKey?: string;
}) {
  const gradientId = useId().replace(/:/g, "");
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
        <defs>
          {series.map((entry, index) => (
            <linearGradient
              key={entry.key}
              id={`${gradientId}-${index}`}
              x1="0"
              y1="0"
              x2="0"
              y2="1"
            >
              <stop offset="0%" stopColor={entry.color} stopOpacity={0.35} />
              <stop offset="100%" stopColor={entry.color} stopOpacity={0.02} />
            </linearGradient>
          ))}
        </defs>
        {Axes({ xKey })}
        <Tooltip
          cursor={{ stroke: "var(--c-line-strong)", strokeWidth: 1 }}
          content={<MoneyTooltip />}
          wrapperStyle={{ outline: "none" }}
        />
        {series.map((entry, index) => (
          <Area
            key={entry.key}
            type="monotone"
            dataKey={entry.key}
            name={entry.label}
            stroke={entry.color}
            strokeWidth={1.6}
            fill={`url(#${gradientId}-${index})`}
            activeDot={{ r: 3, strokeWidth: 0, fill: entry.color }}
          />
        ))}
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function LineSeriesChart({
  data,
  series,
  height = 280,
  xKey = "label",
}: {
  data: Row[];
  series: SeriesDef[];
  height?: number;
  xKey?: string;
}) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
        {Axes({ xKey })}
        <Tooltip
          cursor={{ stroke: "var(--c-line-strong)", strokeWidth: 1 }}
          content={<MoneyTooltip />}
          wrapperStyle={{ outline: "none" }}
        />
        {series.map((entry) => (
          <Line
            key={entry.key}
            type="monotone"
            dataKey={entry.key}
            name={entry.label}
            stroke={entry.color}
            strokeWidth={1.8}
            dot={false}
            activeDot={{ r: 3, strokeWidth: 0, fill: entry.color }}
          />
        ))}
      </LineChart>
    </ResponsiveContainer>
  );
}

export function DonutChart({
  data,
  height = 200,
}: {
  data: { name: string; value: number; color: string }[];
  height?: number;
}) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <PieChart>
        <Pie
          data={data}
          dataKey="value"
          nameKey="name"
          innerRadius="62%"
          outerRadius="94%"
          paddingAngle={2}
          stroke="var(--c-surface)"
          strokeWidth={2}
          isAnimationActive
        >
          {data.map((entry) => (
            <Cell key={entry.name} fill={entry.color} />
          ))}
        </Pie>
        <Tooltip content={<MoneyTooltip />} wrapperStyle={{ outline: "none" }} />
      </PieChart>
    </ResponsiveContainer>
  );
}

export function ChartLegend({ items }: { items: { label: string; color: string; value?: string }[] }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      {items.map((item) => (
        <span key={item.label} className="flex items-center gap-1.5 text-[10.5px] text-muted">
          <span className="size-1.5 rounded-full" style={{ background: item.color }} />
          {item.label}
          {item.value ? (
            <span className="font-mono tabular-nums text-subtle">{item.value}</span>
          ) : null}
        </span>
      ))}
    </div>
  );
}
