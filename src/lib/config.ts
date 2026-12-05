export type ParcelId = "common" | "rare" | "epic" | "legendary";

export interface ParcelMeta {
  id: ParcelId;
  label: string;
  /** Shorthand used in dense layouts. */
  short: string;
  /** Chart colour. */
  color: string;
}

/**
 * Game facts. These are the documented Atlas Earth base rates per second and
 * the boost cap; they are defaults, kept separate from user configuration so
 * they can be updated when the economy changes.
 */
export const DEFAULT_RATES: Record<ParcelId, string> = {
  common: "0.0000000011",
  rare: "0.0000000016",
  epic: "0.0000000022",
  legendary: "0.0000000044",
};

/** Documented constraint: one rent boost runs for at most six hours. */
export const BOOST_MAX_HOURS = 6;

export const PARCEL_IDS: ParcelId[] = ["common", "rare", "epic", "legendary"];

export const PARCELS: ParcelMeta[] = [
  { id: "common", label: "Common", short: "C", color: "#8b8b96" },
  { id: "rare", label: "Rare", short: "R", color: "#5b9cf0" },
  { id: "epic", label: "Epic", short: "E", color: "#a688f5" },
  { id: "legendary", label: "Legendary", short: "L", color: "#e9b949" },
];

export const PARCEL_MAP: Record<ParcelId, ParcelMeta> = PARCELS.reduce(
  (accumulator, parcel) => {
    accumulator[parcel.id] = parcel;
    return accumulator;
  },
  {} as Record<ParcelId, ParcelMeta>,
);

/** Time bases used by every period calculation. */
export const DURATIONS = {
  minute: 60,
  hour: 3_600,
  day: 86_400,
  week: 604_800,
} as const;

export interface CurrencyOption {
  code: string;
  symbol: string;
  label: string;
}

export const CURRENCY_OPTIONS: CurrencyOption[] = [
  { code: "USD", symbol: "$", label: "US Dollar" },
  { code: "EUR", symbol: "€", label: "Euro" },
  { code: "GBP", symbol: "£", label: "Pound Sterling" },
  { code: "CAD", symbol: "C$", label: "Canadian Dollar" },
  { code: "AUD", symbol: "A$", label: "Australian Dollar" },
  { code: "BRL", symbol: "R$", label: "Brazilian Real" },
  { code: "INR", symbol: "₹", label: "Indian Rupee" },
  { code: "JPY", symbol: "¥", label: "Japanese Yen" },
];

export const APP_VERSION = 1;
export const STORAGE_KEY = "atlas-earth-dashboard:v1";
