/**
 * SVG charts for the analytics workspace: a line/area chart with axes and a hover inspector,
 * a signed bar chart, a donut, a stacked composition bar and a sparkline.
 *
 * No chart library: each chart measures its own width and draws plain SVG.
 */
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { cx } from "../../components/ui";

function useWidth<T extends HTMLElement>(): [React.RefObject<T | null>, number] {
  const ref = useRef<T | null>(null);
  const [width, setWidth] = useState(560);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const update = () => setWidth(Math.max(220, Math.round(el.getBoundingClientRect().width)));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, width];
}

export interface ChartPoint {
  /** X position in epoch milliseconds. */
  x: number;
  y: number;
}

const EMPTY_CLASS = "grid min-h-[140px] place-items-center rounded-[8px] border border-dashed border-[var(--d-line-2)] px-4 py-8 text-center text-[11.5px] leading-snug text-[var(--d-subtle)]";
const AXIS_TEXT = "fill-[var(--d-subtle)] font-mono text-[9px]";

/** Line/area chart with axes, optional dotted forecast tail and a hover/touch inspector. */
export function LineChart({
  points,
  height = 210,
  formatY = (v) => String(Math.round(v)),
  formatX = (v) => new Date(v).toLocaleDateString("en-US", { month: "short", day: "numeric" }),
  formatTip,
  color = "var(--d-accent)",
  label,
  forecastFrom,
  empty,
  minZero = true,
}: {
  points: ChartPoint[];
  height?: number;
  formatY?: (value: number) => string;
  formatX?: (value: number) => string;
  /** Tooltip value format. Defaults to formatY. */
  formatTip?: (value: number) => string;
  color?: string;
  label: string;
  /** X value where the projection starts. Points from here on draw dotted. */
  forecastFrom?: number | null;
  /** Shown when there are fewer than two points. */
  empty?: ReactNode;
  /** Pin the Y axis to start at 0. Default true. */
  minZero?: boolean;
}) {
  const gid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const sorted = useMemo(() => [...points].filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y)).sort((a, b) => a.x - b.x), [points]);

  if (sorted.length < 2) {
    return (
      <div ref={ref} className={EMPTY_CLASS}>
        {empty ?? "Not enough data points yet."}
      </div>
    );
  }

  const w = Math.max(240, width);
  const compact = w < 420;
  const padL = compact ? 46 : 58;
  const padR = 12;
  const padT = 14;
  const padB = 24;
  const innerW = w - padL - padR;
  const innerH = height - padT - padB;
  const xs = sorted.map((p) => p.x);
  const ys = sorted.map((p) => p.y);
  const xMin = Math.min(...xs);
  const xMax = Math.max(...xs);
  const rawMin = Math.min(...ys);
  const rawMax = Math.max(...ys);
  const yMin = minZero ? Math.min(0, rawMin) : rawMin;
  const yMaxRaw = rawMax > yMin ? rawMax : yMin + 1;
  const yMax = yMin + (yMaxRaw - yMin) * 1.08;
  const sx = (x: number) => padL + (xMax === xMin ? innerW / 2 : ((x - xMin) / (xMax - xMin)) * innerW);
  const sy = (y: number) => padT + innerH - ((y - yMin) / (yMax - yMin || 1)) * innerH;
  const coords = sorted.map((p) => ({ px: sx(p.x), py: sy(p.y), point: p }));

  const splitAt = forecastFrom ? coords.findIndex((c) => c.point.x >= forecastFrom) : -1;
  const historyCoords = splitAt > 0 ? coords.slice(0, splitAt + 1) : coords;
  const forecastCoords = splitAt > 0 ? coords.slice(splitAt) : [];
  const toLine = (list: typeof coords) => list.map((c) => `${c.px.toFixed(1)},${c.py.toFixed(1)}`).join(" ");
  const baseY = (padT + innerH).toFixed(1);
  const areaPath = `${toLine(historyCoords)} ${historyCoords[historyCoords.length - 1].px.toFixed(1)},${baseY} ${historyCoords[0].px.toFixed(1)},${baseY}`;

  const yTicks = [0, 1, 2, 3].map((i) => yMin + ((yMax - yMin) * i) / 3);
  const xTickCount = compact ? 2 : 4;
  const xTicks = Array.from({ length: xTickCount }, (_, i) => xMin + ((xMax - xMin) * i) / (xTickCount - 1));
  const active = hover !== null ? coords[Math.max(0, Math.min(coords.length - 1, hover))] : null;
  const tip = formatTip ?? formatY;

  const pick = (clientX: number, rect: DOMRect) => {
    const x = ((clientX - rect.left) / rect.width) * w;
    let best = 0;
    let bestDist = Infinity;
    coords.forEach((c, index) => {
      const dist = Math.abs(c.px - x);
      if (dist < bestDist) {
        bestDist = dist;
        best = index;
      }
    });
    setHover(best);
  };

  return (
    <div ref={ref} className="relative">
      <svg
        width={w}
        height={height}
        viewBox={`0 0 ${w} ${height}`}
        role="img"
        aria-label={`${label} chart. ${sorted.length} points from ${formatX(xMin)} to ${formatX(xMax)}.`}
        className="block touch-none select-none"
        onMouseLeave={() => setHover(null)}
        onMouseMove={(event) => pick(event.clientX, event.currentTarget.getBoundingClientRect())}
        onTouchStart={(event) => {
          const touch = event.touches[0];
          if (touch) pick(touch.clientX, event.currentTarget.getBoundingClientRect());
        }}
        onTouchMove={(event) => {
          const touch = event.touches[0];
          if (touch) pick(touch.clientX, event.currentTarget.getBoundingClientRect());
        }}
        onTouchEnd={() => setHover(null)}
      >
        <defs>
          <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.16" />
            <stop offset="100%" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        {yTicks.map((tick, index) => (
          <g key={index}>
            <line x1={padL} x2={w - padR} y1={sy(tick)} y2={sy(tick)} stroke="var(--d-line)" strokeWidth="1" strokeDasharray={index === 0 ? undefined : "2 4"} />
            <text x={padL - 8} y={sy(tick) + 3} textAnchor="end" className={AXIS_TEXT}>
              {formatY(tick)}
            </text>
          </g>
        ))}
        <polygon points={areaPath} fill={`url(#${gid})`} />
        <polyline points={toLine(historyCoords)} fill="none" stroke={color} strokeWidth="1.9" strokeLinejoin="round" strokeLinecap="round" />
        {forecastCoords.length > 1 ? (
          <polyline points={toLine(forecastCoords)} fill="none" stroke={color} strokeWidth="1.7" strokeDasharray="4 4" strokeLinejoin="round" strokeLinecap="round" opacity="0.8" />
        ) : null}
        {xTicks.map((tick, index) => (
          <text key={index} x={sx(tick)} y={height - 6} textAnchor={index === 0 ? "start" : index === xTicks.length - 1 ? "end" : "middle"} className={AXIS_TEXT}>
            {formatX(tick)}
          </text>
        ))}
        {active ? (
          <g pointerEvents="none">
            <line x1={active.px} x2={active.px} y1={padT} y2={padT + innerH} stroke="var(--d-line-2)" strokeWidth="1" strokeDasharray="3 3" />
            <circle cx={active.px} cy={active.py} r="4" fill="var(--d-panel)" stroke={color} strokeWidth="2" />
          </g>
        ) : null}
      </svg>
      {active ? (
        <div
          className="pointer-events-none absolute top-1 z-10 min-w-[112px] rounded-[7px] border border-[var(--d-line-2)] bg-[var(--d-panel)] px-2.5 py-1.5 shadow-[0_10px_30px_-14px_rgba(0,0,0,0.7)]"
          style={{ left: `${Math.max(0, Math.min(100, (active.px / w) * 100))}%`, transform: active.px > w * 0.62 ? "translateX(-105%)" : "translateX(8px)" }}
        >
          <p className="text-[10.5px] text-[var(--d-subtle)]">{formatX(active.point.x)}</p>
          <p className="tabular mt-0.5 text-[12.5px] font-semibold text-[var(--d-text)]">{tip(active.point.y)}</p>
        </div>
      ) : null}
    </div>
  );
}

