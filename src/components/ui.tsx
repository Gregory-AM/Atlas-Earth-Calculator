import { useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { ChevronDown, Info, Minus, Plus } from "lucide-react";

export function cx(...values: (string | false | null | undefined)[]): string {
  return values.filter(Boolean).join(" ");
}

const clamp = (value: number, minimum: number, maximum: number): number =>
  Math.min(maximum, Math.max(minimum, Number.isFinite(value) ? value : minimum));

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <section className={cx("rounded-xl border border-line bg-surface", className)}>{children}</section>
  );
}

export function CardHeader({
  title,
  subtitle,
  actions,
  icon,
  className,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  icon?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cx(
        "flex flex-wrap items-start justify-between gap-3 border-b border-line px-5 py-3.5",
        className,
      )}
    >
      <div className="min-w-0">
        <h2 className="flex items-center gap-2 text-[13px] font-medium tracking-tight text-fg">
          {icon}
          {title}
        </h2>
        {subtitle ? (
          <p className="mt-0.5 text-[11px] leading-relaxed text-muted">{subtitle}</p>
        ) : null}
      </div>
      {actions ? <div className="shrink-0">{actions}</div> : null}
    </div>
  );
}

export function Stat({
  label,
  value,
  secondary,
  hint,
  accent,
  className,
}: {
  label: ReactNode;
  value: ReactNode;
  secondary?: ReactNode;
  hint?: ReactNode;
  accent?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cx(
        "rounded-xl border border-line bg-surface px-4 py-4 transition-colors duration-200 hover:border-line-strong",
        className,
      )}
    >
      <p className="font-mono text-[9.5px] uppercase tracking-[0.16em] text-subtle">{label}</p>
      <p
        className={cx(
          "mt-2 truncate font-mono text-[19px] leading-none tracking-tight tabular-nums",
          accent ? "text-accent" : "text-fg",
        )}
        title={typeof value === "string" ? value : undefined}
      >
        {value}
      </p>
      {secondary ? (
        <p className="mt-1.5 truncate font-mono text-[10px] tabular-nums text-subtle">{secondary}</p>
      ) : null}
      {hint ? <p className="mt-2 text-[11px] leading-relaxed text-muted">{hint}</p> : null}
    </div>
  );
}

type ButtonVariant = "primary" | "default" | "ghost" | "danger";

export function Button({
  children,
  variant = "default",
  size = "md",
  icon,
  className,
  type = "button",
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: "sm" | "md" | "icon";
  icon?: ReactNode;
}) {
  const variants: Record<ButtonVariant, string> = {
    primary: "bg-fg text-canvas hover:opacity-90",
    default: "border border-line bg-elevated text-fg hover:border-line-strong",
    ghost: "text-muted hover:bg-elevated hover:text-fg",
    danger: "border border-danger/40 text-danger hover:bg-danger/10",
  };
  const sizes = {
    sm: "h-7 px-2.5 text-[11px]",
    md: "h-8 px-3 text-[12px]",
    icon: "size-8",
  };

  return (
    <button
      type={type}
      className={cx(
        "inline-flex items-center justify-center gap-1.5 rounded-md font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 disabled:cursor-not-allowed disabled:opacity-40",
        variants[variant],
        sizes[size],
        className,
      )}
      {...rest}
    >
      {icon}
      {children}
    </button>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cx(
        "relative inline-flex h-[20px] w-9 shrink-0 items-center rounded-full border transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 disabled:opacity-40",
        checked ? "border-accent bg-accent" : "border-line-strong bg-transparent",
      )}
    >
      <span
        className={cx(
          "block size-3.5 rounded-full transition-transform duration-200",
          checked ? "translate-x-[18px] bg-canvas" : "translate-x-[3px] bg-muted",
        )}
      />
    </button>
  );
}

