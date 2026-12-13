/**
 * Saved state: defaults, and reading anything loaded from the browser. Saves from earlier versions
 * (v1, the first calculator, and v2, the multi-page dashboard) keep what the player entered.
 */
import { APP_VERSION, DEFAULTS, LOGIN_CYCLE_DAYS, MAX_BUCKS_GOAL, MAX_PARCELS, MAX_SRB_EVENTS_PER_MONTH, PARCEL_IDS } from "../config/game";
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

/** Turns whatever was saved into a valid state. Unreadable values fall back to defaults. */
export function sanitizeState(input: unknown): AppState {
  const raw = obj(input);
  const version = num(raw.version, 0);
  if (version === 1) return fromV1(raw);
  if (version === 2) return fromV2(raw);
  const base = createDefaultState();
  if (version === 3) return { ...fromV3(raw), version: APP_VERSION };
  if (version !== 4) return base;
  return {
    version: APP_VERSION,
    counts: readCounts(raw.counts),
    badges: readBadges(raw.badges),
    boostEnabled: bool(raw.boostEnabled, base.boostEnabled),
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
    boostedHoursPerDay: readHours(raw.boostedHoursPerDay, base.boostedHoursPerDay),
    srbEventsPerMonth: eventsFromOld(raw.srbEventsPerYear),
    bucksHoursPerDay: DEFAULTS.bucksHoursPerDay,
    ...bucksGoalDefaults(),
    srbActive: false,
    ...viewDefaults(),
    theme: readTheme(raw.theme),
  };
}
