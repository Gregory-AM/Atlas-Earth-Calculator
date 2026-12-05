import { Coins } from "lucide-react";
import { adMaximum } from "../lib/calc";
import { formatCount } from "../lib/money";
import { useApp } from "../lib/store";
import { Card, CardHeader, Select } from "./ui";

const COUNTRIES = [
  { value: "US", label: "United States" },
  { value: "OTHER", label: "Another supported country" },
];

const ab = (value: number) => `${formatCount(Math.round(value * 100) / 100)} AB`;

/** Hours of watching an ad every cooldown; under an hour reads in minutes. */
const duration = (hours: number) =>
  hours < 1
    ? `${formatCount(Math.round(hours * 60))} minute${Math.round(hours * 60) === 1 ? "" : "s"}`
    : `${formatCount(hours)} hour${hours === 1 ? "" : "s"}`;

export function AdsCard() {
  const { state, prefs, patchAds } = useApp();
  const { ads } = state;
  const max = adMaximum(ads, prefs.yearDays);

  const rows = [
    { label: "Per ad", max: max.reward, hours: ads.cooldownMinutes / 60 },
    { label: "Per hour", max: max.perHour, hours: 1 },
    { label: "Per day", max: max.perDay, hours: 24 },
    { label: "Per week", max: max.perWeek, hours: 24 * 7 },
    { label: "Per 30-day month", max: max.perMonth, hours: 24 * 30 },
    { label: `Per ${prefs.yearDays}-day year`, max: max.perYear, hours: 24 * prefs.yearDays },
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
            <th className="table-head px-5 py-2 text-right font-normal">Maximum (time to collect)</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.label} className="border-b border-line last:border-0">
              <td className="px-5 py-2.5 text-[12px] text-muted">{row.label}</td>
              <td className="px-5 py-2.5 text-right font-mono text-[12.5px] tabular-nums text-fg">
                {ab(row.max)} <span className="text-[11.5px] text-subtle">({duration(row.hours)})</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}