export function Segmented<T extends string | number>({
  options,
  value,
  onChange,
  size = "md",
  className,
}: {
  options: { value: T; label: ReactNode }[];
  value: T;
  onChange: (next: T) => void;
  size?: "sm" | "md";
  className?: string;
}) {
  return (
    <div
      className={cx(
        "inline-flex flex-wrap items-center gap-0.5 rounded-md border border-line bg-elevated p-0.5",
        className,
      )}
      role="group"
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={String(option.value)}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(option.value)}
            className={cx(
              "rounded-[5px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40",
              size === "sm" ? "px-2 py-1 text-[10.5px]" : "px-2.5 py-1 text-[11.5px]",
              active ? "bg-fg text-canvas" : "text-muted hover:text-fg",
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

export function NumberField({
  label,
  value,
  onChange,
  min = 0,
  max = 1_000_000,
  step = 1,
  decimals = 0,
  suffix,
  hint,
  steppers = false,
  className,
  inputClassName,
  disabled,
}: {
  label: string;
  value: number;
  onChange: (next: number) => void;
  min?: number;
  max?: number;
  step?: number;
  decimals?: number;
  suffix?: ReactNode;
  hint?: ReactNode;
  steppers?: boolean;
  className?: string;
  inputClassName?: string;
  disabled?: boolean;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const formatted =
    decimals > 0 ? String(Number(value.toFixed(decimals))) : String(Math.round(value));
  const shown = draft ?? formatted;

  const commit = (raw: string) => {
    const cleaned = raw.replace(/[^\d.-]/g, "");
    setDraft(cleaned);
    const numeric = Number(cleaned);
    if (cleaned === "" || cleaned === "-" || cleaned === ".") return;
    if (!Number.isFinite(numeric)) return;
    onChange(clamp(decimals === 0 ? Math.floor(numeric) : numeric, min, max));
  };

  const nudge = (direction: number) => {
    setDraft(null);
    const raw = value + direction * step;
    const rounded = decimals === 0 ? Math.round(raw) : Number(raw.toFixed(decimals));
    onChange(clamp(rounded, min, max));
  };

  return (
    <div className={className}>
      <span className="font-mono text-[9.5px] uppercase tracking-[0.16em] text-subtle">{label}</span>
      <div
        className={cx(
          "mt-1.5 flex items-stretch overflow-hidden rounded-md border border-line bg-elevated transition-colors focus-within:border-line-strong focus-within:ring-1 focus-within:ring-accent/25",
          disabled && "opacity-50",
        )}
      >
        {steppers ? (
          <button
            type="button"
            onClick={() => nudge(-1)}
            disabled={disabled || value <= min}
            aria-label={`Decrease ${label}`}
            className="grid w-8 place-items-center text-subtle transition-colors hover:bg-surface hover:text-fg disabled:pointer-events-none disabled:opacity-25"
          >
            <Minus className="size-3.5" strokeWidth={2} />
          </button>
        ) : null}
        <input
          type="text"
          inputMode="decimal"
          value={shown}
          disabled={disabled}
          aria-label={label}
          onFocus={(event) => event.currentTarget.select()}
          onClick={(event) => event.currentTarget.select()}
          onChange={(event) => commit(event.target.value)}
          onBlur={() => setDraft(null)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              setDraft(null);
              event.currentTarget.blur();
            }
          }}
          className={cx(
            "w-full min-w-0 bg-transparent py-1.5 text-center text-[13px] font-medium tabular-nums text-fg outline-none focus:bg-surface",
            inputClassName,
          )}
        />
        {suffix ? <span className="grid place-items-center px-2 text-[11px] text-subtle">{suffix}</span> : null}
        {steppers ? (
          <button
            type="button"
            onClick={() => nudge(1)}
            disabled={disabled || value >= max}
            aria-label={`Increase ${label}`}
            className="grid w-8 place-items-center text-subtle transition-colors hover:bg-surface hover:text-fg disabled:pointer-events-none disabled:opacity-25"
          >
            <Plus className="size-3.5" strokeWidth={2} />
          </button>
        ) : null}
      </div>
      {hint ? <span className="mt-1 block text-[10.5px] leading-relaxed text-subtle">{hint}</span> : null}
    </div>
  );
}

/** Free-text numeric input (keeps exact decimal strings such as rates). */
export function AmountField({
  label,
  value,
  onChange,
  placeholder,
  hint,
  prefix,
  className,
  inputClassName,
}: {
  label: string;
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
  hint?: ReactNode;
  prefix?: ReactNode;
  className?: string;
  inputClassName?: string;
}) {
  return (
    <div className={className}>
      <span className="font-mono text-[9.5px] uppercase tracking-[0.16em] text-subtle">{label}</span>
      <div className="mt-1.5 flex items-stretch overflow-hidden rounded-md border border-line bg-elevated transition-colors focus-within:border-line-strong focus-within:ring-1 focus-within:ring-accent/25">
        {prefix ? (
          <span className="grid place-items-center border-r border-line px-2.5 text-[12px] text-subtle">
            {prefix}
          </span>
        ) : null}
        <input
          type="text"
          inputMode="decimal"
          value={value}
          placeholder={placeholder}
          aria-label={label}
          spellCheck={false}
          onFocus={(event) => event.currentTarget.select()}
          onChange={(event) => onChange(event.target.value.replace(/[^\d.eE+-]/g, ""))}
          className={cx(
            "w-full min-w-0 bg-transparent px-3 py-1.5 font-mono text-[13px] tabular-nums text-fg outline-none placeholder:font-sans placeholder:text-subtle focus:bg-surface",
            inputClassName,
          )}
        />
      </div>
      {hint ? <span className="mt-1 block text-[10.5px] leading-relaxed text-subtle">{hint}</span> : null}
    </div>
  );
}

export function Select({
  label,
  value,
  onChange,
  options,
  className,
}: {
  label: string;
  value: string;
  onChange: (next: string) => void;
  options: { value: string; label: string }[];
  className?: string;
}) {
  return (
    <div className={className}>
      <span className="font-mono text-[9.5px] uppercase tracking-[0.16em] text-subtle">{label}</span>
      <div className="relative mt-1.5">
        <select
          value={value}
          aria-label={label}
          onChange={(event) => onChange(event.target.value)}
          className="w-full appearance-none rounded-md border border-line bg-elevated py-1.5 pl-3 pr-8 text-[12px] text-fg outline-none transition-colors focus:border-line-strong focus:ring-1 focus:ring-accent/25"
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 size-3.5 -translate-y-1/2 text-subtle" />
      </div>
    </div>
  );
}

export function Progress({
  value,
  className,
  tone = "accent",
}: {
  value: number;
  className?: string;
  tone?: "accent" | "warn";
}) {
  return (
    <div className={cx("h-1.5 w-full overflow-hidden rounded-full bg-elevated", className)}>
      <div
        className={cx(
          "h-full rounded-full transition-[width] duration-700 ease-out",
          tone === "accent" ? "bg-accent" : "bg-warn",
        )}
        style={{ width: `${clamp(value, 0, 1) * 100}%` }}
      />
    </div>
  );
}

type PillTone = "neutral" | "accent" | "warn" | "danger";

export function Pill({
  children,
  tone = "neutral",
  className,
}: {
  children: ReactNode;
  tone?: PillTone;
  className?: string;
}) {
  const tones: Record<PillTone, string> = {
    neutral: "border-line text-muted",
    accent: "border-accent/40 bg-accent-soft text-accent",
    warn: "border-warn/40 bg-warn/10 text-warn",
    danger: "border-danger/40 bg-danger/10 text-danger",
  };
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[9.5px] uppercase tracking-[0.12em]",
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function Note({
  children,
  tone = "neutral",
  icon,
}: {
  children: ReactNode;
  tone?: "neutral" | "warn";
  icon?: ReactNode;
}) {
  return (
    <div
      className={cx(
        "flex items-start gap-2.5 rounded-lg border px-3.5 py-2.5 text-[11.5px] leading-relaxed",
        tone === "warn"
          ? "border-warn/30 bg-warn/5 text-warn"
          : "border-line bg-elevated/50 text-muted",
      )}
    >
      <span className="mt-0.5 shrink-0">
        {icon ?? <Info className="size-3.5" strokeWidth={1.6} />}
      </span>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export function Datum({
  label,
  value,
  hint,
  accent,
  className,
}: {
  label: ReactNode;
  value: ReactNode;
  hint?: ReactNode;
  accent?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cx(
        "flex items-baseline justify-between gap-4 border-b border-line py-2.5 last:border-0",
        className,
      )}
    >
      <span className="text-[11.5px] text-muted">
        {label}
        {hint ? <span className="ml-1.5 text-[10px] text-subtle">{hint}</span> : null}
      </span>
      <span
        className={cx(
          "shrink-0 font-mono text-[12px] tabular-nums",
          accent ? "text-accent" : "text-fg",
        )}
      >
        {value}
      </span>
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-12 text-center">
      <div className="grid size-10 place-items-center rounded-full border border-line bg-elevated text-subtle">
        {icon}
      </div>
      <p className="mt-1 text-[13px] font-medium text-fg">{title}</p>
      <p className="max-w-sm text-[11.5px] leading-relaxed text-muted">{description}</p>
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}
