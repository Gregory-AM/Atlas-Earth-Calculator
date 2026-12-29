import { useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { Info, Minus, Plus } from "lucide-react";
import { createPortal } from "react-dom";

export function cx(...values: (string | false | null | undefined)[]): string {
  return values.filter(Boolean).join(" ");
}

const clamp = (value: number, minimum: number, maximum: number): number => Math.min(maximum, Math.max(minimum, Number.isFinite(value) ? value : minimum));

/** A glass card. */
export function Panel({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={cx("panel pb-3", className)}>{children}</section>;
}

export function PanelHeader({ icon, title, aside, className }: { icon?: ReactNode; title: ReactNode; aside?: ReactNode; className?: string }) {
  return (
    <div className={cx("flex items-center justify-between gap-3 px-5 pb-3.5 pt-5", className)}>
      <div className="flex min-w-0 items-center gap-3">
        {icon ? (
          <span className="grid size-8 shrink-0 place-items-center rounded-[6px] bg-gradient-to-b from-[var(--c-elevated)] to-transparent text-muted shadow-[inset_0_0_0_1px_var(--c-line)] [&>svg]:size-[15px] [&>svg]:stroke-[1.75]">
            {icon}
          </span>
        ) : null}
        <h2 className="truncate text-[14px] font-semibold tracking-[-0.01em] text-fg">{title}</h2>
      </div>
      {aside ? <div className="shrink-0">{aside}</div> : null}
    </div>
  );
}

/** A grouped list, like a settings screen. */
export function Group({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx("mx-3 mb-3 divide-y divide-line overflow-hidden rounded-[6px] bg-inset shadow-[inset_0_0_0_1px_var(--c-line)]", className)}>{children}</div>;
}

export function Row({ label, sub, leading, children, className }: { label: ReactNode; sub?: ReactNode; leading?: ReactNode; children?: ReactNode; className?: string }) {
  return (
    <div className={cx("flex min-h-[58px] items-center gap-3 px-4 py-2.5", className)}>
      {leading}
      <div className="min-w-0 flex-1">
        <p className="text-[13.5px] font-medium leading-tight tracking-[-0.005em] text-fg">{label}</p>
        {sub ? <p className="tabular mt-1 text-[11.5px] leading-snug text-subtle">{sub}</p> : null}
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
        "grid size-9 place-items-center rounded-[6px] bg-elevated text-muted shadow-[inset_0_0_0_1px_var(--c-line)] transition-all duration-150 hover:text-fg hover:shadow-[inset_0_0_0_1px_var(--c-line-strong)] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40",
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
        "relative inline-flex h-[28px] w-[48px] shrink-0 items-center rounded-[6px] border transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40",
        checked ? "border-transparent bg-gradient-to-r from-[var(--c-accent)] to-[var(--c-accent-2)]" : "border-line-strong bg-elevated",
      )}
    >
      <span className={cx("block size-[22px] rounded-[4px] bg-white shadow-[0_2px_6px_rgba(0,0,0,0.3)] transition-transform duration-200", checked ? "translate-x-[22px]" : "translate-x-[2px]")} />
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
      className={cx("relative grid rounded-[6px] bg-inset p-1 shadow-[inset_0_0_0_1px_var(--c-line)]", className)}
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      <span
        aria-hidden
        className={cx(
          "absolute bottom-1 left-1 top-1 rounded-[4px] transition-transform duration-300 ease-[cubic-bezier(0.3,0.8,0.3,1)]",
          tone
            ? "bg-gradient-to-r from-[var(--tone)] to-[var(--tone-2)] shadow-[0_8px_24px_-8px_var(--tone),inset_0_1px_0_rgba(255,255,255,0.35)]"
            : "bg-surface-solid shadow-[0_1px_3px_rgba(0,0,0,0.18),inset_0_0_0_1px_var(--c-line-strong)]",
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
              "relative z-10 truncate rounded-[4px] font-semibold transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40",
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
  compact = false,
}: {
  label: string;
  value: number;
  onChange: (next: number) => void;
  min?: number;
  max?: number;
  step?: number;
  decimals?: number;
  suffix?: string;
  /** Fills a small tile: the input shrinks to the space between the buttons. */
  compact?: boolean;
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

  const stepButton = cx(compact ? "size-10 sm:size-7" : "size-10 sm:size-8", "grid shrink-0 place-items-center rounded-[5px] text-muted transition-all hover:bg-elevated hover:text-fg active:scale-90 disabled:pointer-events-none disabled:opacity-30");

  return (
    <div className={cx("flex items-center rounded-[6px]", compact ? "h-11 w-full sm:h-9" : "h-11 sm:h-10", " bg-surface-solid/70 p-0.5 shadow-[inset_0_0_0_1px_var(--c-line)] transition-shadow focus-within:shadow-[inset_0_0_0_1px_var(--c-accent),0_0_0_4px_var(--c-accent-soft)] sm:p-1")}>
      <button type="button" onClick={() => nudge(-1)} disabled={value <= min} aria-label={`Decrease ${label}`} className={stepButton}>
        <Minus className="size-3.5" strokeWidth={2.25} />
      </button>
      <label className={cx("flex items-baseline", compact ? "min-w-0 flex-1" : "w-[5.25rem]", "justify-center gap-0.5")}>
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
          className={cx("tabular min-w-0 bg-transparent text-center text-[16px] font-semibold text-fg outline-none sm:text-[14.5px]", suffix ? "w-auto" : "w-full")}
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
    <div className={cx("h-1.5 w-full overflow-hidden rounded-[6px] bg-[var(--c-line-strong)]", className)}>
      <div className="h-full rounded-[2px] bg-gold transition-[width] duration-700 ease-out" style={{ width: `${clamp(value, 0, 1) * 100}%` }} />
    </div>
  );
}

export function Chip({ children, tone = "neutral", className }: { children: ReactNode; tone?: "neutral" | "accent" | "gold"; className?: string }) {
  const tones = {
    neutral: "border-line bg-elevated text-muted",
    accent: "border-[color-mix(in_oklab,var(--c-accent)_35%,transparent)] bg-accent-soft text-accent",
    gold: "border-[color-mix(in_oklab,var(--c-gold)_35%,transparent)] bg-gold-soft text-gold",
  };
  return <span className={cx("tabular inline-flex items-center gap-1 rounded-[4px] border px-2 py-[3px] text-[11.5px] font-semibold tracking-[-0.005em]", tones[tone], className)}>{children}</span>;
}

/**
 * A money string with the cents in full strength and any extra precision dimmed, so the eye lands
 * on the dollars and cents while every digit stays visible.
 */
export function Amount({ value, className, dimClass = "opacity-45", prefixClass }: { value: string; className?: string; dimClass?: string; prefixClass?: string }) {
  const match = /^([^\d]*)([\d,]+)(?:\.(\d*))?(.*)$/.exec(value);
  if (!match) return <span className={className}>{value}</span>;
  const [, prefix, whole, fraction = "", rest] = match;
  const cents = fraction.slice(0, 2);
  const extra = fraction.slice(2);
  return (
    <span className={cx("tabular", className)}>
      {prefixClass && prefix ? <span className={prefixClass}>{prefix}</span> : prefix}
      {whole}
      {fraction ? `.${cents}` : ""}
      {extra ? <span className={dimClass}>{extra}</span> : null}
      {rest}
    </span>
  );
}

/** A small "i" that opens a note when tapped or clicked. Safe inside a button or link: it never triggers them. */
export function InfoTip({ text }: { text: string }) {
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!pos) return;
    const close = () => setPos(null);
    const onDown = (e: Event) => {
      if (!ref.current?.contains(e.target as Node) && !(e.target as HTMLElement).closest?.("[data-infotip]")) close();
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [pos]);

  const toggle = () => {
    if (pos) return setPos(null);
    const box = ref.current?.getBoundingClientRect();
    if (!box) return;
    const width = Math.min(260, window.innerWidth - 24);
    const left = Math.min(Math.max(12, box.left + box.width / 2 - width / 2), window.innerWidth - width - 12);
    setPos({ top: box.bottom + 8, left });
  };

  return (
    <>
      <span
        ref={ref}
        role="button"
        tabIndex={0}
        aria-label="More information"
        aria-expanded={pos !== null}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          toggle();
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            e.stopPropagation();
            toggle();
          }
        }}
        className="ml-0.5 inline-flex size-6 shrink-0 translate-y-[1px] cursor-pointer items-center justify-center rounded-[6px] align-baseline text-subtle hover:text-fg focus-visible:text-fg sm:ml-1 sm:size-4 sm:translate-y-[2px]"
      >
        <Info className="size-3.5" />
      </span>
      {pos
        ? createPortal(
            <div
              data-infotip
              role="note"
              style={{ position: "fixed", top: pos.top, left: pos.left, width: Math.min(260, window.innerWidth - 24) }}
              className="z-50 rounded-[12px] border border-line-strong bg-surface-solid p-3 text-[12.5px] font-normal normal-case leading-snug tracking-normal text-fg shadow-lg animate-fade-in"
            >
              {text}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}

/**
 * One bite-sized card: a step number or icon, a title, one plain sentence saying what it's for, then
 * its content.
 */
export function Block({
  className,
  step,
  icon,
  title,
  desc,
  aside,
  srb,
  children,
}: {
  className?: string;
  step?: number;
  icon?: ReactNode;
  title: string;
  desc?: ReactNode;
  aside?: ReactNode;
  srb?: boolean;
  children?: ReactNode;
}) {
  return (
    <Panel className={cx("animate-fade-in", srb && "tone-srb", className)}>
      <div className="flex items-start justify-between gap-3 px-5 pb-4 pt-5 sm:px-6 sm:pt-6">
        <div className="flex min-w-0 items-start gap-3.5">
          {step ? (
            <span className="tabular grid size-9 shrink-0 place-items-center rounded-[6px] bg-accent-soft font-mono text-[12.5px] font-semibold text-accent shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--c-accent)_28%,transparent)]">
              {step}
            </span>
          ) : (
            <span
              className={cx(
                "grid size-9 shrink-0 place-items-center rounded-[6px] shadow-[inset_0_0_0_1px_var(--c-line)] [&>svg]:size-[16px] [&>svg]:stroke-[1.75]",
                srb ? "bg-gold-soft text-gold" : "bg-elevated text-muted",
              )}
            >
              {icon}
            </span>
          )}
          <div className="min-w-0 pt-px">
            <h2 className="text-[16px] font-semibold leading-tight tracking-[-0.02em] text-fg">{title}</h2>
            {desc ? <p className="mt-1 text-[12.5px] leading-snug text-muted">{desc}</p> : null}
          </div>
        </div>
        {aside ? <div className="shrink-0">{aside}</div> : null}
      </div>
      {children}
    </Panel>
  );
}

export const tileBase = "relative min-w-0 rounded-[6px] bg-inset px-3.5 py-3.5 sm:px-4 text-left shadow-[inset_0_0_0_1px_var(--c-line)]";
export const goldTile = "bg-gold-soft shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--c-gold)_30%,transparent)]";

/** A small figure: label, value, and an optional line under it. Clickable tiles pick what the headline shows. */
export function Tile({
  label,
  value,
  sub,
  tone,
  active,
  onClick,
  className,
}: {
  label: ReactNode;
  value: ReactNode;
  sub?: ReactNode;
  tone?: "gold" | "gradient";
  active?: boolean;
  onClick?: () => void;
  className?: string;
}) {
  const body = (
    <>
      <span className="eyebrow block truncate">{label}</span>
      <span className={cx("mt-2 block break-all text-[15px] font-semibold leading-tight tracking-[-0.025em] sm:text-[17px]", tone === "gold" ? "text-gold" : tone === "gradient" ? "tone-text" : "text-fg")}>
        {typeof value === "string" ? <Amount value={value} /> : value}
      </span>
      {sub ? <span className="tabular mt-1.5 block text-[11.5px] leading-snug text-subtle [overflow-wrap:anywhere]">{sub}</span> : null}
    </>
  );
  if (!onClick) return <div className={cx(tileBase, className)}>{body}</div>;
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cx(
        tileBase,
        "transition-[background-color,box-shadow] hover:bg-elevated focus-visible:bg-elevated",
        active && "bg-elevated shadow-[inset_0_0_0_1px_var(--tone,var(--c-accent)),0_0_0_3px_color-mix(in_oklab,var(--tone,var(--c-accent))_14%,transparent)]",
        className,
      )}
    >
      {body}
    </button>
  );
}

export function Tiles({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx("mx-3 mb-3 grid gap-2", className ?? "grid-cols-2 sm:grid-cols-3")}>{children}</div>;
}

