import { accrue, boostSchedule, forwardFactor, type BoostWindow } from "./calc";
import { useNow } from "./hooks";
import { parseAtto } from "./money";
import { useApp } from "./store";

export function isoToMs(value: string | null): number | null {
  if (!value) return null;
  const ms = new Date(value).getTime();
  return Number.isFinite(ms) ? ms : null;
}

/** Everything that changes with the clock: boost timer and rent accrual. */
export function useLive() {
  const { state, summary, boostModel } = useApp();
  const now = useNow(state.settings.liveTicks ? state.settings.tickMs : 30_000);
  const schedule = boostSchedule(state.boost.startedAt, state.boost.durationHours, state.boost.refreshThresholdHours, now);
  const window: BoostWindow | null =
    schedule.startedAt !== null && schedule.endsAt !== null ? { start: schedule.startedAt, end: schedule.endsAt } : null;
  const mode = state.rent.accrualMode;
  const base = summary.basePerSecond;

  const lastCollectedAt = isoToMs(state.rent.lastCollectedAt);
  const sinceCollection = lastCollectedAt === null ? null : accrue(base, lastCollectedAt, now, mode, boostModel, window);

  const balance = parseAtto(state.rent.balance);
  const balanceAt = isoToMs(state.rent.balanceAt);
  let estimatedBalance: bigint | null = null;
  if (balance !== null && balance >= 0n) {
    estimatedBalance = balance + accrue(base, balanceAt ?? now, now, mode, boostModel, window);
  } else if (sinceCollection !== null) {
    estimatedBalance = sinceCollection;
  }

  return {
    now,
    schedule,
    window,
    mode,
    lastCollectedAt,
    sinceCollection,
    balance,
    balanceAt,
    estimatedBalance,
    forward: forwardFactor(mode, boostModel),
  };
}
