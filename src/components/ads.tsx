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

export function AdsCard() {
  const { state, prefs, patchAds } = useApp();
  const { ads } = state;
  const max = adMaximum(ads, prefs.yearDays);

  const rows = [
    { label: "Per ad", max: max.reward },
    { label: "Per hour", max: max.perHour },
    { label: "Per day", max: max.perDay },
    { label: "Per week", max: max.perWeek },
    { label: "Per 30-day month", max: max.perMonth },
    { label: `Per ${prefs.yearDays}-day year`, max: max.perYear },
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
            <th className="table-head px-5 py-2 text-right font-normal">Maximum</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.label} className="border-b border-line last:border-0">
              <td className="px-5 py-2.5 text-[12px] text-muted">{row.label}</td>
              <td className="px-5 py-2.5 text-right font-mono text-[12.5px] tabular-nums text-fg">{ab(row.max)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}
