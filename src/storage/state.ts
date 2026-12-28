/**
 * Saved state: defaults, and reading anything loaded from the browser. Saves from earlier versions
 * (v1, the first calculator, and v2, the multi-page dashboard) keep what the player entered.
 */
import { APP_VERSION, BOOST_REGIONS, DEFAULTS, LOGIN_CYCLE_DAYS, MAX_BUCKS_GOAL, MAX_PARCELS, MAX_SRB_EVENTS_PER_MONTH, PARCEL_IDS } from "../config/game";
import { emptyCounts } from "../engine/rent";
import type { AppState, Counts } from "../models/types";

type Raw = Record<string, unknown>;

const obj = (value: unknown): Raw => (value && typeof value === "object" && !Array.isArray(value) ? (value as Raw) : {});
const num = (value: unknown, fallback: number, min = -Infinity, max = Infinity): number => {
  const n = typeof value === "string" && value.trim() !== "" ? Number(value) : value;
  return typeof n === "number" && Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};
const bool = (value: unknown, fallback: boolean): boolean => (typeof value === "boolean" ? value : fallback);

export function createDefaultState(): AppState {
  return {
    version: APP_VERSION,
    counts: emptyCounts(),
    badges: 0,
    boostEnabled: true,
    boostRegion: "US",
    boostedHoursPerDay: DEFAULTS.boostedHoursPerDay,
    srbEventsPerMonth: DEFAULTS.srbEventsPerMonth,
    bucksHoursPerDay: DEFAULTS.bucksHoursPerDay,
    ...bucksGoalDefaults(),
    srbActive: false,
    ...viewDefaults(),
    theme: "dark",
  };
}

const viewDefaults = () => ({ period: "day" as AppState["period"], span: "event" as AppState["span"] });
const PERIODS_OK = ["second", "hour", "day", "week", "month", "year"];
const SPANS_OK = ["hour", "day", "event"];
const readPeriod = (value: unknown): AppState["period"] => (PERIODS_OK.includes(value as string) ? (value as AppState["period"]) : "day");
const readSpan = (value: unknown): AppState["span"] => (SPANS_OK.includes(value as string) ? (value as AppState["span"]) : "event");

const bucksGoalDefaults = () => ({ bucksGoal: DEFAULTS.bucksGoal, bucksOwned: DEFAULTS.bucksOwned, explorerClub: DEFAULTS.explorerClub as boolean, loginDay: DEFAULTS.loginDay });

function readCounts(value: unknown): Counts {
  const raw = obj(value);
  const counts = emptyCounts();
  for (const id of PARCEL_IDS) counts[id] = Math.floor(num(raw[id], 0, 0, MAX_PARCELS));
  return counts;
}

const readBadges = (value: unknown) => Math.floor(num(value, 0, 0, 1_000_000));
const readHours = (value: unknown, fallback: number) => num(value, fallback, 0, 24);
const readEvents = (value: unknown) => Math.floor(num(value, DEFAULTS.srbEventsPerMonth, 0, MAX_SRB_EVENTS_PER_MONTH));
/** Earlier saves counted SRB events a year with partial boosting. Events are now 2 a month, fully boosted; 0 stays off. */
const eventsFromOld = (perYear: unknown) => (num(perYear, 1) === 0 ? 0 : DEFAULTS.srbEventsPerMonth);
const readTheme = (value: unknown): AppState["theme"] => (value === "light" ? "light" : "dark");
const readRegion = (value: unknown): string => (typeof value === "string" && BOOST_REGIONS.some((region) => region.id === value) ? value : "US");

/** Two-letter country code → boost region id. */
const COUNTRY_REGION: Record<string, string> = {
  US: "US",
  CA: "CA", GB: "CA", AU: "CA", IE: "CA", NZ: "CA", ZA: "CA",
  MX: "MX",
  DE: "EU", FR: "EU", NL: "EU", ES: "EU", IT: "EU", PT: "EU",
  JP: "ASIA", KR: "ASIA", SG: "ASIA", AE: "ASIA", CH: "ASIA",
  BR: "BR",
  SE: "NORDIC", FI: "NORDIC", AT: "NORDIC", TW: "NORDIC", NO: "NORDIC", DK: "NORDIC", BE: "NORDIC",
  PL: "EE", TH: "EE", SK: "EE", PH: "EE",
};

