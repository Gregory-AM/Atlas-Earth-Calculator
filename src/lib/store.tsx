import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { APP_VERSION, BOOST_MAX_HOURS, CURRENCY_OPTIONS, DEFAULT_RATES, PARCEL_IDS, STORAGE_KEY, type ParcelId } from "./config";
import {
  DEFAULT_BONUS,
  DEFAULT_TIERS,
  calendarPreferences,
  DEFAULT_AD_REWARDS,
  EVENT_MAX_HOURS,
  SRB_MULTIPLIER,
  SRB_MAX_PER_YEAR,
  boostTier,
  type BoostTier,
  computeEarnings,
  normalizeTiers,
  emptyCounts,
  lifetimeTotal,
  ratesFromStrings,
  sanitizeCount,
  summarize,
  type AccrualMode,
  type AdRewardConfig,
  type BoostModel,
  type CollectionRecord,
  type Counts,
  type Earnings,
  type EventBoost,
  type PortfolioSummary,
  type Rates,
  type PassportTier,
  type RentPreferences,
  type RentBonus,
} from "./calc";
import { useNow } from "./hooks";
import { parseAtto, setCurrencyDisplay, type Atto, type CurrencyDisplay } from "./money";

export type ThemeMode = "dark" | "light" | "system";

export interface Settings {
  theme: ThemeMode;
  currency: CurrencyDisplay;
  /** Use the real length of the current month and year (31-day months, leap years). */
  calendarMonths: boolean;
  /** Fixed lengths used only when calendarMonths is off. */
  monthDays: number;
  yearDays: number;
  liveTicks: boolean;
  tickMs: number;
  /** Quick-pick multipliers shown in boost inputs. User values, not game tiers. */
  boostPresets: number[];
}

export interface BoostState {
  /** Explicit opt-in: nothing assumes a boost is running. */
  enabled: boolean;
  multiplier: number;
  /** Use the boost for the parcel count (BOOST_TIERS) instead of the typed multiplier. */
  autoMultiplier: boolean;
  /** Modelled hours per day spent boosted. */
  hoursPerDay: number;
  durationHours: number;
  refreshThresholdHours: number;
  /** When the current boost timer was last started or refreshed to full. */
  startedAt: string | null;
  /** Planner input: hours per day you are able to refresh. */
  activeHours: number;
  /** 50× Super Rent Boost event: on, its multiplier and how long it lasts. */
  eventEnabled: boolean;
  eventMultiplier: number;
  eventHours: number;
  /** SRB events a year counted in week, month and year totals. */
  eventsPerYear: number;
}

export interface RentState {
  /** In-game balance the user typed, exact decimal string. */
  balance: string;
  /** When that balance was read in game. */
  balanceAt: string | null;
  lastCollectedAt: string | null;
  target: string;
  accrualMode: AccrualMode;
}

export type LedgerKind = "earned" | "spent" | "purchase";

export interface LedgerEntry {
  id: string;
  timestamp: number;
  kind: LedgerKind;
  amount: number;
  parcels: number;
  note: string;
}

export interface AtlasBucksState {
  balance: number;
  pricePerParcel: number;
  targetParcels: number;
  ledger: LedgerEntry[];
}

export interface Scenario {
  id: string;
  name: string;
  extra: Counts;
  boostEnabled: boolean;
  multiplier: number;
  hoursPerDay: number;
}

export interface PortfolioState {
  counts: Counts;
  rates: Record<ParcelId, string>;
  /** Location-badge rent bonus. Zero badges unless the user enters some. */
  bonus: RentBonus;
}

export type AdsState = AdRewardConfig;

export interface AppState {
  version: number;
  portfolio: PortfolioState;
  boost: BoostState;
  rent: RentState;
  collections: CollectionRecord[];
  atlasBucks: AtlasBucksState;
  ads: AdsState;
  scenarios: Scenario[];
  settings: Settings;
}

export const EXAMPLE_COUNTS: Counts = { common: 24, rare: 9, epic: 4, legendary: 1 };

export function makeId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function defaultScenarios(): Scenario[] {
  return [
    { id: "current", name: "Current, no boost", extra: emptyCounts(), boostEnabled: false, multiplier: 1, hoursPerDay: 0 },
    { id: "plus-10-common", name: "+10 common", extra: { ...emptyCounts(), common: 10 }, boostEnabled: false, multiplier: 1, hoursPerDay: 0 },
  ];
}