export interface BarDatum {
  label: string;
  value: number;
  /** Optional short label under the bar. */
  sub?: string;
  color?: string;
}

/** Vertical bars around a zero line. Works for signed values. */
export function BarChart({
  data,
  height = 150,
  formatValue = (v) => String(v),
  color = "var(--d-accent)",
  negativeColor = "var(--d-danger)",
  label,
}: {
  data: BarDatum[];
  height?: number;
  formatValue?: (value: number) => string;
  color?: string;
  negativeColor?: string;
  label: string;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const w = Math.max(220, width);
  const maxAbs = Math.max(1, ...data.map((d) => Math.abs(d.value)));
  const hasNegative = data.some((d) => d.value < 0);
  const hasPositive = data.some((d) => d.value > 0);
  const padT = 12;
  const padB = 20;
  const innerH = height - padT - padB;
  const zeroY = hasNegative && hasPositive ? padT + innerH / 2 : hasNegative ? padT : padT + innerH;
  const half = hasNegative && hasPositive ? innerH / 2 : innerH;
  const slot = Math.max(6, Math.min(48, (w - 8) / Math.max(1, data.length)));
  const gap = Math.min(6, slot * 0.3);
  const barW = Math.max(2, slot - gap);
  const active = hover !== null ? data[hover] : null;

  return (
    <div ref={ref} className="relative w-full overflow-hidden">
      <svg width={w} height={height} viewBox={`0 0 ${w} ${height}`} role="img" aria-label={label} className="block" onMouseLeave={() => setHover(null)}>
        <line x1="0" x2={w} y1={zeroY} y2={zeroY} stroke="var(--d-line-2)" strokeWidth="1" />
        {data.map((d, index) => {
          const h = (Math.abs(d.value) / maxAbs) * half;
          const x = 4 + index * slot + gap / 2;
          const y = d.value >= 0 ? zeroY - h : zeroY;
          return (
            <g key={`${d.label}-${index}`} onMouseEnter={() => setHover(index)}>
              <title>{`${d.label}: ${formatValue(d.value)}`}</title>
              <rect x={x} y={y} width={barW} height={Math.max(d.value === 0 ? 0 : 2, h)} rx={Math.min(1.5, barW / 3)} fill={d.color ?? (d.value < 0 ? negativeColor : color)} opacity={hover === null || hover === index ? 0.95 : 0.45} />
            </g>
          );
        })}
        {data.length > 0 ? (
          <>
            <text x={4} y={height - 5} className={AXIS_TEXT}>
              {data[0].sub ?? data[0].label}
            </text>
            <text x={w - 4} y={height - 5} textAnchor="end" className={AXIS_TEXT}>
              {data[data.length - 1].sub ?? data[data.length - 1].label}
            </text>
          </>
        ) : null}
      </svg>
      {active && hover !== null ? (
        <div
          className="pointer-events-none absolute top-0 z-10 min-w-[96px] rounded-[7px] border border-[var(--d-line-2)] bg-[var(--d-panel)] px-2 py-1.5"
          style={{ left: `${Math.max(0, Math.min(100, ((4 + hover * slot + slot / 2) / w) * 100))}%`, transform: hover > data.length / 2 ? "translateX(-105%)" : "translateX(6px)" }}
        >
          <p className="text-[10.5px] text-[var(--d-subtle)]">{active.label}</p>
          <p className="tabular mt-0.5 text-[12px] font-semibold text-[var(--d-text)]">{formatValue(active.value)}</p>
        </div>
      ) : null}
    </div>
  );
}

export interface DonutSlice {
  label: string;
  value: number;
  color: string;
}

/** Donut chart with a center readout and an optional legend. Zero total shows an empty ring. */
export function Donut({
  slices,
  size = 160,
  thickness = 14,
  center,
  centerSub,
  label,
  legend = true,
}: {
  slices: DonutSlice[];
  size?: number;
  thickness?: number;
  center: ReactNode;
  centerSub?: ReactNode;
  label: string;
  legend?: boolean;
}) {
  const total = slices.reduce((sum, s) => sum + Math.max(0, s.value), 0);
  const r = (size - thickness) / 2;
  const c = 2 * Math.PI * r;
  let offset = 0;
  const visible = slices.filter((s) => s.value > 0);
  return (
    <div className={cx("flex flex-wrap items-center", legend ? "gap-5" : "justify-center")}>
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label}>
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--d-raised)" strokeWidth={thickness} />
          {total > 0
            ? visible.map((slice) => {
                const frac = Math.max(0, slice.value) / total;
                const dash = Math.max(0.5, frac * c - 2);
                const el = (
                  <circle
                    key={slice.label}
                    cx={size / 2}
                    cy={size / 2}
                    r={r}
                    fill="none"
                    stroke={slice.color}
                    strokeWidth={thickness}
                    strokeDasharray={`${dash} ${c - dash}`}
                    strokeDashoffset={-offset * c}
                    transform={`rotate(-90 ${size / 2} ${size / 2})`}
                    strokeLinecap="butt"
                  >
                    <title>{`${slice.label}: ${(frac * 100).toFixed(1)}%`}</title>
                  </circle>
                );
                offset += frac;
                return el;
              })
            : null}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="tabular text-[22px] font-semibold leading-none tracking-[-0.03em] text-[var(--d-text)]">{center}</span>
          {centerSub ? <span className="mt-1.5 text-[10.5px] text-[var(--d-subtle)]">{centerSub}</span> : null}
        </div>
      </div>
      {legend ? (
        <ul className="min-w-[150px] flex-1 space-y-2">
          {slices.map((slice) => (
            <li key={slice.label} className="flex items-center justify-between gap-3 text-[11.5px]">
              <span className="flex min-w-0 items-center gap-2 text-[var(--d-muted)]">
                <span className="size-2 shrink-0 rounded-[2px]" style={{ background: slice.color }} />
                <span className="truncate">{slice.label}</span>
              </span>
              <span className="tabular shrink-0 font-medium text-[var(--d-text)]">{total > 0 ? `${((Math.max(0, slice.value) / total) * 100).toFixed(1)}%` : "—"}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

/** One horizontal bar split into weighted segments. */
export function StackedBar({ segments, height = 8, label }: { segments: { label: string; value: number; color: string }[]; height?: number; label: string }) {
  const total = segments.reduce((sum, s) => sum + Math.max(0, s.value), 0);
  return (
    <div role="img" aria-label={label} className="flex w-full overflow-hidden rounded-full bg-[var(--d-hover)]" style={{ height }}>
      {total > 0
        ? segments.map((segment) => {
            const share = Math.max(0, segment.value) / total;
            return share > 0 ? (
              <span key={segment.label} title={`${segment.label}: ${(share * 100).toFixed(1)}%`} style={{ width: `${share * 100}%`, background: segment.color }} />
            ) : null;
          })
        : null}
    </div>
  );
}

/** Tiny inline sparkline for stat rows. */
export function Sparkline({ values, color = "var(--d-accent)", width = 96, height = 28 }: { values: number[]; color?: string; width?: number; height?: number }) {
  if (values.length < 2) return <span className="text-[10.5px] text-[var(--d-subtle)]">—</span>;
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const span = hi - lo || 1;
  const pts = values.map((v, i) => `${((i / (values.length - 1)) * (width - 2) + 1).toFixed(1)},${(height - 2 - ((v - lo) / span) * (height - 4) + 1).toFixed(1)}`).join(" ");
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden className="block overflow-visible">
      <polyline points={pts} fill="none" stroke={color} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
