/**
 * The homepage. An editorial layout: a sharp product panel that previews the rent, Atlas Bucks and map tools,
 * a numbered index of every tool, then a section each for the map and the Atlas Bucks calculator, the method,
 * the FAQ and a closing call to action. The nav and footer are shared by every page.
 */
import {
  ArrowRight,
  ArrowUpRight,
  Calculator,
  Coins,
  Compass,
  Gauge,
  Gift,
  Grid3x3,
  Hash,
  Lock,
  MapPin,
  Moon,
  Search,
  Sparkles,
  Stamp,
  Sun,
  Target,
  TrendingUp,
  Trophy,
} from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import {
  AD_INTERVAL_MINUTES,
  BUCKS_PER_AD,
  LOGIN_BASE,
  LOGIN_CYCLE_DAYS,
  PARCELS,
  PASSPORT_TIERS,
  RATES,
  SRB_EVENT_HOURS,
  SRB_MULTIPLIER,
  SRB_PARCEL_CAP,
  US_BOOST_TIERS,
} from "../config/game";
import { calculate, MONTH_DAYS, type Results } from "../engine";
import { bucksFor, daysToBucks, project } from "../engine/bucks";
import type { AppState, Counts } from "../models/types";
import { formatAmount, formatCount, formatMultiplier } from "../utilities/money";
import { AccountButton } from "./account";
import { SignInNote } from "./sign-in";
import { Amount, IconButton, cx } from "./ui";

const TOP_PASSPORT = PASSPORT_TIERS[PASSPORT_TIERS.length - 1].percent;

/** Each tool has its own page. */
export const CALCULATOR_URL = "/calculator/";
export const BUCKS_URL = "/bucks/";
export const RATES_URL = "/rates/";
export const MAP_URL = "/map/";

export type Page = "home" | "calculator" | "bucks" | "rates" | "map";

export const PAGES: { page: Page; href: string; label: string; short: string }[] = [
  { page: "home", href: "/", label: "Home", short: "Home" },
  { page: "calculator", href: CALCULATOR_URL, label: "Rent calculator", short: "Rent" },
  { page: "bucks", href: BUCKS_URL, label: "Atlas Bucks", short: "Bucks" },
  { page: "map", href: MAP_URL, label: "Map", short: "Map" },
  { page: "rates", href: RATES_URL, label: "Rates & tiers", short: "Rates" },
];

/** Homepage sections, shown in the nav on the homepage only. */
export const NAV_LINKS = [
  { href: "#rent", label: "Rent" },
  { href: "#bucks", label: "Atlas Bucks" },
  { href: "#map", label: "Map" },
  { href: "#how-it-works", label: "Method" },
  { href: "#faq", label: "FAQ" },
];

/* ------------------------------------------------------------- primitives */

/** A small monospaced label that opens a section. */
function Label({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cx("font-mono text-[10.5px] uppercase tracking-[0.18em] text-subtle", className)}>{children}</p>;
}

function SectionHeading({ index, label, title, intro }: { index?: string; label: string; title: ReactNode; intro?: ReactNode }) {
  return (
    <div className="max-w-[620px]">
      <div className="flex items-center gap-3">
        {index ? <span className="font-mono text-[10.5px] tabular text-subtle">{index}</span> : null}
        <span className="h-px w-5 bg-line-strong" />
        <Label>{label}</Label>
      </div>
      <h2 className="mt-5 text-[28px] font-semibold leading-[1.08] tracking-[-0.045em] text-fg sm:text-[38px]">{title}</h2>
      {intro ? <p className="mt-4 text-[14.5px] leading-[1.7] text-muted">{intro}</p> : null}
    </div>
  );
}

export function PrimaryLink({ href, children, className, ...rest }: { href: string; children: ReactNode; className?: string } & { "aria-label"?: string }) {
  return (
    <a
      href={href}
      {...rest}
      className={cx(
        "group inline-flex h-11 items-center justify-center gap-2 rounded-[7px] bg-fg px-5 text-[13.5px] font-semibold text-[var(--c-canvas)] transition-opacity duration-150 hover:opacity-88 focus-visible:ring-2 focus-visible:ring-accent/50 focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--c-canvas)] focus-visible:outline-none",
        className,
      )}
    >
      {children}
    </a>
  );
}

export function SecondaryLink({ href, children, className }: { href: string; children: ReactNode; className?: string }) {
  return (
    <a
      href={href}
      className={cx(
        "inline-flex h-11 items-center justify-center gap-2 rounded-[7px] px-5 text-[13.5px] font-semibold text-fg shadow-[inset_0_0_0_1px_var(--c-line-strong)] transition-colors duration-150 hover:bg-elevated focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none",
        className,
      )}
    >
      {children}
    </a>
  );
}

/** A quiet inline link, used where a button would shout. */
function TextLink({ href, children, tone }: { href: string; children: ReactNode; tone?: "accent" | "gold" }) {
  return (
    <a
      href={href}
      className={cx(
        "group inline-flex items-center gap-1.5 text-[12.5px] font-semibold transition-opacity hover:opacity-75",
        tone === "gold" ? "text-gold" : "text-accent",
      )}
    >
      {children}
      <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
    </a>
  );
}

export function IconTile({ children, tone }: { children: ReactNode; tone?: "accent" | "gold" }) {
  return (
    <span
      className={cx(
        "grid size-9 shrink-0 place-items-center rounded-[8px] shadow-[inset_0_0_0_1px_var(--c-line)] [&>svg]:size-[16px] [&>svg]:stroke-[1.6]",
        tone === "gold" ? "bg-gold-soft text-gold" : tone === "accent" ? "bg-accent-soft text-accent" : "bg-elevated text-muted",
      )}
    >
      {children}
    </span>
  );
}

/* ------------------------------------------------------------- nav */

