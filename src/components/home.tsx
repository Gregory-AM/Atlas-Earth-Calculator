/** The homepage (nav, intro, features, method, FAQ, footer); the nav and footer are shared by every page. */
import {
  ArrowRight,
  BadgeCheck,
  Calculator,
  ChevronDown,
  Gauge,
  Hash,
  Lock,
  Moon,
  Sparkles,
  Stamp,
  Sun,
  Target,
} from "lucide-react";
import type { ReactNode } from "react";
import { MAX_SRB_EVENTS_PER_MONTH, PARCELS, PASSPORT_TIERS, SRB_EVENT_HOURS, SRB_MULTIPLIER, SRB_PARCEL_CAP, US_BOOST_TIERS } from "../config/game";
import { MONTH_DAYS, MONTH_NOTE, type Results } from "../engine";
import type { AppState } from "../models/types";
import { formatAmount, formatCount, formatMultiplier } from "../utilities/money";
import { Amount, IconButton, InfoTip, cx } from "./ui";

const TOP_PASSPORT = PASSPORT_TIERS[PASSPORT_TIERS.length - 1].percent;

/** The calculator and the rates reference each have their own page. */
export const CALCULATOR_URL = "/calculator/";
export const RATES_URL = "/rates/";
export const CHALLENGES_URL = "/challenges/";

export type Page = "home" | "calculator" | "rates" | "challenges";