/** Timezone → boost region id, used when the browser language does not name a country. */
const ZONE_REGION: Record<string, string> = {
  "America/Toronto": "CA", "America/Vancouver": "CA", "America/Edmonton": "CA", "America/Winnipeg": "CA",
  "America/Halifax": "CA", "America/St_Johns": "CA", "America/Regina": "CA", "America/Moncton": "CA",
  "America/Whitehorse": "CA", "America/Yellowknife": "CA", "America/Iqaluit": "CA",
  "Europe/London": "CA", "Europe/Dublin": "CA", "Africa/Johannesburg": "CA",
  "Pacific/Auckland": "CA", "Australia/Sydney": "CA", "Australia/Melbourne": "CA", "Australia/Brisbane": "CA",
  "Australia/Perth": "CA", "Australia/Adelaide": "CA", "Australia/Hobart": "CA", "Australia/Darwin": "CA",
  "America/Mexico_City": "MX", "America/Cancun": "MX", "America/Tijuana": "MX", "America/Monterrey": "MX",
  "America/Merida": "MX", "America/Chihuahua": "MX", "America/Hermosillo": "MX",
  "Europe/Berlin": "EU", "Europe/Paris": "EU", "Europe/Amsterdam": "EU", "Europe/Madrid": "EU",
  "Europe/Rome": "EU", "Europe/Lisbon": "EU", "Europe/Luxembourg": "EU", "Europe/Monaco": "EU",
  "Asia/Tokyo": "ASIA", "Asia/Seoul": "ASIA", "Asia/Singapore": "ASIA", "Asia/Dubai": "ASIA", "Europe/Zurich": "ASIA",
  "America/Sao_Paulo": "BR", "America/Bahia": "BR", "America/Fortaleza": "BR", "America/Recife": "BR",
  "America/Manaus": "BR", "America/Belem": "BR", "America/Cuiaba": "BR", "America/Campo_Grande": "BR",
  "Europe/Stockholm": "NORDIC", "Europe/Helsinki": "NORDIC", "Europe/Vienna": "NORDIC", "Europe/Oslo": "NORDIC",
  "Europe/Copenhagen": "NORDIC", "Europe/Brussels": "NORDIC", "Asia/Taipei": "NORDIC",
  "Europe/Warsaw": "EE", "Asia/Bangkok": "EE", "Europe/Bratislava": "EE", "Asia/Manila": "EE",
};

/**
 * Best guess at the visitor's boost region from the browser: the language's country first,
 * then the timezone. Falls back to the US table when neither is known.
 */
export function detectBoostRegion(): string {
  if (typeof navigator === "undefined") return "US";
  const languages = navigator.languages && navigator.languages.length > 0 ? navigator.languages : [navigator.language];
  for (const language of languages) {
    const match = /[-_]([A-Za-z]{2})(?:$|[-_])/.exec(language);
    const region = match ? COUNTRY_REGION[match[1].toUpperCase()] : undefined;
    if (region) return region;
  }
  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (zone) {
      if (ZONE_REGION[zone]) return ZONE_REGION[zone];
      const area = Object.keys(ZONE_REGION).find((key) => key.startsWith(`${zone.split("/")[0]}/`));
      if (area && zone.startsWith("Australia/")) return "CA";
    }
  } catch {
    // No timezone data: keep the US table.
  }
  return "US";
}

