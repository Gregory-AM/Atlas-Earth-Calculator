/**
 * Atlas Earth rents are in the 1e-9 to 1e-12 USD per second range, so binary
 * floating point is a poor fit. Every monetary value in this app is handled as
 * a BigInt number of attodollars (1e-18 USD). Rates supplied by the game are
 * therefore exact integers:
 *
 *   $0.0000000011 / sec == 1_100_000_000 atto / sec
 */

export const ATTO_PER_USD = 10n ** 18n;
export type Atto = bigint;

export interface CurrencyDisplay {
  code: string;
  symbol: string;
  locale: string;
  /** Display units per 1 USD. Purely a display conversion — no live FX feed. */
  perUsd: number;
  /** Preferred number of decimals for "readable" amounts. */
  decimals: number;
}

const BASE_CURRENCY: CurrencyDisplay = {
  code: "USD",
  symbol: "$",
  locale: "en-US",
  perUsd: 1,
  decimals: 2,
};

let currency: CurrencyDisplay = { ...BASE_CURRENCY };

export function setCurrencyDisplay(next: Partial<CurrencyDisplay>): void {
  currency = { ...currency, ...next };
}

export function getCurrencyDisplay(): CurrencyDisplay {
  return currency;
}

/** Parse a user-typed decimal (or scientific) amount into attodollars. */
export function parseAtto(input: string): Atto | null {
  if (input === null || input === undefined) return null;
  const cleaned = String(input)
    .trim()
    .replace(/,/g, "")
    .replace(/\s+/g, "");
  if (cleaned === "" || cleaned === "-" || cleaned === "." || cleaned === "-.") return null;
  if (!/^[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?$/.test(cleaned)) return null;

  let text = cleaned;
  if (/[eE]/.test(text)) {
    const numeric = Number(text);
    if (!Number.isFinite(numeric)) return null;
    text = numeric.toFixed(18);
  }

  let negative = false;
  if (text.startsWith("-")) {
    negative = true;
    text = text.slice(1);
  } else if (text.startsWith("+")) {
    text = text.slice(1);
  }

  const [wholeText = "0", fractionText = ""] = text.split(".");
  const whole = BigInt(wholeText === "" ? "0" : wholeText);
  const fraction = (fractionText + "000000000000000000").slice(0, 18);
  const atto = whole * ATTO_PER_USD + BigInt(fraction === "" ? "0" : fraction);
  return negative ? -atto : atto;
}

/** Convert a plain JS dollar number (charts, tooltips) into attodollars. */
export function numberToAtto(value: number): Atto {
  if (!Number.isFinite(value)) return 0n;
  return BigInt(Math.round(value * 1e12)) * 1_000_000n;
}

export function attoToNumber(value: Atto): number {
  return Number(value) / 1e18;
}

function toDisplay(value: Atto): Atto {
  const perUsd = Number.isFinite(currency.perUsd) ? currency.perUsd : 1;
  const scale = Math.round(perUsd * 10_000);
  if (scale <= 0 || scale === 10_000) return value;
  return (value * BigInt(scale)) / 10_000n;
}

function groupDigits(digits: string): string {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

function roundAtto(value: Atto, decimals: number) {
  const places = Math.max(0, Math.min(18, Math.trunc(decimals)));
  const unit = 10n ** BigInt(18 - places);
  const negative = value < 0n;
  const absolute = negative ? -value : value;
  let quantised = absolute / unit;
  const remainder = absolute % unit;
  if (remainder * 2n >= unit) quantised += 1n;
  const power = 10n ** BigInt(places);
  const whole = quantised / power;
  const fraction = quantised % power;
  return {
    negative,
    whole,
    fraction: places === 0 ? "" : fraction.toString().padStart(places, "0"),
  };
}

function trimFraction(fraction: string, minimum: number): string {
  const trimmed = fraction.replace(/0+$/, "");
  if (trimmed.length >= minimum) return trimmed;
  return fraction.slice(0, Math.min(fraction.length, minimum));
}

/** Decimals needed to show roughly four significant figures. */
function autoDecimals(magnitude: number): number {
  if (!Number.isFinite(magnitude) || magnitude === 0) return 2;
  if (magnitude >= 1) return 2;
  if (magnitude >= 0.01) return 4;
  const exponent = Math.floor(Math.log10(magnitude));
  return Math.min(18, 2 - exponent);
}

export interface FormatOptions {
  /** Minimum decimals kept (padding with zeros). */
  min?: number;
  /** Maximum decimals before rounding. */
  max?: number;
}

/**
 * Format attodollars as currency. A non-zero amount is *never* rendered as
 * zero: precision grows as the value shrinks.
 */
export function formatAtto(value: Atto, options: FormatOptions = {}): string {
  const shown = toDisplay(value);
  const symbol = currency.symbol;
  if (shown === 0n) {
    const zeros = Math.max(2, options.min ?? currency.decimals);
    return `${symbol}0.${"0".repeat(zeros)}`;
  }

  const magnitude = Math.abs(attoToNumber(shown));
  let max = Math.min(18, Math.max(0, options.max ?? Math.max(2, autoDecimals(magnitude))));
  let rounded = roundAtto(shown, max);

  // Guard against rounding a tiny non-zero amount down to nothing.
  while (max < 18 && rounded.whole === 0n && trimFraction(rounded.fraction, 0) === "") {
    max = Math.min(18, max + 2);
    rounded = roundAtto(shown, max);
  }

  const minimum = Math.min(options.min ?? 0, max);
  const fraction = trimFraction(rounded.fraction, minimum);
  const wholeText = groupDigits(rounded.whole.toString());
  return `${rounded.negative ? "−" : ""}${symbol}${wholeText}${fraction ? `.${fraction}` : ""}`;
}

export function formatAttoFixed(value: Atto, decimals: number): string {
  return formatAtto(value, { min: decimals, max: decimals });
}

/** Number in USD (charts, tooltips) formatted with the same precision rules. */
export function formatUsdNumber(value: number): string {
  return formatAtto(numberToAtto(value));
}

/** Short, human-friendly currency. */
export function formatReadable(value: Atto): string {
  const shown = toDisplay(value);
  const numeric = attoToNumber(shown);
  const symbol = currency.symbol;
  const absolute = Math.abs(numeric);
  if (!Number.isFinite(numeric)) return "—";
  if (absolute === 0) return `${symbol}0.${"0".repeat(currency.decimals)}`;
  if (absolute >= 1_000_000) return `${symbol}${(numeric / 1_000_000).toFixed(2)}M`;
  if (absolute >= 10_000) return `${symbol}${(numeric / 1_000).toFixed(2)}K`;
  if (absolute >= 0.01) return formatAtto(shown, { min: currency.decimals, max: currency.decimals });
  return formatAtto(shown, { min: 0, max: Math.min(14, 2 - Math.floor(Math.log10(absolute))) });
}

/** Axis labels for charts. */
export function formatAxisUsd(value: number): string {
  const absolute = Math.abs(value);
  if (absolute === 0) return "0";
  if (absolute >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (absolute >= 1_000) return `${(value / 1_000).toFixed(1)}K`;
  if (absolute >= 1) return value.toFixed(2).replace(/\.?0+$/, "");
  if (absolute >= 0.01) return value.toFixed(3).replace(/0+$/, "");
  return `${(value * 1e9).toFixed(1)}e-9`;
}

/** Exact decimal string (no rounding) for CSV exports and backups. */
export function attoToPlainString(value: Atto): string {
  const negative = value < 0n;
  const absolute = negative ? -value : value;
  const whole = absolute / ATTO_PER_USD;
  const fraction = (absolute % ATTO_PER_USD).toString().padStart(18, "0").replace(/0+$/, "");
  return `${negative ? "-" : ""}${whole.toString()}${fraction ? `.${fraction}` : ""}`;
}

export function formatCount(value: number): string {
  if (!Number.isFinite(value)) return "—";
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(value);
}

export function formatPercent(value: number, digits = 1): string {
  if (!Number.isFinite(value)) return "—";
  return `${value.toFixed(digits)}%`;
}

export function formatMultiplier(value: number): string {
  if (!Number.isFinite(value)) return "—";
  const fixed = value % 1 === 0 ? value.toFixed(0) : value.toFixed(2).replace(/0+$/, "").replace(/\.$/, "");
  return `${fixed}×`;
}

/**
 * Every meaningful digit, no rounding to cents: $0.0000019026, $0.16438464, $4.931539.
 * From $1, up to 6 decimals; under $1, at least 8 and enough for 7 significant digits.
 */
export function formatAmount(value: Atto): string {
  const absolute = value < 0n ? -value : value;
  if (absolute === 0n) return formatAtto(0n);
  if (absolute >= ATTO_PER_USD) return formatAtto(value, { max: 6 });
  const leadingZeros = -Math.floor(Math.log10(attoToNumber(absolute)));
  return formatAtto(value, { max: Math.min(18, Math.max(8, leadingZeros + 6)) });
}
