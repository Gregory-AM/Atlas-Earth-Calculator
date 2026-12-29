/** Game facts used by the calculator. Nothing else in the app hardcodes a rate, tier or duration. */

export type ParcelId = "common" | "rare" | "epic" | "legendary";

export const PARCEL_IDS: ParcelId[] = ["common", "rare", "epic", "legendary"];

export interface ParcelMeta {
  id: ParcelId;
  label: string;
  color: string;
}

export const PARCELS: ParcelMeta[] = [
  { id: "common", label: "Common", color: "#22c55e" },
  { id: "rare", label: "Rare", color: "#3b82f6" },
  { id: "epic", label: "Epic", color: "#a855f7" },
  { id: "legendary", label: "Legendary", color: "#fbbf24" },
];

/** Atlas Earth's published base rent per parcel per second, as exact decimal strings. */
export const RATES: Record<ParcelId, string> = {
  common: "0.0000000011",
  rare: "0.0000000016",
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

/**
 * Ad boost tiers by location. Atlas Earth uses 8 shared regional tables covering 31 countries.
 * The US ladder is the most generous; every other region starts at 20× or lower.
 */
export const BOOST_REGIONS: { id: string; label: string; short: string; tiers: BoostTierRow[] }[] = [
  { id: "US", label: "United States", short: "US", tiers: US_BOOST_TIERS },
  {
    id: "CA",
    label: "Canada, UK, Australia, Ireland, New Zealand, South Africa",
    short: "Canada & UK group",
    tiers: [
      { minParcels: 1, multiplier: 20 },
      { minParcels: 61, multiplier: 15 },
      { minParcels: 101, multiplier: 10 },
      { minParcels: 151, multiplier: 8 },
      { minParcels: 181, multiplier: 7 },
      { minParcels: 221, multiplier: 6 },
      { minParcels: 251, multiplier: 5 },
      { minParcels: 301, multiplier: 4 },
      { minParcels: 351, multiplier: 3 },
      { minParcels: 451, multiplier: 2 },
    ],
  },
  {
    id: "MX",
    label: "Mexico",
    short: "Mexico",
    tiers: [
      { minParcels: 1, multiplier: 20 },
      { minParcels: 51, multiplier: 15 },
      { minParcels: 86, multiplier: 12 },
      { minParcels: 101, multiplier: 8 },
      { minParcels: 141, multiplier: 7 },
      { minParcels: 176, multiplier: 5 },
      { minParcels: 226, multiplier: 4 },
      { minParcels: 301, multiplier: 3 },
      { minParcels: 401, multiplier: 2 },
    ],
  },
  {
    id: "EU",
    label: "Germany, France, Netherlands, Spain, Italy, Portugal",
    short: "Germany & France group",
    tiers: [
      { minParcels: 1, multiplier: 20 },
      { minParcels: 71, multiplier: 15 },
      { minParcels: 101, multiplier: 10 },
      { minParcels: 136, multiplier: 8 },
      { minParcels: 171, multiplier: 7 },
      { minParcels: 201, multiplier: 6 },
      { minParcels: 251, multiplier: 5 },
      { minParcels: 301, multiplier: 4 },
      { minParcels: 351, multiplier: 3 },
      { minParcels: 401, multiplier: 2 },
    ],
  },
  {
    id: "ASIA",
    label: "Japan, South Korea, Singapore, UAE, Switzerland",
    short: "Japan & Korea group",
    tiers: [
      { minParcels: 1, multiplier: 20 },
      { minParcels: 51, multiplier: 15 },
      { minParcels: 71, multiplier: 12 },
      { minParcels: 106, multiplier: 8 },
      { minParcels: 131, multiplier: 7 },
      { minParcels: 151, multiplier: 6 },
      { minParcels: 176, multiplier: 5 },
      { minParcels: 201, multiplier: 4 },
      { minParcels: 226, multiplier: 3 },
      { minParcels: 301, multiplier: 2 },
    ],
  },
  {
    id: "BR",
    label: "Brazil",
    short: "Brazil",
    tiers: [
      { minParcels: 1, multiplier: 20 },
      { minParcels: 61, multiplier: 15 },
      { minParcels: 76, multiplier: 12 },
      { minParcels: 101, multiplier: 10 },
      { minParcels: 121, multiplier: 8 },
      { minParcels: 151, multiplier: 6 },
      { minParcels: 201, multiplier: 5 },
      { minParcels: 251, multiplier: 4 },
      { minParcels: 301, multiplier: 3 },
      { minParcels: 401, multiplier: 2 },
    ],
  },
  {
    id: "NORDIC",
    label: "Sweden, Finland, Austria, Taiwan, Norway, Denmark, Belgium",
    short: "Sweden & Nordic group",
    tiers: [
      { minParcels: 1, multiplier: 15 },
      { minParcels: 31, multiplier: 12 },
      { minParcels: 51, multiplier: 8 },
      { minParcels: 71, multiplier: 5 },
      { minParcels: 106, multiplier: 4 },
      { minParcels: 131, multiplier: 3 },
      { minParcels: 151, multiplier: 2 },
    ],
  },
  {
    id: "EE",
    label: "Poland, Thailand, Slovakia, Philippines",
    short: "Poland & Philippines group",
    tiers: [
      { minParcels: 1, multiplier: 8 },
      { minParcels: 31, multiplier: 6 },
      { minParcels: 51, multiplier: 4 },
      { minParcels: 71, multiplier: 3 },
      { minParcels: 106, multiplier: 2 },
    ],
  },
];

/** The tier table for a location. Unknown ids fall back to the US table. */
export function boostTiersFor(regionId: string): BoostTierRow[] {
  return (BOOST_REGIONS.find((region) => region.id === regionId) ?? BOOST_REGIONS[0]).tiers;
}

/** The location entry for an id. */
export function boostRegionFor(regionId: string) {
  return BOOST_REGIONS.find((region) => region.id === regionId) ?? BOOST_REGIONS[0];
}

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

/**
 * Daily login bonus in Atlas Bucks: a normal day, and the milestone days of a 90-day cycle. Explorer Club pays the
 * free reward and the club's bonus together, so its daily total is 1 + 90 = 91 AB, and a milestone day pays the
 * free milestone plus the club's milestone bonus.
 */
export const LOGIN_CYCLE_DAYS = 90;
const EXPLORER_DAILY = 90;
export const LOGIN_BASE = { free: 1, explorer: 1 + EXPLORER_DAILY } as const;
export const LOGIN_MILESTONES: { day: number; free: number; explorer: number }[] = [
  { day: 7, free: 8, explorer: 8 + 180 },
  { day: 14, free: 25, explorer: 25 + 325 },
  { day: 30, free: 50, explorer: 50 + 500 },
  { day: 60, free: 80, explorer: 80 + 650 },
  { day: 90, free: 200, explorer: 200 + 1200 },
];
/** Atlas Bucks per $1: 25 normally, 33 after the last Thursday SRB event of a month, 40 after it in December. */
export const BUCKS_RATE = { base: 25, monthEnd: 33, december: 40 } as const;
/** A parcel costs 100 Atlas Bucks in the game. */
export const PARCEL_PRICE_AB = 100;
/** Long-run average Atlas Bucks per wheel spin (community-tracked data; a single spin is random). */
export const WHEEL_SPIN_AB_AVG = 1.89;
/** Atlas Bucks paid by one ad, by region: 2 in the United States, 1 elsewhere. */
export const AD_BUCK_VALUE = { us: 2, international: 1 } as const;
export const MAX_BUCKS_GOAL = 1_000_000;

export interface BucksPack {
  bucks: number;
  /** Price in US dollars. */
  price: number;
}

/** Atlas Bucks packs sold on the Atlas Earth website (the in-app store sells different amounts), smallest first. */
export const BUCKS_PACKS: BucksPack[] = [
  { bucks: 110, price: 4.99 },
  { bucks: 990, price: 39.99 },
  { bucks: 2_550, price: 99.99 },
  { bucks: 5_150, price: 199.99 },
  { bucks: 12_900, price: 499.99 },
  { bucks: 26_000, price: 999.99 },
  { bucks: 54_000, price: 1_999 },
  { bucks: 140_000, price: 4_999.99 },
  { bucks: 290_000, price: 9_999.99 },
];

export const DEFAULTS = {
  /** Hours a day the player watches the Atlas Bucks ad whenever it is available. */
  bucksHoursPerDay: 24,
  bucksGoal: 500,
  /** Atlas Bucks the player already has. */
  bucksOwned: 0,
  explorerClub: false,
  /** Day of the 90-day login cycle the player is on today. */
  loginDay: 1,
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

export const APP_VERSION = 5;
/** Kept from earlier versions so existing saves are found and migrated. */
export const STORAGE_KEY = "atlas-earth-dashboard:v1";
