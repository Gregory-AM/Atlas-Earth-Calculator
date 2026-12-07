import { useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { Minus, Plus } from "lucide-react";

export function cx(...values: (string | false | null | undefined)[]): string {
  return values.filter(Boolean).join(" ");
}

const clamp = (value: number, minimum: number, maximum: number): number => Math.min(maximum, Math.max(minimum, Number.isFinite(value) ? value : minimum));

/** A glass card. */
export function Panel({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={cx("panel", className)}>{children}</section>;
}

export function PanelHeader({ icon, title, aside, className }: { icon?: ReactNode; title: ReactNode; aside?: ReactNode; className?: string }) {
  return (
    <div className={cx("flex items-center justify-between gap-3 px-5 pb-3 pt-5", className)}>
      <div className="flex min-w-0 items-center gap-2.5">
        {icon ? <span className="grid size-7 shrink-0 place-items-center rounded-[9px] border border-line bg-elevated text-muted [&>svg]:size-3.5">{icon}</span> : null}
        <h2 className="truncate text-[14.5px] font-semibold tracking-tight text-fg">{title}</h2>
      </div>
      {aside ? <div className="shrink-0">{aside}</div> : null}
    </div>
  );
}

/** A grouped list, like a settings screen. */
export function Group({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx("mx-3 mb-3 divide-y divide-line overflow-hidden rounded-[18px] border border-line bg-inset", className)}>{children}</div>;
}

export function Row({ label, sub, leading, children, className }: { label: ReactNode; sub?: ReactNode; leading?: ReactNode; children?: ReactNode; className?: string }) {
  return (
    <div className={cx("flex min-h-[58px] items-center gap-3 px-4 py-2.5", className)}>
      {leading}
      <div className="min-w-0 flex-1">
        <p className="text-[13.5px] font-medium leading-tight text-fg">{label}</p>
        {sub ? <p className="mt-1 text-[11.5px] leading-snug text-muted">{sub}</p> : null}
      </div>
      {children ? <div className="shrink-0">{children}</div> : null}
    </div>
  );
}

export function IconButton({ children, className, type = "button", ...rest }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type={type}
      className={cx(
        "grid size-9 place-items-center rounded-full border border-line bg-elevated text-muted transition-all duration-150 hover:border-line-strong hover:text-fg active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40",
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}

export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (next: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cx(
        "relative inline-flex h-[28px] w-[48px] shrink-0 items-center rounded-full border transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40",
        checked ? "border-transparent bg-gradient-to-r from-[var(--c-accent)] to-[var(--c-accent-2)]" : "border-line-strong bg-elevated",
      )}
    >
      <span className={cx("block size-[22px] rounded-full bg-white shadow-[0_2px_6px_rgba(0,0,0,0.3)] transition-transform duration-200", checked ? "translate-x-[22px]" : "translate-x-[2px]")} />
    </button>
  );
}

/**
 * Pill segmented control with a sliding thumb. `tone` paints the thumb in the surrounding card's
 * colour (green, or gold during SRB).
 */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
  tone = false,
  size = "md",
  className,
}: {
  options: { value: T; label: ReactNode }[];
  value: T;
  onChange: (next: T) => void;
  label: string;
  tone?: boolean;
  size?: "sm" | "md";
  className?: string;
}) {
  const index = Math.max(0, options.findIndex((option) => option.value === value));
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cx("relative grid rounded-full border border-line bg-inset p-1", className)}
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      <span
        aria-hidden
        className={cx(
          "absolute bottom-1 left-1 top-1 rounded-full transition-transform duration-300 ease-[cubic-bezier(0.3,0.8,0.3,1)]",
          tone ? "bg-gradient-to-r from-[var(--tone)] to-[var(--tone-2)] shadow-[0_6px_18px_-6px_var(--tone)]" : "border border-line-strong bg-elevated shadow-sm",
        )}
        style={{ width: `calc((100% - 8px) / ${options.length})`, transform: `translateX(${index * 100}%)` }}
      />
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
              "relative z-10 truncate rounded-full font-semibold transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40",
              size === "sm" ? "px-1.5 py-1.5 text-[12px]" : "px-3 py-2 text-[12.5px]",
              active ? (tone ? "text-on-tone" : "text-fg") : "text-muted hover:text-fg",
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

