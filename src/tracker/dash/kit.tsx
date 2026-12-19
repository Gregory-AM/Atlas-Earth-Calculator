/**
 * Design kit for the redesigned analytics workspace.
 *
 * Flat surfaces, hairline rules, one type scale. Every statistic carries a SourceTag so the player
 * can tell saved account data from calculated values and estimates.
 */
import { AlertTriangle, ArrowDownRight, ArrowRight, ArrowUpRight, ArrowUpDown, ChevronDown, Coins, type LucideIcon } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import type { PlayerEvent, Profile } from "../../backend/types";
import { InfoTip, cx } from "../../components/ui";
import { BUCKS_PER_AD } from "../../config/game";
import { formatCount } from "../../utilities/money";
import { BarChart } from "./charts";
import type { DashboardDerived } from "./derive";
import { PAGE_META, type PageId } from "./nav";
import { EVENT_META, SourceTag, dateTime, eventDetail, eventTitle, signedAb } from "./ui";

export const LABEL = "text-[10.5px] font-medium tracking-[0.01em] text-[var(--d-subtle)]";

export type Tone = "default" | "accent" | "gold" | "danger" | "muted";

const TONE_TEXT: Record<Tone, string> = {
  default: "text-[var(--d-text)]",
  accent: "text-[var(--d-accent)]",
  gold: "text-[var(--d-gold)]",
  danger: "text-[var(--d-danger)]",
  muted: "text-[var(--d-muted)]",
};

/* ------------------------------------------------------------- page header */

export function PageHeader({ page, actions }: { page: PageId; actions?: ReactNode; kicker?: ReactNode }) {
  const meta = PAGE_META.find((item) => item.id === page) ?? PAGE_META[0];
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
      <div className="min-w-0">
        <h1 className="text-[21px] font-semibold leading-tight tracking-[-0.025em] text-[var(--d-text)] sm:text-[24px]">{meta.label}</h1>
        <p className="mt-1 max-w-[68ch] text-[12.5px] leading-snug text-[var(--d-muted)]">{meta.subtitle}</p>
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  );
}

/* ------------------------------------------------------------- panel */

/** Flat section with a quiet title row. `icon` and `kicker` stay accepted for callers, but the minimal
 * header shows only the title and controls so pages read as one calm list of sections. */
