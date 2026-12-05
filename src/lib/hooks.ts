import { useEffect, useState } from "react";

/** A ticking clock, used by live accumulation displays. */
export function useNow(intervalMs = 1000, enabled = true): number {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!enabled) return;
    const timer = window.setInterval(() => setNow(Date.now()), Math.max(200, intervalMs));
    return () => window.clearInterval(timer);
  }, [intervalMs, enabled]);

  return now;
}
