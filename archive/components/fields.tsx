import type { ReactNode } from "react";
import { fromDateTimeValue, toDateTimeValue } from "../lib/time";
import { cx } from "./ui";

export function DateTimeField({
  label,
  value,
  onChange,
  hint,
  className,
  action,
}: {
  label: string;
  value: number | null;
  onChange: (next: number | null) => void;
  hint?: ReactNode;
  className?: string;
  action?: ReactNode;
}) {
  return (
    <div className={className}>
      <span className="font-mono text-[9.5px] uppercase tracking-[0.16em] text-subtle">{label}</span>
      <div className="mt-1.5 flex gap-2">
        <input
          type="datetime-local"
          aria-label={label}
          value={value === null ? "" : toDateTimeValue(value)}
          onChange={(event) => onChange(fromDateTimeValue(event.target.value))}
          className="w-full min-w-0 rounded-md border border-line bg-elevated px-3 py-1.5 font-mono text-[12px] text-fg outline-none transition-colors focus:border-line-strong focus:ring-1 focus:ring-accent/25"
        />
        {action}
      </div>
      {hint ? <span className="mt-1 block text-[10.5px] leading-relaxed text-subtle">{hint}</span> : null}
    </div>
  );
}

export function TextField({
  label,
  value,
  onChange,
  placeholder,
  className,
  maxLength = 240,
}: {
  label: string;
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
  className?: string;
  maxLength?: number;
}) {
  return (
    <div className={className}>
      <span className="font-mono text-[9.5px] uppercase tracking-[0.16em] text-subtle">{label}</span>
      <input
        type="text"
        value={value}
        maxLength={maxLength}
        placeholder={placeholder}
        aria-label={label}
        onChange={(event) => onChange(event.target.value)}
        className={cx(
          "mt-1.5 w-full rounded-md border border-line bg-elevated px-3 py-1.5 text-[12.5px] text-fg outline-none transition-colors placeholder:text-subtle focus:border-line-strong focus:ring-1 focus:ring-accent/25",
        )}
      />
    </div>
  );
}
