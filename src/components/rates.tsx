/** The Rates & tiers page: every rate, boost tier and passport bonus, one short section at a time. */
import { ArrowRight, Check, Gauge, Hash, Sparkles, Stamp } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { PARCELS, PASSPORT_TIERS, RATES, SRB_EVENT_HOURS, SRB_MULTIPLIER, SRB_PARCEL_CAP, US_BOOST_TIERS } from "../config/game";
import type { Results } from "../engine";
import type { AppState } from "../models/types";
import { formatAmount, formatCount, formatMultiplier, parseAtto } from "../utilities/money";
import { CALCULATOR_URL, IconTile, PrimaryLink, SiteFooter, SiteNav } from "./home";
import { cx } from "./ui";

const th = "px-5 py-3 text-left text-[10.5px] font-medium uppercase tracking-[0.14em] text-subtle";
const td = "px-5 py-3.5 text-[13.5px]";

const SECTIONS = [
  { id: "base-rent", label: "Base rent" },
  { id: "ad-boost", label: "Ad boost" },
  { id: "passport", label: "Passport" },
  { id: "super-rent-boost", label: "Super Rent Boost" },
] as const;

function YouTag() {
  return <span className="ml-2 rounded-[3px] bg-accent-soft px-1.5 py-px text-[10px] font-semibold uppercase tracking-[0.08em] text-accent">You</span>;
}

const range = (from: number, nextFrom?: number) =>
  nextFrom === undefined ? `${formatCount(from)}+` : from === nextFrom - 1 ? formatCount(from) : `${formatCount(from)}–${formatCount(nextFrom - 1)}`;

/** Highlights the section being read in the jump bar. */
function useActiveSection(offset: number) {
  const [active, setActive] = useState<string>(SECTIONS[0].id);
  useEffect(() => {
    const update = () => {
      let current: string = SECTIONS[0].id;
      for (const s of SECTIONS) {
        const el = document.getElementById(s.id);
        if (el && el.getBoundingClientRect().top <= offset + 90) current = s.id;
      }
      setActive(current);
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [offset]);
  return active;
}

/** The site header is taller on phones (page tabs sit under the bar), so stick to its real bottom edge. */
function useHeaderHeight() {
  const [height, setHeight] = useState(64);
  useEffect(() => {
    const header = document.querySelector("header.sticky");
    if (!header) return;
    const measure = () => setHeight(header.getBoundingClientRect().height);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(header);
    return () => observer.disconnect();
  }, []);
  return height;
}

function JumpBar({ active, top }: { active: string; top: number }) {
  return (
    <nav aria-label="Sections" style={{ top: top - 1 }} className="sticky z-20 -mx-4 mt-10 bg-[color-mix(in_oklab,var(--c-canvas)_72%,transparent)] px-4 backdrop-blur-xl backdrop-saturate-150 sm:-mx-6 sm:px-6">
      <div className="flex gap-1 overflow-x-auto py-3 sm:gap-1.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {SECTIONS.map((s, i) => (
          <a
            key={s.id}
            href={`#${s.id}`}
            aria-current={active === s.id ? "true" : undefined}
            className={cx(
              "tabular inline-flex h-9 shrink-0 items-center gap-2 rounded-full px-2.5 text-[12px] sm:px-3.5 sm:text-[12.5px] font-medium transition-colors",
              active === s.id ? "bg-elevated text-fg shadow-[inset_0_0_0_1px_var(--c-line-strong)]" : "text-muted shadow-[inset_0_0_0_1px_var(--c-line)] hover:text-fg",
            )}
          >
            <span className={cx("hidden font-mono text-[10.5px] sm:inline", active === s.id ? (s.id === "super-rent-boost" ? "text-gold" : "text-accent") : "text-subtle")}>{`0${i + 1}`}</span>
            {s.label}
          </a>
        ))}
      </div>
      <div className="hairline" />
    </nav>
  );
}

/** One topic as a card: a numbered header with a short explanation, then the facts below. */
function Section({ id, n, icon, title, lead, tone, children }: { id: string; n: string; icon: ReactNode; title: string; lead: ReactNode; tone?: "gold"; children: ReactNode }) {
  return (
    <section id={id} className={cx("panel scroll-mt-44 lg:scroll-mt-36 overflow-hidden", tone === "gold" ? "tone-srb" : "tone-normal")}>
      <div className="flex flex-col gap-5 border-b border-line p-5 sm:flex-row sm:items-start sm:justify-between sm:gap-10 sm:p-7">
        <div className="flex items-start gap-4">
          <IconTile tone={tone ?? "accent"}>{icon}</IconTile>
          <div>
            <p className={cx("tabular font-mono text-[11.5px] font-medium", tone === "gold" ? "text-gold" : "text-accent")}>{n}</p>
            <h2 className="mt-1 text-[24px] font-semibold leading-[1.1] tracking-[-0.04em] text-fg sm:text-[28px]">{title}</h2>
          </div>
        </div>
        <div className="max-w-[460px] space-y-2.5 text-[13.5px] leading-relaxed text-muted">{lead}</div>
      </div>
      <div className="p-5 sm:p-7">{children}</div>
    </section>
  );
}

