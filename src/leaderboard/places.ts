/**
 * The places a leaderboard can be for. Atlas Earth names them with short slugs: the country as its ISO 3-letter code
 * ("usa"), a state or province by its postal code ("tx"), a city by its name with dashes ("cedar-park").
 */
import type { LeaderboardPlace } from "./types";

const pairs = (text: string) => text.split("|").map((p) => p.split(" ") as [string, string]);

/** [ISO 2-letter, ISO 3-letter], so a country can be named by the browser's own language data. */
const CODES = pairs("AF AFG|AL ALB|DZ DZA|AS ASM|AD AND|AO AGO|AI AIA|AG ATG|AR ARG|AM ARM|AW ABW|AU AUS|AT AUT|AZ AZE|BS BHS|BH BHR|BD BGD|BB BRB|BY BLR|BE BEL|BZ BLZ|BJ BEN|BM BMU|BT BTN|BO BOL|BA BIH|BW BWA|BR BRA|BN BRN|BG BGR|BF BFA|BI BDI|KH KHM|CM CMR|CA CAN|CV CPV|KY CYM|CF CAF|TD TCD|CL CHL|CN CHN|CO COL|KM COM|CG COG|CD COD|CR CRI|CI CIV|HR HRV|CU CUB|CW CUW|CY CYP|CZ CZE|DK DNK|DJ DJI|DM DMA|DO DOM|EC ECU|EG EGY|SV SLV|GQ GNQ|ER ERI|EE EST|SZ SWZ|ET ETH|FJ FJI|FI FIN|FR FRA|GF GUF|PF PYF|GA GAB|GM GMB|GE GEO|DE DEU|GH GHA|GI GIB|GR GRC|GL GRL|GD GRD|GP GLP|GU GUM|GT GTM|GG GGY|GN GIN|GW GNB|GY GUY|HT HTI|HN HND|HK HKG|HU HUN|IS ISL|IN IND|ID IDN|IR IRN|IQ IRQ|IE IRL|IM IMN|IL ISR|IT ITA|JM JAM|JP JPN|JE JEY|JO JOR|KZ KAZ|KE KEN|KI KIR|XK XKX|KW KWT|KG KGZ|LA LAO|LV LVA|LB LBN|LS LSO|LR LBR|LY LBY|LI LIE|LT LTU|LU LUX|MO MAC|MG MDG|MW MWI|MY MYS|MV MDV|ML MLI|MT MLT|MQ MTQ|MR MRT|MU MUS|YT MYT|MX MEX|MD MDA|MC MCO|MN MNG|ME MNE|MS MSR|MA MAR|MZ MOZ|MM MMR|NA NAM|NP NPL|NL NLD|NC NCL|NZ NZL|NI NIC|NE NER|NG NGA|KP PRK|MK MKD|MP MNP|NO NOR|OM OMN|PK PAK|PS PSE|PA PAN|PG PNG|PY PRY|PE PER|PH PHL|PL POL|PT PRT|PR PRI|QA QAT|RE REU|RO ROU|RU RUS|RW RWA|KN KNA|LC LCA|VC VCT|WS WSM|SM SMR|ST STP|SA SAU|SN SEN|RS SRB|SC SYC|SL SLE|SG SGP|SX SXM|SK SVK|SI SVN|SB SLB|SO SOM|ZA ZAF|KR KOR|SS SSD|ES ESP|LK LKA|SD SDN|SR SUR|SE SWE|CH CHE|SY SYR|TW TWN|TJ TJK|TZ TZA|TH THA|TL TLS|TG TGO|TO TON|TT TTO|TN TUN|TR TUR|TM TKM|TC TCA|UG UGA|UA UKR|AE ARE|GB GBR|US USA|UY URY|UZ UZB|VU VUT|VA VAT|VE VEN|VN VNM|VG VGB|VI VIR|YE YEM|ZM ZMB|ZW ZWE");

export interface Option {
  value: string;
  label: string;
}

const names = (() => {
  try {
    return new Intl.DisplayNames(["en"], { type: "region" });
  } catch {
    return null;
  }
})();

