import type { CollectionRecord, PortfolioSummary } from "./calc";
import { collectionAmount } from "./calc";
import { PARCELS } from "./config";
import { attoToPlainString, formatAtto, parseAtto } from "./money";
import type { AppState } from "./store";
import { formatDateTime } from "./time";

export function downloadText(filename: string, mime: string, text: string): void {
  const blob = new Blob([text], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function buildBackup(state: AppState): string {
  return JSON.stringify({ app: "atlas-earth-dashboard", exportedAt: new Date().toISOString(), state }, null, 2);
}

function csvCell(value: string | number): string {
  const text = String(value ?? "");
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function csvRows(rows: (string | number)[][]): string {
  return rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
}

export function buildCollectionsCsv(state: AppState): string {
  const rows: (string | number)[][] = [
    ["Date", "Amount (USD exact)", "Amount (display)", "Boost multiplier", "Parcels", "Notes"],
  ];
  const sorted = [...state.collections].sort((first, second) => first.timestamp - second.timestamp);
  for (const record of sorted) {
    rows.push([
      new Date(record.timestamp).toISOString(),
      attoToPlainString(collectionAmount(record)),
      formatAtto(collectionAmount(record)),
      record.multiplier,
      record.parcels,
      record.notes,
    ]);
  }
  return csvRows(rows);
}

export function buildPortfolioCsv(_state: AppState, summary: PortfolioSummary): string {
  const rows: (string | number)[][] = [
    ["Rarity", "Count", "Rate per second (USD exact)", "Rent per day (USD exact)", "Share of parcels", "Share of rent"],
  ];
  for (const row of summary.rows) {
    const parcel = PARCELS.find((entry) => entry.id === row.id);
    rows.push([
      parcel?.label ?? row.id,
      row.count,
      attoToPlainString(row.ratePerSecond),
      attoToPlainString(row.perDay),
      `${(row.shareOfParcels * 100).toFixed(2)}%`,
      `${(row.shareOfRent * 100).toFixed(2)}%`,
    ]);
  }
  rows.push([]);
  rows.push(["Total parcels", summary.totalParcels]);
  rows.push(["Parcel rent per second before badges (USD exact)", attoToPlainString(summary.parcelPerSecond)]);
  rows.push(["Badge bonus (%)", summary.bonusPercent]);
  rows.push(["Base rent per second incl. badges (USD exact)", attoToPlainString(summary.basePerSecond)]);
  rows.push(["Base rent per day (USD exact)", attoToPlainString(summary.basePerDay)]);
  rows.push(["Exported at", new Date().toISOString()]);
  return csvRows(rows);
}

export function describeCollectionDate(timestamp: number): string {
  return formatDateTime(timestamp);
}

/** Minimal RFC 4180 CSV reader (quoted cells, escaped quotes, CRLF). */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') {
        cell += '"';
        index += 1;
      } else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"') quoted = true;
    else if (char === ",") {
      row.push(cell);
      cell = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[index + 1] === "\n") index += 1;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += char;
  }
  if (cell !== "" || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

/** Reads a collections CSV in the format buildCollectionsCsv writes. */
export function collectionsFromCsv(text: string): CollectionRecord[] {
  const rows = parseCsv(text.replace(/^﻿/, ""));
  if (!rows.length) return [];
  const header = rows[0].map((h) => h.toLowerCase());
  const col = (name: string, fallback: number) => {
    const found = header.findIndex((h) => h.includes(name));
    return found >= 0 ? found : fallback;
  };
  const date = col("date", 0);
  const amount = col("exact", 1);
  const boost = col("boost", 3);
  const parcels = col("parcel", 4);
  const notes = col("note", 5);
  const records: CollectionRecord[] = [];
  for (const row of rows.slice(1)) {
    const timestamp = new Date(row[date] ?? "").getTime();
    const value = (row[amount] ?? "").replace(/[$,\s]/g, "");
    if (!Number.isFinite(timestamp) || parseAtto(value) === null) continue;
    records.push({
      id: "",
      timestamp,
      amountAtto: value,
      multiplier: Number(row[boost]) || 1,
      parcels: Number(row[parcels]) || 0,
      notes: row[notes] ?? "",
    });
  }
  return records;
}