export function createDefaultState(): AppState {
  return {
    version: APP_VERSION,
    portfolio: { counts: emptyCounts(), rates: { ...DEFAULT_RATES }, bonus: { ...DEFAULT_BONUS, tiers: DEFAULT_TIERS.map((t) => ({ ...t })) } },
    boost: {
      enabled: false,
      multiplier: 1,
      autoMultiplier: true,
      hoursPerDay: 24,
      durationHours: BOOST_MAX_HOURS,
      refreshThresholdHours: 5,
      startedAt: null,
      activeHours: 16,
      eventEnabled: false,
      eventMultiplier: 50,
      eventHours: 32,
      eventsPerYear: 12,
    },
    rent: { balance: "", balanceAt: null, lastCollectedAt: null, target: "1", accrualMode: "none" },
    collections: [],
    atlasBucks: { balance: 0, pricePerParcel: 100, targetParcels: 0, ledger: [] },
    ads: { ...DEFAULT_AD_REWARDS },
    scenarios: defaultScenarios(),
    settings: {
      theme: "dark",
      currency: { code: "USD", symbol: "$", perUsd: 1, decimals: 2, locale: "en-US" },
      calendarMonths: true,
      monthDays: 30,
      yearDays: 365,
      liveTicks: true,
      tickMs: 1000,
      boostPresets: [2, 5, 10, 20, 30, 50],
    },
  };
}

/* ------------------------------------------------------------ sanitising */

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const asNumber = (value: unknown, fallback: number, minimum: number, maximum: number): number => {
  const numeric = typeof value === "number" ? value : typeof value === "string" && value.trim() !== "" ? Number(value) : NaN;
  if (!Number.isFinite(numeric)) return fallback;
  return Math.min(maximum, Math.max(minimum, numeric));
};

const asString = (value: unknown, fallback: string): string => (typeof value === "string" ? value : fallback);
const asBoolean = (value: unknown, fallback: boolean): boolean => (typeof value === "boolean" ? value : fallback);

