/** The homepage (nav, intro, features, method, FAQ, footer); the nav and footer are shared by every page. */
import {
  ArrowRight,
  BadgeCheck,
  Calculator,
  Coins,
  Gauge,
  Hash,
  Layers,
  Lock,
  Moon,
  Sparkles,
  Stamp,
  Sun,
  Target,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import { MAX_SRB_EVENTS_PER_MONTH, PARCELS, PASSPORT_TIERS, SRB_EVENT_HOURS, SRB_MULTIPLIER, SRB_PARCEL_CAP, US_BOOST_TIERS } from "../config/game";
import { MONTH_DAYS, MONTH_NOTE, type Results } from "../engine";
import type { AppState } from "../models/types";
import { formatAmount, formatCount, formatMultiplier } from "../utilities/money";
import { AccountButton } from "./account";
import { SignInNote } from "./sign-in";
import { Amount, IconButton, InfoTip, cx } from "./ui";

const TOP_PASSPORT = PASSPORT_TIERS[PASSPORT_TIERS.length - 1].percent;

/** The calculator and the rates reference each have their own page. */
export const CALCULATOR_URL = "/calculator/";
export const RATES_URL = "/rates/";
export const BUCKS_URL = "/bucks/";

export const MAP_URL = "/map/";

export type Page = "home" | "calculator" | "bucks" | "rates" | "map";

export const PAGES: { page: Page; href: string; label: string }[] = [
  { page: "home", href: "/", label: "Home" },
  { page: "calculator", href: CALCULATOR_URL, label: "Calculator" },
  { page: "bucks", href: BUCKS_URL, label: "Atlas Bucks" },
  { page: "rates", href: RATES_URL, label: "Rates & tiers" },
  { page: "map", href: MAP_URL, label: "Map" },
];

/** Homepage sections, shown in the nav on the homepage only. */
export const NAV_LINKS = [
  { href: "#features", label: "Features" },
  { href: "#how-it-works", label: "How it works" },
  { href: "#faq", label: "FAQ" },
];

/* ------------------------------------------------------------- shared bits */

export function SectionHeading({ eyebrow, title, intro, center }: { eyebrow: string; title: ReactNode; intro?: ReactNode; center?: boolean }) {
  return (
    <div className={cx("max-w-[640px]", center && "mx-auto text-center")}>
      <p className="eyebrow">{eyebrow}</p>
      <h2 className="mt-3 text-[30px] font-semibold leading-[1.06] tracking-[-0.04em] text-fg sm:text-[42px]">{title}</h2>
      {intro ? <p className="mt-4 text-[15px] leading-relaxed text-muted">{intro}</p> : null}
    </div>
  );
}

export function PrimaryLink({ href, children, className }: { href: string; children: ReactNode; className?: string }) {
  return (
    <a
      href={href}
      className={cx(
        "tone-normal group inline-flex h-11 items-center justify-center gap-2 rounded-[6px] bg-gradient-to-r from-[var(--tone)] to-[var(--tone-2)] px-5 text-[14px] font-semibold text-on-tone shadow-[0_10px_30px_-12px_var(--tone),inset_0_1px_0_rgba(255,255,255,0.35)] transition-transform hover:-translate-y-px active:translate-y-0",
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
        "inline-flex h-11 items-center justify-center gap-2 rounded-[6px] bg-elevated px-5 text-[14px] font-semibold text-fg shadow-[inset_0_0_0_1px_var(--c-line)] transition-shadow hover:shadow-[inset_0_0_0_1px_var(--c-line-strong)]",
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
        "grid size-10 shrink-0 place-items-center rounded-[6px] shadow-[inset_0_0_0_1px_var(--c-line)] [&>svg]:size-[18px] [&>svg]:stroke-[1.75]",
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
    <header className="sticky top-0 z-30 bg-[color-mix(in_oklab,var(--c-canvas)_70%,transparent)] backdrop-blur-xl backdrop-saturate-150">
      <div className="mx-auto flex h-16 w-full max-w-[1180px] items-center justify-between gap-4 px-4 sm:px-6">
        <a href={page === "home" ? "#top" : "/"} className="flex items-center gap-3">
          <img src="/favicon.svg" alt="" width={34} height={34} className="size-[34px] drop-shadow-[0_4px_12px_rgba(0,0,0,0.35)]" />
          <span className="leading-none">
            <span className="block text-[15px] font-semibold tracking-[-0.02em] text-fg">Rent Calculator</span>
            <span className="eyebrow mt-1.5 block">for Atlas Earth</span>
          </span>
        </a>
        <nav aria-label="Pages" className="hidden items-center gap-1 md:flex">
          {page === "home"
            ? NAV_LINKS.map((link) => (
                <a key={link.href} href={link.href} className="rounded-[5px] px-3 py-2 text-[13px] font-medium text-muted transition-colors hover:bg-elevated hover:text-fg">
                  {link.label}
                </a>
              ))
            : null}
          {page === "home" ? <span className="mx-2 h-4 w-px bg-line-strong" /> : null}
          {PAGES.filter((item) => page !== "home" || item.page !== "home").map((item) => (
            <a
              key={item.href}
              href={item.href}
              aria-current={page === item.page ? "page" : undefined}
              className={cx(
                "rounded-[5px] px-3 py-2 text-[13px] font-medium transition-colors",
                page === item.page ? "bg-elevated text-fg" : "text-muted hover:bg-elevated hover:text-fg",
                // The installed app opens on the calculator; the marketing homepage has no place in it.
                item.page === "home" && "[@media(display-mode:standalone)]:hidden",
              )}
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
            <PrimaryLink href={CALCULATOR_URL} className="h-9 px-3.5 text-[13px]">
              <Calculator className="size-4" /> <span className="hidden sm:inline">Open calculator</span>
            </PrimaryLink>
          ) : null}
        </div>
      </div>
      {/* Phones: the pages as tabs under the bar. */}
      <nav aria-label="Pages" className="mx-auto flex w-full max-w-[1180px] gap-1 px-4 pb-2.5 sm:px-6 md:hidden">
        {PAGES.map((item) => (
          <a
            key={item.href}
            href={item.href}
            aria-current={page === item.page ? "page" : undefined}
            className={cx(
              "flex-1 rounded-[5px] px-2 py-1.5 text-center text-[12.5px] font-medium transition-colors",
              page === item.page ? "bg-elevated text-fg shadow-[inset_0_0_0_1px_var(--c-line)]" : "text-muted hover:text-fg",
              item.page === "home" && "[@media(display-mode:standalone)]:hidden",
            )}
          >
            {item.label}
          </a>
        ))}
      </nav>
      <div className="hairline" />
    </header>
  );
}

/* ------------------------------------------------------------- intro */

/** Latitude and longitude lines with a few parcels lit up in their rarity colours. */
function GlobeArt({ className }: { className?: string }) {
  const meridians = [0.2, 0.45, 0.7, 0.92];
  const parallels = [-0.62, -0.32, 0, 0.32, 0.62];
  const lit = [
    { x: 236, y: 150, c: PARCELS[3].color },
    { x: 280, y: 214, c: PARCELS[2].color },
    { x: 172, y: 232, c: PARCELS[1].color },
    { x: 214, y: 290, c: PARCELS[0].color },
    { x: 300, y: 296, c: PARCELS[1].color },
    { x: 150, y: 162, c: PARCELS[0].color },
  ];
  return (
    <svg viewBox="0 0 440 440" aria-hidden className={className}>
      <defs>
        <radialGradient id="globe-fill" cx="35%" cy="30%" r="75%">
          <stop offset="0%" stopColor="var(--c-accent)" stopOpacity="0.16" />
          <stop offset="70%" stopColor="var(--c-accent)" stopOpacity="0.03" />
          <stop offset="100%" stopColor="var(--c-accent)" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="globe-stroke" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="var(--c-accent)" stopOpacity="0.55" />
          <stop offset="100%" stopColor="var(--c-accent-2)" stopOpacity="0.08" />
        </linearGradient>
      </defs>
      <circle cx="220" cy="220" r="190" fill="url(#globe-fill)" stroke="url(#globe-stroke)" strokeWidth="1.2" />
      <g fill="none" stroke="url(#globe-stroke)" strokeWidth="0.9">
        {meridians.map((m) => (
          <ellipse key={m} cx="220" cy="220" rx={190 * m} ry="190" />
        ))}
        {parallels.map((p) => {
          const y = 220 + 190 * p;
          const half = 190 * Math.sqrt(1 - p * p);
          return <ellipse key={p} cx="220" cy={y} rx={half} ry={half * 0.14} />;
        })}
      </g>
      {lit.map((p, i) => (
        <g key={i}>
          <rect x={p.x - 9} y={p.y - 9} width="18" height="18" rx="2" fill={p.c} opacity="0.16" />
          <rect x={p.x - 4.5} y={p.y - 4.5} width="9" height="9" rx="1.5" fill={p.c} />
        </g>
      ))}
    </svg>
  );
}

function PreviewRow({ label, value, tone }: { label: ReactNode; value: ReactNode; tone?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <span className="text-[13px] text-muted">{label}</span>
      <span className={cx("truncate text-[14.5px] font-semibold tracking-[-0.01em]", tone ? "tone-text" : "text-fg")}>{typeof value === "string" ? <Amount value={value} /> : value}</span>
    </div>
  );
}

export function Intro({ state, r }: { state: AppState; r: Results }) {
  const boostOn = state.boostEnabled;
  const srb = r.schedule.srbEnabled;
  return (
    <section id="top" className="relative scroll-mt-20 overflow-x-clip">
      <div className="mx-auto grid w-full max-w-[1180px] items-center gap-14 px-4 pb-16 pt-14 sm:px-6 sm:pt-24 lg:grid-cols-[1.05fr_0.95fr] lg:gap-10 lg:pb-24 lg:pt-28">
        <div className="animate-fade-in">
          <h1 className="text-[44px] font-semibold leading-[0.96] tracking-[-0.055em] text-fg sm:text-[68px] lg:text-[78px]">
            Know exactly what <span className="tone-normal tone-text">your land earns.</span>
          </h1>
          <p className="mt-7 max-w-[540px] text-[16.5px] leading-relaxed text-muted sm:text-[18px]">
            The precise rent calculator for Atlas Earth. Enter your parcels, passport badges and ad boost to see what you earn every second, day, month and year, with Super Rent Boost
            events included.
          </p>
          <div className="mt-9 flex flex-wrap gap-3">
            <PrimaryLink href={CALCULATOR_URL} className="h-12 px-6 text-[14.5px]">
              Open the calculator <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
            </PrimaryLink>
            <SecondaryLink href={BUCKS_URL} className="h-12 px-6 text-[14.5px]">
              <Coins className="size-4 text-gold" /> Atlas Bucks planner
            </SecondaryLink>
          </div>
          <ul className="mt-9 flex flex-wrap gap-x-7 gap-y-2.5 text-[13px] text-muted">
            {["Every digit shown", "Saved on this device", "Phone and desktop"].map((item) => (
              <li key={item} className="flex items-center gap-2">
                <BadgeCheck className="size-4 text-accent" strokeWidth={1.75} />
                {item}
              </li>
            ))}
          </ul>
        </div>

        <div className="relative animate-fade-in [animation-delay:120ms]">
          <GlobeArt className="pointer-events-none absolute -right-16 -top-20 w-[440px] max-w-none opacity-90 sm:-right-10 lg:-right-20 lg:-top-24 lg:w-[540px]" />
          <a href={CALCULATOR_URL} className="panel hero tone-normal relative block p-6 transition-transform duration-300 hover:-translate-y-1 sm:p-8 lg:ml-8">
            <div className="relative z-10">
              <div className="flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-2 text-[12px] font-medium text-muted">
                  <span className="live-dot" /> Live preview
                </span>
                <span className="eyebrow">{formatCount(r.totalParcels)} parcels</span>
              </div>
              <p className="eyebrow mt-9">Every day</p>
              <p className="mt-2.5 break-all text-[42px] font-semibold leading-none tracking-[-0.05em] text-fg sm:text-[52px]">
                <Amount value={formatAmount(r.withBoosts.day)} prefixClass="mr-[0.06em] inline-block -translate-y-[0.42em] text-[0.46em] font-medium tracking-normal text-muted" dimClass="text-subtle" />
              </p>
              <div className="mt-7 divide-y divide-line border-t border-line">
                <PreviewRow label={<>{`${MONTH_DAYS}-day month`}<InfoTip text={MONTH_NOTE} /></>} value={formatAmount(r.withBoosts.month)} />
                <PreviewRow label={srb ? "Year with SRB events" : "365-day year"} value={formatAmount(srb ? r.yearWithSrb : r.withBoosts.year)} />
                <PreviewRow label="Ad boost" value={boostOn ? formatMultiplier(r.regular.multiplier) : "Off"} tone={boostOn} />
              </div>
              <p className="mt-6 inline-flex items-center gap-1.5 text-[12.5px] font-medium text-accent">
                {r.totalParcels > 0 ? "Open with your saved numbers" : "Enter your parcels"} <ArrowRight className="size-3.5" />
              </p>
            </div>
          </a>
        </div>
      </div>

      <div className="mx-auto w-full max-w-[1180px] px-4 sm:px-6">
        <dl className="grid grid-cols-2 gap-y-8 border-y border-line py-8 lg:grid-cols-4 lg:divide-x lg:divide-line">
          {[
            { value: "18", label: "Decimal places tracked, so nothing is rounded" },
            { value: String(US_BOOST_TIERS.length), label: "Ad boost tiers, picked from your parcel count" },
            { value: formatMultiplier(SRB_MULTIPLIER), label: `Super Rent Boost for ${SRB_EVENT_HOURS}-hour events` },
            { value: `+${TOP_PASSPORT}%`, label: "Top passport bonus from location badges" },
          ].map((stat) => (
            <div key={stat.label} className="px-2 sm:px-6 lg:first:pl-0">
              <dt className="sr-only">{stat.label}</dt>
              <dd className="tabular text-[34px] font-semibold leading-none tracking-[-0.05em] text-fg sm:text-[42px]">{stat.value}</dd>
              <dd className="mt-2.5 max-w-[200px] text-[12.5px] leading-snug text-muted">{stat.label}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------- tools */

const TOOLS: { href: string; icon: ReactNode; title: string; text: string; cta: string; tone: "accent" | "gold" }[] = [
  { href: CALCULATOR_URL, icon: <Calculator />, title: "Rent calculator", text: "Your rent per second, hour, day, month and year, with ad boosts, passport badges and Super Rent Boost events.", cta: "Open the calculator", tone: "accent" },
  { href: BUCKS_URL, icon: <Coins />, title: "Atlas Bucks planner", text: "Work out when you reach an Atlas Bucks goal from your ads and 90-day login bonus, and what gets you there sooner.", cta: "Plan your Atlas Bucks", tone: "gold" },
  { href: RATES_URL, icon: <Layers />, title: "Rates & tiers", text: "Every base rate, ad boost tier, passport bonus and Super Rent Boost rule in one clear reference.", cta: "Browse the reference", tone: "accent" },
];

export function ToolsSection() {
  return (
    <section id="tools" className="mx-auto w-full max-w-[1180px] scroll-mt-16 px-4 pt-20 sm:px-6 sm:pt-28">
      <SectionHeading eyebrow="Three tools" title="Everything you plan with, in one place." />
      <div className="mt-12 grid gap-4 lg:grid-cols-3">
        {TOOLS.map((tool) => (
          <a key={tool.title} href={tool.href} className={cx("panel group flex flex-col p-7 transition-transform duration-300 hover:-translate-y-1", tool.tone === "gold" ? "tone-srb" : "tone-normal")}>
            <IconTile tone={tool.tone}>{tool.icon}</IconTile>
            <h3 className="mt-6 text-[20px] font-semibold tracking-[-0.03em] text-fg">{tool.title}</h3>
            <p className="mt-2.5 flex-1 text-[14px] leading-relaxed text-muted">{tool.text}</p>
            <span className={cx("mt-7 inline-flex items-center gap-2 text-[13.5px] font-semibold", tool.tone === "gold" ? "text-gold" : "text-accent")}>
              {tool.cta} <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
            </span>
          </a>
        ))}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------- features */

const FEATURES: { icon: ReactNode; title: string; text: string; tone?: "accent" | "gold"; span?: boolean }[] = [
  { icon: <Hash />, title: "Every digit, never rounded", text: "Rent per second is tiny. Amounts are worked out exactly and shown in full, so they match doing it by hand.", tone: "accent", span: true },
  { icon: <Gauge />, title: "Your boost, picked for you", text: "Your ad boost comes from your parcel count using the US tiers, from 30× down to 2×. Set the hours you keep it running." },
  { icon: <Sparkles />, title: "Super Rent Boost events", text: `See what a ${SRB_EVENT_HOURS}-hour SRB event earns at ${formatMultiplier(SRB_MULTIPLIER)}, and what up to ${MAX_SRB_EVENTS_PER_MONTH} events a month add to your year.`, tone: "gold" },
  { icon: <Stamp />, title: "Passport badges", text: `Location badges raise your rent by up to +${TOP_PASSPORT}%. Track how many more you need for the next tier.` },
  { icon: <Target />, title: "Days to any goal", text: "How long until you reach $1, $25, $100 or a goal of your own, with SRB events counted for longer goals." },
  { icon: <Lock />, title: "Private by design", text: "No account and no server. Your numbers are saved in this browser and come back the next time you visit.", span: true },
];

export function Features() {
  return (
    <section id="features" className="mx-auto w-full max-w-[1180px] scroll-mt-16 px-4 py-20 sm:px-6 sm:py-28">
      <SectionHeading eyebrow="Why use it" title="Built for players who count every cent." intro="Everything that changes your rent, worked out the same way every time." />
      <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {FEATURES.map((feature) => (
          <div key={feature.title} className={cx("panel group relative overflow-hidden p-7 transition-transform duration-300 hover:-translate-y-0.5", feature.tone === "gold" ? "tone-srb" : "tone-normal", feature.span && "lg:col-span-2")}>
            {feature.tone ? <div aria-hidden className="pointer-events-none absolute -right-16 -top-16 size-48 rounded-full bg-[radial-gradient(circle,var(--tone-glow),transparent_70%)] opacity-80" /> : null}
            <div className="relative">
              <IconTile tone={feature.tone}>{feature.icon}</IconTile>
              <h3 className="mt-6 text-[17px] font-semibold tracking-[-0.025em] text-fg">{feature.title}</h3>
              <p className="mt-2.5 max-w-[520px] text-[14px] leading-relaxed text-muted">{feature.text}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------- method */

const STEPS = [
  { title: "Base rent", formula: "Σ parcels × rate", text: "Each rarity earns a fixed amount per parcel per second. Your parcels are added up." },
  { title: "Passport", formula: "× (1 + bonus %)", text: "Your passport bonus multiplies everything once: a 2× boost with +25% is 2.5×." },
  { title: "Ad boost", formula: "boosted h × boost + rest × 1", text: "A day counts your boosted hours at your boost and the other hours at 1×. A full day is never assumed." },
  {
    title: "Super Rent Boost",
    formula: `${formatMultiplier(SRB_MULTIPLIER)} for ${SRB_EVENT_HOURS} h`,
    text: `During an event a running boost pays ${formatMultiplier(SRB_MULTIPLIER)} instead of your ad boost, on your first ${formatCount(SRB_PARCEL_CAP)} parcels.`,
  },
];

export function HowItWorksSection() {
  return (
    <section id="how-it-works" className="mx-auto w-full max-w-[1180px] scroll-mt-16 px-4 pb-20 sm:px-6 sm:pb-28">
      <SectionHeading
        eyebrow="How it works"
        title="Four steps, no guesswork."
        intro="The same formula the game uses for rent, applied exactly. A month is the current calendar month and a year is 365 days."
      />
      <ol className="relative mt-14 grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
        <div aria-hidden className="pointer-events-none absolute left-0 right-0 top-[19px] hidden h-px bg-gradient-to-r from-transparent via-[var(--c-line-strong)] to-transparent lg:block" />
        {STEPS.map((step, index) => (
          <li key={step.title} className={cx("relative flex flex-col", index === 3 && "tone-srb")}>
            <span
              className={cx(
                "tabular relative z-10 grid size-10 place-items-center rounded-full bg-surface-solid font-mono text-[12.5px] font-semibold shadow-[inset_0_0_0_1px_var(--c-line-strong)]",
                index === 3 ? "text-gold" : "text-accent",
              )}
            >
              0{index + 1}
            </span>
            <h3 className="mt-5 text-[17px] font-semibold tracking-[-0.025em] text-fg">{step.title}</h3>
            <p className="mt-2 flex-1 text-[13.5px] leading-relaxed text-muted">{step.text}</p>
            <code className="mt-5 block rounded-[6px] bg-inset px-3 py-2.5 font-mono text-[12px] text-fg shadow-[inset_0_0_0_1px_var(--c-line)]">{step.formula}</code>
          </li>
        ))}
      </ol>
      <a href={RATES_URL} className="group mt-10 inline-flex items-center gap-2 text-[14px] font-semibold text-accent">
        See every rate and tier <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
      </a>
    </section>
  );
}

/* ------------------------------------------------------------- FAQ */

const FAQ: { q: string; a: string }[] = [
  {
    q: "Are these the exact amounts I'll see in the game?",
    a: "They're estimates from Atlas Earth's published base rates, your passport tier and the ad boost for your parcel count. In-game amounts may differ slightly.",
  },
  {
    q: "How is my ad boost chosen?",
    a: "From how many parcels you own, using the US boost tiers: 30× up to 150 parcels, stepping down to 2× from 1,501 parcels. You set how many hours a day it runs.",
  },
  {
    q: "What is a Super Rent Boost?",
    a: `During an SRB event a running ad boost pays ${formatMultiplier(SRB_MULTIPLIER)} instead of your normal boost, for ${SRB_EVENT_HOURS} hours. Only your first ${formatCount(SRB_PARCEL_CAP)} parcels earn ${formatMultiplier(SRB_MULTIPLIER)}; any beyond that keep your normal boost.`,
  },
  {
    q: "Does the passport bonus stack with my boost?",
    a: "It multiplies everything once. A 2× boost with a +25% passport works out to 2.5×.",
  },
  {
    q: "Why so many decimal places?",
    a: "Rent per parcel per second is a tiny amount. The calculator keeps every digit instead of rounding to cents, so small portfolios still show meaningful numbers.",
  },
  {
    q: "Is my data stored anywhere?",
    a: "Only in this browser on this device. There's no account and nothing to sign up for.",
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
    <section id="faq" className="mx-auto w-full max-w-[1180px] scroll-mt-16 px-4 pb-20 sm:px-6 sm:pb-28">
      <SectionHeading center eyebrow="FAQ" title={<>Questions, <span className="tone-normal tone-text">answered.</span></>} intro="Pick a question to see the short answer." />
      <div className="panel hero tone-normal mt-12 overflow-hidden">
        <div className="relative z-10 grid lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]">
          {/* The answer. On phones it comes first so a tap shows its result without scrolling. */}
          <div className="order-first flex flex-col border-b border-line p-6 sm:p-10 lg:order-last lg:border-b-0 lg:border-l lg:p-14">
            <div key={open} className="animate-fade-in flex-1">
              <span className="tabular font-mono text-[12px] font-medium text-accent">
                {String(open + 1).padStart(2, "0")} <span className="text-subtle">/ {String(FAQ.length).padStart(2, "0")}</span>
              </span>
              <h3 className="mt-5 text-[24px] font-semibold leading-[1.12] tracking-[-0.035em] text-fg sm:text-[30px]">{item.q}</h3>
              <p className="mt-5 text-[15.5px] leading-[1.7] text-muted sm:text-[16.5px]">{item.a}</p>
            </div>
            <div className="mt-10 flex items-center justify-between gap-4">
              <a href={RATES_URL} className="group inline-flex items-center gap-2 text-[13.5px] font-semibold text-accent">
                See every rate and tier <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
              </a>
              <div className="flex gap-2">
                {([-1, 1] as const).map((step) => (
                  <button
                    key={step}
                    type="button"
                    aria-label={step < 0 ? "Previous question" : "Next question"}
                    onClick={() => go(step)}
                    className="grid size-10 place-items-center rounded-full bg-elevated text-muted shadow-[inset_0_0_0_1px_var(--c-line)] transition-colors hover:text-fg hover:shadow-[inset_0_0_0_1px_var(--c-line-strong)]"
                  >
                    <ArrowRight className={cx("size-4", step < 0 && "rotate-180")} />
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* The questions. */}
          <ul role="tablist" aria-label="Questions" className="divide-y divide-line p-2 sm:p-4 lg:p-6">
            {FAQ.map((entry, i) => {
              const active = i === open;
              return (
                <li key={entry.q}>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setOpen(i)}
                    className={cx(
                      "group relative flex w-full items-center gap-4 rounded-[10px] px-4 py-4 text-left transition-colors sm:px-5",
                      active ? "bg-accent-soft" : "hover:bg-elevated",
                    )}
                  >
                    <span className={cx("tabular w-6 shrink-0 font-mono text-[12px] font-medium transition-colors", active ? "text-accent" : "text-subtle")}>{String(i + 1).padStart(2, "0")}</span>
                    <span className={cx("flex-1 text-[14.5px] font-medium leading-snug tracking-[-0.01em] transition-colors", active ? "text-fg" : "text-muted group-hover:text-fg")}>{entry.q}</span>
                    <ArrowRight className={cx("size-4 shrink-0 transition-all", active ? "translate-x-0 text-accent opacity-100" : "-translate-x-1 text-subtle opacity-0 group-hover:translate-x-0 group-hover:opacity-100")} />
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------- closing CTA + footer */

export function ClosingCta() {
  return (
    <section className="mx-auto w-full max-w-[1180px] px-4 pb-20 sm:px-6 sm:pb-24">
      <div className="panel hero tone-normal relative px-6 py-14 text-center sm:px-12 sm:py-20">
        <div className="relative z-10">
          <h2 className="mx-auto max-w-[680px] text-[30px] font-semibold leading-[1.04] tracking-[-0.045em] text-fg sm:text-[46px]">
            Your land is earning right now. <span className="tone-text">See how much.</span>
          </h2>
          <p className="mx-auto mt-5 max-w-[460px] text-[15.5px] leading-relaxed text-muted">It takes a few seconds and nothing to sign up for.</p>
          <div className="mt-9 flex flex-wrap justify-center gap-3">
            <PrimaryLink href={CALCULATOR_URL} className="h-12 px-6 text-[14.5px]">
              Open the calculator <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
            </PrimaryLink>
            <SecondaryLink href={BUCKS_URL} className="h-12 px-6 text-[14.5px]">
              <Coins className="size-4 text-gold" /> Atlas Bucks planner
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
  { href: BUCKS_URL, label: "Atlas Bucks planner", note: "Goals, ads and login bonuses" },
  { href: RATES_URL, label: "Rates & tiers", note: "Base rates, boosts and passport" },
  { href: MAP_URL, label: "Parcel map", note: "Every parcel and the biggest landowners" },
];

const FOOTER_LEARN = [
  { href: "/#features", label: "Features" },
  { href: "/#how-it-works", label: "How it works" },
  { href: "/#faq", label: "FAQ" },
];

export function SiteFooter() {
  return (
    <footer className="relative mt-8 overflow-hidden">
      <div className="hairline" />
      <div className="relative mx-auto w-full max-w-[1180px] px-4 pb-8 pt-14 sm:px-6">
        <div className="grid gap-12 md:grid-cols-[1.35fr_1fr_0.7fr_0.9fr]">
          <div>
            <a href="/" className="inline-flex items-center gap-3">
              <img src="/favicon.svg" alt="" width={36} height={36} className="size-9 drop-shadow-[0_6px_16px_rgba(0,0,0,0.4)]" />
              <span className="leading-tight">
                <span className="block text-[15px] font-semibold tracking-[-0.025em] text-fg">Rent Calculator</span>
                <span className="block text-[10.5px] font-medium uppercase tracking-[0.16em] text-subtle">for Atlas Earth</span>
              </span>
            </a>
            <p className="mt-5 max-w-[340px] text-[13px] leading-relaxed text-muted">Every digit of what your land earns, and every Atlas Buck on the way to your next goal. Free, saved on your device, no sign-up.</p>
            <div className="mt-6 flex flex-wrap gap-2.5">
              <a
                href={CALCULATOR_URL}
                className="inline-flex h-10 items-center gap-2 rounded-[8px] bg-fg px-4 text-[13px] font-semibold text-[var(--c-canvas)] transition-transform duration-150 hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-accent/50 focus-visible:outline-none"
              >
                Open the calculator <span aria-hidden>→</span>
              </a>
            </div>
          </div>

          <div>
            <p className="eyebrow">Tools</p>
            <ul className="mt-5 space-y-4">
              {FOOTER_TOOLS.map((link) => (
                <li key={link.href}>
                  <a href={link.href} className="group block">
                    <span className="flex items-center gap-1.5 text-[13.5px] font-medium text-fg transition-colors group-hover:text-accent">
                      {link.label}
                      <span aria-hidden className="translate-x-0 text-subtle opacity-0 transition-all duration-150 group-hover:translate-x-0.5 group-hover:text-accent group-hover:opacity-100">
                        →
                      </span>
                    </span>
                    <span className="mt-0.5 block text-[11.5px] text-subtle">{link.note}</span>
                  </a>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <p className="eyebrow">Learn</p>
            <ul className="mt-5 space-y-3">
              {FOOTER_LEARN.map((link) => (
                <li key={link.href}>
                  <a href={link.href} className="text-[13.5px] text-muted transition-colors hover:text-fg">
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <p className="eyebrow">Made by</p>
            <p className="mt-5 text-[13.5px] text-muted">
              Developed with <span role="img" aria-label="love">❤️</span> by
            </p>
            <a href="https://gregoryam.com" target="_blank" rel="noopener noreferrer" className="mt-1 inline-block text-[15px] font-semibold tracking-[-0.02em] text-fg underline-offset-4 transition-colors hover:text-accent hover:underline">
              GregoryAM
            </a>
            <a href="https://gregoryam.com" target="_blank" rel="noopener noreferrer" className="mt-1 block text-[12.5px] text-subtle transition-colors hover:text-accent">
              gregoryam.com
            </a>
            <a href={KOFI_URL} target="_blank" rel="noopener noreferrer" className="mt-1 block text-[12.5px] text-subtle transition-colors hover:text-accent">
              ☕ Support on Ko-fi
            </a>
          </div>
        </div>

        <div className="mt-12 flex flex-wrap items-start justify-between gap-x-8 gap-y-4 border-t border-line pt-6">
          <p className="max-w-[640px] text-[11.5px] leading-relaxed text-subtle">
            Unofficial and not affiliated with Atlas Reality. Estimates use Atlas Earth's published base rates, your passport tier and the ad boost for your parcel count, so in-game amounts may differ slightly.
          </p>
          <div className="flex w-full items-center justify-between gap-4 text-[12px] text-subtle sm:w-auto sm:justify-start">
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
        <ToolsSection />
        <Features />
        <HowItWorksSection />
        <FaqSection />
        <ClosingCta />
      </main>
      <SiteFooter />
    </div>
  );
}
