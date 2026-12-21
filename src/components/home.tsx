/**
 * The homepage: a minimal editorial layout. A typographic hero, an index of the three tools, a
 * statement-style Rent section (green), a timeline-style Atlas Bucks section (gold), a grid of
 * facts, the method, an FAQ and a closing banner. The nav and footer are shared by every page.
 */
import { ArrowRight, Calculator, Check, ChevronDown, Coins, Hash, Map as MapIcon, Moon, Sun, Table2 } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import {
  AD_INTERVAL_MINUTES,
  BUCKS_PER_AD,
  LOGIN_BASE,
  LOGIN_CYCLE_DAYS,
  LOGIN_MILESTONES,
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
import { Amount, IconButton, cx } from "./ui";

const TOP_PASSPORT = PASSPORT_TIERS[PASSPORT_TIERS.length - 1].percent;

/** Each tool has its own page. */
export const CALCULATOR_URL = "/calculator/";
export const BUCKS_URL = "/bucks/";
export const RATES_URL = "/rates/";
export const TRACKER_URL = "/tracker/";
export const MAP_URL = "/map/";

export type Page = "home" | "calculator" | "bucks" | "rates" | "tracker" | "map";

export const PAGES: { page: Page; href: string; label: string; short: string }[] = [
  { page: "home", href: "/", label: "Home", short: "Home" },
  { page: "calculator", href: CALCULATOR_URL, label: "Rent calculator", short: "Rent" },
  { page: "bucks", href: BUCKS_URL, label: "Atlas Bucks", short: "Bucks" },
  { page: "rates", href: RATES_URL, label: "Rates & tiers", short: "Rates" },
  { page: "map", href: MAP_URL, label: "Parcel map", short: "Map" },
];

/** Homepage sections, shown in the nav on the homepage only. */
export const NAV_LINKS = [
  { href: "#rent", label: "Rent" },
  { href: "#bucks", label: "Atlas Bucks" },
  { href: "#how-it-works", label: "Method" },
  { href: "#faq", label: "FAQ" },
];

/* ------------------------------------------------------------- primitives */

/** A small quiet label above a block. */
function Kicker({ children, tone, className }: { children: ReactNode; tone?: "accent" | "gold"; className?: string }) {
  return <p className={cx("hp-kicker", tone === "accent" && "text-accent", tone === "gold" && "text-gold", className)}>{children}</p>;
}

function SectionHeading({ index, label, title, intro, tone, className }: { index?: string; label: string; title: ReactNode; intro?: ReactNode; tone?: "accent" | "gold"; className?: string }) {
  return (
    <div className={cx("max-w-[860px]", className)}>
      <div className="flex items-center gap-3">
        {index ? <span className="font-mono text-[11px] tabular text-subtle">{index}</span> : null}
        <p className={cx("hp-kicker flex items-center gap-2", tone === "gold" && "text-gold")}>
          <span aria-hidden className={cx("size-1 rounded-full", tone === "gold" ? "bg-gold" : "bg-accent")} />
          {label}
        </p>
        <span aria-hidden className="hidden h-px flex-1 bg-line sm:block" />
      </div>
      <h2 className="mt-5 text-[30px] font-semibold leading-[1.04] tracking-[-0.04em] text-fg sm:text-[40px]">{title}</h2>
      {intro ? <p className="mt-5 max-w-[580px] text-[14px] leading-relaxed text-muted">{intro}</p> : null}
    </div>
  );
}

export function PrimaryLink({ href, children, className, ...rest }: { href: string; children: ReactNode; className?: string } & { "aria-label"?: string }) {
  return (
    <a
      href={href}
      {...rest}
      className={cx(
        "group inline-flex h-10 items-center justify-center gap-2 rounded-[4px] bg-fg px-4 text-[13px] font-semibold text-[var(--c-canvas)] transition-opacity duration-150 hover:opacity-85 focus-visible:ring-2 focus-visible:ring-accent/50 focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--c-canvas)] focus-visible:outline-none",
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
        "group inline-flex h-10 items-center justify-center gap-2 rounded-[4px] px-4 text-[13px] font-medium text-fg shadow-[inset_0_0_0_1px_var(--c-line-strong)] transition-colors duration-150 hover:bg-elevated focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none",
        className,
      )}
    >
      {children}
    </a>
  );
}

export function IconTile({ children, tone }: { children: ReactNode; tone?: "accent" | "gold" }) {
  return (
    <span
      className={cx(
        "grid size-9 shrink-0 place-items-center rounded-[4px] shadow-[inset_0_0_0_1px_var(--c-line)] [&>svg]:size-4 [&>svg]:stroke-[1.6]",
        tone === "gold" ? "bg-gold-soft text-gold" : tone === "accent" ? "bg-accent-soft text-accent" : "bg-inset text-muted",
      )}
    >
      {children}
    </span>
  );
}

/* ------------------------------------------------------------- nav (shared) */

export function SiteNav({ page, dark, onToggleTheme }: { page: Page; dark: boolean; onToggleTheme: () => void }) {
  /* The homepage: one quiet bar with section links. */
  if (page === "home") {
    const homeShort: Record<string, string> = { Rent: "Rent", "Atlas Bucks": "Bucks", Method: "Method", FAQ: "FAQ" };
    const linkClass =
      "text-[12.5px] font-medium text-muted transition-colors hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 rounded-[4px]";
    return (
      <header className="sticky top-0 z-30 border-b border-line bg-[color-mix(in_oklab,var(--c-canvas)_88%,transparent)] backdrop-blur-xl">
        <div className="hp-wrap flex h-16 items-center justify-between gap-6">
          <a href="#top" className="flex shrink-0 items-center gap-2.5 rounded-[5px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40">
            <img src="/favicon.svg" alt="" width={24} height={24} className="size-6" />
            <span className="text-[13px] font-semibold tracking-[-0.02em] text-fg">Atlas Earth Calculator</span>
          </a>

          <nav aria-label="Sections" className="hidden items-center gap-7 md:flex">
            {NAV_LINKS.map((link) => (
              <a key={link.href} href={link.href} className={linkClass}>
                {link.label}
              </a>
            ))}
            <a href={RATES_URL} className={linkClass}>
              Rates &amp; tiers
            </a>
          </nav>

          <div className="flex shrink-0 items-center gap-2">
            <IconButton aria-label="Toggle light or dark theme" onClick={onToggleTheme}>
              {dark ? <Sun className="size-4" /> : <Moon className="size-4" />}
            </IconButton>
            <PrimaryLink href={CALCULATOR_URL} className="h-9 px-3.5 text-[12.5px]" aria-label="Open the calculator">
              <Calculator className="size-[15px]" strokeWidth={1.8} /> <span className="hidden sm:inline">Open calculator</span>
            </PrimaryLink>
          </div>
        </div>

        {/* Phones: the sections as tabs under the bar. */}
        <nav aria-label="Sections" className="hp-wrap dl-scroll flex gap-1 overflow-x-auto pb-2 md:hidden">
          {NAV_LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="flex-1 whitespace-nowrap rounded-[5px] px-2 py-1.5 text-center text-[12px] font-medium text-muted transition-colors hover:bg-elevated hover:text-fg"
            >
              {homeShort[link.label] ?? link.label}
            </a>
          ))}
          <a href={RATES_URL} className="flex-1 whitespace-nowrap rounded-[5px] px-2 py-1.5 text-center text-[12px] font-medium text-muted transition-colors hover:bg-elevated hover:text-fg">
            Rates
          </a>
        </nav>
      </header>
    );
  }

  return (
    <header className="sticky top-0 z-30 bg-[color-mix(in_oklab,var(--c-canvas)_78%,transparent)] backdrop-blur-xl backdrop-saturate-150">
      <div className="mx-auto flex h-16 w-full max-w-[1160px] items-center justify-between gap-6 px-5 sm:px-8">
        <a href="/" className="flex items-center gap-2.5">
          <img src="/favicon.svg" alt="" width={30} height={30} className="size-[30px]" />
          <span className="leading-none">
            <span className="block text-[14.5px] font-semibold tracking-[-0.025em] text-fg">Atlas Earth Calculator</span>
            <span className="mt-1.5 block font-mono text-[9.5px] uppercase tracking-[0.2em] text-subtle">Rent · Bucks</span>
          </span>
        </a>
        <nav aria-label="Pages" className="hidden items-center gap-7 md:flex">
          {PAGES.filter((item) => item.page !== "home").map((item) => (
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

/**
 * The top bar of the calculator dashboards. It sits inside the dashboard shell, shows the page you are on
 * (green for the rent calculator, gold for Atlas Bucks) and links to the other pages.
 */
export function DashboardNav({ page, dark, onToggleTheme }: { page: "calculator" | "bucks" | "rates" | "tracker"; dark: boolean; onToggleTheme: () => void }) {
  const gold = page === "bucks";
  const activeClass = gold
    ? "bg-gold-soft text-gold shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--c-gold)_35%,transparent)]"
    : "bg-accent-soft text-accent shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--c-accent)_35%,transparent)]";
  const icon = (item: (typeof PAGES)[number]): ReactNode => {
    if (item.page === "calculator") return <Calculator className="size-3.5" strokeWidth={1.8} />;
    if (item.page === "bucks") return <Coins className="size-3.5" strokeWidth={1.8} />;
    if (item.page === "tracker") return <Table2 className="size-3.5" strokeWidth={1.8} />;
    if (item.page === "map") return <MapIcon className="size-3.5" strokeWidth={1.8} />;
    return null;
  };
  return (
    <nav aria-label="Site" className="border-b border-line">
      <div className="mx-auto flex h-12 w-full max-w-[1320px] items-center justify-between gap-4 px-4 sm:px-6">
        <a href="/" className="flex shrink-0 items-center gap-2.5 rounded-[5px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40">
          <img src="/favicon.svg" alt="" width={22} height={22} className="size-[22px]" />
          <span className="text-[12.5px] font-semibold tracking-[-0.02em] text-fg">Atlas Earth Calculator</span>
        </a>

        <div className="hidden items-center gap-1 md:flex">
          {PAGES.map((item) => {
            const active = item.page === page;
            return (
              <a
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cx(
                  "inline-flex h-8 items-center gap-1.5 rounded-[5px] px-2.5 text-[12px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40",
                  active ? activeClass : "text-muted hover:bg-elevated hover:text-fg",
                )}
              >
                {icon(item)}
                {item.label}
              </a>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label="Toggle light or dark theme"
          className="grid size-8 shrink-0 place-items-center rounded-[5px] bg-inset text-muted shadow-[inset_0_0_0_1px_var(--c-line)] transition-colors hover:text-fg hover:shadow-[inset_0_0_0_1px_var(--c-line-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
        >
          {dark ? <Sun className="size-3.5" /> : <Moon className="size-3.5" />}
        </button>
      </div>

      {/* Phones: the pages as tabs under the bar. */}
      <div className="mx-auto flex w-full max-w-[1320px] gap-1 px-3 pb-2 md:hidden">
        {PAGES.map((item) => {
          const active = item.page === page;
          return (
            <a
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cx(
                "flex-1 whitespace-nowrap rounded-[5px] px-1.5 py-1.5 text-center text-[12px] font-medium transition-colors",
                active ? activeClass : "text-muted hover:bg-elevated hover:text-fg",
              )}
            >
              {item.short}
            </a>
          );
        })}
      </div>
    </nav>
  );
}

/* ------------------------------------------------------------- shared previews */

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
      <div className="flex h-1.5 gap-[2px] overflow-hidden rounded-[2px]">
        {parts
          .filter((part) => part.share > 0)
          .map((part) => (
            <span key={part.label} className="h-full min-w-[3px]" style={{ flexGrow: part.share / total, flexBasis: 0, background: part.color }} />
          ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5">
        {parts
          .filter((part) => part.share > 0)
          .map((part) => (
            <span key={part.label} className="inline-flex items-center gap-1.5 text-[11px] text-muted">
              <span className="size-1.5 rounded-[1px]" style={{ background: part.color }} />
              {part.label}
            </span>
          ))}
      </div>
    </div>
  );
}

/** Bars of Atlas Bucks earned each day, the login bonus included. Same shading rule as the Atlas
 * Bucks calculator: the most common day stays dim, and big login days stand out brighter. */
function BucksBars({ state, className }: { state: AppState; className?: string }) {
  const bars = useMemo(() => {
    const perDay = bucksFor(state.bucksHoursPerDay, MONTH_DAYS).day;
    return project(14, state.loginDay, state.explorerClub, perDay, 14).daily;
  }, [state.bucksHoursPerDay, state.loginDay, state.explorerClub]);
  const top = Math.max(1, ...bars);
  const counts = new Map<number, number>();
  bars.forEach((value) => counts.set(value, (counts.get(value) ?? 0) + 1));
  const typical = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;
  return (
    <div className={cx("flex items-end gap-[3px]", className)} role="img" aria-label="Atlas Bucks earned each day over the next two weeks, big login days brighter">
      {bars.map((value, i) => (
        <span
          key={i}
          title={`In ${i + 1} ${i === 0 ? "day" : "days"}: ${formatCount(Math.round(value))} AB`}
          className={cx("min-h-[3px] flex-1 rounded-[2px] bg-gold", value > typical ? "opacity-90" : "opacity-30")}
          style={{ height: `${Math.max(6, (value / top) * 100)}%` }}
        />
      ))}
    </div>
  );
}

/** A quiet numbered point under a section. */
function PointList({ points, gold }: { points: { title: string; text: string }[]; gold?: boolean }) {
  return (
    <ul className="mt-10 grid gap-x-8 gap-y-7 sm:grid-cols-2 lg:grid-cols-4">
      {points.map((point, index) => (
        <li key={point.title} className="border-t border-line pt-5">
          <span className={cx("font-mono text-[10.5px] tabular", gold ? "text-gold" : "text-accent")}>{String(index + 1).padStart(2, "0")}</span>
          <h3 className="mt-2.5 text-[13.5px] font-semibold tracking-[-0.01em] text-fg">{point.title}</h3>
          <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted">{point.text}</p>
        </li>
      ))}
    </ul>
  );
}

/* ------------------------------------------------------------- hero */

export function Intro() {
  const stats = [
    { value: "18", label: "Decimal places kept, so nothing is rounded" },
    { value: String(US_BOOST_TIERS.length), label: "Ad boost tiers, set by your parcel count" },
    { value: `${BUCKS_PER_AD} AB`, label: `For each ad, one every ${AD_INTERVAL_MINUTES} minutes` },
    { value: `+${TOP_PASSPORT}%`, label: "Top passport bonus from location badges" },
  ];
  return (
    <section id="top" className="scroll-mt-20">
      <div className="hp-wrap pb-16 pt-8 sm:pb-24 sm:pt-12">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
          <p className="hp-kicker flex items-center gap-2">
            <span aria-hidden className="size-1 rounded-full bg-accent" />
            Atlas Earth · Rent &amp; Atlas Bucks
          </p>
          <p className="hp-kicker">Independent guide · No account · Saved in this browser</p>
        </div>

        <h1 className="mt-10 max-w-[1000px] text-[40px] font-semibold leading-[0.98] tracking-[-0.05em] text-fg sm:text-[60px] lg:text-[74px]">
          Know exactly what your land earns. <em className="block italic text-accent">Down to the last digit.</em>
        </h1>

        <div className="mt-9 flex flex-col gap-7 sm:flex-row sm:items-end sm:justify-between">
          <p className="max-w-[520px] text-[15px] leading-relaxed text-muted">
            A precise rent calculator and Atlas Bucks planner for Atlas Earth. See your income at every period, and plan the parcels that come next.
          </p>
          <div className="flex flex-wrap items-center gap-2.5">
            <PrimaryLink href={CALCULATOR_URL}>
              Open the rent calculator <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
            </PrimaryLink>
            <SecondaryLink href={BUCKS_URL}>
              <Coins className="size-4 text-gold" strokeWidth={1.8} /> Atlas Bucks planner
            </SecondaryLink>
          </div>
        </div>

        <div className="mt-14 grid grid-cols-2 gap-y-8 border-y border-line py-8 sm:grid-cols-4 sm:divide-x sm:divide-line">
          {stats.map((stat, index) => (
            <div key={stat.label} className={cx("min-w-0", index > 0 && "sm:pl-6", index < stats.length - 1 && "sm:pr-6")}>
              <p className="hp-num text-[30px] font-semibold leading-none tracking-[-0.045em] text-fg sm:text-[38px]">{stat.value}</p>
              <p className="mt-2.5 max-w-[190px] text-[11.5px] leading-snug text-subtle">{stat.label}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------- tools */

const TOOLS: { href: string; icon: ReactNode; number: string; title: string; text: string; cta: string }[] = [
  {
    href: CALCULATOR_URL,
    icon: <Calculator />,
    number: "01",
    title: "Rent calculator",
    text: "Your rent per second, hour, day, month and year, with your ad boost, passport badges and SRB events.",
    cta: "Open the rent calculator",
  },
  {
    href: BUCKS_URL,
    icon: <Coins />,
    number: "02",
    title: "Atlas Bucks calculator",
    text: "Turn your ad time and daily login bonus into a date. See the Atlas Bucks to any goal, or what you earn over time.",
    cta: "Open the Atlas Bucks planner",
  },
  {
    href: RATES_URL,
    icon: <Hash />,
    number: "03",
    title: "Rates & tiers",
    text: "Every base rate, ad boost tier, passport bonus and Super Rent Boost rule, with your own tier marked.",
    cta: "Browse the rates",
  },
];

export function ToolsSection() {
  return (
    <section id="tools" className="scroll-mt-20 border-t border-line">
      <div className="hp-wrap hp-pad">
        <SectionHeading
          index="01"
          label="Contents"
          title={
            <>
              Three tools. <em className="italic text-accent">One place.</em>
            </>
          }
          intro="Everything you need to understand your land and plan the next parcel. Free, with no sign-up."
        />
        <div className="mt-12 border-t border-line">
          {TOOLS.map((tool) => (
            <a
              key={tool.href}
              href={tool.href}
              className="hp-row group flex flex-col gap-2 border-b border-line px-2 py-6 sm:grid sm:grid-cols-[56px_minmax(0,0.9fr)_minmax(0,1.15fr)_auto] sm:items-center sm:gap-6 sm:py-8"
            >
              <span className="hidden font-mono text-[11px] tabular text-subtle sm:block">{tool.number}</span>
              <span className="flex min-w-0 items-center gap-3">
                <span className="text-muted [&>svg]:size-[18px] [&>svg]:stroke-[1.6]">{tool.icon}</span>
                <h3 className="text-[18px] font-semibold leading-tight tracking-[-0.025em] text-fg sm:text-[21px]">{tool.title}</h3>
              </span>
              <p className="text-[13px] leading-relaxed text-muted sm:pr-6">{tool.text}</p>
              <span className="mt-2 inline-flex items-center gap-2 text-[12.5px] font-medium text-muted transition-colors group-hover:text-fg sm:mt-0">
                <span className="hidden lg:inline">{tool.cta}</span>
                <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
              </span>
            </a>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------- rent: a statement */

const RENT_POINTS = [
  { title: "Every digit kept", text: "Rent per second is tiny. Amounts are exact, never rounded to cents." },
  { title: "Your boost, chosen", text: "The ad boost follows your parcel count, from 30× down to 2×. You set the hours." },
  { title: "SRB events", text: `A ${SRB_EVENT_HOURS}-hour event pays ${formatMultiplier(SRB_MULTIPLIER)} on your first ${formatCount(SRB_PARCEL_CAP)} parcels.` },
  { title: "Passport badges", text: `Badges raise rent by up to +${TOP_PASSPORT}%, with the next tier in view.` },
];

export function RentSection({ state, r }: { state: AppState; r: Results }) {
  const { sample, shown } = useRentPreview(state, r);
  const srb = shown.schedule.srbEnabled;
  const periods = [
    { label: "Per second", value: shown.withBoosts.second },
    { label: "Per hour", value: shown.withBoosts.hour },
    { label: "Per day", value: shown.withBoosts.day, active: true },
    { label: "Per week", value: shown.withBoosts.week },
    { label: "Per month", value: shown.withBoosts.month },
    { label: "Per year", value: srb ? shown.yearWithSrb : shown.withBoosts.year, srb },
  ];
  const yourCounts = sample ? SAMPLE_COUNTS : state.counts;
  const facts = [
    { label: "Ad boost", note: `${formatCount(shown.totalParcels)} parcels`, value: formatMultiplier(shown.regular.multiplier), tone: "text-accent" },
    { label: "Passport", note: "Location badges add a bonus", value: `+${shown.passport}%`, tone: shown.passport > 0 ? "text-accent" : "text-muted" },
    {
      label: "Super Rent Boost",
      note: srb ? `${formatCount(state.srbEventsPerMonth)} events a month` : "Events are off",
      value: srb ? formatMultiplier(SRB_MULTIPLIER) : "Off",
      tone: srb ? "text-gold" : "text-muted",
    },
  ];

  return (
    <section id="rent" className="scroll-mt-20 border-t border-line">
      <div className="hp-wrap hp-pad">
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-6">
          <SectionHeading
            index="02"
            label="Rent calculator"
            title={
              <>
                What your land <em className="italic text-accent">actually earns.</em>
              </>
            }
            intro="Your rent at every period, from one second to a year, with your ad boost, passport badges and Super Rent Boost events."
          />
          <div className="hidden items-center gap-5 pb-1 sm:flex">
            <a href={RATES_URL} className="group inline-flex items-center gap-1.5 text-[12.5px] font-medium text-muted transition-colors hover:text-fg">
              Every rate and tier <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
            </a>
            <PrimaryLink href={CALCULATOR_URL}>
              Open the calculator <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
            </PrimaryLink>
          </div>
        </div>

        {/* The statement: a big daily figure and a ledger of every period. */}
        <div className="hp-card mt-10 overflow-hidden">
          <div className="grid lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
            <div className="border-b border-line p-6 sm:p-9 lg:border-b-0 lg:border-r">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Kicker tone="accent">Estimated rent · per day</Kicker>
                <span className="hp-kicker">Fig. 01</span>
              </div>
              <p className="hp-num mt-5 break-all text-[46px] font-semibold leading-[0.95] tracking-[-0.05em] text-fg sm:text-[62px]">
                <Amount
                  value={formatAmount(shown.withBoosts.day)}
                  prefixClass="mr-[0.03em] inline-block -translate-y-[0.36em] text-[0.4em] text-muted"
                  dimClass="text-subtle"
                />
              </p>
              <p className="mt-4 max-w-[470px] text-[12.5px] leading-relaxed text-muted">
                At {formatMultiplier(shown.regular.multiplier)} ad boost
                {shown.passport > 0 ? ` and +${shown.passport}% passport` : ", no passport bonus"}
                {srb ? ", with SRB events counted in the year" : ""}. Every digit is exact, never rounded to cents.
              </p>

              <div className="mt-9">
                <div className="flex items-center justify-between pb-2.5 text-[11px] text-subtle">
                  <span>Period</span>
                  <span>With your boost</span>
                </div>
                {periods.map((period) => (
                  <div
                    key={period.label}
                    className={cx(
                      "flex items-baseline justify-between gap-4 border-t border-line py-3.5",
                      period.active && "-mx-3 rounded-[6px] border-t-transparent bg-accent-soft px-3",
                    )}
                  >
                    <span className={cx("flex items-center gap-2 text-[13px]", period.active ? "font-semibold text-fg" : "text-muted")}>
                      {period.label}
                      {period.srb ? (
                        <span className="rounded-[3px] bg-gold-soft px-1.5 py-px text-[9.5px] font-medium uppercase tracking-[0.06em] text-gold">SRB</span>
                      ) : null}
                    </span>
                    <span className={cx("hp-num break-all text-right text-[14px] font-semibold", period.active ? "text-accent" : "text-fg")}>
                      <Amount value={formatAmount(period.value)} dimClass="text-subtle" />
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-col">
              <div className="p-6 sm:p-8">
                <Kicker>Your numbers</Kicker>
                <dl className="mt-4 divide-y divide-line border-t border-line">
                  {facts.map((fact) => (
                    <div key={fact.label} className="flex items-center justify-between gap-4 py-3.5">
                      <div className="min-w-0">
                        <dt className="text-[12.5px] font-medium text-fg">{fact.label}</dt>
                        <dd className="mt-0.5 text-[11px] text-subtle">{fact.note}</dd>
                      </div>
                      <dd className={cx("hp-num shrink-0 text-[15px] font-semibold", fact.tone)}>{fact.value}</dd>
                    </div>
                  ))}
                </dl>
              </div>

              <div className="border-t border-line p-6 sm:p-8">
                <Kicker>Where it comes from</Kicker>
                <div className="mt-4">
                  <RarityBar counts={yourCounts} />
                </div>
              </div>

              <div className="mt-auto border-t border-line p-6 sm:p-8">
                <p className="text-[12px] leading-relaxed text-subtle">Change your parcels, boost hours or badges, and every period updates at once.</p>
                <div className="mt-4">
                  <PrimaryLink href={CALCULATOR_URL}>
                    Run your own numbers <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
                  </PrimaryLink>
                </div>
              </div>
            </div>
          </div>
        </div>

        <p className="mt-4 max-w-[720px] text-[11.5px] leading-relaxed text-subtle">
          Fig. 01 · Rent by period at your saved boost and passport.{" "}
          {sample ? "Shown with an example portfolio of 150 parcels; open the calculator to use your own numbers." : "Shown with your saved numbers."}
        </p>

        <PointList points={RENT_POINTS} />
      </div>
    </section>
  );
}

/* ------------------------------------------------------------- bucks: a timeline */

const BUCKS_POINTS = [
  { title: "Days to any goal", text: "100, 500 or 10,000 Atlas Bucks, or a goal of your own." },
  { title: "Earn over time", text: "Look ahead 7, 30 or 90 days and see the balance still to come." },
  { title: "Login bonuses", text: `A bonus each day of the ${LOGIN_CYCLE_DAYS}-day cycle.` },
  { title: "What patience saves", text: "The Atlas Bucks a pack would cost, earned for free instead." },
];

export function BucksSection({ state }: { state: AppState }) {
  const ads = bucksFor(state.bucksHoursPerDay, MONTH_DAYS);
  const needed = Math.max(0, state.bucksGoal - state.bucksOwned);
  const run = daysToBucks(needed, state.loginDay, state.explorerClub, ads.day);
  const days = needed === 0 ? 0 : run.days;
  const bonus = state.explorerClub ? LOGIN_BASE.explorer : LOGIN_BASE.free;
  const goalPct = Math.min(100, Math.max(2, (state.bucksOwned / Math.max(1, state.bucksGoal)) * 100));
  const readyOn = new Date(Date.now() + Math.max(1, days) * 86_400_000).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", year: "numeric" });
  const barsHaveMilestone = Array.from({ length: 14 }, (_, i) => ((state.loginDay + i) % LOGIN_CYCLE_DAYS) + 1).some((day) => LOGIN_MILESTONES.some((milestone) => milestone.day === day));
  const cells = [
    { label: "From login", value: formatCount(needed === 0 ? state.bucksOwned : run.fromLogin) },
    { label: "From ads", value: formatCount(needed === 0 ? 0 : run.fromAds) },
    { label: "Earned a day", value: formatCount(ads.day) },
    { label: "To collect", value: formatCount(needed) },
  ];
  const plan = [
    { label: "Balance", note: "Atlas Bucks you have now", value: `${formatCount(state.bucksOwned)} AB` },
    { label: "Goal", note: "The target you picked", value: `${formatCount(state.bucksGoal)} AB` },
    { label: "Ad time", note: `${formatCount(ads.adsPerDay)} ads a day`, value: `${formatCount(state.bucksHoursPerDay)} h` },
    { label: "Login day", note: "Collected today", value: `Day ${state.loginDay} of ${LOGIN_CYCLE_DAYS}` },
  ];

  return (
    <section id="bucks" className="scroll-mt-20 border-t border-line">
      <div className="hp-wrap hp-pad">
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-6">
          <SectionHeading
            index="03"
            tone="gold"
            label="Atlas Bucks calculator"
            title={
              <>
                Plan your next <em className="italic text-gold">parcel.</em>
              </>
            }
            intro={`An ad every ${AD_INTERVAL_MINUTES} minutes pays ${BUCKS_PER_AD} Atlas Bucks. The planner turns your ad time and login bonus into a date.`}
          />
          <div className="hidden pb-1 sm:block">
            <PrimaryLink href={BUCKS_URL}>
              Open the planner <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
            </PrimaryLink>
          </div>
        </div>

        {/* The timeline: a countdown, one rail from your balance to your goal, and the split. */}
        <div className="hp-card mt-10 p-6 sm:p-9">
          <div className="flex flex-wrap items-start justify-between gap-x-10 gap-y-6">
            <div className="min-w-0">
              <div className="flex items-center gap-3">
                <Kicker tone="gold">Days to your goal</Kicker>
                <span aria-hidden className="h-px w-10 bg-line" />
                <span className="hp-kicker">Fig. 02</span>
              </div>
              <p key={days} className="animate-num hp-num mt-4 text-[46px] font-semibold leading-[0.95] tracking-[-0.05em] text-gold sm:text-[62px]">
                {needed === 0 ? (
                  "Reached"
                ) : (
                  <>
                    {formatCount(days)} <span className="text-[0.46em] italic tracking-normal text-muted">{days === 1 ? "day" : "days"}</span>
                  </>
                )}
              </p>
              <p className="mt-4 max-w-[520px] text-[12.5px] leading-relaxed text-muted">
                {needed === 0
                  ? `You have ${formatCount(state.bucksOwned)} AB, ${formatCount(state.bucksOwned - state.bucksGoal)} over your goal.`
                  : `Ready on ${readyOn}. That is the login bonus plus ${formatCount(ads.adsPerDay)} ads a day at ${formatCount(state.bucksHoursPerDay)} h.`}
              </p>
            </div>
            <dl className="flex gap-10 text-right">
              <div>
                <dt className="text-[11.5px] text-subtle">Now</dt>
                <dd className="hp-num mt-1.5 text-[20px] font-semibold tracking-[-0.02em] text-fg">{formatCount(state.bucksOwned)} AB</dd>
              </div>
              <div>
                <dt className="text-[11.5px] text-subtle">Goal</dt>
                <dd className="hp-num mt-1.5 text-[20px] font-semibold tracking-[-0.02em] text-fg">{formatCount(state.bucksGoal)} AB</dd>
              </div>
            </dl>
          </div>

          <div className="mt-10">
            <div className="relative h-2 rounded-full bg-[var(--c-line)]">
              <span className="absolute inset-y-0 left-0 rounded-full bg-gold" style={{ width: `${goalPct}%` }} />
              <span
                aria-hidden
                className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[var(--c-surface-solid)] bg-gold"
                style={{ left: `${goalPct}%` }}
              />
            </div>
            <div className="hp-num mt-3 flex items-center justify-between gap-3 text-[11.5px] text-subtle">
              <span>{formatCount(state.bucksOwned)} AB now</span>
              <span>{needed === 0 ? "Goal reached" : `${formatCount(needed)} AB to go`}</span>
              <span>{formatCount(state.bucksGoal)} AB goal</span>
            </div>
          </div>

          <div className="mt-10 grid grid-cols-2 gap-y-6 border-t border-line pt-7 sm:grid-cols-4 sm:divide-x sm:divide-line">
            {cells.map((cell, index) => (
              <div key={cell.label} className={cx("min-w-0", index > 0 && "sm:pl-7", index < cells.length - 1 && "sm:pr-7")}>
                <p className="text-[11.5px] text-subtle">{cell.label}</p>
                <p className="hp-num mt-1.5 text-[24px] font-semibold leading-none tracking-[-0.03em] text-fg">{cell.value}</p>
              </div>
            ))}
          </div>
        </div>

        <p className="mt-4 max-w-[720px] text-[11.5px] leading-relaxed text-subtle">
          Fig. 02 · Days to your goal from the login bonus and ad time you chose. The rail runs from your balance to your goal.
        </p>

        {/* Three quiet columns: the run rate, the login bonus and the saved plan. */}
        <div className="mt-10 grid gap-x-10 gap-y-10 lg:grid-cols-3">
          <div>
            <Kicker tone="gold">Earned over two weeks</Kicker>
            <BucksBars state={state} className="mt-5 h-16" />
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-subtle">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-[1px] bg-gold opacity-30" /> Regular day
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-[1px] bg-gold" /> Big login day
              </span>
            </div>
            <div className="mt-5 flex divide-x divide-line border-t border-line pt-4">
              <div className="min-w-0 flex-1 pr-4">
                <p className="text-[11.5px] text-subtle">Per week</p>
                <p className="hp-num mt-1 text-[16px] font-semibold text-fg">{formatCount(ads.week)}</p>
              </div>
              <div className="min-w-0 flex-1 pl-4">
                <p className="text-[11.5px] text-subtle">Per month</p>
                <p className="hp-num mt-1 text-[16px] font-semibold text-fg">{formatCount(ads.month)}</p>
              </div>
            </div>
            <p className="mt-3 text-[11.5px] leading-relaxed text-subtle">
              {formatCount(ads.day)} AB a day, login bonus included.
              {barsHaveMilestone ? " Brighter bars are days with a bigger login bonus." : " No big login day falls in these two weeks."}
            </p>
          </div>

          <div>
            <Kicker tone="gold">Login bonus today</Kicker>
            <p className="hp-num mt-5 text-[34px] font-semibold leading-none tracking-[-0.04em] text-fg">
              +{formatCount(bonus)} <span className="text-[0.45em] font-medium text-muted">AB</span>
            </p>
            <p className="mt-2.5 text-[12px] leading-relaxed text-muted">
              Each day of the {LOGIN_CYCLE_DAYS}-day login cycle pays a bonus. Big days pay more. {state.explorerClub ? "Explorer Club is on." : "Free plan."}
            </p>
            <div className="mt-4 flex flex-wrap gap-1.5">
              {LOGIN_MILESTONES.map((milestone) => (
                <span
                  key={milestone.day}
                  title={`Day ${milestone.day}: ${state.explorerClub ? milestone.explorer : milestone.free} AB`}
                  className="rounded-[5px] bg-gold-soft px-2 py-1 text-[11px] font-medium text-gold"
                >
                  Day {milestone.day}
                </span>
              ))}
            </div>
          </div>

          <div>
            <Kicker tone="gold">Your plan</Kicker>
            <dl className="mt-4 divide-y divide-line border-t border-line">
              {plan.map((row) => (
                <div key={row.label} className="flex items-center justify-between gap-4 py-3">
                  <div className="min-w-0">
                    <dt className="text-[12.5px] font-medium text-fg">{row.label}</dt>
                    <dd className="mt-0.5 truncate text-[11px] text-subtle">{row.note}</dd>
                  </div>
                  <dd className="hp-num shrink-0 text-[13.5px] font-semibold text-fg">{row.value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>

        <PointList points={BUCKS_POINTS} gold />
      </div>
    </section>
  );
}

/* ------------------------------------------------------------- facts grid */

function BoostTierBars() {
  const tiers = US_BOOST_TIERS;
  const top = tiers[0].multiplier;
  return (
    <div>
      <div aria-hidden className="flex h-28 items-end gap-1.5">
        {tiers.map((tier, i) => (
          <span
            key={tier.minParcels}
            className={cx("flex-1 rounded-t-[3px]", i === 0 ? "bg-accent" : "bg-[color-mix(in_oklab,var(--c-accent)_30%,transparent)]")}
            style={{ height: `${Math.max(10, (tier.multiplier / top) * 100)}%` }}
            title={`${tier.multiplier}× from ${formatCount(tier.minParcels)} parcels`}
          />
        ))}
      </div>
      <div className="mt-3 flex items-center justify-between gap-3 border-t border-line pt-3 text-[11px] text-subtle">
        <span>
          <span className="font-medium text-accent">{formatMultiplier(top)}</span> · 1 parcel
        </span>
        <span>{formatMultiplier(tiers[tiers.length - 1].multiplier)} · 1,501+ parcels</span>
      </div>
    </div>
  );
}

/** The passport ladder: each badge tier on a line, with its bonus under it. */
function PassportLadder() {
  const tiers = PASSPORT_TIERS.slice(1);
  return (
    <div>
      <div className="relative h-px bg-[var(--c-line-strong)]">
        {tiers.map((tier, i) => (
          <span
            key={tier.minBadges}
            className={cx(
              "absolute top-1/2 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent",
              i === tiers.length - 1 ? "opacity-100" : "opacity-40",
            )}
            style={{ left: `${(i / (tiers.length - 1)) * 100}%` }}
          />
        ))}
      </div>
      <div className="mt-4 grid grid-cols-5 gap-1">
        {tiers.map((tier, i) => (
          <div key={tier.minBadges} className={cx("min-w-0", i === 0 && "text-left", i === tiers.length - 1 && "text-right", i > 0 && i < tiers.length - 1 && "text-center")}>
            <p className={cx("text-[12.5px] font-semibold tabular", i === tiers.length - 1 ? "text-accent" : "text-fg")}>+{tier.percent}%</p>
            <p className="mt-0.5 text-[10.5px] text-subtle">{formatCount(tier.minBadges)}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

export function Features() {
  const cardClass = "hp-card flex flex-col p-6 sm:p-8";
  return (
    <section id="features" className="scroll-mt-20 border-t border-line">
      <div className="hp-wrap hp-pad">
        <SectionHeading
          index="04"
          label="The details"
          title={
            <>
              Built to be <em className="italic text-accent">trusted.</em>
            </>
          }
          intro="The details that make the numbers right, and the tool pleasant to use."
        />
        <div className="mt-12 grid gap-4 lg:grid-cols-12">
          <article className={cx(cardClass, "lg:col-span-7")}>
            <Kicker className="mb-4">Fig. 03</Kicker>
            <h3 className="text-[19px] font-semibold leading-tight tracking-[-0.025em] text-fg">Exact arithmetic, every digit</h3>
            <p className="mt-2 max-w-[460px] text-[13px] leading-relaxed text-muted">
              Rent per second is tiny. The calculator works with exact numbers and never rounds to cents, so your figures match the maths by hand.
            </p>
            <div className="hp-inset mt-8 p-5">
              <div className="flex items-center justify-between gap-3">
                <Kicker>One parcel, one second</Kicker>
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-accent">
                  <Check className="size-3" strokeWidth={2.4} /> Exact
                </span>
              </div>
              <p className="mt-3 break-all font-mono text-[20px] font-medium leading-tight tracking-[-0.03em] text-fg sm:text-[26px]">
                $0.000000<span className="text-accent">0026019726</span>
              </p>
            </div>
          </article>

          <article className={cx(cardClass, "lg:col-span-5")}>
            <Kicker className="mb-4">Fig. 04</Kicker>
            <h3 className="text-[19px] font-semibold leading-tight tracking-[-0.025em] text-fg">Boost tiers that follow your land</h3>
            <p className="mt-2 max-w-[420px] text-[13px] leading-relaxed text-muted">
              The ad boost comes from how many parcels you own: {US_BOOST_TIERS.length} tiers, from {formatMultiplier(US_BOOST_TIERS[0].multiplier)} down to{" "}
              {formatMultiplier(US_BOOST_TIERS[US_BOOST_TIERS.length - 1].multiplier)}. You set the hours.
            </p>
            <div className="mt-auto pt-8">
              <BoostTierBars />
            </div>
          </article>

          <article className={cx(cardClass, "lg:col-span-4")}>
            <Kicker className="mb-4">Fig. 05</Kicker>
            <h3 className="text-[16px] font-semibold leading-tight tracking-[-0.02em] text-fg">Passport badges</h3>
            <p className="mt-2 text-[13px] leading-relaxed text-muted">Each badge tier lifts every parcel, up to +{TOP_PASSPORT}%.</p>
            <div className="mt-auto pt-8">
              <Kicker className="mb-4">Bonus by badges</Kicker>
              <PassportLadder />
            </div>
          </article>

          <article className={cx(cardClass, "lg:col-span-4")}>
            <Kicker className="mb-4">Fig. 06</Kicker>
            <h3 className="text-[16px] font-semibold leading-tight tracking-[-0.02em] text-fg">Super Rent Boost ready</h3>
            <p className="mt-2 text-[13px] leading-relaxed text-muted">
              SRB events pay {formatMultiplier(SRB_MULTIPLIER)} for {SRB_EVENT_HOURS} hours on your first {formatCount(SRB_PARCEL_CAP)} parcels. The year total includes them.
            </p>
            <div className="mt-auto flex flex-wrap items-end justify-between gap-3 pt-8">
              <p className="hp-num text-[42px] font-semibold leading-none tracking-[-0.05em] text-gold">{formatMultiplier(SRB_MULTIPLIER)}</p>
              <span className="rounded-[5px] bg-gold-soft px-2 py-1 text-[11px] font-medium text-gold">{SRB_EVENT_HOURS} h event</span>
            </div>
          </article>

          <article className={cx(cardClass, "lg:col-span-4")}>
            <Kicker className="mb-4">Fig. 07</Kicker>
            <h3 className="text-[16px] font-semibold leading-tight tracking-[-0.02em] text-fg">Private by design</h3>
            <p className="mt-2 text-[13px] leading-relaxed text-muted">No account, no sign-up. Your numbers stay in this browser on this device.</p>
            <ul className="mt-auto space-y-2.5 border-t border-line pt-5">
              {["Saved in this browser", "No account needed", "Works offline"].map((item) => (
                <li key={item} className="flex items-center gap-2.5 text-[12.5px] text-muted">
                  <Check className="size-3.5 shrink-0 text-accent" strokeWidth={2.2} />
                  {item}
                </li>
              ))}
            </ul>
          </article>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------- method */

const STEPS: { title: string; formula: string; text: string }[] = [
  { title: "Base rent", formula: "Σ parcels × rate", text: "Each rarity earns a fixed amount per parcel per second. Your parcels are added up." },
  { title: "Passport", formula: "× (1 + bonus %)", text: "The passport bonus multiplies everything once: 2× with +25% is 2.5×." },
  { title: "Ad boost", formula: "boosted h × boost + rest × 1", text: "A day counts your boosted hours at your boost and the rest at 1×. A full day is never assumed." },
  {
    title: "Super Rent Boost",
    formula: `${formatMultiplier(SRB_MULTIPLIER)} for ${SRB_EVENT_HOURS} h`,
    text: `During an event, a running boost pays ${formatMultiplier(SRB_MULTIPLIER)} instead, on your first ${formatCount(SRB_PARCEL_CAP)} parcels.`,
  },
];

const METHOD_FACTS = [
  { term: "A month", value: "the current calendar month" },
  { term: "A year", value: "365 days" },
  { term: "Rounding", value: "never, every digit is shown" },
];

export function HowItWorksSection({ state, r }: { state: AppState; r: Results }) {
  const { sample, shown } = useRentPreview(state, r);
  return (
    <section id="how-it-works" className="scroll-mt-20 border-t border-line">
      <div className="hp-wrap hp-pad">
        <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,0.75fr)_minmax(0,1.25fr)] lg:gap-16">
          <div className="lg:sticky lg:top-24">
            <SectionHeading
              index="05"
              label="The method"
              title={
                <>
                  The maths, <em className="italic text-accent">in the open.</em>
                </>
              }
              intro="The same formula the game uses, applied exactly. Follow the chain from your parcels to your rent."
            />
            <dl className="mt-8 divide-y divide-line border-y border-line">
              {METHOD_FACTS.map((fact) => (
                <div key={fact.term} className="flex items-baseline justify-between gap-4 py-3">
                  <dt className="text-[11.5px] text-subtle">{fact.term}</dt>
                  <dd className="text-right text-[12.5px] text-muted">{fact.value}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-8">
              <SecondaryLink href={RATES_URL}>
                Every rate and tier <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
              </SecondaryLink>
            </div>
          </div>

          {/* The formula chain, read from top to bottom. */}
          <div className="hp-card overflow-hidden">
            <div className="flex items-center justify-between gap-3 border-b border-line px-6 py-4 sm:px-8">
              <Kicker>How the rent is worked out</Kicker>
              <span className="text-[11.5px] text-subtle">Step by step</span>
            </div>

            {STEPS.map((step, index) => (
              <div key={step.title} className="flex items-start gap-5 border-b border-line px-6 py-6 sm:px-8">
                <span className="mt-0.5 shrink-0 font-mono text-[11px] tabular text-subtle">{String(index + 1).padStart(2, "0")}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                    <h3 className="text-[15px] font-semibold tracking-[-0.015em] text-fg">{step.title}</h3>
                    <code className="rounded-[5px] bg-inset px-2 py-1 font-mono text-[10.5px] text-muted shadow-[inset_0_0_0_1px_var(--c-line)]">{step.formula}</code>
                  </div>
                  <p className="mt-2 max-w-[500px] text-[12.5px] leading-relaxed text-muted">{step.text}</p>
                </div>
              </div>
            ))}

            <div className="bg-accent-soft px-6 py-6 sm:px-8">
              <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
                <div>
                  <Kicker>Then your rent</Kicker>
                  <p className="mt-1.5 text-[12.5px] text-muted">With the {sample ? "example portfolio" : "your portfolio"}, every day:</p>
                </div>
                <p className="break-all text-[28px] font-semibold leading-none tracking-[-0.04em] text-fg sm:text-[34px]">
                  <Amount
                    value={formatAmount(shown.withBoosts.day)}
                    prefixClass="mr-[0.04em] inline-block -translate-y-[0.44em] text-[0.44em] font-medium tracking-normal text-muted"
                    dimClass="text-subtle"
                  />
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------- FAQ */

const FAQ: { q: string; a: string }[] = [
  {
    q: "What is on this site?",
    a: "Two tools for Atlas Earth. The rent calculator shows what your parcels earn. The Atlas Bucks calculator shows when you reach an Atlas Bucks goal.",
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

const FAQ_LINKS: { href: string; icon: ReactNode; label: string; note: string }[] = [
  { href: CALCULATOR_URL, icon: <Calculator />, label: "Rent calculator", note: "Every period, every digit" },
  { href: BUCKS_URL, icon: <Coins />, label: "Atlas Bucks planner", note: "Goals, ads and login bonuses" },
  { href: RATES_URL, icon: <Hash />, label: "Rates & tiers", note: "Every rate, boost and bonus" },
];

export function FaqSection() {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <section id="faq" className="scroll-mt-20 border-t border-line">
      <div className="hp-wrap hp-pad">
        <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,0.75fr)_minmax(0,1.25fr)] lg:gap-16">
          <div className="lg:sticky lg:top-24">
            <SectionHeading
              index="06"
              label="FAQ"
              title={
                <>
                  Questions, <em className="italic text-accent">answered.</em>
                </>
              }
              intro="The short answers to the things people ask most."
            />
            <div className="mt-8 border-t border-line">
              {FAQ_LINKS.map((link) => (
                <a key={link.href} href={link.href} className="hp-row group flex items-center justify-between gap-3 border-b border-line px-1 py-4">
                  <span className="flex min-w-0 items-center gap-3">
                    <span className="text-subtle [&>svg]:size-4 [&>svg]:stroke-[1.6]">{link.icon}</span>
                    <span className="min-w-0">
                      <span className="block text-[13px] font-medium text-fg">{link.label}</span>
                      <span className="mt-0.5 block truncate text-[11.5px] text-subtle">{link.note}</span>
                    </span>
                  </span>
                  <ArrowRight className="size-4 shrink-0 text-subtle transition-transform group-hover:translate-x-0.5" />
                </a>
              ))}
            </div>
          </div>

          {/* One flat list of questions, foldable one at a time. */}
          <div className="hp-card overflow-hidden">
            {FAQ.map((entry, i) => {
              const active = i === open;
              return (
                <div key={entry.q} className={cx(i > 0 && "border-t border-line")}>
                  <button
                    type="button"
                    aria-expanded={active}
                    onClick={() => setOpen(active ? null : i)}
                    className="group flex w-full items-center gap-4 px-6 py-5 text-left focus-visible:outline-none sm:px-8"
                  >
                    <span
                      className={cx(
                        "min-w-0 flex-1 text-[14px] font-medium leading-snug tracking-[-0.01em] transition-colors sm:text-[15px]",
                        active ? "text-fg" : "text-muted group-hover:text-fg",
                      )}
                    >
                      {entry.q}
                    </span>
                    <ChevronDown className={cx("size-4 shrink-0 transition-transform duration-200", active ? "rotate-180 text-accent" : "text-subtle group-hover:text-fg")} />
                  </button>
                  {active ? (
                    <p className="animate-fade-in px-6 pb-6 text-[13px] leading-[1.75] text-muted sm:px-8 sm:pr-16 sm:text-[13.5px]">{entry.a}</p>
                  ) : null}
                </div>
              );
            })}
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
      <div className="hp-wrap hp-pad">
        <div className="hp-card overflow-hidden">
          <div className="grid gap-9 p-7 sm:p-12 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:items-end">
            <div>
              <div className="flex items-center gap-3">
                <span className="font-mono text-[11px] tabular text-subtle">07</span>
                <Kicker>Start now</Kicker>
              </div>
              <h2 className="mt-5 max-w-[640px] text-[32px] font-semibold leading-[1.02] tracking-[-0.045em] text-fg sm:text-[46px]">
                Your land is earning right now. <em className="block italic text-accent">See how much.</em>
              </h2>
              <p className="mt-5 max-w-[440px] text-[14px] leading-relaxed text-muted">A few seconds, no sign-up, and your numbers stay on your device.</p>
            </div>

            <div className="flex flex-col gap-3">
              <a
                href={CALCULATOR_URL}
                className="group flex items-center justify-between gap-4 rounded-[4px] bg-fg px-5 py-4 text-[var(--c-canvas)] transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50"
              >
                <span className="min-w-0">
                  <span className="block text-[15px] font-semibold tracking-[-0.015em]">Open the rent calculator</span>
                  <span className="mt-0.5 block text-[11.5px] opacity-65">Every period, every digit</span>
                </span>
                <ArrowRight className="size-4 shrink-0 transition-transform group-hover:translate-x-0.5" />
              </a>

              <a
                href={BUCKS_URL}
                className="group flex items-center justify-between gap-4 rounded-[4px] bg-gold-soft px-5 py-4 text-gold transition-colors hover:bg-[color-mix(in_oklab,var(--c-gold)_16%,transparent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/50"
              >
                <span className="min-w-0">
                  <span className="block text-[15px] font-semibold tracking-[-0.015em]">Plan your Atlas Bucks</span>
                  <span className="mt-0.5 block text-[11.5px] text-muted">Goals, ads and login bonuses</span>
                </span>
                <ArrowRight className="size-4 shrink-0 transition-transform group-hover:translate-x-0.5" />
              </a>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-7 gap-y-2 border-t border-line px-7 py-4 text-[11.5px] text-subtle sm:px-12">
            {["No account needed", "Exact to 18 decimals", "Saved on your device"].map((item) => (
              <span key={item} className="inline-flex items-center gap-2">
                <Check className="size-3 text-accent" strokeWidth={2.4} />
                {item}
              </span>
            ))}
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
  { href: RATES_URL, label: "Rates & tiers", note: "Base rates, boosts and passport" },
];

const FOOTER_LEARN = [
  { href: "/#rent", label: "Rent calculator" },
  { href: "/#bucks", label: "Atlas Bucks calculator" },
  { href: "/#how-it-works", label: "The method" },
  { href: "/#faq", label: "FAQ" },
];

export function SiteFooter() {
  return (
    <footer className="relative border-t border-line">
      <div className="hp-wrap pb-8 pt-14">
        <div className="grid gap-10 md:grid-cols-[1.4fr_1fr_0.7fr_0.9fr]">
          <div>
            <a href="/" className="inline-flex items-center gap-2.5">
              <img src="/favicon.svg" alt="" width={26} height={26} className="size-[26px]" />
              <span className="text-[14px] font-semibold tracking-[-0.025em] text-fg">Atlas Earth Calculator</span>
            </a>
            <p className="mt-5 max-w-[320px] text-[12.5px] leading-relaxed text-muted">
              Every digit of what your land earns, and every Atlas Buck on the way to your next goal.
            </p>
            <a
              href={CALCULATOR_URL}
              className="mt-6 inline-flex h-9 items-center gap-2 rounded-[8px] bg-fg px-3.5 text-[12.5px] font-semibold text-[var(--c-canvas)] transition-opacity hover:opacity-85"
            >
              Open the calculator <span aria-hidden>→</span>
            </a>
          </div>

          <div>
            <Kicker>Tools</Kicker>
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
            <Kicker>Learn</Kicker>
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
            <Kicker>Made by</Kicker>
            <p className="mt-4 text-[12.5px] text-muted">
              Developed with <span role="img" aria-label="love">❤️</span> by
            </p>
            <a
              href="https://gregoryam.com"
              target="_blank"
              rel="noopener noreferrer"
              className="mt-1 inline-block text-[14px] font-semibold tracking-[-0.02em] text-fg underline-offset-4 transition-colors hover:text-accent hover:underline"
            >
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
            count, so in-game amounts may differ slightly.
          </p>
          <div className="flex w-full items-center justify-between gap-4 text-[11.5px] text-subtle sm:w-auto sm:justify-start">
            <span>© {new Date().getFullYear()} GregoryAM</span>
            <a href="/privacy/" className="transition-colors hover:text-fg">
              Privacy
            </a>
            <a href="/terms/" className="transition-colors hover:text-fg">
              Terms
            </a>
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
      <main className="border-b border-line">
        <Intro />
        <ToolsSection />
        <RentSection state={state} r={r} />
        <BucksSection state={state} />
        <Features />
        <HowItWorksSection state={state} r={r} />
        <FaqSection />
        <ClosingCta />
      </main>
      <SiteFooter />
    </div>
  );
}