export function SiteNav({ page, dark, onToggleTheme }: { page: Page; dark: boolean; onToggleTheme: () => void }) {
  return (
    <header className="sticky top-0 z-30 bg-[color-mix(in_oklab,var(--c-canvas)_78%,transparent)] backdrop-blur-xl backdrop-saturate-150">
      <div className="mx-auto flex h-16 w-full max-w-[1160px] items-center justify-between gap-6 px-5 sm:px-8">
        <a href={page === "home" ? "#top" : "/"} className="flex items-center gap-2.5">
          <img src="/favicon.svg" alt="" width={30} height={30} className="size-[30px]" />
          <span className="leading-none">
            <span className="block text-[14.5px] font-semibold tracking-[-0.025em] text-fg">Atlas Earth Calculator</span>
            <span className="mt-1.5 block font-mono text-[9.5px] uppercase tracking-[0.2em] text-subtle">Rent · Bucks · Map</span>
          </span>
        </a>
        <nav aria-label="Pages" className="hidden items-center gap-7 md:flex">
          {page === "home"
            ? NAV_LINKS.map((link) => (
                <a key={link.href} href={link.href} className="text-[13px] font-medium text-muted transition-colors hover:text-fg">
                  {link.label}
                </a>
              ))
            : PAGES.filter((item) => item.page !== "home").map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  aria-current={page === item.page ? "page" : undefined}
                  className={cx("text-[13px] font-medium transition-colors", page === item.page ? "text-fg" : "text-muted hover:text-fg")}
                >
                  {item.label}
                </a>
              ))}
        </nav>
        <div className="flex items-center gap-2">
          <IconButton aria-label="Toggle light or dark theme" onClick={onToggleTheme}>
            {dark ? <Sun className="size-4" /> : <Moon className="size-4" />}
          </IconButton>
          <AccountButton />
          <SignInNote />
          {page !== "calculator" ? (
            <PrimaryLink href={CALCULATOR_URL} className="h-9 gap-1.5 px-3.5 text-[12.5px]" aria-label="Open the calculator">
              <Calculator className="size-[15px]" /> <span className="hidden sm:inline">Open calculator</span>
            </PrimaryLink>
          ) : null}
        </div>
      </div>
      {/* Phones: the pages as tabs under the bar. */}
      <nav aria-label="Pages" className="mx-auto flex w-full max-w-[1160px] gap-1 px-4 pb-2.5 sm:px-6 md:hidden">
        {PAGES.map((item) => (
          <a
            key={item.href}
            href={item.href}
            aria-current={page === item.page ? "page" : undefined}
            className={cx(
              "flex-1 whitespace-nowrap rounded-[5px] px-1.5 py-1.5 text-center text-[12px] font-medium transition-colors",
              page === item.page ? "bg-elevated text-fg shadow-[inset_0_0_0_1px_var(--c-line)]" : "text-muted hover:text-fg",
              item.page === "home" && "[@media(display-mode:standalone)]:hidden",
            )}
          >
            {item.short}
          </a>
        ))}
      </nav>
      <div className="hairline" />
    </header>
  );
}

/* ------------------------------------------------------------- art */

/** A patch of the parcel grid, in the same rarity colours the calculator and the map use. */
function MapArt({ className, tall }: { className?: string; tall?: boolean }) {
  const cols = 20;
  const rows = tall ? 12 : 9;
  const cells: { x: number; y: number; color: string; opacity: number }[] = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const h = ((x * 73856093) ^ (y * 19349663)) >>> 0;
      if (h % 100 < 34) continue;
      const pick = (h >>> 8) % 100;
      const rarity = pick < 12 ? 3 : pick < 30 ? 2 : pick < 58 ? 1 : 0;
      cells.push({ x, y, color: PARCELS[rarity].color, opacity: 0.34 + (h % 30) / 100 });
    }
  }
  const cell = 20;
  const width = cols * cell;
  const height = rows * cell;
  return (
    <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="xMidYMid slice" aria-hidden className={className}>
      <g stroke="var(--c-line-strong)" strokeWidth="1" opacity="0.5">
        <path d={`M0 ${cell * 2.5} H${width}`} />
        <path d={`M0 ${cell * (rows - 2.5)} H${width}`} />
        <path d={`M${cell * 4.5} 0 V${height}`} />
        <path d={`M${cell * (cols - 4.5)} 0 V${height}`} />
      </g>
      {cells.map((c) => (
        <rect key={`${c.x}_${c.y}`} x={c.x * cell + 1} y={c.y * cell + 1} width={cell - 2} height={cell - 2} rx="2" fill={c.color} opacity={c.opacity} />
      ))}
    </svg>
  );
}

/** Bars of Atlas Bucks earned each day, the login bonus included. */
function BucksBars({ state, className }: { state: AppState; className?: string }) {
  const bars = useMemo(() => {
    const perDay = bucksFor(state.bucksHoursPerDay, MONTH_DAYS).day;
    return project(14, state.loginDay, state.explorerClub, perDay, 14).daily;
  }, [state.bucksHoursPerDay, state.loginDay, state.explorerClub]);
  const top = Math.max(1, ...bars);
  return (
    <div aria-hidden className={cx("flex items-end gap-[3px]", className)}>
      {bars.map((value, i) => (
        <span
          key={i}
          className={cx("min-h-[3px] flex-1 rounded-[1.5px]", value > top * 0.35 ? "bg-gold" : "bg-gold/30")}
          style={{ height: `${Math.max(6, (value / top) * 100)}%` }}
        />
      ))}
    </div>
  );
}

/** A sample portfolio, so the previews show real numbers before a visitor saves their parcels. */
const SAMPLE_COUNTS: Counts = { common: 100, rare: 30, epic: 15, legendary: 5 };

/** The visitor's own numbers, or a sample portfolio of 150 parcels when they have not entered any yet. */
function useRentPreview(state: AppState, r: Results) {
  const sample = r.totalParcels === 0;
  const shown = useMemo(
    () =>
      sample
        ? calculate({ ...state, counts: SAMPLE_COUNTS, badges: 11, boostEnabled: true, boostedHoursPerDay: 24, srbEventsPerMonth: 2 })
        : r,
    [sample, state, r],
  );
  return { sample, shown };
}

/** Each rarity's share of the rent, in its own colour. */
function RarityBar({ counts, className }: { counts: Counts; className?: string }) {
  const parts = PARCELS.map((parcel) => ({ label: parcel.label, color: parcel.color, share: counts[parcel.id] * Number(RATES[parcel.id]) }));
  const total = parts.reduce((sum, part) => sum + part.share, 0);
  if (total === 0) return null;
  return (
    <div className={className}>
      <div className="flex h-1.5 gap-[2px] overflow-hidden">
        {parts
          .filter((part) => part.share > 0)
          .map((part) => (
            <span key={part.label} className="h-full min-w-[3px]" style={{ flexGrow: part.share / total, flexBasis: 0, background: part.color }} />
          ))}
      </div>
      <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1.5">
        {parts
          .filter((part) => part.share > 0)
          .map((part) => (
            <span key={part.label} className="inline-flex items-center gap-1.5 font-mono text-[9.5px] uppercase tracking-[0.08em] text-subtle">
              <span className="size-1.5 rounded-[1px]" style={{ background: part.color }} />
              {part.label}
            </span>
          ))}
      </div>
    </div>
  );
}

