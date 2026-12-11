/** The Rates & tiers page: every rate, boost tier and passport bonus, one short section at a time. */
import { ArrowRight, Gauge, Hash, Sparkles, Stamp } from "lucide-react";
import type { ReactNode } from "react";
import { PARCELS, PASSPORT_TIERS, RATES, SRB_EVENT_HOURS, SRB_MULTIPLIER, SRB_PARCEL_CAP, US_BOOST_TIERS } from "../config/game";
import type { Results } from "../engine";
import type { AppState } from "../models/types";
import { formatAmount, formatCount, formatMultiplier, parseAtto } from "../utilities/money";
import { CALCULATOR_URL, IconTile, PrimaryLink, SiteFooter, SiteNav } from "./home";
import { cx } from "./ui";

const th = "px-4 py-2.5 text-left text-[10.5px] font-medium uppercase tracking-[0.14em] text-subtle";
const td = "px-4 py-3 text-[13.5px]";

function YouTag() {
  return <span className="ml-2 rounded-[3px] bg-accent-soft px-1.5 py-px text-[10px] font-semibold uppercase tracking-[0.08em] text-accent">You</span>;
}

function TableBox({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx("panel overflow-hidden p-0", className)}>{children}</div>;
}

/** One topic: a number, a title and a few plain sentences on the left; the facts on the right. */
function RefSection({ id, n, icon, title, children, aside, tone }: { id: string; n: string; icon: ReactNode; title: string; children: ReactNode; aside: ReactNode; tone?: "gold" }) {
  return (
    <section id={id} className="scroll-mt-20 border-t border-line py-12 sm:py-16">
      <div className="grid gap-8 lg:grid-cols-[320px_minmax(0,1fr)] lg:gap-14">
        <div>
          <div className="flex items-center gap-3">
            <IconTile tone={tone ?? "accent"}>{icon}</IconTile>
            <span className={cx("tabular font-mono text-[12px] font-medium", tone === "gold" ? "text-gold" : "text-accent")}>{n}</span>
          </div>
          <h2 className="mt-5 text-[24px] font-semibold leading-[1.1] tracking-[-0.035em] text-fg sm:text-[28px]">{title}</h2>
          <div className="mt-3 space-y-3 text-[14px] leading-relaxed text-muted">{aside}</div>
        </div>
        <div className="min-w-0">{children}</div>
      </div>
    </section>
  );
}

function Fact({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: ReactNode; tone?: "gold" | "accent" }) {
  return (
    <div className="panel p-5">
      <p className="eyebrow">{label}</p>
      <p className={cx("tabular mt-2.5 text-[26px] font-semibold leading-none tracking-[-0.04em]", tone === "gold" ? "text-gold" : tone === "accent" ? "text-accent" : "text-fg")}>{value}</p>
      {sub ? <p className="mt-2 text-[12.5px] leading-snug text-muted">{sub}</p> : null}
    </div>
  );
}

const range = (from: number, nextFrom?: number) =>
  nextFrom === undefined ? `${formatCount(from)}+` : from === nextFrom - 1 ? formatCount(from) : `${formatCount(from)}–${formatCount(nextFrom - 1)}`;