function asTimestamp(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const parsed = new Date(value).getTime();
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

function asIso(value: unknown): string | null {
  const timestamp = asTimestamp(value);
  return timestamp === null ? null : new Date(timestamp).toISOString();
}

function sanitizeCounts(value: unknown, fallback: Counts): Counts {
  const raw = isRecord(value) ? value : {};
  const counts = emptyCounts();
  for (const id of PARCEL_IDS) counts[id] = sanitizeCount(asNumber(raw[id], fallback[id], 0, 10_000_000));
  return counts;
}

export function sanitizeCollections(value: unknown): CollectionRecord[] {
  if (!Array.isArray(value)) return [];
  const records: CollectionRecord[] = [];
  for (const entry of value) {
    if (!isRecord(entry)) continue;
    const timestamp = asTimestamp(entry.timestamp);
    const amountAtto = asString(entry.amountAtto, typeof entry.amountAtto === "number" ? String(entry.amountAtto) : "");
    const parsed = parseAtto(amountAtto);
    if (timestamp === null || parsed === null || parsed < 0n) continue;
    records.push({
      id: asString(entry.id, makeId()),
      timestamp,
      amountAtto,
      multiplier: asNumber(entry.multiplier, 1, 1, 10_000),
      parcels: sanitizeCount(asNumber(entry.parcels, 0, 0, 10_000_000)),
      notes: asString(entry.notes, "").slice(0, 240),
    });
  }
  return records.slice(0, 20_000);
}

function sanitizeLedger(value: unknown): LedgerEntry[] {
  if (!Array.isArray(value)) return [];
  const entries: LedgerEntry[] = [];
  for (const entry of value) {
    if (!isRecord(entry)) continue;
    const timestamp = asTimestamp(entry.timestamp);
    const kind = entry.kind;
    if (timestamp === null || (kind !== "earned" && kind !== "spent" && kind !== "purchase")) continue;
    entries.push({
      id: asString(entry.id, makeId()),
      timestamp,
      kind,
      amount: asNumber(entry.amount, 0, 0, 1_000_000_000),
      parcels: sanitizeCount(asNumber(entry.parcels, 0, 0, 10_000_000)),
      note: asString(entry.note, "").slice(0, 240),
    });
  }
  return entries.slice(0, 20_000);
}

function sanitizeScenarios(value: unknown): Scenario[] {
  if (!Array.isArray(value)) return defaultScenarios();
  const scenarios: Scenario[] = [];
  for (const entry of value) {
    if (!isRecord(entry)) continue;
    scenarios.push({
      id: asString(entry.id, makeId()),
      name: asString(entry.name, "Scenario").slice(0, 60),
      extra: sanitizeCounts(entry.extra, emptyCounts()),
      boostEnabled: asBoolean(entry.boostEnabled, false),
      multiplier: asNumber(entry.multiplier, 1, 1, 10_000),
      hoursPerDay: asNumber(entry.hoursPerDay, 0, 0, 24),
    });
  }
  return scenarios.slice(0, 12);
}

function sanitizeTiers(value: unknown): PassportTier[] {
  if (!Array.isArray(value)) return normalizeTiers(DEFAULT_TIERS);
  const tiers = value
    .filter(isRecord)
    .map((tier) => ({ minBadges: asNumber(tier.minBadges, NaN, 0, 1_000_000), percent: asNumber(tier.percent, NaN, 0, 1000) }))
    .filter((tier) => Number.isFinite(tier.minBadges) && Number.isFinite(tier.percent))
    .slice(0, 20);
  return tiers.length ? normalizeTiers(tiers) : normalizeTiers(DEFAULT_TIERS);
}

export function sanitizeState(raw: unknown): AppState {
  const defaults = createDefaultState();
  if (!isRecord(raw)) return defaults;

  const portfolioRaw = isRecord(raw.portfolio) ? raw.portfolio : {};
  const ratesRaw = isRecord(portfolioRaw.rates) ? portfolioRaw.rates : {};
  const bonusRaw = isRecord(portfolioRaw.bonus) ? portfolioRaw.bonus : {};
  const boostRaw = isRecord(raw.boost) ? raw.boost : {};
  const rentRaw = isRecord(raw.rent) ? raw.rent : {};
  const bucksRaw = isRecord(raw.atlasBucks) ? raw.atlasBucks : {};
  const settingsRaw = isRecord(raw.settings) ? raw.settings : {};
  const currencyRaw = isRecord(settingsRaw.currency) ? settingsRaw.currency : {};

  const rates = { ...DEFAULT_RATES };
  for (const id of PARCEL_IDS) {
    const candidate = asString(ratesRaw[id], "");
    const parsed = parseAtto(candidate);
    rates[id] = parsed !== null && parsed >= 0n ? candidate.trim() : DEFAULT_RATES[id];
  }

  const theme = asString(settingsRaw.theme, "dark");
  const currencyCode = asString(currencyRaw.code, "USD");
  const preset = CURRENCY_OPTIONS.find((option) => option.code === currencyCode);
  const accrualMode = asString(rentRaw.accrualMode, "none");
  // Older saves picked 50× as the regular multiplier; that is now the timed event.
  const legacyEvent = !("eventEnabled" in boostRaw) && boostRaw.multiplier === 50;
  const eventFields = {
    eventEnabled: legacyEvent || asBoolean(boostRaw.eventEnabled, false),
    eventMultiplier: SRB_MULTIPLIER,
    eventHours: asNumber(boostRaw.eventHours, defaults.boost.eventHours, 0, EVENT_MAX_HOURS),
    eventsPerYear: asNumber(boostRaw.eventsPerYear, defaults.boost.eventsPerYear, 0, SRB_MAX_PER_YEAR),
  };
  const durationHours = asNumber(boostRaw.durationHours, defaults.boost.durationHours, 0.25, 48);
  const presetsRaw = Array.isArray(settingsRaw.boostPresets) ? settingsRaw.boostPresets : defaults.settings.boostPresets;
  const boostPresets = presetsRaw
    .map((value) => asNumber(value, NaN, 1, 10_000))
    .filter((value) => Number.isFinite(value))
    .slice(0, 12);

  return {
    version: APP_VERSION,
    portfolio: {
      counts: sanitizeCounts(portfolioRaw.counts, defaults.portfolio.counts),
      rates,
      bonus: {
        // A saved badge count is always kept; 0 only when nothing was saved.
        badges: Math.floor(asNumber(bonusRaw.badges, 0, 0, 1_000_000)),
        tiers: sanitizeTiers(bonusRaw.tiers),
        badgePrice: asNumber(bonusRaw.badgePrice, DEFAULT_BONUS.badgePrice, 0, 1_000_000_000),
      },
    },
    boost: {
      enabled: asBoolean(boostRaw.enabled, false),
      multiplier: legacyEvent ? 30 : asNumber(boostRaw.multiplier, defaults.boost.multiplier, 1, 10_000),
      // Older saves had no auto setting: anything left at the old 30× default follows the parcel tier.
      autoMultiplier: asBoolean(boostRaw.autoMultiplier, legacyEvent || !("multiplier" in boostRaw) || boostRaw.multiplier === 30 || boostRaw.multiplier === 1),
      hoursPerDay: asNumber(boostRaw.hoursPerDay, defaults.boost.hoursPerDay, 0, 24),
      durationHours,
      refreshThresholdHours: asNumber(boostRaw.refreshThresholdHours, defaults.boost.refreshThresholdHours, 0, durationHours),
      startedAt: asIso(boostRaw.startedAt),
      activeHours: asNumber(boostRaw.activeHours, defaults.boost.activeHours, 0, 24),
      ...eventFields,
    },
    rent: {
      balance: parseAtto(asString(rentRaw.balance, "")) !== null ? asString(rentRaw.balance, "") : "",
      balanceAt: asIso(rentRaw.balanceAt),
      lastCollectedAt: asIso(rentRaw.lastCollectedAt),
      target: parseAtto(asString(rentRaw.target, "")) !== null ? asString(rentRaw.target, "1") : "1",
      accrualMode: accrualMode === "modelled" || accrualMode === "timer" ? accrualMode : "none",
    },
    collections: sanitizeCollections(raw.collections),
    atlasBucks: {
      balance: asNumber(bucksRaw.balance, 0, 0, 1_000_000_000),
      pricePerParcel: asNumber(bucksRaw.pricePerParcel, 100, 0, 1_000_000),
      targetParcels: sanitizeCount(asNumber(bucksRaw.targetParcels, 0, 0, 10_000_000)),
      ledger: sanitizeLedger(bucksRaw.ledger),
    },
    ads: sanitizeAds(raw.ads),
    scenarios: sanitizeScenarios(raw.scenarios),
    settings: {
      theme: theme === "light" || theme === "system" ? theme : "dark",
      currency: {
        code: currencyCode,
        symbol: asString(currencyRaw.symbol, preset?.symbol ?? "$").slice(0, 3),
        perUsd: asNumber(currencyRaw.perUsd, 1, 0.0001, 100_000),
        decimals: Math.round(asNumber(currencyRaw.decimals, 2, 0, 6)),
        locale: asString(currencyRaw.locale, "en-US"),
      },
      calendarMonths: asBoolean(settingsRaw.calendarMonths, true),
      monthDays: Math.round(asNumber(settingsRaw.monthDays, 30, 28, 31)),
      yearDays: Math.round(asNumber(settingsRaw.yearDays, 365, 360, 366)),
      liveTicks: asBoolean(settingsRaw.liveTicks, true),
      tickMs: Math.round(asNumber(settingsRaw.tickMs, 1000, 250, 10_000)),
      boostPresets,
    },
  };
}

function sanitizeAds(raw: unknown): AdsState {
  const defaults = createDefaultState().ads;
  const ads = isRecord(raw) ? raw : {};
  return {
    country: ads.country === "OTHER" ? "OTHER" : ads.country === "US" ? "US" : defaults.country,
    rewardUs: asNumber(ads.rewardUs, defaults.rewardUs, 0, 1000),
    rewardOther: asNumber(ads.rewardOther, defaults.rewardOther, 0, 1000),
    cooldownMinutes: asNumber(ads.cooldownMinutes, defaults.cooldownMinutes, 1, 1440),
  };
}

function loadState(): AppState {
  if (typeof window === "undefined") return createDefaultState();
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    const state = stored ? sanitizeState(JSON.parse(stored)) : createDefaultState();
    // Every visit starts in dark mode; the header toggle switches it for the visit.
    return { ...state, settings: { ...state.settings, theme: "dark" } };
  } catch {
    return createDefaultState();
  }
}

