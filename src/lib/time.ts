export const MINUTE_MS = 60_000;
export const HOUR_MS = 3_600_000;
export const DAY_MS = 86_400_000;

function pad(value: number): string {
  return value.toString().padStart(2, "0");
}

export function startOfDay(timestamp: number): number {
  const date = new Date(timestamp);
  date.setHours(0, 0, 0, 0);
  return date.getTime();
}

export function startOfWeek(timestamp: number): number {
  const date = new Date(startOfDay(timestamp));
  const offset = (date.getDay() + 6) % 7; // Monday-based
  date.setDate(date.getDate() - offset);
  return date.getTime();
}

export function startOfMonth(timestamp: number): number {
  const date = new Date(timestamp);
  return new Date(date.getFullYear(), date.getMonth(), 1).getTime();
}

export function addDays(timestamp: number, days: number): number {
  const date = new Date(timestamp);
  date.setDate(date.getDate() + days);
  return date.getTime();
}

export function dayKey(timestamp: number): string {
  const date = new Date(timestamp);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function monthKey(timestamp: number): string {
  const date = new Date(timestamp);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}`;
}

export function formatDate(timestamp: number): string {
  return new Date(timestamp).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function formatDateShort(timestamp: number): string {
  return new Date(timestamp).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

export function formatDateTime(timestamp: number): string {
  return new Date(timestamp).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function formatClock(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
}

/** Value for an <input type="datetime-local">, in local time. */
export function toDateTimeValue(timestamp: number): string {
  const date = new Date(timestamp);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`;
}

export function fromDateTimeValue(value: string): number | null {
  if (!value) return null;
  const timestamp = new Date(value).getTime();
  return Number.isFinite(timestamp) ? timestamp : null;
}

/** "3d 4h", "52m 12s", "18s" */
export function formatDuration(ms: number): string {
  if (!Number.isFinite(ms)) return "—";
  const absolute = Math.max(0, ms);
  const days = Math.floor(absolute / DAY_MS);
  const hours = Math.floor((absolute % DAY_MS) / HOUR_MS);
  const minutes = Math.floor((absolute % HOUR_MS) / MINUTE_MS);
  const seconds = Math.floor((absolute % MINUTE_MS) / 1000);

  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${pad(minutes)}m`;
  if (minutes > 0) return `${minutes}m ${pad(seconds)}s`;
  return `${seconds}s`;
}

export function formatLongDuration(ms: number): string {
  if (!Number.isFinite(ms)) return "never";
  const days = ms / DAY_MS;
  if (days >= 730) return `${(days / 365).toFixed(1)} years`;
  if (days >= 120) return `${Math.round(days / 30)} months`;
  if (days >= 2) return `${Math.round(days)} days`;
  if (ms >= HOUR_MS) return `${(ms / HOUR_MS).toFixed(1)} hours`;
  return formatDuration(ms);
}

export function formatRelative(target: number, now: number): string {
  const delta = target - now;
  const absolute = Math.abs(delta);
  if (absolute < 45_000) return delta >= 0 ? "in a moment" : "just now";
  return delta >= 0 ? `in ${formatDuration(absolute)}` : `${formatDuration(absolute)} ago`;
}
