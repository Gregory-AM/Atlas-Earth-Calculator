/**
 * The Rates & tiers page, built as a dashboard in the same shell as the calculators: a top bar, a sidebar with
 * your numbers and the page links, then the four reference panels. Wherever a tier applies to you, it is lit up.
 */
import { ArrowRight, Check, Gauge, Hash, SlidersHorizontal, Sparkles, Stamp } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { PARCELS, PASSPORT_TIERS, RATES, SRB_EVENT_HOURS, SRB_MULTIPLIER, SRB_PARCEL_CAP, US_BOOST_TIERS } from "../config/game";
import type { Results } from "../engine";
import type { AppState } from "../models/types";
import { formatAmount, formatCount, formatMultiplier, parseAtto } from "../utilities/money";
import { CALCULATOR_URL, PrimaryLink } from "./home";
import { AppShell, ThemeButton } from "./app-shell";
import { Chip, cx } from "./ui";

const th = "px-5 py-3 text-left text-[10px] font-medium uppercase tracking-[0.14em] text-subtle";
const td = "px-5 py-4 text-[13px]";

const SECTIONS = [
  { id: "base-rent", label: "Base rent" },
  { id: "ad-boost", label: "Ad boost" },
  { id: "passport", label: "Passport" },
  { id: "super-rent-boost", label: "Super Rent Boost" },
] as const;

function Label({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cx("font-mono text-[9.5px] uppercase tracking-[0.16em] text-subtle", className)}>{children}</p>;
}

function YouTag() {
  return <span className="ml-2 rounded-[3px] bg-accent-soft px-1.5 py-px text-[10px] font-semibold uppercase tracking-[0.08em] text-accent">You</span>;
}

const range = (from: number, nextFrom?: number) => {
  // The first boost tier starts at 0 parcels, so it reads 0–150 rather than 1–150.
  const start = from <= 1 && nextFrom !== undefined ? 0 : from;
  return nextFrom === undefined ? `${formatCount(start)}+` : start === nextFrom - 1 ? formatCount(start) : `${formatCount(start)}–${formatCount(nextFrom - 1)}`;
};

