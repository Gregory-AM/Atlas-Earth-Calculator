import { Coins } from "lucide-react";
import { adMaximum, periods } from "../lib/calc";
import { formatCount } from "../lib/money";
import { useApp } from "../lib/store";
import { Card, CardHeader, Select } from "./ui";

const COUNTRIES = [
  { value: "US", label: "United States" },
  { value: "OTHER", label: "Another supported country" },
];

/** A parcel always costs 100 Atlas Bucks. */
const PARCEL_PRICE = 100;

/** Whole parcels only: you can't buy part of one. */
const parcels = (bucks: number) => formatCount(Math.floor(bucks / PARCEL_PRICE));

const ab = (value: number) => `${formatCount(Math.round(value * 100) / 100)} AB`;

/** Hours of watching an ad every cooldown; under an hour reads in minutes. */
const duration = (hours: number) =>
  hours < 1
    ? `${formatCount(Math.round(hours * 60))} minute${Math.round(hours * 60) === 1 ? "" : "s"}`
    : `${formatCount(hours)} hour${hours === 1 ? "" : "s"}`;

export function AdsCard() {
  const { state, prefs, patchAds } = useApp();
  const { ads } = state;
  const max = adMaximum(ads, prefs);
  // Same month and year labels and lengths as the rent table, e.g. "Per month (December, 31 days)".
  const lengths = Object.fromEntries(periods(prefs).map((period) => [period.id, period]));

  const rows = [
    { label: "Per ad", max: max.reward, hours: ads.cooldownMinutes / 60 },
    { label: "Per hour", max: max.perHour, hours: 1 },
    { label: "Per day", max: max.perDay, hours: 24 },
    { label: "Per week", max: max.perWeek, hours: 24 * 7 },
    { label: lengths.month.label, max: max.perMonth, hours: lengths.month.seconds / 3600 },
    { label: lengths.year.label, max: max.perYear, hours: lengths.year.seconds / 3600 },
  ];

  return (
    <Card>
      <CardHeader
        icon={<Coins className="size-3.5 text-accent" />}
        title="Free Atlas Bucks"
        subtitle={`Ads in the Earn section pay ${ab(max.reward)} each, one every ${formatCount(ads.cooldownMinutes)} minutes (${formatCount(max.adsPerHour)} an hour, ${formatCount(max.adsPerDay)} a day at most).`}
      />
      <div className="px-5 py-4">
        <Select
          label="Your country"
          value={ads.country}
          onChange={(country) => patchAds({ country: country === "OTHER" ? "OTHER" : "US" })}
          options={COUNTRIES}
          className="sm:max-w-[50%]"
        />
      </div>
      <table className="w-full">
        <thead>
          <tr className="border-y border-line">
            <th className="table-head px-5 py-2 text-left font-normal">Period</th>
            <th className="table-head px-3 py-2 text-right font-normal">
              Maximum <span className="whitespace-nowrap">(time to collect)</span>
            </th>
            <th className="table-head px-5 py-2 text-right font-normal">
              Parcels <span className="whitespace-nowrap">({PARCEL_PRICE} AB each)</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.label} className="border-b border-line last:border-0">
              <td className="px-5 py-2.5 text-[12px] text-muted">{row.label}</td>
              <td className="px-3 py-2.5 text-right font-mono text-[12.5px] tabular-nums text-fg">
                <span className="whitespace-nowrap">{ab(row.max)}</span>{" "}
                <span className="block whitespace-nowrap text-[11px] text-subtle sm:inline">({duration(row.hours)})</span>
              </td>
              <td className="px-5 py-2.5 text-right font-mono text-[12.5px] tabular-nums text-accent">{parcels(row.max)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}