export function Panel({
  title,
  aside,
  children,
  className,
  bodyClassName,
}: {
  title?: ReactNode;
  kicker?: ReactNode;
  icon?: LucideIcon;
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  const hasHeader = Boolean(title || aside);
  return (
    <section className={cx("dl-panel flex min-w-0 flex-col", className)}>
      {hasHeader ? (
        <header className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-[var(--d-line)] py-3 pl-4 pr-4 sm:pl-5 sm:pr-5">
          <div className="min-w-0">
            {title ? <h2 className="truncate text-[13px] font-semibold tracking-[-0.005em] text-[var(--d-text)]">{title}</h2> : null}
          </div>
          {aside ? <div className="flex shrink-0 flex-wrap items-center gap-2">{aside}</div> : null}
        </header>
      ) : null}
      <div className={cx("min-w-0 flex-1", bodyClassName ?? "p-4 sm:p-5")}>{children}</div>
    </section>
  );
}

/* ------------------------------------------------------------- numbers */

export function Metric({
  label,
  value,
  sub,
  tone = "default",
  source,
  size = "md",
  className,
}: {
  label: ReactNode;
  value: ReactNode;
  sub?: ReactNode;
  tone?: Tone;
  source?: Parameters<typeof SourceTag>[0]["source"];
  size?: "lg" | "md" | "sm";
  className?: string;
}) {
  const sizes = {
    lg: "text-[30px] tracking-[-0.04em] sm:text-[34px]",
    md: "text-[19px] tracking-[-0.025em]",
    sm: "text-[14px] tracking-[-0.01em]",
  };
  return (
    <div className={cx("min-w-0", className)}>
      <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[10.5px] font-medium tracking-[0.01em] text-[var(--d-subtle)]">
        <span>{label}</span>
        {source ? <SourceTag source={source} /> : null}
      </p>
      <p className={cx("tabular mt-1.5 break-words font-semibold leading-none", sizes[size], TONE_TEXT[tone])}>{value}</p>
      {sub ? <p className="mt-1.5 text-[11px] leading-snug text-[var(--d-muted)]">{sub}</p> : null}
    </div>
  );
}

export function KeyValue({ label, value, hint, className }: { label: ReactNode; value: ReactNode; hint?: ReactNode; className?: string }) {
  return (
    <div className={cx("flex items-baseline justify-between gap-3 py-2", className)}>
      <span className="min-w-0 text-[12px] text-[var(--d-muted)]">
        {label}
        {hint ? <span className="ml-1.5 text-[10.5px] text-[var(--d-subtle)]">{hint}</span> : null}
      </span>
      <span className="tabular shrink-0 text-[12.5px] font-semibold text-[var(--d-text)]">{value}</span>
    </div>
  );
}

export function Trend({ value, suffix = "%", digits = 1 }: { value: number | null; suffix?: string; digits?: number }) {
  if (value === null || !Number.isFinite(value)) return <span className="tabular text-[11px] text-[var(--d-subtle)]">—</span>;
  const up = value >= 0;
  const Arrow = up ? ArrowUpRight : ArrowDownRight;
  return (
    <span className={cx("tabular inline-flex items-center gap-0.5 text-[11.5px] font-semibold", up ? "text-[var(--d-accent)]" : "text-[var(--d-danger)]")}>
      <Arrow className="size-3.5" />
      {up ? "+" : ""}
      {value.toFixed(digits)}
      {suffix}
    </span>
  );
}

/* ------------------------------------------------------------- controls */

export function Tag({ children, tone = "neutral", className }: { children: ReactNode; tone?: "neutral" | "accent" | "gold" | "danger" | "muted"; className?: string }) {
  const tones = {
    neutral: "border-[var(--d-line)] text-[var(--d-muted)]",
    muted: "border-transparent bg-[var(--d-raised)] text-[var(--d-muted)]",
    accent: "border-transparent bg-[var(--d-accent-soft)] text-[var(--d-accent)]",
    gold: "border-transparent bg-[var(--d-gold-soft)] text-[var(--d-gold)]",
    danger: "border-transparent bg-[var(--d-danger-soft)] text-[var(--d-danger)]",
  };
  return (
    <span className={cx("tabular inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-[4px] border px-1.5 py-0.5 text-[10px] font-medium", tones[tone], className)}>
      {children}
    </span>
  );
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
  size = "md",
  className,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (next: T) => void;
  label: string;
  size?: "sm" | "md";
  className?: string;
}) {
  return (
    <div role="group" aria-label={label} className={cx("dl-scroll inline-flex max-w-full overflow-x-auto rounded-[6px] border border-[var(--d-line)] p-0.5", className)}>
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(option.value)}
            className={cx(
              "shrink-0 rounded-[4px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--d-accent)]/40",
              size === "sm" ? "h-6 px-2 text-[11px]" : "h-7 px-2.5 text-[12px]",
              active ? "bg-[var(--d-raised)] text-[var(--d-text)]" : "text-[var(--d-muted)] hover:text-[var(--d-text)]",
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

export function Bar({ value, color, className, height = 5 }: { value: number; color?: string; className?: string; height?: number }) {
  const pct = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0)) * 100;
  return (
    <div aria-hidden className={cx("w-full overflow-hidden rounded-full bg-[var(--d-hover)]", className)} style={{ height }}>
      <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${pct}%`, background: color ?? "var(--d-accent)" }} />
    </div>
  );
}

export function Hint({ text }: { text: string }) {
  return <InfoTip text={text} />;
}

export function LinkButton({ label, onClick, className }: { label: string; onClick: () => void; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cx(
        "group inline-flex items-center gap-1 rounded-[4px] text-[11.5px] font-medium text-[var(--d-muted)] transition-colors hover:text-[var(--d-accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--d-accent)]/40",
        className,
      )}
    >
      {label}
      <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
    </button>
  );
}

/* ------------------------------------------------------------- states */

export function EmptyState({ icon: Icon, title, children, action, className }: { icon?: LucideIcon; title?: string; children?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cx("flex flex-col items-center justify-center rounded-[8px] border border-dashed border-[var(--d-line-2)] px-4 py-8 text-center", className)}>
      {Icon ? (
        <span className="grid size-8 place-items-center rounded-full bg-[var(--d-raised)] text-[var(--d-subtle)]">
          <Icon className="size-3.5" strokeWidth={1.8} />
        </span>
      ) : null}
      {title ? <p className="mt-2.5 text-[12.5px] font-semibold text-[var(--d-text)]">{title}</p> : null}
      {children ? <div className="mt-1 max-w-[48ch] text-[11.5px] leading-snug text-[var(--d-muted)]">{children}</div> : null}
      {action ? <div className="mt-3">{action}</div> : null}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <span aria-hidden className={cx("dl-skeleton block rounded-[6px]", className)} />;
}

export function ErrorState({ title = "Something went wrong", children, onRetry, retryLabel = "Try again" }: { title?: string; children?: ReactNode; onRetry?: () => void; retryLabel?: string }) {
  return (
    <div role="alert" className="flex flex-col items-center justify-center rounded-[8px] border border-[var(--d-line-2)] px-4 py-8 text-center">
      <span className="grid size-8 place-items-center rounded-full bg-[var(--d-danger-soft)] text-[var(--d-danger)]">
        <AlertTriangle className="size-3.5" />
      </span>
      <p className="mt-2.5 text-[12.5px] font-semibold text-[var(--d-text)]">{title}</p>
      {children ? <div className="mt-1 max-w-[48ch] text-[11.5px] leading-snug text-[var(--d-muted)]">{children}</div> : null}
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="mt-3 inline-flex h-8 items-center rounded-[7px] border border-[var(--d-line-2)] px-3 text-[12px] font-medium text-[var(--d-text)] hover:bg-[var(--d-raised)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--d-accent)]/40"
        >
          {retryLabel}
        </button>
      ) : null}
    </div>
  );
}

export function Disclosure({ title, hint, children, defaultOpen = false, className }: { title: ReactNode; hint?: ReactNode; children: ReactNode; defaultOpen?: boolean; className?: string }) {
  return (
    <details open={defaultOpen} className={cx("group", className)}>
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-[6px] py-1.5 text-[12px] font-medium text-[var(--d-text)] outline-none focus-visible:ring-2 focus-visible:ring-[var(--d-accent)]/40 [&::-webkit-details-marker]:hidden">
        <span className="flex min-w-0 items-center gap-2">
          <ChevronDown className="size-3.5 shrink-0 text-[var(--d-subtle)] transition-transform group-open:rotate-180" />
          {title}
        </span>
        {hint ? <span className="shrink-0 text-[11px] text-[var(--d-subtle)]">{hint}</span> : null}
      </summary>
      <div className="mt-2">{children}</div>
    </details>
  );
}

/* ------------------------------------------------------------- tables */

export const TABLE_WRAP = "dl-scroll overflow-x-auto rounded-[8px] border border-[var(--d-line)] bg-[var(--d-panel)]";
export const TH_CLASS = "whitespace-nowrap px-3 py-2.5 text-left text-[10.5px] font-medium text-[var(--d-subtle)]";
export const TD_CLASS = "border-t border-[var(--d-line)] px-3 py-2.5 text-[12px] text-[var(--d-text)]";

/** Client-side table sorting. Accessors map a column key to a number or string. */
export function useSort<T>(rows: T[], accessors: Record<string, (row: T) => number | string>, initialKey: string, initialDir: "asc" | "desc" = "desc") {
  const [sortKey, setSortKey] = useState(initialKey);
  const [dir, setDir] = useState<"asc" | "desc">(initialDir);
  const toggle = (key: string) => {
    if (key === sortKey) setDir((prev) => (prev === "asc" ? "desc" : "asc"));
    else {
      setSortKey(key);
      setDir("desc");
    }
  };
  const sorted = useMemo(() => {
    const get = accessors[sortKey];
    if (!get) return rows;
    return [...rows].sort((a, b) => {
      const av = get(a);
      const bv = get(b);
      const cmp = typeof av === "number" && typeof bv === "number" ? av - bv : String(av).localeCompare(String(bv));
      return dir === "asc" ? cmp : -cmp;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, sortKey, dir]);
  return { sorted, sortKey, dir, toggle };
}

export function SortHeader({ label, active, dir, onClick, align = "right", className }: { label: string; active: boolean; dir: "asc" | "desc"; onClick: () => void; align?: "left" | "right"; className?: string }) {
  return (
    <th scope="col" aria-sort={active ? (dir === "asc" ? "ascending" : "descending") : "none"} className={cx(TH_CLASS, align === "right" && "text-right", className)}>
      <button
        type="button"
        onClick={onClick}
        className={cx("inline-flex items-center gap-1 rounded-[3px] transition-colors hover:text-[var(--d-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--d-accent)]/40", active && "text-[var(--d-text)]")}
      >
        {label}
        <ArrowUpDown className={cx("size-2.5", active ? "text-[var(--d-accent)]" : "opacity-40")} />
      </button>
    </th>
  );
}

/* ------------------------------------------------------------- shared account blocks */

export function EventList({ events, limit, empty }: { events: PlayerEvent[]; limit: number; empty?: ReactNode }) {
  if (events.length === 0) {
    return <EmptyState>{empty ?? "No events yet. Every saved update adds one row here: parcels, cashouts, rollups, minigame sessions and streak days."}</EmptyState>;
  }
  return (
    <ul className="-my-1 divide-y divide-[var(--d-line)]">
      {events.slice(0, limit).map((event) => {
        const Icon = EVENT_META[event.type].icon;
        const detail = eventDetail(event);
        return (
          <li key={event.id} className="flex items-start justify-between gap-3 py-2.5">
            <div className="flex min-w-0 items-start gap-2.5">
              <span className="mt-px grid size-5 shrink-0 place-items-center text-[var(--d-subtle)]">
                <Icon className="size-3.5" strokeWidth={1.7} />
              </span>
              <div className="min-w-0">
                <p className="truncate text-[12px] font-medium text-[var(--d-text)]">{eventTitle(event)}</p>
                <p className="mt-0.5 truncate text-[10.5px] text-[var(--d-subtle)]">
                  {dateTime(event.occurredAt)}
                  {detail ? ` · ${detail}` : ""}
                </p>
              </div>
            </div>
            <div className="tabular flex shrink-0 flex-col items-end gap-0.5 text-[11.5px]">
              {event.abDelta !== 0 ? <span className={event.abDelta > 0 ? "font-semibold text-[var(--d-accent)]" : "font-semibold text-[var(--d-danger)]"}>{signedAb(event.abDelta)}</span> : null}
              {event.usdDelta !== 0 ? (
                <span className="text-[var(--d-muted)]">
                  {event.usdDelta > 0 ? "+" : "−"}
                  {Math.abs(event.usdDelta).toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 })}
                </span>
              ) : null}
              {event.parcelDelta !== 0 ? (
                <span className="text-[var(--d-muted)]">
                  {event.parcelDelta > 0 ? "+" : "−"}
                  {formatCount(Math.abs(event.parcelDelta))} parcels
                </span>
              ) : null}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function abFlow(events: PlayerEvent[], days: number) {
  const buckets: { key: string; label: string; net: number }[] = [];
  const now = new Date();
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    buckets.push({ key, label: d.toLocaleDateString("en-US", { month: "short", day: "numeric" }), net: 0 });
  }
  const index = new Map(buckets.map((bucket, i) => [bucket.key, i]));
  for (const event of events) {
    if (event.abDelta === 0) continue;
    const d = event.occurredAt;
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const at = index.get(key);
    if (at !== undefined) buckets[at].net += event.abDelta;
  }
  return buckets;
}

export function SourcesBody({ profile, derived, events }: { profile: Profile; derived: DashboardDerived; events: PlayerEvent[] }) {
  const { sources } = derived;
  const totals = profile.totals;
  const flow = useMemo(() => abFlow(events, 14), [events]);

  if (sources.total === 0) {
    return <EmptyState icon={Coins} title="No Atlas Bucks sources logged yet">Log a daily or weekly rollup to see where your Atlas Bucks come from.</EmptyState>;
  }

  return (
    <div className="space-y-4">
      <div>
        <div className="flex h-2 w-full overflow-hidden rounded-full bg-[var(--d-hover)]">
          {(["passive", "minigames", "extras"] as const).map((group) => {
            const share = Math.max(0, (sources.groups[group].ab / sources.total) * 100);
            const color = group === "passive" ? "var(--d-gold)" : group === "minigames" ? "var(--d-accent)" : "var(--c-accent-2)";
            return share > 0 ? <span key={group} style={{ width: `${share}%`, background: color }} title={`${group}: ${share.toFixed(1)}%`} /> : null;
          })}
        </div>
        <div className="mt-3 grid grid-cols-3 gap-2">
          {(
            [
              { key: "passive", label: "Passive ads", color: "var(--d-gold)" },
              { key: "minigames", label: "Minigames", color: "var(--d-accent)" },
              { key: "extras", label: "Extras", color: "var(--c-accent-2)" },
            ] as const
          ).map((group) => (
            <div key={group.key} className="min-w-0">
              <p className="flex items-center gap-1.5 text-[10.5px] text-[var(--d-muted)]">
                <span className="size-1.5 shrink-0 rounded-full" style={{ background: group.color }} />
                {group.label}
              </p>
              <p className="tabular mt-1 text-[14px] font-semibold text-[var(--d-text)]">
                {sources.groups[group.key].sharePct.toFixed(1)}%
                <span className="ml-1 text-[10.5px] font-normal text-[var(--d-subtle)]">{formatCount(Math.round(sources.groups[group.key].ab))} AB</span>
              </p>
            </div>
          ))}
        </div>
      </div>

      {sources.rows.length > 0 ? (
        <ul className="divide-y divide-[var(--d-line)] border-y border-[var(--d-line)]">
          {sources.rows.map((row) => (
            <li key={row.key} className="flex items-center justify-between gap-3 py-2">
              <span className="min-w-0 truncate text-[12px] text-[var(--d-text)]">{row.label}</span>
              <span className="tabular flex shrink-0 items-center gap-2.5 text-[12px]">
                <span className={row.ab < 0 ? "font-semibold text-[var(--d-danger)]" : "font-semibold text-[var(--d-text)]"}>{signedAb(row.ab)}</span>
                <span className="w-[46px] text-right text-[11px] text-[var(--d-subtle)]">{row.sharePct.toFixed(1)}%</span>
              </span>
            </li>
          ))}
        </ul>
      ) : null}

      <div>
        <div className="flex items-center justify-between gap-2">
          <p className={LABEL}>Net flow · last 14 days</p>
          <span className="text-[10px] text-[var(--d-subtle)]">Atlas Bucks per day</span>
        </div>
        <div className="mt-2">
          <BarChart
            data={flow.map((bucket) => ({ label: bucket.label, sub: bucket.label, value: bucket.net }))}
            height={96}
            label="Atlas Bucks net flow over the last 14 days"
            formatValue={(v) => `${v > 0 ? "+" : ""}${formatCount(Math.round(v))} AB`}
            color="var(--d-accent)"
            negativeColor="var(--d-danger)"
          />
        </div>
      </div>

      <p className="text-[10.5px] leading-snug text-[var(--d-subtle)]">
        Passive ads are estimated from {formatCount(totals.adCyclesLogged)} ad cycles × {BUCKS_PER_AD} AB. Royalties come from logged rollups.
      </p>
    </div>
  );
}