/** Highlights the section being read in the sidebar links. */
function useActiveSection() {
  const [active, setActive] = useState<string>(SECTIONS[0].id);
  useEffect(() => {
    const update = () => {
      let current: string = SECTIONS[0].id;
      for (const s of SECTIONS) {
        const el = document.getElementById(s.id);
        if (el && el.getBoundingClientRect().top <= 140) current = s.id;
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
  }, []);
  return active;
}

/** One topic as a panel: a ruled header with a number, an icon and a short explanation, then the facts below. */
function Section({ id, n, icon, title, lead, tone, aside, children }: { id: string; n: string; icon: ReactNode; title: string; lead: ReactNode; tone?: "gold"; aside?: ReactNode; children: ReactNode }) {
  const gold = tone === "gold";
  return (
    <section id={id} className={cx("calc-card scroll-mt-6 overflow-hidden", gold && "tone-srb")}>
      <span
        aria-hidden
        className={cx(
          "absolute inset-x-0 top-0 h-[2px]",
          gold ? "bg-gradient-to-r from-[var(--c-gold)] via-[var(--c-gold-2)] to-transparent" : "bg-gradient-to-r from-[var(--c-accent)] via-[var(--c-accent-2)] to-transparent",
        )}
      />
      <header className="flex items-start gap-4 border-b border-line px-5 pb-4 pt-5 sm:px-6 sm:pb-5 sm:pt-6">
        <span
          className={cx(
            "grid size-10 shrink-0 place-items-center rounded-[8px] [&>svg]:size-[17px] [&>svg]:stroke-[1.8]",
            gold
              ? "bg-gold-soft text-gold shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--c-gold)_30%,transparent)]"
              : "bg-accent-soft text-accent shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--c-accent)_30%,transparent)]",
          )}
        >
          {icon}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <p className={cx("font-mono text-[10px] font-semibold uppercase tracking-[0.16em]", gold ? "text-gold" : "text-accent")}>{n}</p>
            <span aria-hidden className="h-px w-5 bg-[var(--c-line-strong)]" />
            {aside}
            <h2 className="ml-auto text-right text-[20px] font-semibold leading-none tracking-[-0.035em] text-fg sm:hidden">{title}</h2>
          </div>
          <h2 className="mt-1.5 hidden text-[24px] font-semibold leading-[1.05] tracking-[-0.04em] text-fg sm:block sm:text-[26px]">{title}</h2>
          <p className="mt-1.5 max-w-[620px] text-[12.5px] leading-relaxed text-muted">{lead}</p>
        </div>
      </header>
      <div className="p-5 sm:p-6">{children}</div>
    </section>
  );
}

/** A figure cell in a band. */
function Stat({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: ReactNode; tone?: "gold" | "accent" }) {
  return (
    <div className="min-w-0 bg-[var(--c-surface-solid)] px-4 py-3.5">
      <p className="font-mono text-[9px] uppercase tracking-[0.15em] text-subtle">{label}</p>
      <p className={cx("tabular mt-2 text-[28px] font-semibold leading-none tracking-[-0.04em]", tone === "gold" ? "text-gold" : tone === "accent" ? "text-accent" : "text-fg")}>{value}</p>
      {sub ? <p className="mt-2.5 text-[11px] leading-snug text-muted">{sub}</p> : null}
    </div>
  );
}

/** A tier ladder: the range, a bar sized by the boost, and the multiplier. Your tier is lit. */
function BoostLadder({ r }: { r: Results }) {
  const top = US_BOOST_TIERS[0].multiplier;
  return (
    <ul className="grid gap-x-10 gap-y-1 lg:grid-cols-2">
      {US_BOOST_TIERS.map((tier, i) => {
        const current = r.regular.tier.from === tier.minParcels;
        const next = US_BOOST_TIERS[i + 1]?.minParcels;
        return (
          <li key={tier.minParcels} className={cx("-mx-3 flex items-center gap-4 rounded-[6px] px-3 py-3", current && "bg-accent-soft shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--c-accent)_35%,transparent)]")}>
            <span className={cx("tabular w-[112px] shrink-0 text-[13px]", current ? "font-semibold text-fg" : "text-muted")}>{range(tier.minParcels, next)}</span>
            <span className="relative h-2 min-w-0 flex-1 overflow-hidden rounded-[2px] bg-inset shadow-[inset_0_0_0_1px_var(--c-line)]">
              <span
                className={cx("absolute inset-y-0 left-0 rounded-[2px]", current ? "bg-gradient-to-r from-[var(--c-accent-2)] to-[var(--c-accent)]" : "bg-[var(--c-line-strong)]")}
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
  const active = useActiveSection();
  const srb = r.srbCapped ? formatMultiplier(Number(r.srbMultiplier.toFixed(2))) : formatMultiplier(SRB_MULTIPLIER);
  const next = r.nextPassport;
  const passportFactor = String(Number((1 + r.passport / 100).toFixed(2)));
  const maxRate = Number(parseAtto(RATES.legendary) ?? 1n);
  const yourBase = PARCELS.reduce((sum, parcel) => sum + BigInt(state.counts[parcel.id]) * (parseAtto(RATES[parcel.id]) ?? 0n), 0n);

  return (
    <AppShell page="rates" dark={dark} onToggleTheme={onToggleTheme}>
      <main className="w-full pb-10">
        <div className="calc-shell calc-shell-full tone-normal">

          <div className="mx-auto w-full max-w-[1320px]">
          {/* Top bar: the page name, your three numbers and the way back to the calculator. */}
          <header className="flex flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
            <div className="flex min-w-0 items-center gap-3.5">
              <span className="grid size-10 shrink-0 place-items-center rounded-[8px] bg-accent-soft text-accent shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--c-accent)_30%,transparent)]">
                <Hash className="size-[18px]" strokeWidth={1.8} />
              </span>
              <div className="min-w-0">
                <Label>Reference</Label>
                <h1 className="mt-1 text-[22px] font-semibold leading-none tracking-[-0.035em] text-fg sm:text-[26px]">Rates and tiers</h1>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex h-9 items-center gap-1.5 rounded-[6px] bg-inset px-3 text-[12px] text-muted shadow-[inset_0_0_0_1px_var(--c-line)] tabular">
                Ad boost <span className="font-semibold text-accent">{formatMultiplier(r.regular.multiplier)}</span>
              </span>
              <span className="hidden h-9 items-center gap-1.5 rounded-[6px] bg-inset px-3 text-[12px] text-muted shadow-[inset_0_0_0_1px_var(--c-line)] tabular sm:inline-flex">
                Passport <span className="font-semibold text-accent">+{r.passport}%</span>
              </span>
              <span className="hidden h-9 items-center gap-1.5 rounded-[6px] bg-inset px-3 text-[12px] text-muted shadow-[inset_0_0_0_1px_var(--c-line)] tabular md:inline-flex">
                SRB <span className="font-semibold text-gold">{srb}</span>
              </span>
              <PrimaryLink href={CALCULATOR_URL} className="h-9 gap-1.5 px-3.5 text-[12.5px]">
                Open the calculator <ArrowRight className="size-3.5" />
              </PrimaryLink>
              <ThemeButton dark={dark} onToggleTheme={onToggleTheme} className="lg:hidden" />
            </div>
          </header>

          </div>

          <div className="calc-body border-t border-line">
          <div className="mx-auto grid w-full max-w-[1320px] grid-cols-1 lg:grid-cols-[332px_minmax(0,1fr)] lg:items-start">
            {/* The sidebar: your three numbers, how they combine, and the page links. */}
            <aside className="border-line lg:sticky lg:top-0 lg:col-start-1 lg:row-start-1 lg:border-r lg:bg-[color-mix(in_oklab,var(--c-canvas)_45%,var(--c-surface-solid))]">
              <div className="flex items-start justify-between gap-3 px-5 pb-3 pt-5">
                <div>
                  <Label>Control panel</Label>
                  <h2 className="mt-1.5 text-[15px] font-semibold tracking-[-0.02em] text-fg">Your numbers</h2>
                </div>
                <span className="grid size-8 shrink-0 place-items-center rounded-[6px] bg-inset text-muted shadow-[inset_0_0_0_1px_var(--c-line)]">
                  <SlidersHorizontal className="size-4" strokeWidth={1.7} />
                </span>
              </div>

              <div className="divide-y divide-line border-t border-line">
                <div className="px-5 py-5">
                  <Label>Your rent multiplier</Label>
                  <p className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-1 text-[32px] font-semibold leading-none tracking-[-0.045em] text-fg tabular">
                    {formatMultiplier(r.boostedEffective)}
                    <span className="text-[11px] font-medium tracking-normal text-subtle">boost × passport</span>
                  </p>
                  <p className="mt-2 text-[10.5px] leading-relaxed text-subtle">Every parcel's base rate is multiplied by this while your boost runs.</p>
                </div>

                <div className="px-5 py-2">
                  <div className="flex min-h-[52px] items-center justify-between gap-3 border-b border-line py-2">
                    <div className="min-w-0">
                      <p className="text-[12.5px] font-medium text-fg">Your ad boost</p>
                      <p className="mt-0.5 text-[10.5px] text-subtle">For {range(r.regular.tier.from, r.regular.tier.to === null ? undefined : r.regular.tier.to + 1)} parcels</p>
                    </div>
                    <p className="shrink-0 text-[15px] font-semibold text-accent tabular">{formatMultiplier(r.regular.multiplier)}</p>
                  </div>
                  <div className="flex min-h-[52px] items-center justify-between gap-3 border-b border-line py-2">
                    <div className="min-w-0">
                      <p className="text-[12.5px] font-medium text-fg">Your passport</p>
                      <p className="mt-0.5 truncate text-[10.5px] text-subtle">{next ? `${formatCount(next.minBadges - state.badges)} more badges for +${next.percent}%` : "Top tier reached"}</p>
                    </div>
                    <p className="shrink-0 text-[15px] font-semibold text-accent tabular">+{r.passport}%</p>
                  </div>
                  <div className="flex min-h-[52px] items-center justify-between gap-3 py-2">
                    <div className="min-w-0">
                      <p className="text-[12.5px] font-medium text-fg">Your Super Rent Boost</p>
                      <p className="mt-0.5 truncate text-[10.5px] text-subtle">
                        {r.srbCapped ? `Average: only ${formatCount(SRB_PARCEL_CAP)} parcels earn ${formatMultiplier(SRB_MULTIPLIER)}` : `On up to ${formatCount(SRB_PARCEL_CAP)} parcels`}
                      </p>
                    </div>
                    <p className="shrink-0 text-[15px] font-semibold text-gold tabular">{srb}</p>
                  </div>
                </div>

                <div className="px-5 py-4">
                  <Label>How they combine</Label>
                  <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-[11.5px] text-muted">
                    <span className="rounded-[4px] bg-elevated px-2 py-1 font-medium text-fg">Base rent</span>
                    <span aria-hidden>×</span>
                    <span className="rounded-[4px] bg-accent-soft px-2 py-1 font-medium text-accent tabular">Ad boost {formatMultiplier(r.regular.multiplier)}</span>
                    <span aria-hidden>×</span>
                    <span className="rounded-[4px] bg-accent-soft px-2 py-1 font-medium text-accent tabular">Passport {passportFactor}×</span>
                    <span aria-hidden>=</span>
                    <span className="font-medium text-fg">your rent</span>
                  </div>
                </div>

                <nav aria-label="Sections" className="px-2 py-3">
                  <Label className="px-3 pb-2">On this page</Label>
                  <div className="space-y-0.5">
                    {SECTIONS.map((s, i) => {
                      const isActive = active === s.id;
                      return (
                        <a
                          key={s.id}
                          href={`#${s.id}`}
                          aria-current={isActive ? "true" : undefined}
                          className={cx(
                            "flex items-center justify-between gap-3 rounded-[5px] px-3 py-2 text-[12.5px] font-medium transition-colors",
                            isActive ? "bg-accent-soft text-fg" : "text-muted hover:bg-elevated hover:text-fg",
                          )}
                        >
                          <span className="flex items-center gap-2.5">
                            <span className={cx("font-mono text-[10px] tabular", isActive ? (s.id === "super-rent-boost" ? "text-gold" : "text-accent") : "text-subtle")}>{`0${i + 1}`}</span>
                            {s.label}
                          </span>
                          <ArrowRight className={cx("size-3.5", isActive ? (s.id === "super-rent-boost" ? "text-gold" : "text-accent") : "text-subtle")} />
                        </a>
                      );
                    })}
                  </div>
                </nav>

                <div className="px-5 py-3 text-[10.5px] leading-relaxed text-subtle">
                  Every number that sets your rent, in one place. Wherever a tier applies to you, it is lit up from your saved numbers.
                </div>
              </div>
            </aside>

            <div className="space-y-4 p-4 sm:p-5 lg:col-start-2 lg:row-start-1">
              <Section
                id="base-rent"
                n="01"
                icon={<Hash />}
                title="Base rent"
                aside={<Chip tone="accent">Your base {formatAmount(yourBase)}/s</Chip>}
                lead="Each parcel earns a fixed rate every second, set by its rarity. Boosts and your passport then multiply the total."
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
                      <div key={parcel.id} className="rounded-[8px] bg-inset p-4 shadow-[inset_0_0_0_1px_var(--c-line)]">
                        <p className="flex items-center gap-2.5 text-[14px] font-semibold text-fg">
                          <span className="size-2.5 rounded-[1px]" style={{ background: parcel.color }} />
                          {parcel.label}
                        </p>
                        <dl className="mt-3 divide-y divide-line text-[13px]">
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
                <div className="hidden overflow-hidden rounded-[8px] shadow-[inset_0_0_0_1px_var(--c-line)] sm:block">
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
                                <span className="size-2.5 shrink-0 rounded-[1px]" style={{ background: parcel.color }} />
                                <span className="w-[84px]">{parcel.label}</span>
                                <span className="hidden h-1.5 w-24 overflow-hidden rounded-[2px] bg-inset shadow-[inset_0_0_0_1px_var(--c-line)] lg:block">
                                  <span className="block h-full rounded-[2px]" style={{ width: `${share}%`, background: parcel.color }} />
                                </span>
                              </span>
                            </td>
                            <td className={cx(td, "tabular text-right text-muted")}>${RATES[parcel.id]}</td>
                            <td className={cx(td, "tabular text-right text-muted")}>{formatAmount(perSecond * 3_600n)}</td>
                            <td className={cx(td, "tabular text-right font-semibold text-fg")}>{formatAmount(perSecond * 86_400n)}</td>
                            <td className={cx(td, "tabular text-right", state.counts[parcel.id] > 0 ? "font-semibold text-accent" : "text-subtle")}>{formatCount(state.counts[parcel.id])}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <p className="mt-4 text-[11px] text-subtle">Per parcel, before any boost or passport bonus.</p>
              </Section>

              <Section
                id="ad-boost"
                n="02"
                icon={<Gauge />}
                title="Ad boost"
                aside={<Chip tone="accent">Your tier · {formatMultiplier(r.regular.multiplier)}</Chip>}
                lead={`Each ad adds an hour of boost. Fewer parcels means a bigger boost: ${formatMultiplier(US_BOOST_TIERS[0].multiplier)} up to ${formatCount(US_BOOST_TIERS[1].minParcels - 1)} parcels, down to ${formatMultiplier(US_BOOST_TIERS[US_BOOST_TIERS.length - 1].multiplier)} from ${formatCount(US_BOOST_TIERS[US_BOOST_TIERS.length - 1].minParcels)} (US tiers).`}
              >
                <BoostLadder r={r} />
              </Section>

              <Section
                id="passport"
                n="03"
                icon={<Stamp />}
                title="Passport bonus"
                aside={<Chip tone="accent">Your tier · +{r.passport}%</Chip>}
                lead="Location badges raise your passport tier, and each tier adds a rent bonus. It multiplies your rent once: a 2× boost with +25% works out to 2.5×."
              >
                <ol className="grid gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
                  {PASSPORT_TIERS.map((tier, i) => {
                    const current = r.passport === tier.percent;
                    const reached = state.badges >= tier.minBadges;
                    return (
                      <li
                        key={tier.minBadges}
                        className={cx(
                          "rounded-[8px] px-4 py-5 shadow-[inset_0_0_0_1px_var(--c-line)]",
                          current ? "bg-accent-soft shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--c-accent)_45%,transparent)]" : reached ? "bg-inset" : "bg-transparent opacity-75",
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <Label>Tier {i + 1}</Label>
                          {reached ? <Check className={cx("size-3.5", current ? "text-accent" : "text-subtle")} strokeWidth={2.5} /> : null}
                        </div>
                        <p className={cx("tabular mt-3 text-[28px] font-semibold leading-none tracking-[-0.04em]", current ? "text-accent" : "text-fg")}>+{tier.percent}%</p>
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
                aside={<Chip tone="gold">{formatMultiplier(SRB_MULTIPLIER)} during events</Chip>}
                lead={`During an event, a running ad boost pays ${formatMultiplier(SRB_MULTIPLIER)} instead of your normal boost. The two never stack, so keep your boost running.`}
              >
                <div className="grid gap-px overflow-hidden rounded-[8px] bg-[var(--c-line)] shadow-[inset_0_0_0_1px_var(--c-line)] sm:grid-cols-3">
                  <Stat label="Boost during an event" value={formatMultiplier(SRB_MULTIPLIER)} tone="gold" sub="In place of your normal ad boost" />
                  <Stat label="Length of an event" value={`${SRB_EVENT_HOURS} h`} sub={`Two events a month is ${SRB_EVENT_HOURS * 2} boosted hours`} />
                  <Stat label="Parcel cap" value={formatCount(SRB_PARCEL_CAP)} sub="Parcels beyond this keep your normal boost" />
                </div>
              </Section>

              <section className="calc-card hero tone-normal flex flex-col items-start justify-between gap-5 p-6 sm:flex-row sm:items-center sm:p-8">
                <div className="relative z-10">
                  <h2 className="text-[20px] font-semibold tracking-[-0.03em] text-fg sm:text-[24px]">See what these mean for your land.</h2>
                  <p className="mt-1.5 text-[13px] text-muted">Your numbers are already saved in the calculator.</p>
                </div>
                <PrimaryLink href={CALCULATOR_URL} className="relative z-10 h-10 shrink-0 gap-1.5 px-4 text-[13px]">
                  Open the calculator <ArrowRight className="size-4" />
                </PrimaryLink>
              </section>
            </div>
          </div>
          </div>
        </div>
      </main>
    </AppShell>
  );
}
