/** Game facts used by the calculator. Nothing else in the app hardcodes a rate, tier or duration. */

export type ParcelId = "common" | "rare" | "epic" | "legendary";

export const PARCEL_IDS: ParcelId[] = ["common", "rare", "epic", "legendary"];

export interface ParcelMeta {
  id: ParcelId;
  label: string;
  color: string;
}

export const PARCELS: ParcelMeta[] = [
  { id: "common", label: "Common", color: "#a1a1aa" },
  { id: "rare", label: "Rare", color: "#60a5fa" },
  { id: "epic", label: "Epic", color: "#a78bfa" },
  { id: "legendary", label: "Legendary", color: "#fbbf24" },
];

/** Atlas Earth's published base rent per parcel per second, as exact decimal strings. */
export const RATES: Record<ParcelId, string> = {
  common: "0.0000000011",
  rare: "0.00000000159",
  epic: "0.0000000022",
  legendary: "0.0000000044",
};

export interface BoostTierRow {
  /** First parcel count of the tier. */
  minParcels: number;
  multiplier: number;
}

/** United States ad boost by parcels owned: 30× up to 150 parcels, down to 2× from 1,501. */
export const US_BOOST_TIERS: BoostTierRow[] = [
  { minParcels: 1, multiplier: 30 },
  { minParcels: 151, multiplier: 20 },
  { minParcels: 221, multiplier: 15 },
  { minParcels: 291, multiplier: 12 },
  { minParcels: 366, multiplier: 10 },
  { minParcels: 436, multiplier: 8 },
  { minParcels: 546, multiplier: 7 },
  { minParcels: 626, multiplier: 6 },
  { minParcels: 731, multiplier: 5 },
  { minParcels: 876, multiplier: 4 },
  { minParcels: 1101, multiplier: 3 },
  { minParcels: 1501, multiplier: 2 },
];

export interface PassportTier {
  minBadges: number;
  percent: number;
}

/** Passport bonus by badges owned. It multiplies everything: 2× with +25% is 2.5×. */
export const PASSPORT_TIERS: PassportTier[] = [
  { minBadges: 0, percent: 0 },
  { minBadges: 1, percent: 5 },
  { minBadges: 11, percent: 10 },
  { minBadges: 31, percent: 15 },
  { minBadges: 61, percent: 20 },
  { minBadges: 101, percent: 25 },
];

/** During a Super Rent Boost event a running ad boost pays 50× instead of the regular boost. */
export const SRB_MULTIPLIER = 50;
/** Only this many parcels earn 50× during an SRB event; any parcels beyond it keep the regular boost. */
export const SRB_PARCEL_CAP = 150_000;
/** Length of one SRB event. Two a month is 64 SRB hours a month. */
export const SRB_EVENT_HOURS = 32;
export const MAX_SRB_EVENTS_PER_MONTH = 20;

/** Atlas Bucks: an ad can be watched every 20 minutes, and each one pays 2 Atlas Bucks (24 h = 72 ads = 144). */
export const AD_INTERVAL_MINUTES = 20;
export const ADS_PER_HOUR = 60 / AD_INTERVAL_MINUTES;
export const BUCKS_PER_AD = 2;

export const DEFAULTS = {
  /** Hours a day the player watches the Atlas Bucks ad whenever it is available. */
  bucksHoursPerDay: 24,
  /** Hours a day an ad boost is running: continuous by default (each ad adds an hour). */
  boostedHoursPerDay: 24,
  /** Two 32-hour events a month, boosted the whole time. */
  srbEventsPerMonth: 2,
} as const;

export const MAX_PARCELS = 10_000_000;

export const DURATION = {
  second: 1_000,
  hour: 3_600_000,
  day: 86_400_000,
} as const;

export const APP_VERSION = 4;
/** Kept from earlier versions so existing saves are found and migrated. */
export const STORAGE_KEY = "atlas-earth-dashboard:v1";
