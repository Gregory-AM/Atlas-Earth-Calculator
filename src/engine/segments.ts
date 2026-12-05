/**
 * Exact rent arithmetic. Every rent figure in the app comes from here:
 *
 *   rent = base per second × boost multiplier × passport factor × duration
 *
 * summed over segments. Durations are whole milliseconds and multipliers exact ratios, and a sum
 * is divided once at the end, so results never depend on floating point or the order of segments.
 */
import type { Factor, RentInputs } from "../models/types";
import type { Atto } from "../utilities/money";

export const UNIT: Factor = { num: 1n, den: 1n };

export const MAX_MULTIPLIER = 10_000;

const gcd = (a: bigint, b: bigint): bigint => {
  let x = a < 0n ? -a : a;
  let y = b < 0n ? -b : b;
  while (y) [x, y] = [y, x % y];
  return x || 1n;
};

export function reduce(factor: Factor): Factor {
  const divisor = gcd(factor.num, factor.den);
  return { num: factor.num / divisor, den: factor.den / divisor };
}

export const clamp = (value: number, minimum: number, maximum: number): number =>
  Math.min(maximum, Math.max(minimum, Number.isFinite(value) ? value : minimum));

/** A multiplier such as 30 or 2.5 as an exact ratio (thousandths). */
export function multiplierFactor(multiplier: number): Factor {
  return reduce({ num: BigInt(Math.round(clamp(multiplier, 0, MAX_MULTIPLIER) * 1000)), den: 1000n });
}

/** 1 + percent / 100, exact to a thousandth of a percent. */
export function passportFactor(percent: number): Factor {
  return reduce({ num: 100_000n + BigInt(Math.round(clamp(percent, 0, 1000) * 1000)), den: 100_000n });
}

export function multiply(a: Factor, b: Factor): Factor {
  return reduce({ num: a.num * b.num, den: a.den * b.den });
}

export function add(a: Factor, b: Factor): Factor {
  return reduce({ num: a.num * b.den + b.num * a.den, den: a.den * b.den });
}

export function subtract(a: Factor, b: Factor): Factor {
  return reduce({ num: a.num * b.den - b.num * a.den, den: a.den * b.den });
}

export function scale(a: Factor, num: bigint, den: bigint): Factor {
  return reduce({ num: a.num * num, den: a.den * den });
}

export function factorToNumber(factor: Factor): number {
  return Number(factor.num) / Number(factor.den);
}

/** Whole milliseconds for a number of hours. */
export function hoursToMs(hours: number): number {
  return Math.round(clamp(hours, 0, 24 * 400) * 3_600_000);
}

export interface Piece {
  ms: number;
  /** Boost multiplier for this piece (1 = no boost). */
  factor: Factor;
}

/**
 * Average multiplier of pieces weighted by duration, e.g. 6 h at 30× and 18 h at 1× → 8.25×.
 * Exact: the result is a ratio, not a rounded number.
 */
export function weightedFactor(pieces: Piece[]): Factor {
  let total: Factor = { num: 0n, den: 1n };
  let ms = 0n;
  for (const piece of pieces) {
    if (piece.ms <= 0) continue;
    total = add(total, scale(piece.factor, BigInt(piece.ms), 1n));
    ms += BigInt(piece.ms);
  }
  return ms === 0n ? UNIT : reduce({ num: total.num, den: total.den * ms });
}

/** Rent for one duration at one average multiplier. */
export function rent(inputs: RentInputs, ms: number | bigint, factor: Factor = UNIT): Atto {
  const duration = typeof ms === "bigint" ? ms : BigInt(Math.max(0, Math.round(ms)));
  if (duration <= 0n || inputs.basePerSecond <= 0n) return 0n;
  const passport = passportFactor(inputs.passportPercent);
  return (inputs.basePerSecond * duration * factor.num * passport.num) / (1000n * factor.den * passport.den);
}