function Stat({ label, value, sub, tone, bare }: { label: string; value: ReactNode; sub?: ReactNode; tone?: "gold" | "accent"; bare?: boolean }) {
  return (
    <div className={cx("min-w-0 px-5 py-4 sm:px-6 sm:py-5", !bare && "bg-surface-solid")}>
      <p className="eyebrow">{label}</p>
      <p className={cx("tabular mt-2.5 text-[28px] font-semibold leading-none tracking-[-0.045em]", tone === "gold" ? "text-gold" : tone === "accent" ? "text-accent" : "text-fg")}>{value}</p>
      {sub ? <p className="mt-2 text-[12.5px] leading-snug text-muted">{sub}</p> : null}
    </div>
  );
}

/** A tier ladder: the range, a bar sized by the boost, and the multiplier. Your tier is lit. */
function BoostLadder({ r }: { r: Results }) {
  const top = US_BOOST_TIERS[0].multiplier;
  return (
    <ul className="grid gap-x-12 gap-y-1 lg:grid-cols-2">
      {US_BOOST_TIERS.map((tier, i) => {
        const current = r.regular.tier.from === tier.minParcels;
        const next = US_BOOST_TIERS[i + 1]?.minParcels;
        return (
          <li key={tier.minParcels} className={cx("-mx-3 flex items-center gap-4 rounded-[8px] px-3 py-2.5", current && "bg-accent-soft shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--c-accent)_35%,transparent)]")}>
            <span className={cx("tabular w-[112px] shrink-0 text-[13px]", current ? "font-semibold text-fg" : "text-muted")}>{range(tier.minParcels, next)}</span>
            <span className="relative h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-inset shadow-[inset_0_0_0_1px_var(--c-line)]">
              <span
                className={cx("absolute inset-y-0 left-0 rounded-full", current ? "bg-gradient-to-r from-[var(--c-accent-2)] to-[var(--c-accent)]" : "bg-[var(--c-line-strong)]")}
                style={{ width: `${Math.max(6, (tier.multiplier / top) * 100)}%` }}
              />
            </span>
            <span className={cx("tabular w-12 shrink-0 text-right text-[14px] font-semibold", current ? "text-accent" : "text-fg")}>
              {formatMultiplier(tier.multiplier)}
              {current ? <span className="sr-only"> (yours)</span> : null}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

export function RatesPage({ state, r, dark, onToggleTheme }: { state: AppState; r: Results; dark: boolean; onToggleTheme: () => void }) {
  const headerHeight = useHeaderHeight();
  const active = useActiveSection(headerHeight);
  const srb = r.srbCapped ? formatMultiplier(Number(r.srbMultiplier.toFixed(2))) : formatMultiplier(SRB_MULTIPLIER);
  const next = r.nextPassport;
  const passportFactor = String(Number((1 + r.passport / 100).toFixed(2)));
  const maxRate = Number(parseAtto(RATES.legendary) ?? 1n);

  return (
    <div className="min-h-screen">
      <SiteNav page="rates" dark={dark} onToggleTheme={onToggleTheme} />
      <main className="mx-auto w-full max-w-[1180px] px-4 pb-24 pt-10 sm:px-6 sm:pt-16">
        <header className="animate-fade-in">
          <p className="eyebrow inline-flex items-center gap-2">
            <span className="live-dot tone-normal" /> Reference
          </p>
          <h1 className="mt-4 text-[38px] font-semibold leading-[1] tracking-[-0.05em] text-fg sm:text-[60px]">
            Rates and tiers<span className="text-[var(--c-accent)]">.</span>
          </h1>
          <p className="mt-5 max-w-[600px] text-[16px] leading-relaxed text-muted">Every number that sets your rent, in one place. Wherever a tier applies to you, it is lit up from your saved numbers.</p>
        </header>

        {/* Your three numbers and how they combine. */}
        <section className="panel hero tone-normal mt-10 animate-fade-in">
          <div className="relative z-10 grid divide-y divide-line border-b border-line sm:grid-cols-3 sm:divide-x sm:divide-y-0">
            <Stat bare label="Your ad boost" value={formatMultiplier(r.regular.multiplier)} tone="accent" sub={`For ${range(r.regular.tier.from, r.regular.tier.to === null ? undefined : r.regular.tier.to + 1)} parcels`} />
            <Stat bare label="Your passport" value={`+${r.passport}%`} tone="accent" sub={next ? `${formatCount(next.minBadges - state.badges)} more badges for +${next.percent}%` : "Top tier reached"} />
            <Stat
              bare
              label="Your Super Rent Boost"
              value={srb}
              tone="gold"
              sub={r.srbCapped ? `Average: only ${formatCount(SRB_PARCEL_CAP)} parcels earn ${formatMultiplier(SRB_MULTIPLIER)}` : `On up to ${formatCount(SRB_PARCEL_CAP)} parcels`}
            />
          </div>
          <div className="relative z-10 flex flex-wrap items-center gap-x-3 gap-y-2 px-5 py-4 text-[13px] text-muted sm:px-6">
            <span className="eyebrow">How they combine</span>
            <span className="tabular rounded-[5px] bg-elevated px-2 py-1 font-medium text-fg">Base rent</span>
            <span aria-hidden>×</span>
            <span className="tabular rounded-[5px] bg-accent-soft px-2 py-1 font-medium text-accent">Ad boost {formatMultiplier(r.regular.multiplier)}</span>
            <span aria-hidden>×</span>
            <span className="tabular rounded-[5px] bg-accent-soft px-2 py-1 font-medium text-accent">Passport {passportFactor}×</span>
            <span aria-hidden>=</span>
            <span className="font-medium text-fg">your rent</span>
          </div>
        </section>

        <JumpBar active={active} top={headerHeight} />

        <div className="mt-8 space-y-6">
          <Section
            id="base-rent"
            n="01"
            icon={<Hash />}
            title="Base rent"
            lead={
              <>
                <p>Every parcel earns a small, fixed amount every second. The amount depends only on its rarity.</p>
                <p>Your base rent is all your parcels added up. Boosts and your passport then multiply it.</p>
              </>
            }
          >
            {/* Phones: one card per rarity instead of a sideways-scrolling table. */}
            <div className="space-y-3 sm:hidden">
              {PARCELS.map((parcel) => {
                const perSecond = parseAtto(RATES[parcel.id]) ?? 0n;
                const rows: [string, string, boolean?][] = [
                  ["Per second", `$${RATES[parcel.id]}`],
                  ["Per hour", formatAmount(perSecond * 3_600n)],
                  ["Per day", formatAmount(perSecond * 86_400n), true],
                  ["You own", formatCount(state.counts[parcel.id])],
                ];
                return (
                  <div key={parcel.id} className="rounded-[9px] bg-inset p-4 shadow-[inset_0_0_0_1px_var(--c-line)]">
                    <p className="flex items-center gap-2.5 text-[14px] font-semibold text-fg">
                      <span className="size-2.5 rounded-full" style={{ background: parcel.color }} />
                      {parcel.label}
                    </p>
                    <dl className="mt-3 divide-y divide-line text-[13.5px]">
                      {rows.map(([label, value, strong]) => (
                        <div key={label} className="flex items-baseline justify-between gap-4 py-2">
                          <dt className="text-muted">{label}</dt>
                          <dd className={cx("tabular break-all text-right", strong ? "font-semibold text-fg" : "text-fg")}>{value}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                );
              })}
            </div>
            <div className="hidden overflow-hidden rounded-[9px] shadow-[inset_0_0_0_1px_var(--c-line)] sm:block">
              <table className="w-full">
                <thead className="border-b border-line bg-inset">
                  <tr>
                    <th className={th}>Rarity</th>
                    <th className={cx(th, "text-right")}>Per second</th>
                    <th className={cx(th, "text-right")}>Per hour</th>
                    <th className={cx(th, "text-right")}>Per day</th>
                    <th className={cx(th, "text-right")}>You own</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {PARCELS.map((parcel) => {
                    const perSecond = parseAtto(RATES[parcel.id]) ?? 0n;
                    const share = Math.max(8, (Number(perSecond) / maxRate) * 100);
                    return (
                      <tr key={parcel.id} className="transition-colors hover:bg-elevated">
                        <td className={cx(td, "font-medium text-fg")}>
                          <span className="flex items-center gap-3">
                            <span className="size-2.5 shrink-0 rounded-full" style={{ background: parcel.color }} />
                            <span className="w-[84px]">{parcel.label}</span>
                            <span className="hidden h-1.5 w-24 overflow-hidden rounded-full bg-inset shadow-[inset_0_0_0_1px_var(--c-line)] lg:block">
                              <span className="block h-full rounded-full" style={{ width: `${share}%`, background: parcel.color }} />
                            </span>
                          </span>
                        </td>
                        <td className={cx(td, "tabular text-right text-muted")}>${RATES[parcel.id]}</td>
                        <td className={cx(td, "tabular text-right text-muted")}>{formatAmount(perSecond * 3_600n)}</td>
                        <td className={cx(td, "tabular text-right font-semibold text-fg")}>{formatAmount(perSecond * 86_400n)}</td>
                        <td className={cx(td, "tabular text-right text-fg")}>{formatCount(state.counts[parcel.id])}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="mt-4 text-[12.5px] text-subtle">Per parcel, before any boost or passport bonus.</p>
          </Section>

          <Section
            id="ad-boost"
            n="02"
            icon={<Gauge />}
            title="Ad boost"
            lead={
              <>
                <p>Watching ads multiplies your rent while the boost runs. Each ad adds an hour.</p>
                <p>
                  The fewer parcels you own, the bigger the boost: {formatMultiplier(US_BOOST_TIERS[0].multiplier)} up to {formatCount(US_BOOST_TIERS[1].minParcels - 1)} parcels,{" "}
                  {formatMultiplier(US_BOOST_TIERS[US_BOOST_TIERS.length - 1].multiplier)} from {formatCount(US_BOOST_TIERS[US_BOOST_TIERS.length - 1].minParcels)}. These are the US tiers.
                </p>
              </>
            }
          >
            <BoostLadder r={r} />
          </Section>

          <Section
            id="passport"
            n="03"
            icon={<Stamp />}
            title="Passport bonus"
            lead={
              <>
                <p>Collecting location badges raises your passport tier, and each tier adds a rent bonus.</p>
                <p>The bonus multiplies all your rent once: a 2× boost with +25% works out to 2.5×.</p>
              </>
            }
          >
            <ol className="grid gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
              {PASSPORT_TIERS.map((tier, i) => {
                const current = r.passport === tier.percent;
                const reached = state.badges >= tier.minBadges;
                return (
                  <li
                    key={tier.minBadges}
                    className={cx(
                      "rounded-[10px] px-4 py-4 shadow-[inset_0_0_0_1px_var(--c-line)]",
                      current ? "bg-accent-soft shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--c-accent)_45%,transparent)]" : reached ? "bg-inset" : "bg-transparent opacity-75",
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="eyebrow">Tier {i + 1}</p>
                      {reached ? <Check className={cx("size-3.5", current ? "text-accent" : "text-subtle")} strokeWidth={2.5} /> : null}
                    </div>
                    <p className={cx("tabular mt-3 text-[26px] font-semibold leading-none tracking-[-0.04em]", current ? "text-accent" : "text-fg")}>+{tier.percent}%</p>
                    <p className="tabular mt-2 text-[12px] text-muted">
                      {range(tier.minBadges, PASSPORT_TIERS[i + 1]?.minBadges)} badges
                      {current ? <YouTag /> : null}
                    </p>
                  </li>
                );
              })}
            </ol>
          </Section>

          <Section
            id="super-rent-boost"
            n="04"
            icon={<Sparkles />}
            tone="gold"
            title="Super Rent Boost"
            lead={
              <>
                <p>During a Super Rent Boost event, a running ad boost pays {formatMultiplier(SRB_MULTIPLIER)} instead of your normal boost. The two never stack.</p>
                <p>Keep your boost running for the whole event to earn the most.</p>
              </>
            }
          >
            <div className="grid gap-px overflow-hidden rounded-[10px] bg-[var(--c-line)] shadow-[inset_0_0_0_1px_var(--c-line)] sm:grid-cols-3">
              <Stat label="Boost during an event" value={formatMultiplier(SRB_MULTIPLIER)} tone="gold" sub="In place of your normal ad boost" />
              <Stat label="Length of an event" value={`${SRB_EVENT_HOURS} h`} sub={`Two events a month is ${SRB_EVENT_HOURS * 2} boosted hours`} />
              <Stat label="Parcel cap" value={formatCount(SRB_PARCEL_CAP)} sub="Parcels beyond this keep your normal boost" />
            </div>
          </Section>
        </div>

        <div className="panel hero tone-normal mt-8 flex flex-col items-start justify-between gap-6 p-7 sm:flex-row sm:items-center sm:p-10">
          <div className="relative z-10">
            <h2 className="text-[22px] font-semibold tracking-[-0.035em] text-fg sm:text-[28px]">See what these mean for your land.</h2>
            <p className="mt-2 text-[14.5px] text-muted">Your numbers are already saved in the calculator.</p>
          </div>
          <PrimaryLink href={CALCULATOR_URL} className="relative z-10 shrink-0">
            Open the calculator <ArrowRight className="size-4" />
          </PrimaryLink>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
