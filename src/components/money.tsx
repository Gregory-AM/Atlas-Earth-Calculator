import type { ReactNode } from "react";
import { formatAtto, formatReadable, type Atto } from "../lib/money";
import { cx } from "./ui";

/** Full precision: every non-zero digit down to 1e-18 USD. */
export function formatPrecise(value: Atto): string {
  return formatAtto(value, { min: 2, max: 18 });
}

/** Precise value with a readable rounding beneath it. */
export function MoneyPair({
  value,
  className,
  size = "md",
  accent,
}: {
  value: Atto;
  className?: string;
  size?: "sm" | "md" | "lg";
  accent?: boolean;
}) {
  const sizes = { sm: "text-[12px]", md: "text-[14px]", lg: "text-[22px] sm:text-[26px]" };
  return (
    <span className={cx("inline-flex flex-col items-end leading-tight", className)}>
      <span className={cx("font-mono tabular-nums tracking-tight", sizes[size], accent ? "text-accent" : "text-fg")} title={formatPrecise(value)}>
        {formatPrecise(value)}
      </span>
      <span className="mt-0.5 font-mono text-[10px] tabular-nums text-subtle">≈ {formatReadable(value)}</span>
    </span>
  );
}

/** Small label badge used to mark what kind of figure a value is. */
export function Kind({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "accent" | "warn" }) {
  const tones = {
    neutral: "text-subtle border-line",
    accent: "text-accent border-accent/40",
    warn: "text-warn border-warn/40",
  };
  return (
    <span className={cx("inline-flex rounded border px-1.5 py-px font-mono text-[8.5px] uppercase tracking-[0.14em]", tones[tone])}>
      {children}
    </span>
  );
}
