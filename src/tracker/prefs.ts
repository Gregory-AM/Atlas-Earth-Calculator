/**
 * Dashboard preferences saved in this browser: display currency, notification categories,
 * overview layout, manual boost state and the notification inbox.
 *
 * These are view preferences only. Account data lives in Firestore under the player's uid.
 */
import { useEffect, useState } from "react";
import { INSIGHT_CATEGORY_IDS, type InsightCategory } from "../domain/analytics";
import { setDisplayMoney } from "./dash/ui";

export type CurrencyCode = "USD" | "EUR" | "GBP" | "CAD" | "AUD" | "INR";

export interface CurrencyOption {
  code: CurrencyCode;
  symbol: string;
  label: string;
  /** Starting display units per 1 USD. The player can change this rate; no live FX feed is used. */
  perUsd: number;
}

export const CURRENCIES: CurrencyOption[] = [
  { code: "USD", symbol: "$", label: "US dollar", perUsd: 1 },
  { code: "EUR", symbol: "€", label: "Euro", perUsd: 0.92 },
  { code: "GBP", symbol: "£", label: "British pound", perUsd: 0.79 },
  { code: "CAD", symbol: "CA$", label: "Canadian dollar", perUsd: 1.37 },
  { code: "AUD", symbol: "A$", label: "Australian dollar", perUsd: 1.52 },
  { code: "INR", symbol: "₹", label: "Indian rupee", perUsd: 84 },
];

export interface OverviewSections {
  tier: boolean;
  streak: boolean;
  bucks: boolean;
  performance: boolean;
  activity: boolean;
  minigames: boolean;
  growth: boolean;
}

export const OVERVIEW_SECTION_LABELS: { key: keyof OverviewSections; label: string; hint: string }[] = [
  { key: "performance", label: "Account history chart", hint: "Rent rate, lifetime rent and parcels over time, with range and metric selectors" },
  { key: "tier", label: "Boost tier track", hint: "Boost tier progress and the next jump in Account progression" },
  { key: "streak", label: "Login streak", hint: "90-day login cycle and check-in button in Account progression" },
  { key: "bucks", label: "Atlas Bucks track", hint: "Next balance milestone and logged flow in Account progression" },
  { key: "activity", label: "Recent activity", hint: "Latest account changes and ledger events" },
  { key: "minigames", label: "Minigames", hint: "Net Atlas Bucks from minigames" },
  { key: "growth", label: "Growth since first snapshot", hint: "Parcels, rent and ROI change" },
];

export interface DashboardPrefs {
  currency: CurrencyCode;
  /** Display units per 1 USD. Used only when currency is not USD. */
  rate: number;
  notifications: Record<InsightCategory, boolean>;
  overview: OverviewSections;
  /** Manual override for the current ad boost multiplier. Null = use the tier table. */
  manualBoostMultiplier: number | null;
  /** Epoch ms when the current manual boost runs out. Null = not tracked. */
  boostEndsAt: number | null;
  /** Insight ids the player has dismissed or marked as read. */
  seen: string[];
}

const KEY = "atlas-earth-dashboard-prefs-v1";

const defaultNotifications = (): Record<InsightCategory, boolean> =>
  Object.fromEntries(INSIGHT_CATEGORY_IDS.map((id) => [id, true])) as Record<InsightCategory, boolean>;

export const DEFAULT_PREFS: DashboardPrefs = {
  currency: "USD",
  rate: 1,
  notifications: defaultNotifications(),
  overview: { tier: true, streak: true, bucks: true, performance: true, activity: true, minigames: true, growth: true },
  manualBoostMultiplier: null,
  boostEndsAt: null,
  seen: [],
};

const clampRate = (value: unknown, fallback: number): number => {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) && n > 0 && n <= 100000 ? n : fallback;
};

/** Read and clean saved preferences. Never throws; bad values fall back to defaults. */
export function loadPrefs(): DashboardPrefs {
  if (typeof localStorage === "undefined") return { ...DEFAULT_PREFS, notifications: defaultNotifications(), overview: { ...DEFAULT_PREFS.overview } };
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<DashboardPrefs> | null;
    if (!raw || typeof raw !== "object") return { ...DEFAULT_PREFS, notifications: defaultNotifications(), overview: { ...DEFAULT_PREFS.overview } };
    const currency = CURRENCIES.find((c) => c.code === raw.currency) ?? CURRENCIES[0];
    const notifications = defaultNotifications();
    if (raw.notifications && typeof raw.notifications === "object") {
      for (const id of INSIGHT_CATEGORY_IDS) notifications[id] = raw.notifications[id] !== false;
    }
    const overview = { ...DEFAULT_PREFS.overview };
    if (raw.overview && typeof raw.overview === "object") {
      for (const key of Object.keys(overview) as (keyof OverviewSections)[]) overview[key] = raw.overview[key] !== false;
    }
    const manual = raw.manualBoostMultiplier;
    return {
      currency: currency.code,
      rate: currency.code === "USD" ? 1 : clampRate(raw.rate, currency.perUsd),
      notifications,
      overview,
      manualBoostMultiplier: typeof manual === "number" && Number.isFinite(manual) && manual >= 1 && manual <= 100 ? manual : null,
      boostEndsAt: typeof raw.boostEndsAt === "number" && Number.isFinite(raw.boostEndsAt) ? raw.boostEndsAt : null,
      seen: Array.isArray(raw.seen) ? raw.seen.filter((id): id is string => typeof id === "string").slice(-200) : [],
    };
  } catch {
    return { ...DEFAULT_PREFS, notifications: defaultNotifications(), overview: { ...DEFAULT_PREFS.overview } };
  }
}

export function savePrefs(prefs: DashboardPrefs): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs));
  } catch {
    // Storage may be full or blocked; preferences then last for this session only.
  }
}

/** Applies the saved currency to the formatting helpers. Call on every render change. */
export function applyPrefsToDisplay(prefs: DashboardPrefs): void {
  const option = CURRENCIES.find((c) => c.code === prefs.currency) ?? CURRENCIES[0];
  if (option.code === "USD") setDisplayMoney({ symbol: "$", perUsd: 1, code: "USD" });
  else setDisplayMoney({ symbol: option.symbol, perUsd: prefs.rate, code: option.code });
}

export function usePrefs() {
  const [prefs, setPrefs] = useState<DashboardPrefs>(loadPrefs);
  applyPrefsToDisplay(prefs);

  useEffect(() => {
    savePrefs(prefs);
    applyPrefsToDisplay(prefs);
  }, [prefs]);

  const update = (patch: Partial<DashboardPrefs>) => setPrefs((prev) => ({ ...prev, ...patch }));
  const setNotification = (category: InsightCategory, enabled: boolean) =>
    setPrefs((prev) => ({ ...prev, notifications: { ...prev.notifications, [category]: enabled } }));
  const setOverview = (key: keyof OverviewSections, enabled: boolean) => setPrefs((prev) => ({ ...prev, overview: { ...prev.overview, [key]: enabled } }));
  const markSeen = (ids: string[]) => setPrefs((prev) => ({ ...prev, seen: [...new Set([...prev.seen, ...ids])].slice(-200) }));
  const reset = () => setPrefs({ ...DEFAULT_PREFS, notifications: defaultNotifications(), overview: { ...DEFAULT_PREFS.overview } });

  return { prefs, update, setNotification, setOverview, markSeen, reset };
}

export type PrefsController = ReturnType<typeof usePrefs>;