/* --------------------------------------------------------------- context */

type Updater<T> = Partial<T> | ((previous: T) => T);

export interface AppContextValue {
  state: AppState;
  rates: Rates;
  summary: PortfolioSummary;
  earnings: Earnings;
  /** Month and year lengths in effect (calendar or fixed). */
  prefs: RentPreferences;
  boostModel: BoostModel;
  /** Regular boost tier for the current parcel count. */
  boostTier: BoostTier;
  lifetime: Atto;
  storageError: string | null;
  setCount: (id: ParcelId, value: number) => void;
  setCounts: (counts: Counts) => void;
  setRate: (id: ParcelId, value: string) => void;
  patchBonus: (patch: Partial<RentBonus>) => void;
  patchBoost: (patch: Updater<BoostState>) => void;
  patchRent: (patch: Partial<RentState>) => void;
  patchAtlasBucks: (patch: Updater<AtlasBucksState>) => void;
  patchAds: (patch: Partial<AdsState>) => void;
  patchSettings: (patch: Partial<Settings>) => void;
  patchCurrency: (patch: Partial<CurrencyDisplay>) => void;
  addCollection: (input: Omit<CollectionRecord, "id">) => void;
  updateCollection: (id: string, patch: Partial<Omit<CollectionRecord, "id">>) => void;
  removeCollection: (id: string) => void;
  importCollections: (records: CollectionRecord[]) => number;
  setScenarios: (updater: (previous: Scenario[]) => Scenario[]) => void;
  replaceState: (next: unknown) => void;
  resetAll: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

function applyUpdater<T>(previous: T, patch: Updater<T>): T {
  return typeof patch === "function" ? patch(previous) : { ...previous, ...patch };
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AppState>(loadState);
  const [storageError, setStorageError] = useState<string | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      setStorageError(null);
    } catch {
      setStorageError("Browser storage is unavailable — changes stay in memory only.");
    }
  }, [state]);

  // Keep several open tabs in step.
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== STORAGE_KEY || !event.newValue) return;
      try {
        setState(sanitizeState(JSON.parse(event.newValue)));
      } catch {
        /* ignore malformed writes */
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    const media = window.matchMedia("(prefers-color-scheme: light)");
    const apply = () => {
      const mode = state.settings.theme;
      const resolved = mode === "system" ? (media.matches ? "light" : "dark") : mode;
      root.dataset.theme = resolved;
      root.style.colorScheme = resolved;
      document.querySelector('meta[name="theme-color"]')?.setAttribute("content", resolved === "light" ? "#f5f5f6" : "#070709");
    };
    apply();
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, [state.settings.theme]);

  // Applied during render so every formatted value in this pass uses it.
  setCurrencyDisplay(state.settings.currency);

  const rates = useMemo(() => ratesFromStrings(state.portfolio.rates), [state.portfolio.rates]);
  const summary = useMemo(
    () => summarize(state.portfolio.counts, rates, state.portfolio.bonus),
    [state.portfolio.counts, rates, state.portfolio.bonus],
  );
  const tier = useMemo(() => boostTier(summary.totalParcels), [summary.totalParcels]);
  const boostModel = useMemo<BoostModel>(
    () => ({
      enabled: state.boost.enabled,
      multiplier: state.boost.autoMultiplier ? tier.multiplier : state.boost.multiplier,
      hoursPerDay: state.boost.hoursPerDay,
    }),
    [state.boost.enabled, state.boost.autoMultiplier, state.boost.multiplier, state.boost.hoursPerDay, tier],
  );
  // Re-check the calendar every minute so a new month is picked up while the page is open.
  const now = useNow(60_000);
  const calendarKey = new Date(now).toDateString().slice(4, 7) + new Date(now).getFullYear();
  const { calendarMonths, monthDays, yearDays } = state.settings;
  const prefs = useMemo<RentPreferences>(
    () => (calendarMonths ? calendarPreferences(new Date()) : { monthDays, yearDays }),
    // calendarKey changes only when the month or year changes.
    [calendarMonths, monthDays, yearDays, calendarKey],
  );
  const { eventEnabled, eventMultiplier, eventHours, eventsPerYear } = state.boost;
  const eventModel = useMemo<EventBoost>(
    () => ({ enabled: eventEnabled, multiplier: eventMultiplier, hours: eventHours, perYear: eventsPerYear }),
    [eventEnabled, eventMultiplier, eventHours, eventsPerYear],
  );
  const earnings = useMemo(
    () => computeEarnings(summary.basePerSecond, boostModel, prefs, eventModel),
    [summary.basePerSecond, boostModel, prefs, eventModel],
  );
  const lifetime = useMemo(() => lifetimeTotal(state.collections), [state.collections]);

  const setCount = useCallback((id: ParcelId, value: number) => {
    setState((p) => ({ ...p, portfolio: { ...p.portfolio, counts: { ...p.portfolio.counts, [id]: sanitizeCount(value) } } }));
  }, []);
  const setCounts = useCallback((counts: Counts) => {
    setState((p) => ({ ...p, portfolio: { ...p.portfolio, counts: sanitizeCounts(counts, emptyCounts()) } }));
  }, []);
  const setRate = useCallback((id: ParcelId, value: string) => {
    setState((p) => ({ ...p, portfolio: { ...p.portfolio, rates: { ...p.portfolio.rates, [id]: value } } }));
  }, []);
  const patchBonus = useCallback((patch: Partial<RentBonus>) => {
    setState((p) => ({ ...p, portfolio: { ...p.portfolio, bonus: { ...p.portfolio.bonus, ...patch } } }));
  }, []);
  const patchBoost = useCallback((patch: Updater<BoostState>) => {
    setState((p) => ({ ...p, boost: applyUpdater(p.boost, patch) }));
  }, []);
  const patchRent = useCallback((patch: Partial<RentState>) => {
    setState((p) => ({ ...p, rent: { ...p.rent, ...patch } }));
  }, []);
  const patchAtlasBucks = useCallback((patch: Updater<AtlasBucksState>) => {
    setState((p) => ({ ...p, atlasBucks: applyUpdater(p.atlasBucks, patch) }));
  }, []);
  const patchAds = useCallback((patch: Partial<AdsState>) => {
    setState((p) => ({ ...p, ads: { ...p.ads, ...patch } }));
  }, []);
  const patchSettings = useCallback((patch: Partial<Settings>) => {
    setState((p) => ({ ...p, settings: { ...p.settings, ...patch } }));
  }, []);
  const patchCurrency = useCallback((patch: Partial<CurrencyDisplay>) => {
    setState((p) => ({ ...p, settings: { ...p.settings, currency: { ...p.settings.currency, ...patch } } }));
  }, []);
  const addCollection = useCallback((input: Omit<CollectionRecord, "id">) => {
    const record: CollectionRecord = {
      ...input,
      id: makeId(),
      multiplier: Math.max(1, input.multiplier),
      parcels: sanitizeCount(input.parcels),
      notes: input.notes.slice(0, 240),
    };
    setState((p) => ({ ...p, collections: [...p.collections, record] }));
  }, []);
  const updateCollection = useCallback((id: string, patch: Partial<Omit<CollectionRecord, "id">>) => {
    setState((p) => ({ ...p, collections: p.collections.map((r) => (r.id === id ? { ...r, ...patch } : r)) }));
  }, []);
  const removeCollection = useCallback((id: string) => {
    setState((p) => ({ ...p, collections: p.collections.filter((r) => r.id !== id) }));
  }, []);
  const importCollections = useCallback((records: CollectionRecord[]) => {
    const clean = sanitizeCollections(records);
    setState((p) => {
      const seen = new Set(p.collections.map((r) => `${r.timestamp}|${r.amountAtto}`));
      const fresh = clean.filter((r) => !seen.has(`${r.timestamp}|${r.amountAtto}`)).map((r) => ({ ...r, id: makeId() }));
      return { ...p, collections: [...p.collections, ...fresh] };
    });
    return clean.length;
  }, []);
  const setScenarios = useCallback((updater: (previous: Scenario[]) => Scenario[]) => {
    setState((p) => ({ ...p, scenarios: updater(p.scenarios) }));
  }, []);
  const replaceState = useCallback((next: unknown) => setState(sanitizeState(next)), []);
  const resetAll = useCallback(() => setState(createDefaultState()), []);

  const value = useMemo<AppContextValue>(
    () => ({
      state,
      rates,
      summary,
      earnings,
      prefs,
      boostModel,
      boostTier: tier,
      lifetime,
      storageError,
      setCount,
      setCounts,
      setRate,
      patchBonus,
      patchBoost,
      patchRent,
      patchAtlasBucks,
      patchAds,
      patchSettings,
      patchCurrency,
      addCollection,
      updateCollection,
      removeCollection,
      importCollections,
      setScenarios,
      replaceState,
      resetAll,
    }),
    [
      state, rates, summary, earnings, prefs, boostModel, tier, lifetime, storageError, setCount, setCounts, setRate, patchBonus, patchBoost,
      patchRent, patchAtlasBucks, patchAds, patchSettings, patchCurrency, addCollection, updateCollection, removeCollection,
      importCollections, setScenarios, replaceState, resetAll,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const context = useContext(AppContext);
  if (!context) throw new Error("useApp must be used inside AppProvider");
  return context;
}