export const PAGES: { page: Page; href: string; label: string }[] = [
  { page: "home", href: "/", label: "Home" },
  { page: "calculator", href: CALCULATOR_URL, label: "Calculator" },
  { page: "rates", href: RATES_URL, label: "Rates & tiers" },
  { page: "challenges", href: CHALLENGES_URL, label: "Challenges" },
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
      <div className="mx-auto grid w-full max-w-[1180px] items-center gap-12 px-4 pb-16 pt-12 sm:px-6 sm:pt-20 lg:grid-cols-[1.05fr_0.95fr] lg:gap-10 lg:pb-24 lg:pt-24">
        <div className="animate-fade-in">
          <span className="inline-flex items-center gap-2 rounded-[4px] bg-elevated px-2.5 py-1 text-[12px] font-medium text-muted shadow-[inset_0_0_0_1px_var(--c-line)]">
            <span className="size-1.5 rounded-[1px] bg-[var(--c-accent)]" />
            Free · No sign-up · Unofficial
          </span>
          <h1 className="mt-6 text-[42px] font-semibold leading-[0.98] tracking-[-0.05em] text-fg sm:text-[62px] lg:text-[70px]">
            Know exactly what <span className="tone-normal tone-text">your land earns.</span>
          </h1>
          <p className="mt-6 max-w-[520px] text-[16px] leading-relaxed text-muted sm:text-[17px]">
            A precise rent calculator for Atlas Earth. Enter your parcels, passport badges and ad boost to see what you earn every second, day, month and year, with Super Rent
            Boost events included.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <PrimaryLink href={CALCULATOR_URL}>
              Open the calculator <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
            </PrimaryLink>
            <SecondaryLink href="#features">See what it does</SecondaryLink>
          </div>
          <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-[13px] text-muted">
            {["Every digit shown", "Saved on this device", "Phone and desktop"].map((item) => (
              <li key={item} className="flex items-center gap-2">
                <BadgeCheck className="size-4 text-accent" strokeWidth={1.75} />
                {item}
              </li>
            ))}
          </ul>
        </div>

        <div className="relative animate-fade-in [animation-delay:120ms]">
          <GlobeArt className="pointer-events-none absolute -right-16 -top-20 w-[440px] max-w-none opacity-90 sm:-right-10 lg:-right-20 lg:-top-24 lg:w-[520px]" />
          <a href={CALCULATOR_URL} className="panel hero tone-normal relative block p-6 transition-transform hover:-translate-y-0.5 sm:p-7 lg:ml-8">
            <div className="relative z-10">
              <div className="flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-2 text-[12px] font-medium text-muted">
                  <span className="live-dot" /> Live preview
                </span>
                <span className="eyebrow">{formatCount(r.totalParcels)} parcels</span>
              </div>
              <p className="eyebrow mt-8">Every day</p>
              <p className="mt-2 break-all text-[40px] font-semibold leading-none tracking-[-0.045em] text-fg sm:text-[48px]">
                <Amount value={formatAmount(r.withBoosts.day)} prefixClass="mr-[0.06em] inline-block -translate-y-[0.42em] text-[0.46em] font-medium tracking-normal text-muted" dimClass="text-subtle" />
              </p>
              <div className="mt-6 divide-y divide-line border-t border-line">
                <PreviewRow label={<>{`${MONTH_DAYS}-day month`}<InfoTip text={MONTH_NOTE} /></>} value={formatAmount(r.withBoosts.month)} />
                <PreviewRow label={srb ? "Year with SRB events" : "365-day year"} value={formatAmount(srb ? r.yearWithSrb : r.withBoosts.year)} />
                <PreviewRow label="Ad boost" value={boostOn ? formatMultiplier(r.regular.multiplier) : "Off"} tone={boostOn} />
              </div>
              <p className="mt-5 inline-flex items-center gap-1.5 text-[12.5px] font-medium text-accent">
                {r.totalParcels > 0 ? "Open with your saved numbers" : "Enter your parcels"} <ArrowRight className="size-3.5" />
              </p>
            </div>
          </a>
        </div>
      </div>

      <div className="mx-auto w-full max-w-[1180px] px-4 sm:px-6">
        <dl className="panel grid grid-cols-2 divide-line overflow-hidden lg:grid-cols-4 lg:divide-x [&>div:nth-child(-n+2)]:border-b [&>div:nth-child(-n+2)]:border-line lg:[&>div:nth-child(-n+2)]:border-b-0 [&>div:nth-child(odd)]:border-r [&>div:nth-child(odd)]:border-line lg:[&>div:nth-child(odd)]:border-r-0">
          {[
            { value: "18", label: "Decimal places tracked, so nothing is rounded" },
            { value: String(US_BOOST_TIERS.length), label: "Ad boost tiers, picked from your parcel count" },
            { value: formatMultiplier(SRB_MULTIPLIER), label: `Super Rent Boost for ${SRB_EVENT_HOURS}-hour events` },
            { value: `+${TOP_PASSPORT}%`, label: "Top passport bonus from location badges" },
          ].map((stat) => (
            <div key={stat.label} className="px-5 py-5 sm:px-6 sm:py-6">
              <dt className="sr-only">{stat.label}</dt>
              <dd className="tabular text-[28px] font-semibold tracking-[-0.04em] text-fg sm:text-[34px]">{stat.value}</dd>
              <dd className="mt-1 text-[12.5px] leading-snug text-muted">{stat.label}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------- features */

const FEATURES: { icon: ReactNode; title: string; text: string; tone?: "accent" | "gold" }[] = [
  { icon: <Hash />, title: "Every digit, never rounded", text: "Rent per second is tiny. Amounts are worked out exactly and shown in full, so they match doing it by hand.", tone: "accent" },
  { icon: <Gauge />, title: "Your boost, picked for you", text: "Your ad boost comes from your parcel count using the US tiers, from 30× down to 2×. Set the hours you keep it running." },
  { icon: <Sparkles />, title: "Super Rent Boost events", text: `See what a ${SRB_EVENT_HOURS}-hour SRB event earns at ${formatMultiplier(SRB_MULTIPLIER)}, and what up to ${MAX_SRB_EVENTS_PER_MONTH} events a month add to your year.`, tone: "gold" },
  { icon: <Stamp />, title: "Passport badges", text: `Location badges raise your rent by up to +${TOP_PASSPORT}%. Track how many more you need for the next tier.` },
  { icon: <Target />, title: "Days to any goal", text: "How long until you reach $1, $25, $100 or a goal of your own, with SRB events counted for longer goals." },
  { icon: <Lock />, title: "Private by design", text: "No account and no server. Your numbers are saved in this browser and come back the next time you visit." },
];

export function Features() {
  return (
    <section id="features" className="mx-auto w-full max-w-[1180px] scroll-mt-16 px-4 py-20 sm:px-6 sm:py-28">
      <SectionHeading eyebrow="Why use it" title="Built for players who count every cent." intro="Everything that changes your rent, in one place, worked out the same way every time." />
      <div className="mt-12 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {FEATURES.map((feature) => (
          <div key={feature.title} className="panel p-6 transition-transform hover:-translate-y-0.5">
            <IconTile tone={feature.tone}>{feature.icon}</IconTile>
            <h3 className="mt-5 text-[15.5px] font-semibold tracking-[-0.015em] text-fg">{feature.title}</h3>
            <p className="mt-2 text-[13.5px] leading-relaxed text-muted">{feature.text}</p>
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
    <section id="how-it-works" className="mx-auto w-full max-w-[1180px] scroll-mt-16 px-4 py-20 sm:px-6 sm:py-28">
      <SectionHeading
        eyebrow="How it works"
        title="Four steps, no guesswork."
        intro="The same formula the game uses for rent, applied exactly. A month is the current calendar month and a year is 365 days."
      />
      <ol className="mt-12 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {STEPS.map((step, index) => (
          <li key={step.title} className={cx("panel flex flex-col p-6", index === 3 && "tone-srb")}>
            <span className={cx("tabular font-mono text-[12px] font-medium", index === 3 ? "text-gold" : "text-accent")}>0{index + 1}</span>
            <h3 className="mt-4 text-[15.5px] font-semibold tracking-[-0.015em] text-fg">{step.title}</h3>
            <p className="mt-2 flex-1 text-[13.5px] leading-relaxed text-muted">{step.text}</p>
            <code className="mt-5 block rounded-[5px] bg-inset px-3 py-2 font-mono text-[12px] text-fg shadow-[inset_0_0_0_1px_var(--c-line)]">{step.formula}</code>
          </li>
        ))}
      </ol>
      <a href={RATES_URL} className="group mt-6 inline-flex items-center gap-2 text-[14px] font-semibold text-accent">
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
  return (
    <section id="faq" className="mx-auto grid w-full max-w-[1180px] scroll-mt-16 gap-10 px-4 pb-20 sm:px-6 sm:pb-28 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16">
      <div>
        <SectionHeading eyebrow="FAQ" title="Questions, answered." intro="Still unsure how a figure is worked out? The calculator's “How it's worked out” panel explains it with your own numbers." />
      </div>
      <div className="panel divide-y divide-line overflow-hidden">
        {FAQ.map((item) => (
          <details key={item.q} className="group">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 transition-colors hover:bg-elevated sm:px-6 [&::-webkit-details-marker]:hidden">
              <span className="text-[14.5px] font-medium tracking-[-0.01em] text-fg">{item.q}</span>
              <span className="grid size-7 shrink-0 place-items-center rounded-[5px] bg-elevated shadow-[inset_0_0_0_1px_var(--c-line)]">
                <ChevronDown className="size-3.5 text-muted transition-transform duration-300 group-open:rotate-180" />
              </span>
            </summary>
            <p className="px-5 pb-5 text-[13.5px] leading-relaxed text-muted sm:px-6">{item.a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------- closing CTA + footer */

export function ClosingCta() {
  return (
    <section className="mx-auto w-full max-w-[1180px] px-4 pb-20 sm:px-6 sm:pb-24">
      <div className="panel hero tone-normal relative px-6 py-12 text-center sm:px-12 sm:py-16">
        <div className="relative z-10">
          <h2 className="mx-auto max-w-[620px] text-[28px] font-semibold leading-[1.06] tracking-[-0.04em] text-fg sm:text-[40px]">
            Your land is earning right now. <span className="tone-text">See how much.</span>
          </h2>
          <p className="mx-auto mt-4 max-w-[460px] text-[15px] leading-relaxed text-muted">It takes a few seconds and nothing to sign up for.</p>
          <div className="mt-8 flex justify-center">
            <PrimaryLink href={CALCULATOR_URL}>
              Open the calculator <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
            </PrimaryLink>
          </div>
        </div>
      </div>
    </section>
  );
}

export function SiteFooter() {
  return (
    <footer>
      <div className="hairline" />
      <div className="mx-auto grid w-full max-w-[1180px] gap-10 px-4 py-12 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr]">
        <div>
          <div className="flex items-center gap-3">
            <img src="/favicon.svg" alt="" width={30} height={30} className="size-[30px]" />
            <span className="text-[15px] font-semibold tracking-[-0.02em] text-fg">Rent Calculator for Atlas Earth</span>
          </div>
          <p className="mt-4 max-w-[380px] text-[12.5px] leading-relaxed text-subtle">
            Estimates from Atlas Earth's published base rates, your passport tier and the ad boost for your parcel count. In-game amounts may differ slightly. Not affiliated with
            Atlas Reality.
          </p>
        </div>
        <div>
          <p className="eyebrow">Pages</p>
          <ul className="mt-4 space-y-2.5">
            {[...PAGES, ...NAV_LINKS.map((link) => ({ ...link, href: `/${link.href}` }))].map((link) => (
              <li key={link.href}>
                <a href={link.href} className="text-[13px] text-muted transition-colors hover:text-fg">
                  {link.label}
                </a>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <p className="eyebrow">Made by</p>
          <p className="mt-4 text-[13px] text-muted">
            Developed with <span role="img" aria-label="love">❤️</span> by{" "}
            <a href="https://gregoryam.com" target="_blank" rel="noopener noreferrer" className="font-semibold text-fg underline-offset-4 transition-colors hover:text-accent hover:underline">
              GregoryAM
            </a>
          </p>
          <a href="https://gregoryam.com" target="_blank" rel="noopener noreferrer" className="mt-2.5 inline-block text-[13px] text-subtle transition-colors hover:text-accent">
            gregoryam.com
          </a>
        </div>
      </div>
      <div className="mx-auto w-full max-w-[1180px] border-t border-line px-4 py-5 text-[12px] text-subtle sm:px-6">© {new Date().getFullYear()} GregoryAM</div>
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
        <Features />
        <HowItWorksSection />
        <FaqSection />
        <ClosingCta />
      </main>
      <SiteFooter />
    </div>
  );
}
