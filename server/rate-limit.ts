/** A fixed-window request limiter, per caller. Memory only: it protects this process, not a fleet. */
export class RateLimiter {
  private windows = new Map<string, { start: number; count: number }>();
  private swept = Date.now();

  constructor(
    private readonly max: number,
    private readonly windowMs = 60_000,
    private readonly now: () => number = Date.now,
  ) {}

  /** Counts a request from `caller`. Returns how many seconds to wait when it is over the limit, else 0. */
  take(caller: string): number {
    const at = this.now();
    if (at - this.swept > this.windowMs * 2) {
      for (const [k, w] of this.windows) if (at - w.start >= this.windowMs) this.windows.delete(k);
      this.swept = at;
    }
    const w = this.windows.get(caller);
    if (!w || at - w.start >= this.windowMs) {
      this.windows.set(caller, { start: at, count: 1 });
      return 0;
    }
    w.count++;
    return w.count > this.max ? Math.max(1, Math.ceil((w.start + this.windowMs - at) / 1000)) : 0;
  }
}
