/**
 * Data export: CSV files for every history list, plus a full JSON backup.
 * Pure string builders live here so they can be tested; the download helpers touch the DOM.
 */
import type { Goal, PlayerEvent, Profile, Snapshot } from "../backend/types";
import { abLedgerFromEvents, summarizeAbLedger, type AbTransaction } from "../domain/analytics";

const cell = (value: unknown): string => {
  if (value === null || value === undefined) return "";
  const text = typeof value === "number" ? (Number.isFinite(value) ? String(value) : "") : String(value);
  // Guard against spreadsheet formula injection when the file is opened in Excel.
  const safe = /^[=+]/.test(text) ? `'${text}` : text;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

export function toCsv(headers: string[], rows: unknown[][]): string {
  return [headers.map(cell).join(","), ...rows.map((row) => row.map(cell).join(","))].join("\r\n") + "\r\n";
}

const iso = (date: Date): string => (Number.isNaN(date.getTime()) ? "" : date.toISOString());

export function snapshotsCsv(snapshots: Snapshot[]): string {
  return toCsv(
    ["recorded_at", "reason", "total_parcels", "common", "rare", "epic", "legendary", "passport_bonus_pct", "boost_tier_multiplier", "effective_rate_per_sec_usd", "boost_uptime_pct", "rent_balance_usd", "withdrawn_usd", "note"],
    snapshots.map((s) => [
      iso(s.recordedAt),
      s.reason,
      s.totalParcels,
      s.rarityCounts.common,
      s.rarityCounts.rare,
      s.rarityCounts.epic,
      s.rarityCounts.legendary,
      s.passportBonusPct,
      s.boostTierMultiplier,
      s.effectiveRatePerSecUsd,
      s.estimatedBoostUptimePct,
      s.rentBalanceUsd,
      s.cumulativeWithdrawnUsd,
      s.note,
    ]),
  );
}

export function eventsCsv(events: PlayerEvent[]): string {
  return toCsv(
    ["occurred_at", "type", "ab_delta", "usd_delta", "parcel_delta", "category_or_source", "label", "metadata_json"],
    events.map((e) => {
      const meta = e.metadata ?? {};
      const category = typeof meta.category === "string" ? meta.category : typeof meta.source === "string" ? meta.source : typeof meta.reason === "string" ? meta.reason : typeof meta.game === "string" ? meta.game : "";
      const label = typeof meta.label === "string" ? meta.label : typeof meta.name === "string" ? meta.name : "";
      return [iso(e.occurredAt), e.type, e.abDelta, e.usdDelta, e.parcelDelta, category, label, JSON.stringify(meta)];
    }),
  );
}

export function ledgerCsv(rows: AbTransaction[]): string {
  return toCsv(
    ["occurred_at", "category", "label", "atlas_bucks", "direction", "source"],
    rows.map((r) => [iso(r.date), r.category, r.label, r.amount, r.amount >= 0 ? "earned" : "spent", r.source]),
  );
}

export function goalsCsv(goals: Goal[]): string {
  return toCsv(
    ["created_at", "metric", "target", "label"],
    goals.map((g) => [iso(g.createdAt), g.metric, g.target, g.label]),
  );
}

export function accountBackup(profile: Profile, snapshots: Snapshot[], events: PlayerEvent[], goals: Goal[]): string {
  const ledger = abLedgerFromEvents(events);
  return JSON.stringify(
    {
      format: "atlas-earth-dashboard-backup",
      version: 1,
      exportedAt: new Date().toISOString(),
      note: "All values are player-entered or calculated from player-entered data. Atlas Earth has no public API.",
      profile,
      snapshots,
      events,
      goals,
      derived: { ledger, ledgerSummary: summarizeAbLedger(ledger) },
    },
    null,
    2,
  );
}

/* ------------------------------------------------------------- browser download */

export function downloadText(filename: string, text: string, mime: string): void {
  if (typeof document === "undefined") return;
  const blob = new Blob([text], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export const stamp = (now = new Date()): string => `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
