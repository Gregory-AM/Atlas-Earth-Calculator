/** Atlas Bucks from watching the ad: one every 20 minutes you are watching, 2 Atlas Bucks each. */
import { ADS_PER_HOUR, BUCKS_PER_AD } from "../config/game";

export interface BucksResult {
  adsPerDay: number;
  day: number;
  week: number;
  month: number;
  year: number;
}

/** Whole ads only: a part-hour counts the ads that fit in it. */
export function bucksFor(hoursPerDay: number, monthDays: number, yearDays = 365): BucksResult {
  const adsPerDay = Math.floor(Math.max(0, hoursPerDay) * ADS_PER_HOUR + 1e-9);
  const day = adsPerDay * BUCKS_PER_AD;
  return { adsPerDay, day, week: day * 7, month: day * monthDays, year: day * yearDays };
}