/** Compact pill number input with − and + buttons, for list rows. */
export function Stepper({
  label,
  value,
  onChange,
  min = 0,
  max = 1_000_000,
  step = 1,
  decimals = 0,
  suffix,
}: {
  label: string;
  value: number;
  onChange: (next: number) => void;
  min?: number;
  max?: number;
  step?: number;
  decimals?: number;
  suffix?: string;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const formatted = decimals > 0 ? String(Number(value.toFixed(decimals))) : Math.round(value).toLocaleString("en-US");
  const shown = draft ?? formatted;

  const commit = (raw: string) => {
    const cleaned = raw.replace(/[^\d.]/g, "");
    setDraft(cleaned);
    if (cleaned === "" || cleaned === ".") return;
    const numeric = Number(cleaned);
    if (!Number.isFinite(numeric)) return;
    onChange(clamp(decimals === 0 ? Math.floor(numeric) : numeric, min, max));
  };

  const nudge = (direction: number) => {
    setDraft(null);
    const raw = value + direction * step;
    onChange(clamp(decimals === 0 ? Math.round(raw) : Number(raw.toFixed(decimals)), min, max));
  };

  const stepButton = "grid size-8 shrink-0 place-items-center rounded-full text-muted transition-all hover:bg-elevated hover:text-fg active:scale-90 disabled:pointer-events-none disabled:opacity-30";

  return (
    <div className="flex h-10 items-center rounded-full border border-line bg-surface-solid/60 p-1 transition-colors focus-within:border-[var(--c-accent)] focus-within:ring-2 focus-within:ring-accent/20">
      <button type="button" onClick={() => nudge(-1)} disabled={value <= min} aria-label={`Decrease ${label}`} className={stepButton}>
        <Minus className="size-3.5" strokeWidth={2.25} />
      </button>
      <label className="flex w-[5.25rem] items-baseline justify-center gap-0.5">
        <input
          type="text"
          inputMode={decimals > 0 ? "decimal" : "numeric"}
          value={shown}
          aria-label={label}
          onFocus={(event) => {
            setDraft(decimals > 0 ? formatted : String(Math.round(value)));
            const input = event.currentTarget;
            requestAnimationFrame(() => input.select());
          }}
          onChange={(event) => commit(event.target.value)}
          onBlur={() => setDraft(null)}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.currentTarget.blur();
          }}
          size={suffix ? Math.max(1, shown.length) : undefined}
          className={cx("min-w-0 bg-transparent text-center text-[14.5px] font-semibold tabular-nums text-fg outline-none", suffix ? "w-auto" : "w-full")}
        />
        {suffix ? <span className="text-[11.5px] font-medium text-subtle">{suffix}</span> : null}
      </label>
      <button type="button" onClick={() => nudge(1)} disabled={value >= max} aria-label={`Increase ${label}`} className={stepButton}>
        <Plus className="size-3.5" strokeWidth={2.25} />
      </button>
    </div>
  );
}

export function Progress({ value, className }: { value: number; className?: string }) {
  return (
    <div className={cx("h-1.5 w-full overflow-hidden rounded-full bg-elevated", className)}>
      <div
        className="h-full rounded-full bg-gradient-to-r from-[var(--c-accent)] to-[var(--c-accent-2)] transition-[width] duration-500 ease-out"
        style={{ width: `${clamp(value, 0, 1) * 100}%` }}
      />
    </div>
  );
}

export function Chip({ children, tone = "neutral", className }: { children: ReactNode; tone?: "neutral" | "accent" | "gold"; className?: string }) {
  const tones = {
    neutral: "border-line bg-elevated text-muted",
    accent: "border-[color-mix(in_oklab,var(--c-accent)_35%,transparent)] bg-accent-soft text-accent",
    gold: "border-[color-mix(in_oklab,var(--c-gold)_35%,transparent)] bg-gold-soft text-gold",
  };
  return <span className={cx("inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[12px] font-semibold tabular-nums", tones[tone], className)}>{children}</span>;
}