function BoostTable({ rows, r }: { rows: { tier: (typeof US_BOOST_TIERS)[number]; next?: number }[]; r: Results }) {
  return (
    <TableBox>
      <table className="w-full">
        <thead className="border-b border-line">
          <tr>
            <th className={th}>Parcels owned</th>
            <th className={cx(th, "text-right")}>Boost</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map(({ tier, next }) => {
            const current = r.regular.tier.from === tier.minParcels;
            return (
              <tr key={tier.minParcels} className={cx(current && "bg-accent-soft")}>
                <td className={cx(td, "tabular", current ? "font-semibold text-fg" : "text-muted")}>
                  {range(tier.minParcels, next)}
                  {current ? <YouTag /> : null}
                </td>
                <td className={cx(td, "tabular text-right font-semibold", current ? "text-accent" : "text-fg")}>{formatMultiplier(tier.multiplier)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </TableBox>
  );
}

export function RatesPage({ state, r, dark, onToggleTheme }: { state: AppState; r: Results; dark: boolean; onToggleTheme: () => void }) {
  const boostRows = US_BOOST_TIERS.map((tier, i) => ({ tier, next: US_BOOST_TIERS[i + 1]?.minParcels }));
  const half = Math.ceil(boostRows.length / 2);
  const srb = r.srbCapped ? formatMultiplier(Number(r.srbMultiplier.toFixed(2))) : formatMultiplier(SRB_MULTIPLIER);
  const next = r.nextPassport;

  return (
    <div className="min-h-screen">
      <SiteNav page="rates" dark={dark} onToggleTheme={onToggleTheme} />
      <main className="mx-auto w-full max-w-[1180px] px-4 pb-20 pt-10 sm:px-6 sm:pt-16">
        <div className="animate-fade-in">
          <p className="eyebrow">Reference</p>
          <h1 className="mt-3 text-[34px] font-semibold leading-[1.02] tracking-[-0.045em] text-fg sm:text-[52px]">
            Rates and tiers<span className="text-[var(--c-accent)]">.</span>
          </h1>
          <p className="mt-4 max-w-[580px] text-[15.5px] leading-relaxed text-muted">
            Everything that sets your rent, one topic at a time. Where it applies to you, it's marked with your saved numbers.
          </p>
        </div>

        <div className="mt-10 grid gap-3 sm:grid-cols-3">
          <Fact label="Your ad boost" value={formatMultiplier(r.regular.multiplier)} tone="accent" sub={`For ${range(r.regular.tier.from, r.regular.tier.to === null ? undefined : r.regular.tier.to + 1)} parcels`} />
          <Fact label="Your passport" value={`+${r.passport}%`} tone="accent" sub={next ? `${formatCount(next.minBadges - state.badges)} more badges for +${next.percent}%` : "Top tier reached"} />
          <Fact label="Your Super Rent Boost" value={srb} tone="gold" sub={r.srbCapped ? `Average: only ${formatCount(SRB_PARCEL_CAP)} parcels earn ${formatMultiplier(SRB_MULTIPLIER)}` : `On up to ${formatCount(SRB_PARCEL_CAP)} parcels`} />
        </div>

        <div className="mt-14">
          <RefSection
            id="base-rent"
            n="01"
            icon={<Hash />}
            title="Base rent"
            aside={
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
                  <div key={parcel.id} className="panel p-4">
                    <p className="flex items-center gap-2.5 text-[14px] font-semibold text-fg">
                      <span className="size-2.5 rounded-[2px]" style={{ background: parcel.color }} />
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
            <TableBox className="hidden sm:block">
              <div>
                <table className="w-full">
                  <thead className="border-b border-line">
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
                      return (
                        <tr key={parcel.id}>
                          <td className={cx(td, "font-medium text-fg")}>
                            <span className="flex items-center gap-2.5">
                              <span className="size-2.5 rounded-[2px]" style={{ background: parcel.color }} />
                              {parcel.label}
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
            </TableBox>
            <p className="mt-3 text-[12.5px] text-subtle">Per parcel, before any boost or passport bonus.</p>
          </RefSection>

          <RefSection
            id="ad-boost"
            n="02"
            icon={<Gauge />}
            title="Ad boost"
            aside={
              <>
                <p>Watching ads multiplies your rent while the boost runs. Each ad adds an hour.</p>
                <p>
                  The fewer parcels you own, the bigger the boost: {formatMultiplier(US_BOOST_TIERS[0].multiplier)} up to {formatCount(US_BOOST_TIERS[1].minParcels - 1)} parcels,{" "}
                  {formatMultiplier(US_BOOST_TIERS[US_BOOST_TIERS.length - 1].multiplier)} from {formatCount(US_BOOST_TIERS[US_BOOST_TIERS.length - 1].minParcels)}. These are the US tiers.
                </p>
              </>
            }
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <BoostTable rows={boostRows.slice(0, half)} r={r} />
              <BoostTable rows={boostRows.slice(half)} r={r} />
            </div>
          </RefSection>

          <RefSection
            id="passport"
            n="03"
            icon={<Stamp />}
            title="Passport bonus"
            aside={
              <>
                <p>Collecting location badges raises your passport tier, and each tier adds a rent bonus.</p>
                <p>The bonus multiplies all your rent once: a 2× boost with +25% works out to 2.5×.</p>
              </>
            }
          >
            <div className="grid gap-2 sm:grid-cols-3">
              {PASSPORT_TIERS.map((tier, i) => {
                const current = r.passport === tier.percent;
                return (
                  <div
                    key={tier.minBadges}
                    className={cx(
                      "rounded-[8px] px-4 py-4 shadow-[inset_0_0_0_1px_var(--c-line)]",
                      current ? "bg-accent-soft shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--c-accent)_40%,transparent)]" : "bg-surface",
                    )}
                  >
                    <p className="eyebrow flex items-center">
                      {range(tier.minBadges, PASSPORT_TIERS[i + 1]?.minBadges)} badges
                      {current ? <YouTag /> : null}
                    </p>
                    <p className={cx("tabular mt-2 text-[22px] font-semibold tracking-[-0.03em]", current ? "text-accent" : "text-fg")}>+{tier.percent}%</p>
                  </div>
                );
              })}
            </div>
          </RefSection>

          <RefSection
            id="super-rent-boost"
            n="04"
            icon={<Sparkles />}
            tone="gold"
            title="Super Rent Boost"
            aside={
              <>
                <p>During a Super Rent Boost event, a running ad boost pays {formatMultiplier(SRB_MULTIPLIER)} instead of your normal boost. The two never stack.</p>
                <p>Keep your boost running for the whole event to earn the most.</p>
              </>
            }
          >
            <div className="tone-srb grid gap-3 sm:grid-cols-3">
              <Fact label="Boost during an event" value={formatMultiplier(SRB_MULTIPLIER)} tone="gold" sub="In place of your normal ad boost" />
              <Fact label="Length of an event" value={`${SRB_EVENT_HOURS} h`} sub={`Two events a month is ${SRB_EVENT_HOURS * 2} boosted hours`} />
              <Fact label="Parcel cap" value={formatCount(SRB_PARCEL_CAP)} sub="Parcels beyond this keep your normal boost" />
            </div>
          </RefSection>
        </div>

        <div className="panel hero tone-normal mt-4 flex flex-col items-start justify-between gap-5 p-6 sm:flex-row sm:items-center sm:p-8">
          <div className="relative z-10">
            <h2 className="text-[20px] font-semibold tracking-[-0.03em] text-fg sm:text-[24px]">See what these mean for your land.</h2>
            <p className="mt-1.5 text-[14px] text-muted">Your numbers are already saved in the calculator.</p>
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