/** Turns whatever was saved into a valid state. Unreadable values fall back to defaults. */
export function sanitizeState(input: unknown): AppState {
  const raw = obj(input);
  const version = num(raw.version, 0);
  if (version === 1) return fromV1(raw);
  if (version === 2) return fromV2(raw);
  const base = createDefaultState();
  if (version === 3) return { ...fromV3(raw), version: APP_VERSION };
  if (version !== 4 && version !== 5) return base;
  return {
    version: APP_VERSION,
    counts: readCounts(raw.counts),
    badges: readBadges(raw.badges),
    boostEnabled: bool(raw.boostEnabled, base.boostEnabled),
    boostRegion: readRegion(raw.boostRegion),
    boostedHoursPerDay: readHours(raw.boostedHoursPerDay, base.boostedHoursPerDay),
    srbEventsPerMonth: readEvents(raw.srbEventsPerMonth),
    bucksHoursPerDay: readHours(raw.bucksHoursPerDay, base.bucksHoursPerDay),
    bucksGoal: Math.floor(num(raw.bucksGoal, base.bucksGoal, 1, MAX_BUCKS_GOAL)),
    bucksOwned: Math.floor(num(raw.bucksOwned, base.bucksOwned, 0, MAX_BUCKS_GOAL)),
    explorerClub: bool(raw.explorerClub, base.explorerClub),
    loginDay: Math.floor(num(raw.loginDay, base.loginDay, 1, LOGIN_CYCLE_DAYS)),
    srbActive: bool(raw.srbActive, false),
    period: readPeriod(raw.period),
    span: readSpan(raw.span),
    theme: readTheme(raw.theme),
  };
}

/** Any boost typed in v1 or v2 is dropped: the boost now always follows the parcel count. */
function fromV1(raw: Raw): AppState {
  const portfolio = obj(raw.portfolio);
  const boost = obj(raw.boost);
  return {
    version: APP_VERSION,
    counts: readCounts(portfolio.counts),
    badges: readBadges(obj(portfolio.bonus).badges),
    boostEnabled: bool(boost.enabled, false),
    boostRegion: "US",
    boostedHoursPerDay: readHours(boost.hoursPerDay, 24),
    srbEventsPerMonth: eventsFromOld(boost.eventsPerYear),
    bucksHoursPerDay: DEFAULTS.bucksHoursPerDay,
    ...bucksGoalDefaults(),
    srbActive: false,
    ...viewDefaults(),
    theme: readTheme(obj(raw.settings).theme),
  };
}

function fromV2(raw: Raw): AppState {
  const portfolio = obj(raw.portfolio);
  const boost = obj(raw.boost);
  const srb = obj(raw.srb);
  return {
    version: APP_VERSION,
    counts: readCounts(portfolio.counts),
    badges: readBadges(portfolio.badges),
    boostEnabled: num(boost.boostedHoursPerDay, DEFAULTS.boostedHoursPerDay) > 0,
    boostRegion: "US",
    boostedHoursPerDay: readHours(boost.boostedHoursPerDay, DEFAULTS.boostedHoursPerDay) || DEFAULTS.boostedHoursPerDay,
    srbEventsPerMonth: bool(srb.enabled, true) ? eventsFromOld(srb.eventsPerYear) : 0,
    bucksHoursPerDay: DEFAULTS.bucksHoursPerDay,
    ...bucksGoalDefaults(),
    srbActive: false,
    ...viewDefaults(),
    theme: readTheme(obj(raw.settings).theme),
  };
}

function fromV3(raw: Raw): AppState {
  const base = createDefaultState();
  return {
    version: APP_VERSION,
    counts: readCounts(raw.counts),
    badges: readBadges(raw.badges),
    boostEnabled: bool(raw.boostEnabled, base.boostEnabled),
    boostRegion: "US",
    boostedHoursPerDay: readHours(raw.boostedHoursPerDay, base.boostedHoursPerDay),
    srbEventsPerMonth: eventsFromOld(raw.srbEventsPerYear),
    bucksHoursPerDay: DEFAULTS.bucksHoursPerDay,
    ...bucksGoalDefaults(),
    srbActive: false,
    ...viewDefaults(),
    theme: readTheme(raw.theme),
  };
}