/** The same Atlas Bucks plan, as a short list of answers. */
function bucksPreview(state: AppState) {
  const { adsPerDay, day } = bucksFor(state.bucksHoursPerDay, MONTH_DAYS);
  const needed = Math.max(0, state.bucksGoal - state.bucksOwned);
  const days = needed === 0 ? 0 : day > 0 ? daysToBucks(needed, state.loginDay, state.explorerClub, day).days : null;
  return { adsPerDay, perDay: day, needed, days };
}

/* ------------------------------------------------------------- hero */

type HeroView = "rent" | "bucks" | "map";

const HERO_TABS: { id: HeroView; label: string }[] = [
  { id: "rent", label: "Rent" },
  { id: "bucks", label: "Atlas Bucks" },
  { id: "map", label: "Map" },
];

/** One thin figure in a strip, divided by hairlines. */
function Figure({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0 flex-1 px-3.5 py-3 first:pl-0 last:pr-0">
      <p className="truncate font-mono text-[9.5px] uppercase tracking-[0.14em] text-subtle">{label}</p>
      <p className="mt-1 truncate text-[13px] font-semibold tracking-[-0.015em] text-fg tabular">{children}</p>
    </div>
  );
}

function HeroPanel({ state, r, view, onChange }: { state: AppState; r: Results; view: HeroView; onChange: (view: HeroView) => void }) {
  const bucks = bucksPreview(state);
  const { sample, shown } = useRentPreview(state, r);
  const srb = shown.schedule.srbEnabled;
  const boost = shown.regular.multiplier;
  const passport = shown.passport;

  return (
    <div className="panel hero tone-normal relative rounded-[14px]">
      <div className="relative z-10 flex h-full flex-col">
        <div className="flex items-center justify-between gap-3 border-b border-line px-5">
          <span className="inline-flex items-center gap-2 py-3 text-[11.5px] font-medium text-muted">
            <span className="live-dot" /> Live preview
          </span>
          <div role="tablist" aria-label="Preview a tool" className="flex items-center gap-5 self-stretch">
            {HERO_TABS.map((tab) => {
              const active = tab.id === view;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => onChange(tab.id)}
                  className={cx(
                    "relative -mb-px border-b py-3 text-[12px] font-medium transition-colors",
                    active ? "border-fg text-fg" : "border-transparent text-subtle hover:text-muted",
                  )}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        <div key={view} className="animate-fade-in flex min-h-[366px] flex-1 flex-col px-5 pb-5 pt-6">
          {view === "rent" ? (
            <>
              <div className="flex items-baseline justify-between gap-3">
                <Label>Every day</Label>
                <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-subtle">{formatCount(shown.totalParcels)} parcels</span>
              </div>
              <p className="mt-3 break-all text-[46px] font-semibold leading-[1] tracking-[-0.055em] text-fg">
                <Amount
                  value={formatAmount(shown.withBoosts.day)}
                  prefixClass="mr-[0.04em] inline-block -translate-y-[0.44em] text-[0.44em] font-medium tracking-normal text-muted"
                  dimClass="text-subtle"
                />
              </p>
              <p className="mt-2 text-[12px] text-muted">
                At {formatMultiplier(boost)}
                {passport > 0 ? `, +${passport}% passport` : ""}
                {srb ? ", SRB events included" : ""}
              </p>
              <div className="mt-6 flex divide-x divide-line border-y border-line">
                <Figure label="Hour">{<Amount value={formatAmount(shown.withBoosts.hour)} />}</Figure>
                <Figure label="Week">{<Amount value={formatAmount(shown.withBoosts.week)} />}</Figure>
                <Figure label={srb ? "Year with SRB" : "Year"}>{<Amount value={formatAmount(srb ? shown.yearWithSrb : shown.withBoosts.year)} />}</Figure>
              </div>
              <RarityBar counts={sample ? SAMPLE_COUNTS : state.counts} className="mt-6" />
              <div className="mt-auto flex items-end justify-between gap-4 pt-6">
                <TextLink href={CALCULATOR_URL}>{sample ? "Enter your parcels" : "Open your calculator"}</TextLink>
                <span className="font-mono text-[9.5px] uppercase tracking-[0.12em] text-subtle">{sample ? "Example" : "Saved"}</span>
              </div>
            </>
          ) : null}

          {view === "bucks" ? (
            <>
              <div className="flex items-baseline justify-between gap-3">
                <Label>Atlas Bucks a day</Label>
                <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-subtle">At {formatCount(state.bucksHoursPerDay)} h</span>
              </div>
              <p className="mt-3 text-[46px] font-semibold leading-[1] tracking-[-0.055em] text-fg tabular">
                {formatCount(bucks.perDay)} <span className="text-[0.4em] font-medium tracking-normal text-muted">AB</span>
              </p>
              <p className="mt-2 text-[12px] text-muted">
                {formatCount(bucks.adsPerDay)} ads, {BUCKS_PER_AD} AB each, plus the daily login bonus
              </p>
              <BucksBars state={state} className="mt-7 h-20" />
              <div className="mt-6 flex divide-x divide-line border-y border-line">
                <Figure label="Per week">{formatCount(bucks.perDay * 7)}</Figure>
                <Figure label="Per month">{formatCount(bucks.perDay * MONTH_DAYS)}</Figure>
                <Figure label={`Goal ${formatCount(state.bucksGoal)}`}>
                  {bucks.days === null ? "—" : bucks.days === 0 ? "Reached" : `${formatCount(bucks.days)} d`}
                </Figure>
              </div>
              <div className="mt-auto flex items-end justify-between gap-4 pt-6">
                <TextLink href={BUCKS_URL} tone="gold">
                  Plan your Atlas Bucks
                </TextLink>
                <span className="font-mono text-[9.5px] uppercase tracking-[0.12em] text-subtle">Live</span>
              </div>
            </>
          ) : null}

          {view === "map" ? (
            <>
              <div className="flex items-baseline justify-between gap-3">
                <Label>The parcel map</Label>
                <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-subtle">Worldwide</span>
              </div>
              <div className="mt-3 overflow-hidden rounded-[8px] bg-inset shadow-[inset_0_0_0_1px_var(--c-line)]">
                <MapArt className="h-[178px] w-full" />
              </div>
              <p className="mt-4 text-[12.5px] leading-relaxed text-muted">
                Search a place and zoom to the parcel grid. Each parcel shows its rarity in the calculator's colours.
              </p>
              <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2">
                {PARCELS.map((parcel) => (
                  <span key={parcel.id} className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.1em] text-subtle">
                    <span className="size-1.5 rounded-[1px]" style={{ background: parcel.color }} />
                    {parcel.label}
                  </span>
                ))}
              </div>
              <div className="mt-auto flex items-end justify-between gap-4 pt-6">
                <TextLink href={MAP_URL}>Open the map</TextLink>
                <span className="font-mono text-[9.5px] uppercase tracking-[0.12em] text-subtle">Live</span>
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export function Intro({ state, r }: { state: AppState; r: Results }) {
  const [view, setView] = useState<HeroView>("rent");
  return (
    <section id="top" className="relative scroll-mt-20 overflow-x-clip">
      <div className="mx-auto w-full max-w-[1160px] px-5 sm:px-8">
        <div className="grid items-center gap-12 pb-16 pt-14 sm:pt-20 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.92fr)] lg:gap-16 lg:pb-20 lg:pt-24">
          <div className="animate-fade-in">
            <div className="flex items-center gap-3">
              <span className="inline-flex size-1.5 rounded-full bg-accent" />
              <Label className="text-muted">Atlas Earth, measured exactly</Label>
            </div>
            <h1 className="mt-6 text-[42px] font-semibold leading-[0.95] tracking-[-0.05em] text-fg sm:text-[58px] lg:text-[64px]">
              Every parcel.
              <br />
              <span className="tone-normal tone-text">Every Atlas Buck.</span>
            </h1>
            <p className="mt-6 max-w-[480px] text-[15.5px] leading-[1.7] text-muted">
              Three precise tools for Atlas Earth. See what your land earns to the last digit, plan the Atlas Bucks for your next parcel, and find any
              parcel on the map.
            </p>
            <div className="mt-9 flex flex-wrap items-center gap-3">
              <PrimaryLink href={CALCULATOR_URL}>
                Open the rent calculator <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
              </PrimaryLink>
              <SecondaryLink href={BUCKS_URL}>
                <Coins className="size-4 text-gold" /> Atlas Bucks calculator
              </SecondaryLink>
            </div>
            <a href={MAP_URL} className="group mt-5 inline-flex items-center gap-1.5 text-[12.5px] font-medium text-muted transition-colors hover:text-fg">
              <Compass className="size-3.5" /> Or open the map <ArrowUpRight className="size-3.5 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
            </a>
          </div>

          <div className="animate-fade-in [animation-delay:100ms]">
            <HeroPanel state={state} r={r} view={view} onChange={setView} />
          </div>
        </div>

        <dl className="grid grid-cols-2 gap-y-8 border-t border-line py-9 sm:grid-cols-4 sm:divide-x sm:divide-line">
          {[
            { value: "18", label: "Decimal places kept, so nothing is rounded" },
            { value: String(US_BOOST_TIERS.length), label: "Ad boost tiers, set by your parcel count" },
            { value: `${BUCKS_PER_AD} AB`, label: `For each ad, one every ${AD_INTERVAL_MINUTES} minutes` },
            { value: `+${TOP_PASSPORT}%`, label: "Top passport bonus from location badges" },
          ].map((stat) => (
            <div key={stat.label} className="px-0 sm:px-6 sm:first:pl-0 sm:last:pr-0">
              <dt className="sr-only">{stat.label}</dt>
              <dd className="tabular text-[30px] font-semibold leading-none tracking-[-0.05em] text-fg sm:text-[34px]">{stat.value}</dd>
              <dd className="mt-2 max-w-[190px] text-[12px] leading-snug text-muted">{stat.label}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------- rent */

const RENT_POINTS = [
  { icon: <Hash />, title: "Every digit kept", text: "Rent per second is tiny. Amounts are exact, never rounded to cents." },
  { icon: <Gauge />, title: "Your boost, chosen", text: "The ad boost follows your parcel count, from 30× down to 2×. You set the hours." },
  { icon: <Sparkles />, title: "SRB events", text: `A ${SRB_EVENT_HOURS}-hour event pays ${formatMultiplier(SRB_MULTIPLIER)} on your first ${formatCount(SRB_PARCEL_CAP)} parcels.` },
  { icon: <Stamp />, title: "Passport badges", text: `Badges raise rent by up to +${TOP_PASSPORT}%, with the next tier in view.` },
];

export function RentSection({ state, r }: { state: AppState; r: Results }) {
  const { sample, shown } = useRentPreview(state, r);
  const srb = shown.schedule.srbEnabled;
  const rows = [
    { label: "Second", value: shown.withBoosts.second },
    { label: "Hour", value: shown.withBoosts.hour },
    { label: "Day", value: shown.withBoosts.day },
    { label: "Week", value: shown.withBoosts.week },
    { label: `${MONTH_DAYS}-day month`, value: shown.withBoosts.month },
    { label: srb ? "Year with SRB events" : "365-day year", value: srb ? shown.yearWithSrb : shown.withBoosts.year },
  ];
  return (
    <section id="rent" className="scroll-mt-16 border-t border-line">
      <div className="mx-auto w-full max-w-[1160px] px-5 py-16 sm:px-8 sm:py-24">
        <div className="grid items-start gap-12 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-16">
          <div className="lg:sticky lg:top-24">
            <SectionHeading
              index="01"
              label="Rent calculator"
              title={
                <>
                  What your land <span className="tone-normal tone-text">actually earns.</span>
                </>
              }
              intro="Your rent at every period, from one second to a year, with your ad boost, passport badges and Super Rent Boost events."
            />
            <ul className="mt-10 divide-y divide-line border-y border-line">
              {RENT_POINTS.map((point) => (
                <li key={point.title} className="flex items-start gap-4 py-4">
                  <span className="mt-0.5 text-muted [&>svg]:size-4 [&>svg]:stroke-[1.6]">{point.icon}</span>
                  <div className="min-w-0">
                    <h3 className="text-[13.5px] font-semibold tracking-[-0.01em] text-fg">{point.title}</h3>
                    <p className="mt-1 text-[12.5px] leading-relaxed text-muted">{point.text}</p>
                  </div>
                </li>
              ))}
            </ul>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <PrimaryLink href={CALCULATOR_URL}>
                Open the rent calculator <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
              </PrimaryLink>
              <TextLink href={RATES_URL}>Every rate and tier</TextLink>
            </div>
          </div>

          <div className="panel rounded-[14px] p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <Label>{sample ? "Example portfolio" : "Your numbers"}</Label>
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-subtle">{formatCount(shown.totalParcels)} parcels</span>
            </div>
            <p className="mt-4 break-all text-[38px] font-semibold leading-[1] tracking-[-0.05em] text-fg">
              <Amount
                value={formatAmount(shown.withBoosts.day)}
                prefixClass="mr-[0.04em] inline-block -translate-y-[0.44em] text-[0.44em] font-medium tracking-normal text-muted"
                dimClass="text-subtle"
              />
            </p>
            <p className="mt-2 text-[12px] text-muted">
              Every day, at {formatMultiplier(shown.regular.multiplier)}
              {shown.passport > 0 ? ` and +${shown.passport}% passport` : ""}
            </p>
            <div className="mt-6 divide-y divide-line border-t border-line">
              {rows.map((row) => (
                <div key={row.label} className="flex items-baseline justify-between gap-4 py-2.5">
                  <span className="text-[12.5px] text-muted">{row.label}</span>
                  <span className="text-[13px] font-semibold tracking-[-0.01em] text-fg tabular">
                    <Amount value={formatAmount(row.value)} dimClass="text-subtle" />
                  </span>
                </div>
              ))}
            </div>
            <div className="mt-5 border-t border-line pt-5">
              <Label className="mb-3">Where it comes from</Label>
              <RarityBar counts={sample ? SAMPLE_COUNTS : state.counts} />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------- map */

const MAP_POINTS = [
  { icon: <Search />, title: "Search any place", text: "A town, a street or a landmark. Your own position is one tap away." },
  { icon: <Grid3x3 />, title: "The parcel grid", text: "Zoom in and the grid appears, each parcel in its rarity colour." },
  { icon: <MapPin />, title: "Inspect a parcel", text: "Its grid number and position, ready to copy or open in Maps." },
  { icon: <Trophy />, title: "The leaderboard", text: "The biggest landowners around the centre of the map." },
];

export function MapSection() {
  return (
    <section id="map" className="scroll-mt-16 border-t border-line">
      <div className="mx-auto w-full max-w-[1160px] px-5 py-16 sm:px-8 sm:py-24">
        <div className="grid items-start gap-12 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-16">
          <div className="lg:sticky lg:top-24">
            <SectionHeading
              index="03"
              label="The map"
              title={
                <>
                  See the land <span className="tone-normal tone-text">around you.</span>
                </>
              }
              intro="Every parcel, on the same grid the game uses. Find a spot, check what it holds, and plan your next buy."
            />
            <ul className="mt-10 divide-y divide-line border-y border-line">
              {MAP_POINTS.map((point) => (
                <li key={point.title} className="flex items-start gap-4 py-4">
                  <span className="mt-0.5 text-muted [&>svg]:size-4 [&>svg]:stroke-[1.6]">{point.icon}</span>
                  <div className="min-w-0">
                    <h3 className="text-[13.5px] font-semibold tracking-[-0.01em] text-fg">{point.title}</h3>
                    <p className="mt-1 text-[12.5px] leading-relaxed text-muted">{point.text}</p>
                  </div>
                </li>
              ))}
            </ul>
            <div className="mt-8">
              <PrimaryLink href={MAP_URL}>
                Open the map <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
              </PrimaryLink>
            </div>
          </div>

          <div className="panel rounded-[14px] p-3 sm:p-4">
            <div className="flex items-center justify-between gap-3 rounded-[8px] px-3 py-2.5 shadow-[inset_0_0_0_1px_var(--c-line)]">
              <span className="inline-flex items-center gap-2 text-[12px] text-muted">
                <Search className="size-3.5" /> Search a place
              </span>
              <span className="inline-flex items-center gap-1.5 font-mono text-[9.5px] uppercase tracking-[0.12em] text-subtle">
                <span className="live-dot" /> You are here
              </span>
            </div>
            <div className="relative mt-2.5 overflow-hidden rounded-[9px] shadow-[inset_0_0_0_1px_var(--c-line)]">
              <MapArt className="h-[300px] w-full" tall />
              <div className="absolute inset-x-2.5 bottom-2.5 flex items-center gap-2 rounded-[7px] bg-[color-mix(in_oklab,var(--c-surface-solid)_86%,transparent)] px-3 py-2 shadow-[inset_0_0_0_1px_var(--c-line)] backdrop-blur-md">
                <span className="size-2.5 shrink-0 rounded-[1px]" style={{ background: PARCELS[3].color }} />
                <span className="text-[11.5px] font-semibold text-fg">Legendary parcel</span>
                <span className="ml-auto font-mono text-[10px] text-subtle">1,204 · 3,881</span>
              </div>
            </div>
            <div className="mt-2.5 flex items-center justify-between gap-3 rounded-[8px] px-3 py-2.5 shadow-[inset_0_0_0_1px_var(--c-line)]">
              <span className="inline-flex items-center gap-2 font-mono text-[9.5px] uppercase tracking-[0.12em] text-subtle">
                <Grid3x3 className="size-3.5" /> Parcels and grid on
              </span>
              <span className="font-mono text-[10px] text-muted">51.50737, −0.12776</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------- bucks */

const BUCKS_POINTS = [
  { icon: <Target />, title: "Days to any goal", text: "100, 500 or 10,000 Atlas Bucks, or a goal of your own." },
  { icon: <TrendingUp />, title: "Earn over time", text: "Look ahead 7, 30 or 90 days and see the balance still to come." },
  { icon: <Gift />, title: "Login bonuses", text: `A bonus each day of the ${LOGIN_CYCLE_DAYS}-day cycle, with big days on 7, 14, 30, 60 and 90.` },
  { icon: <Coins />, title: "What patience saves", text: "The Atlas Bucks a pack would cost, earned for free instead." },
];

export function BucksSection({ state }: { state: AppState }) {
  const bucks = bucksPreview(state);
  const bonus = state.explorerClub ? LOGIN_BASE.explorer : LOGIN_BASE.free;
  return (
    <section id="bucks" className="scroll-mt-16 border-t border-line">
      <div className="mx-auto w-full max-w-[1160px] px-5 py-16 sm:px-8 sm:py-24">
        <div className="panel tone-srb relative overflow-hidden rounded-[14px]">
          <div
            aria-hidden
            className="pointer-events-none absolute -right-24 -top-24 size-[420px] rounded-full bg-[radial-gradient(circle,var(--tone-glow),transparent_68%)]"
          />
          <div className="relative grid gap-10 p-6 sm:p-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.85fr)] lg:gap-14">
            <div>
              <SectionHeading
                index="02"
                label="Atlas Bucks calculator"
                title={
                  <>
                    Plan your next <span className="tone-srb tone-text">parcel.</span>
                  </>
                }
                intro={`An ad every ${AD_INTERVAL_MINUTES} minutes pays ${BUCKS_PER_AD} Atlas Bucks. The planner turns your ad time and login bonus into a date.`}
              />
              <ul className="mt-8 grid gap-x-8 gap-y-5 sm:grid-cols-2">
                {BUCKS_POINTS.map((point) => (
                  <li key={point.title} className="flex items-start gap-3">
                    <IconTile tone="gold">{point.icon}</IconTile>
                    <div className="min-w-0">
                      <h3 className="text-[13.5px] font-semibold tracking-[-0.01em] text-fg">{point.title}</h3>
                      <p className="mt-1 text-[12.5px] leading-relaxed text-muted">{point.text}</p>
                    </div>
                  </li>
                ))}
              </ul>
              <div className="mt-8">
                <PrimaryLink href={BUCKS_URL}>
                  Plan your Atlas Bucks <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
                </PrimaryLink>
              </div>
            </div>

            <div className="self-center rounded-[10px] bg-inset p-4 shadow-[inset_0_0_0_1px_var(--c-line)] sm:p-5">
              <div className="flex items-center justify-between gap-3">
                <Label>Your plan</Label>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-gold-soft px-2.5 py-1 font-mono text-[9.5px] uppercase tracking-[0.12em] text-gold">
                  <Sparkles className="size-3" /> {formatCount(state.bucksHoursPerDay)} h a day
                </span>
              </div>
              <div className="mt-4 flex divide-x divide-line border-y border-line">
                <Figure label="Day">{formatCount(bucks.perDay)}</Figure>
                <Figure label="Week">{formatCount(bucks.perDay * 7)}</Figure>
                <Figure label="Month">{formatCount(bucks.perDay * MONTH_DAYS)}</Figure>
              </div>
              <BucksBars state={state} className="mt-5 h-14" />
              <p className="mt-2.5 text-[10.5px] leading-snug text-subtle">Atlas Bucks a day for two weeks, login bonus included.</p>
              <div className="mt-5 border-t border-line pt-4">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-[12px] text-muted">Goal of {formatCount(state.bucksGoal)} AB</span>
                  <span className="text-[14px] font-semibold text-gold tabular">
                    {bucks.days === null ? "—" : bucks.days === 0 ? "Reached" : `${formatCount(bucks.days)} days`}
                  </span>
                </div>
                <div className="mt-2.5 h-1 overflow-hidden rounded-full bg-[var(--c-line)]">
                  <span
                    className="block h-full rounded-full bg-gold"
                    style={{ width: `${Math.min(100, Math.max(3, (state.bucksOwned / Math.max(1, state.bucksGoal)) * 100))}%` }}
                  />
                </div>
                <p className="mt-2.5 text-[10.5px] text-subtle">
                  {formatCount(state.bucksOwned)} of {formatCount(state.bucksGoal)}, with a {bonus} AB login bonus today.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------- method */

const STEPS = [
  { title: "Base rent", formula: "Σ parcels × rate", text: "Each rarity earns a fixed amount per parcel per second. Your parcels are added up." },
  { title: "Passport", formula: "× (1 + bonus %)", text: "The passport bonus multiplies everything once: 2× with +25% is 2.5×." },
  { title: "Ad boost", formula: "boosted h × boost + rest × 1", text: "A day counts your boosted hours at your boost and the rest at 1×. A full day is never assumed." },
  {
    title: "Super Rent Boost",
    formula: `${formatMultiplier(SRB_MULTIPLIER)} for ${SRB_EVENT_HOURS} h`,
    text: `A running boost pays ${formatMultiplier(SRB_MULTIPLIER)} instead, on your first ${formatCount(SRB_PARCEL_CAP)} parcels.`,
  },
];

export function HowItWorksSection() {
  return (
    <section id="how-it-works" className="scroll-mt-16 border-t border-line">
      <div className="mx-auto w-full max-w-[1160px] px-5 py-16 sm:px-8 sm:py-24">
        <div className="flex flex-wrap items-end justify-between gap-x-12 gap-y-6">
          <SectionHeading index="04" label="The method" title="The maths, in the open." intro="The same formula the game uses, applied exactly. A month is the current calendar month; a year is 365 days." />
          <a href={RATES_URL} className="group hidden items-center gap-2 pb-2 text-[12.5px] font-semibold text-accent sm:inline-flex">
            Every rate and tier <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
          </a>
        </div>
        <ol className="mt-12 grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((step, index) => (
            <li key={step.title} className="flex flex-col border-t border-line-strong pt-5">
              <div className="flex items-baseline justify-between gap-3">
                <span className="font-mono text-[10.5px] tabular text-subtle">0{index + 1}</span>
                <code className="truncate font-mono text-[10.5px] text-muted">{step.formula}</code>
              </div>
              <h3 className="mt-4 text-[15px] font-semibold tracking-[-0.02em] text-fg">{step.title}</h3>
              <p className="mt-2 text-[12.5px] leading-[1.65] text-muted">{step.text}</p>
            </li>
          ))}
        </ol>
        <a href={RATES_URL} className="group mt-8 inline-flex items-center gap-2 text-[12.5px] font-semibold text-accent sm:hidden">
          Every rate and tier <ArrowRight className="size-3.5" />
        </a>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------- features */

const FEATURES: { icon: ReactNode; title: string; text: string }[] = [
  { icon: <Hash />, title: "Every digit kept", text: "Rent per second is tiny. Amounts are worked out exactly and shown in full." },
  { icon: <Gauge />, title: "Your boost, chosen", text: "The ad boost follows your parcel count, from 30× down to 2×. You set the hours." },
  { icon: <Stamp />, title: "Passport badges", text: `Badges raise rent by up to +${TOP_PASSPORT}%, with the next tier in view.` },
  { icon: <Lock />, title: "Private by design", text: "No account. Your numbers stay in this browser, and parcel owners never reach it." },
];

export function Features() {
  return (
    <section id="features" className="scroll-mt-16 border-t border-line">
      <div className="mx-auto w-full max-w-[1160px] px-5 py-16 sm:px-8 sm:py-20">
        <div className="grid gap-x-12 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map((feature) => (
            <div key={feature.title}>
              <span className="text-muted [&>svg]:size-[17px] [&>svg]:stroke-[1.6]">{feature.icon}</span>
              <h3 className="mt-4 text-[13.5px] font-semibold tracking-[-0.01em] text-fg">{feature.title}</h3>
              <p className="mt-1.5 text-[12.5px] leading-[1.65] text-muted">{feature.text}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------- FAQ */

const FAQ: { q: string; a: string }[] = [
  {
    q: "What is on this site?",
    a: "Three tools for Atlas Earth. The rent calculator shows what your parcels earn. The Atlas Bucks calculator shows when you reach an Atlas Bucks goal. The map shows every parcel and the landowners around any place.",
  },
  {
    q: "Are these the exact amounts I'll see in the game?",
    a: "They're estimates from Atlas Earth's published base rates, your passport tier and the ad boost for your parcel count. In-game amounts may differ slightly.",
  },
  {
    q: "How is my ad boost chosen?",
    a: "From how many parcels you own, using the US boost tiers: 30× up to 150 parcels, stepping down to 2× from 1,501 parcels. You set how many hours a day it runs.",
  },
  {
    q: "How does the Atlas Bucks calculator work?",
    a: `It adds ${BUCKS_PER_AD} Atlas Bucks for each ad you watch, one every ${AD_INTERVAL_MINUTES} minutes, to the daily login bonus of the ${LOGIN_CYCLE_DAYS}-day cycle. Then it counts the days until your goal, or the Atlas Bucks you earn in the days you choose.`,
  },
  {
    q: "What does the map show?",
    a: "Streets and the Atlas Earth parcel grid. Zoom in to see each parcel's rarity, tap one for its grid number and position, and open the leaderboard for the biggest landowners around the centre of the view.",
  },
  {
    q: "Does the map show who owns a parcel?",
    a: "No. Parcel owners are removed before the map data reaches your browser. You see how the land is split by rarity, and only the public leaderboard names players.",
  },
  {
    q: "What is a Super Rent Boost?",
    a: `During an SRB event a running ad boost pays ${formatMultiplier(SRB_MULTIPLIER)} instead of your normal boost, for ${SRB_EVENT_HOURS} hours. Only your first ${formatCount(SRB_PARCEL_CAP)} parcels earn ${formatMultiplier(SRB_MULTIPLIER)}; any beyond that keep your normal boost.`,
  },
  {
    q: "Is my data stored anywhere?",
    a: "Your calculator numbers are saved in this browser on this device. There's no account and nothing to sign up for.",
  },
  {
    q: "Is this an official Atlas Earth tool?",
    a: "No. It's an independent calculator and isn't affiliated with Atlas Reality.",
  },
];

export function FaqSection() {
  const [open, setOpen] = useState(0);
  const item = FAQ[open];
  const go = (step: number) => setOpen((open + step + FAQ.length) % FAQ.length);
  return (
    <section id="faq" className="scroll-mt-16 border-t border-line">
      <div className="mx-auto w-full max-w-[1160px] px-5 py-16 sm:px-8 sm:py-24">
        <SectionHeading index="05" label="FAQ" title={<>Questions, answered.</>} intro="Pick a question to see the short answer." />
        <div className="mt-10 grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-16">
          <ul role="tablist" aria-label="Questions" className="divide-y divide-line border-y border-line">
            {FAQ.map((entry, i) => {
              const active = i === open;
              return (
                <li key={entry.q}>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setOpen(i)}
                    className="group flex w-full items-center gap-4 py-3.5 text-left"
                  >
                    <span className={cx("w-5 shrink-0 font-mono text-[10.5px] tabular transition-colors", active ? "text-accent" : "text-subtle")}>
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    <span className={cx("flex-1 text-[13.5px] font-medium leading-snug tracking-[-0.01em] transition-colors", active ? "text-fg" : "text-muted group-hover:text-fg")}>
                      {entry.q}
                    </span>
                    <ArrowRight className={cx("size-3.5 shrink-0 transition-all", active ? "text-accent" : "text-subtle opacity-0 group-hover:opacity-100")} />
                  </button>
                </li>
              );
            })}
          </ul>

          <div className="lg:sticky lg:top-24 lg:self-start">
            <div key={open} className="animate-fade-in rounded-[12px] p-6 shadow-[inset_0_0_0_1px_var(--c-line)] sm:p-8">
              <div className="flex items-center justify-between gap-3">
                <Label>
                  Answer {String(open + 1).padStart(2, "0")} / {String(FAQ.length).padStart(2, "0")}
                </Label>
                <div className="flex gap-1.5">
                  {([-1, 1] as const).map((step) => (
                    <button
                      key={step}
                      type="button"
                      aria-label={step < 0 ? "Previous question" : "Next question"}
                      onClick={() => go(step)}
                      className="grid size-8 place-items-center rounded-[6px] text-muted shadow-[inset_0_0_0_1px_var(--c-line)] transition-colors hover:text-fg hover:shadow-[inset_0_0_0_1px_var(--c-line-strong)] focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none"
                    >
                      <ArrowRight className={cx("size-3.5", step < 0 && "rotate-180")} />
                    </button>
                  ))}
                </div>
              </div>
              <h3 className="mt-5 text-[20px] font-semibold leading-[1.2] tracking-[-0.03em] text-fg sm:text-[24px]">{item.q}</h3>
              <p className="mt-4 text-[14px] leading-[1.75] text-muted">{item.a}</p>
              <div className="mt-7 border-t border-line pt-5">
                <TextLink href={RATES_URL}>See every rate and tier</TextLink>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------- closing CTA + footer */

export function ClosingCta() {
  return (
    <section className="border-t border-line">
      <div className="mx-auto w-full max-w-[1160px] px-5 py-20 sm:px-8 sm:py-28">
        <div className="mx-auto max-w-[640px] text-center">
          <Label>Start now</Label>
          <h2 className="mt-5 text-[30px] font-semibold leading-[1.05] tracking-[-0.045em] text-fg sm:text-[42px]">
            Your land is earning right now. <span className="tone-normal tone-text inline-block">See how much.</span>
          </h2>
          <p className="mx-auto mt-4 max-w-[400px] text-[14px] leading-relaxed text-muted">A few seconds, no sign-up, and your numbers stay on your device.</p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <PrimaryLink href={CALCULATOR_URL}>
              Open the rent calculator <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
            </PrimaryLink>
            <SecondaryLink href={BUCKS_URL}>
              <Coins className="size-4 text-gold" /> Atlas Bucks calculator
            </SecondaryLink>
            <SecondaryLink href={MAP_URL}>
              <Compass className="size-4 text-muted" /> Open the map
            </SecondaryLink>
          </div>
        </div>
      </div>
    </section>
  );
}

/** Where people can donate to support the site. */
export const KOFI_URL = "https://ko-fi.com/gregoryam";

const FOOTER_TOOLS = [
  { href: CALCULATOR_URL, label: "Rent calculator", note: "Rent per second, day, month and year" },
  { href: BUCKS_URL, label: "Atlas Bucks calculator", note: "Goals, ads and login bonuses" },
  { href: MAP_URL, label: "Parcel map", note: "Every parcel and the biggest landowners" },
  { href: RATES_URL, label: "Rates & tiers", note: "Base rates, boosts and passport" },
];

const FOOTER_LEARN = [
  { href: "/#rent", label: "Rent calculator" },
  { href: "/#bucks", label: "Atlas Bucks calculator" },
  { href: "/#map", label: "Map" },
  { href: "/#how-it-works", label: "The method" },
  { href: "/#faq", label: "FAQ" },
];

export function SiteFooter() {
  return (
    <footer className="relative border-t border-line">
      <div className="relative mx-auto w-full max-w-[1160px] px-5 pb-8 pt-14 sm:px-8">
        <div className="grid gap-10 md:grid-cols-[1.4fr_1fr_0.7fr_0.9fr]">
          <div>
            <a href="/" className="inline-flex items-center gap-2.5">
              <img src="/favicon.svg" alt="" width={30} height={30} className="size-[30px]" />
              <span className="leading-tight">
                <span className="block text-[14px] font-semibold tracking-[-0.025em] text-fg">Atlas Earth Calculator</span>
                <span className="mt-1 block font-mono text-[9px] uppercase tracking-[0.18em] text-subtle">Rent · Bucks · Map</span>
              </span>
            </a>
            <p className="mt-5 max-w-[320px] text-[12.5px] leading-relaxed text-muted">
              Every digit of what your land earns, every Atlas Buck on the way to your next goal, and every parcel on the map.
            </p>
            <a
              href={CALCULATOR_URL}
              className="mt-5 inline-flex h-9 items-center gap-2 rounded-[7px] bg-fg px-3.5 text-[12.5px] font-semibold text-[var(--c-canvas)] transition-opacity hover:opacity-88"
            >
              Open the calculator <span aria-hidden>→</span>
            </a>
          </div>

          <div>
            <Label>Tools</Label>
            <ul className="mt-4 space-y-3.5">
              {FOOTER_TOOLS.map((link) => (
                <li key={link.href}>
                  <a href={link.href} className="group block">
                    <span className="block text-[12.5px] font-medium text-fg transition-colors group-hover:text-accent">{link.label}</span>
                    <span className="mt-0.5 block text-[11px] text-subtle">{link.note}</span>
                  </a>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <Label>Learn</Label>
            <ul className="mt-4 space-y-2.5">
              {FOOTER_LEARN.map((link) => (
                <li key={link.href}>
                  <a href={link.href} className="text-[12.5px] text-muted transition-colors hover:text-fg">
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <Label>Made by</Label>
            <p className="mt-4 text-[12.5px] text-muted">
              Developed with <span role="img" aria-label="love">❤️</span> by
            </p>
            <a href="https://gregoryam.com" target="_blank" rel="noopener noreferrer" className="mt-1 inline-block text-[14px] font-semibold tracking-[-0.02em] text-fg underline-offset-4 transition-colors hover:text-accent hover:underline">
              GregoryAM
            </a>
            <a href="https://gregoryam.com" target="_blank" rel="noopener noreferrer" className="mt-1 block text-[11.5px] text-subtle transition-colors hover:text-accent">
              gregoryam.com
            </a>
            <a href={KOFI_URL} target="_blank" rel="noopener noreferrer" className="mt-1 block text-[11.5px] text-subtle transition-colors hover:text-accent">
              ☕ Support on Ko-fi
            </a>
          </div>
        </div>

        <div className="mt-12 flex flex-wrap items-start justify-between gap-x-8 gap-y-4 border-t border-line pt-6">
          <p className="max-w-[620px] text-[11px] leading-relaxed text-subtle">
            Unofficial and not affiliated with Atlas Reality. Estimates use Atlas Earth's published base rates, your passport tier and the ad boost for your parcel
            count, so in-game amounts may differ slightly. The map removes parcel owners before the data reaches you.
          </p>
          <div className="flex w-full items-center justify-between gap-4 text-[11.5px] text-subtle sm:w-auto sm:justify-start">
            <span>© {new Date().getFullYear()} GregoryAM</span>
            <button
              type="button"
              onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
              className="inline-flex h-8 items-center gap-1.5 rounded-[6px] px-2.5 text-muted shadow-[inset_0_0_0_1px_var(--c-line)] transition-colors hover:text-fg hover:shadow-[inset_0_0_0_1px_var(--c-line-strong)] focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none"
            >
              Back to top <span aria-hidden>↑</span>
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
}

/* ------------------------------------------------------------- page */

export function HomePage({ state, r, dark, onToggleTheme }: { state: AppState; r: Results; dark: boolean; onToggleTheme: () => void }) {
  return (
    <div className="min-h-screen">
      <SiteNav page="home" dark={dark} onToggleTheme={onToggleTheme} />
      <main>
        <Intro state={state} r={r} />
        <RentSection state={state} r={r} />
        <BucksSection state={state} />
        <MapSection />
        <HowItWorksSection />
        <Features />
        <FaqSection />
        <ClosingCta />
      </main>
      <SiteFooter />
    </div>
  );
}
