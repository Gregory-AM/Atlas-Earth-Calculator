/**
 * The tracker sheet: one row per check-in, like a spreadsheet. Rows hold what the player types;
 * totals and rent per day are worked out from the same engine as the calculators.
 */
import { PARCEL_IDS, type ParcelId } from "../config/game";
import { calculate } from "../engine";
import type { AppState, Counts } from "../models/types";
import { formatAmount } from "../utilities/money";

export interface SheetRow {
  id: string;
  /** YYYY-MM-DD */
  date: string;
  common: number;
  rare: number;
  epic: number;
  legendary: number;
  badges: number;
  /** Atlas Bucks balance on that day. */
  balance: number;
  note: string;
}

export const MAX_TRACKER_ROWS = 2000;
const MAX_NUMBER = 1_000_000_000;
const LOCAL_KEY = "atlas-earth-tracker-v1";
const LOCAL_MODE_KEY = "atlas-earth-tracker-local-mode";

const pad = (n: number) => String(n).padStart(2, "0");

/** Today as YYYY-MM-DD in the player's own time zone. */
export function todayISO(now = new Date()): string {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function nextId(): string {
  const c = globalThis.crypto;
  if (c && typeof c.randomUUID === "function") return c.randomUUID();
  return `r-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

const cleanNumber = (value: unknown): number => {
  const n = typeof value === "string" ? Number(value) : value;
  return typeof n === "number" && Number.isFinite(n) ? Math.min(MAX_NUMBER, Math.max(0, Math.floor(n))) : 0;
};

const cleanDate = (value: unknown): string => {
  const text = typeof value === "string" ? value.trim() : "";
  return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : todayISO();
};

export function emptyRow(date = todayISO()): SheetRow {
  return { id: nextId(), date, common: 0, rare: 0, epic: 0, legendary: 0, badges: 0, balance: 0, note: "" };
}

/** A new row for today, starting from the player's saved calculator numbers (or their last row). */
export function rowFromState(state: AppState, date = todayISO()): SheetRow {
  return {
    id: nextId(),
    date,
    common: cleanNumber(state.counts.common),
    rare: cleanNumber(state.counts.rare),
    epic: cleanNumber(state.counts.epic),
    legendary: cleanNumber(state.counts.legendary),
    badges: cleanNumber(state.badges),
    balance: cleanNumber(state.bucksOwned),
    note: "",
  };
}

/** A new row that carries the numbers of the latest row forward. */
export function rowFromLatest(latest: SheetRow, date = todayISO()): SheetRow {
  return {
    ...latest,
    id: nextId(),
    date,
    note: "",
  };
}

export function countsOf(row: SheetRow): Counts {
  return {
    common: cleanNumber(row.common),
    rare: cleanNumber(row.rare),
    epic: cleanNumber(row.epic),
    legendary: cleanNumber(row.legendary),
  };
}

export function rowTotal(row: SheetRow): number {
  return PARCEL_IDS.reduce((sum, id) => sum + cleanNumber(row[id as ParcelId]), 0);
}

/**
 * The full rent result for a row: ad boost running 24 h a day, no SRB events.
 * Uses the player's saved settings from the calculator.
 */
export function rowResult(row: SheetRow, state: AppState): ReturnType<typeof calculate> {
  return calculate({
    ...state,
    counts: countsOf(row),
    badges: cleanNumber(row.badges),
    boostEnabled: true,
    boostedHoursPerDay: 24,
    srbEventsPerMonth: 0,
    srbActive: false,
  });
}

/** Estimated rent a day for a row, as formatted text. */
export function rowRentPerDay(row: SheetRow, state: AppState): string {
  return formatAmount(rowResult(row, state).withBoosts.day);
}

/** Turns anything loaded from the browser or the cloud into valid rows, newest first. */
export function sanitizeRows(input: unknown): SheetRow[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<string>();
  const rows: SheetRow[] = [];
  for (const item of input) {
    if (!item || typeof item !== "object") continue;
    const raw = item as Record<string, unknown>;
    let id = typeof raw.id === "string" && raw.id.length > 0 && raw.id.length <= 80 ? raw.id : nextId();
    if (seen.has(id)) id = nextId();
    seen.add(id);
    rows.push({
      id,
      date: cleanDate(raw.date),
      common: cleanNumber(raw.common),
      rare: cleanNumber(raw.rare),
      epic: cleanNumber(raw.epic),
      legendary: cleanNumber(raw.legendary),
      badges: cleanNumber(raw.badges),
      balance: cleanNumber(raw.balance),
      note: typeof raw.note === "string" ? raw.note.slice(0, 280) : "",
    });
    if (rows.length >= MAX_TRACKER_ROWS) break;
  }
  return rows.sort(byDateDesc);
}

/** Newest date first. Rows on the same day keep the order they were added. */
export function byDateDesc(a: SheetRow, b: SheetRow): number {
  return b.date.localeCompare(a.date);
}

/** Adds local rows into cloud rows without doubles. Cloud wins when both have the same row. */
export function mergeRows(cloud: SheetRow[], local: SheetRow[]): SheetRow[] {
  const byId = new Map<string, SheetRow>();
  for (const row of local) byId.set(row.id, row);
  for (const row of cloud) byId.set(row.id, row);
  return [...byId.values()].sort(byDateDesc);
}

/** True when the player chose to use the tracker in this browser without an account. */
export function loadLocalMode(): boolean {
  if (typeof localStorage === "undefined") return false;
  try {
    return localStorage.getItem(LOCAL_MODE_KEY) === "1";
  } catch {
    return false;
  }
}

export function saveLocalMode(on: boolean): void {
  if (typeof localStorage === "undefined") return;
  try {
    if (on) localStorage.setItem(LOCAL_MODE_KEY, "1");
    else localStorage.removeItem(LOCAL_MODE_KEY);
  } catch {
    // Storage blocked: the choice lasts for this visit only.
  }
}

export function loadLocalRows(): SheetRow[] {
  if (typeof localStorage === "undefined") return [];
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    return raw ? sanitizeRows(JSON.parse(raw)) : [];
  } catch {
    return [];
  }
}

export function saveLocalRows(rows: SheetRow[]): void {
  if (typeof localStorage === "undefined") return;
  try {
    if (rows.length === 0) localStorage.removeItem(LOCAL_KEY);
    else localStorage.setItem(LOCAL_KEY, JSON.stringify(rows));
  } catch {
    // Storage full or blocked: the sheet still works for this visit.
  }
}

export function formatDay(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  return new Date(y, m - 1, d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

const csvCell = (value: string | number): string => {
  const text = String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

/** The sheet as CSV text (oldest row first), ready for a spreadsheet app. */
export function toCsv(rows: SheetRow[], state: AppState): string {
  const header = ["Date", "Common", "Rare", "Epic", "Legendary", "Badges", "Atlas Bucks", "Total parcels", "Rent per day", "Note"];
  const ordered = [...rows].sort((a, b) => a.date.localeCompare(b.date));
  const lines = [header.map(csvCell).join(",")];
  for (const row of ordered) {
    lines.push(
      [
        row.date,
        cleanNumber(row.common),
        cleanNumber(row.rare),
        cleanNumber(row.epic),
        cleanNumber(row.legendary),
        cleanNumber(row.badges),
        cleanNumber(row.balance),
        rowTotal(row),
        rowRentPerDay(row, state),
        row.note,
      ]
        .map(csvCell)
        .join(","),
    );
  }
  return lines.join("\n");
}