/** Every country, by name. `value` is the slug Atlas Earth uses. */
export const COUNTRIES: Option[] = CODES.map(([two, three]) => ({ value: three.toLowerCase(), label: names?.of(two) ?? two }))
  .filter((c) => c.label.length > 2)
  .sort((a, b) => a.label.localeCompare(b.label));

const byTwo = new Map(CODES.map(([two, three]) => [two.toLowerCase(), three.toLowerCase()]));
/** "us" → "usa" (null for a country this list does not know). */
export const countrySlug = (twoLetter: string): string | null => byTwo.get(twoLetter.toLowerCase()) ?? null;

const list = (text: string): Option[] => text.split("|").map((p) => ({ value: p.slice(0, 2).toLowerCase(), label: p.slice(3) }));

/** States and provinces Atlas Earth is known to list, for the countries where the codes are well known. Other countries type theirs. */
export const REGIONS: Record<string, Option[]> = {
  usa: list("AL Alabama|AK Alaska|AZ Arizona|AR Arkansas|CA California|CO Colorado|CT Connecticut|DE Delaware|DC District of Columbia|FL Florida|GA Georgia|HI Hawaii|ID Idaho|IL Illinois|IN Indiana|IA Iowa|KS Kansas|KY Kentucky|LA Louisiana|ME Maine|MD Maryland|MA Massachusetts|MI Michigan|MN Minnesota|MS Mississippi|MO Missouri|MT Montana|NE Nebraska|NV Nevada|NH New Hampshire|NJ New Jersey|NM New Mexico|NY New York|NC North Carolina|ND North Dakota|OH Ohio|OK Oklahoma|OR Oregon|PA Pennsylvania|RI Rhode Island|SC South Carolina|SD South Dakota|TN Tennessee|TX Texas|UT Utah|VT Vermont|VA Virginia|WA Washington|WV West Virginia|WI Wisconsin|WY Wyoming"),
  can: list("AB Alberta|BC British Columbia|MB Manitoba|NB New Brunswick|NL Newfoundland and Labrador|NS Nova Scotia|NT Northwest Territories|NU Nunavut|ON Ontario|PE Prince Edward Island|QC Quebec|SK Saskatchewan|YT Yukon"),
};

/** "Cedar Park" → "cedar-park". */
export const slugify = (text: string): string =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);

/** "cedar-park" → "Cedar Park"; "tx" → "TX". */
export const titleOf = (slug: string): string => (slug.length <= 3 ? slug.toUpperCase() : slug.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()));

export const countryName = (slug: string): string => COUNTRIES.find((c) => c.value === slug)?.label ?? titleOf(slug);
export const regionName = (country: string, slug: string): string => REGIONS[country]?.find((r) => r.value === slug)?.label ?? titleOf(slug);

const KEY = "ae-lb-place";
export function savedPlace(fallback: Required<LeaderboardPlace>): Required<LeaderboardPlace> {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<LeaderboardPlace> | null;
    const ok = (s: unknown): s is string => typeof s === "string" && /^[a-z0-9-]{1,60}$/.test(s);
    if (v && ok(v.country) && ok(v.state) && ok(v.city)) return { country: v.country, state: v.state, city: v.city };
  } catch {
    // Nothing saved yet.
  }
  return fallback;
}
export function rememberPlace(place: Required<LeaderboardPlace>): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(place));
  } catch {
    // Storage blocked: the choice just lasts until the page closes.
  }
}

/** Which country, state and city a spot on the map is in, from OpenStreetMap's reverse search (asked only when the player presses the button). */
export async function placeAt(lat: number, lng: number): Promise<Required<LeaderboardPlace> | null> {
  const response = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=12&addressdetails=1&lat=${lat.toFixed(4)}&lon=${lng.toFixed(4)}`, { headers: { accept: "application/json" } });
  if (!response.ok) return null;
  const a = ((await response.json()) as { address?: Record<string, string> }).address;
  if (!a?.country_code) return null;
  const country = countrySlug(a.country_code);
  if (!country) return null;
  const lvl4 = a["ISO3166-2-lvl4"]?.split("-")[1];
  const state = lvl4 ? lvl4.toLowerCase() : slugify(a.state ?? a.region ?? "");
  const city = slugify(a.city ?? a.town ?? a.village ?? a.municipality ?? a.hamlet ?? a.suburb ?? "");
  return { country, state, city };
}
