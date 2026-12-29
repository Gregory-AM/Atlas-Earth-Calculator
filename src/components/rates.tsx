/**
 * The Rates & tiers page, in the same design as the calculators: a flat list of sections in the main column,
 * with your numbers, your tiers and the page links in one sticky panel. Wherever a tier applies to you, it is lit up.
 */
import { ArrowRight, Check, Gauge, Hash, Sparkles, Stamp } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { PARCELS, PASSPORT_TIERS, RATES, SRB_EVENT_HOURS, SRB_MULTIPLIER, SRB_PARCEL_CAP } from "../config/game";
import type { Results } from "../engine";
import type { AppState } from "../models/types";
import { formatAmount, formatCount, formatMultiplier, parseAtto } from "../utilities/money";
import { CALCULATOR_URL } from "./home";
import { AppShell, ProfileButton, ThemeButton } from "./app-shell";
import { RATES_GUIDE } from "./guides";
import { PageInfo } from "./page-info";
import { Chip, InfoTip, cx } from "./ui";

const th = "px-3 py-3 text-left text-[10px] font-medium uppercase tracking-[0.14em] text-subtle xl:px-5";
const td = "px-3 py-3.5 text-[12.5px] xl:px-5 xl:text-[13px]";
const cta = "inline-flex items-center justify-center gap-1.5 rounded-[6px] bg-fg text-[12.5px] font-semibold text-[var(--c-canvas)] transition-opacity hover:opacity-85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40";
const tile = "rounded-[6px] bg-surface-solid shadow-[inset_0_0_0_1px_var(--c-line),inset_0_1px_0_var(--c-edge-top)]";

const SECTIONS = [
  { id: "base-rent", label: "Base rent" },
  { id: "ad-boost", label: "Ad boost" },
  { id: "passport", label: "Passport" },
  { id: "super-rent-boost", label: "Super Rent Boost" },
] as const;

function Label({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cx("font-mono text-[9.5px] uppercase tracking-[0.16em] text-subtle", className)}>{children}</p>;
}

/** The title of one group inside the side panel. */
function GroupTitle({ title, info, aside }: { title: string; info?: string; aside?: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 pb-1">
      <div className="flex items-center gap-0">
        <h3 className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted">{title}</h3>
        {info ? <InfoTip text={info} /> : null}
      </div>
      {aside ? <span className="font-mono text-[10px] text-subtle tabular">{aside}</span> : null}
    </div>
  );
}

function YouTag() {
  return <span className="ml-2 rounded-[4px] bg-accent-soft px-1.5 py-px text-[10px] font-semibold uppercase tracking-[0.08em] text-accent">You</span>;
}

const range = (from: number, nextFrom?: number) => {
  // The first boost tier starts at 0 parcels, so it reads 0–150 rather than 1–150.
  const start = from <= 1 && nextFrom !== undefined ? 0 : from;
  return nextFrom === undefined ? `${formatCount(start)}+` : start === nextFrom - 1 ? formatCount(start) : `${formatCount(start)}–${formatCount(nextFrom - 1)}`;
};

/** Highlights the section being read in the side panel links. */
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

/** One topic as a flat section: a small tile, a number and title, a short lead, then the facts below. */
function Section({ id, n, icon, title, lead, info, tone, aside, children }: { id: string; n: string; icon: ReactNode; title: string; lead: ReactNode; info?: string; tone?: "gold"; aside?: ReactNode; children: ReactNode }) {
  const gold = tone === "gold";
  return (
    <section id={id} className={cx("scroll-mt-24 lg:scroll-mt-6", gold && "tone-srb")}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span
            className={cx(
              "grid size-9 shrink-0 place-items-center rounded-[6px] [&>svg]:size-4 [&>svg]:stroke-[1.8]",
              gold
                ? "bg-gold-soft text-gold shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--c-gold)_30%,transparent)]"
                : "bg-accent-soft text-accent shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--c-accent)_30%,transparent)]",
            )}
          >
            {icon}
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-0.5">
              <span className="mr-1.5 font-mono text-[10px] font-semibold tracking-[0.16em] text-subtle">{n}</span>
              <h2 className="text-[16px] font-semibold tracking-[-0.02em] text-fg">{title}</h2>
              {info ? <InfoTip text={info} /> : null}
            </div>
            <p className="mt-1.5 max-w-[620px] text-[12.5px] leading-relaxed text-muted">{lead}</p>
          </div>
        </div>
        {aside ? <div className="shrink-0 pt-0.5">{aside}</div> : null}
      </div>
      <div className="mt-4">{children}</div>
    </section>
  );
}

/** A figure cell in a band. */
function Stat({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: ReactNode; tone?: "gold" | "accent" }) {
  return (
    <div className="min-w-0 rounded-[6px] bg-surface-solid px-4 py-4 shadow-[inset_0_0_0_1px_var(--c-line),inset_0_1px_0_var(--c-edge-top)]">
      <p className="font-mono text-[9px] uppercase tracking-[0.15em] text-subtle">{label}</p>
      <p className={cx("tabular mt-2 text-[26px] font-semibold leading-none tracking-[-0.04em] sm:text-[28px]", tone === "gold" ? "text-gold" : tone === "accent" ? "text-accent" : "text-fg")}>{value}</p>
      {sub ? <p className="mt-2.5 text-[11px] leading-snug text-muted">{sub}</p> : null}
    </div>
  );
}

/** A tier ladder: the range, a bar sized by the boost, and the multiplier. Your tier is lit. */
function BoostLadder({ r }: { r: Results }) {
  const top = r.tiers[0].multiplier;
  return (
    <ul className="grid gap-x-3 gap-y-0.5 lg:grid-cols-2">
      {r.tiers.map((tier, i) => {
        const current = r.regular.tier.from === tier.minParcels;
        const next = r.tiers[i + 1]?.minParcels;
        return (
          <li
            key={tier.minParcels}
            className={cx(
              "flex items-center gap-4 rounded-[6px] px-3 py-3",
              current && "bg-accent-soft shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--c-accent)_35%,transparent)]",
            )}
          >
            <span className={cx("tabular w-[108px] shrink-0 text-[13px] sm:w-[112px]", current ? "font-semibold text-fg" : "text-muted")}>{range(tier.minParcels, next)}</span>
            <span className="relative h-2 min-w-0 flex-1 overflow-hidden rounded-[3px] bg-inset shadow-[inset_0_0_0_1px_var(--c-line)]">
              <span
                className={cx("absolute inset-y-0 left-0 rounded-[3px]", current ? "bg-accent" : "bg-[var(--c-line-strong)]")}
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
      <main className="w-full pb-16 lg:pb-12">
        <div className="calc-shell calc-shell-full tone-normal">
          <div className="calc-body">
            <div className="mx-auto w-full max-w-[1280px] px-4 pb-4 pt-4 sm:px-6 sm:pb-6 sm:pt-6 lg:px-8">
              <header className="flex flex-wrap items-center justify-between gap-4">
                <div className="min-w-0">
                  <Label>Atlas Earth</Label>
                  <h1 className="mt-1.5 truncate text-[22px] font-semibold leading-none tracking-[-0.04em] text-fg sm:text-[32px]">Rates and tiers</h1>
                  <p className="mt-2 hidden text-[12.5px] text-muted sm:block">Every rent rate, boost tier and passport bonus, with yours marked.</p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <p className="hidden items-center gap-2.5 font-mono text-[10.5px] uppercase tracking-[0.12em] text-subtle tabular xl:flex">
                    <span>
                      Ad boost <span className="font-semibold text-accent">{formatMultiplier(r.regular.multiplier)}</span>
                    </span>
                    <span aria-hidden className="size-1 rounded-[2px] bg-line-strong" />
                    <span>
                      Passport <span className="font-semibold text-accent">+{r.passport}%</span>
                    </span>
                    <span aria-hidden className="size-1 rounded-[2px] bg-line-strong" />
                    <span>
                      SRB <span className="font-semibold text-gold">{srb}</span>
                    </span>
                  </p>
                  <PageInfo guide={RATES_GUIDE} />
                  <a href={CALCULATOR_URL} className={cx(cta, "h-9 px-3.5")}>
                    Open the calculator <ArrowRight className="size-3.5" />
                  </a>
                  <ProfileButton />
                  <ThemeButton dark={dark} onToggleTheme={onToggleTheme} className="lg:hidden" />
                </div>
              </header>
            </div>

            <div className="mx-auto w-full max-w-[1280px] px-4 pb-8 pt-4 sm:px-6 sm:pt-6 lg:px-8 lg:pb-12">
              <div className="grid grid-cols-1 gap-x-7 gap-y-8 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)] lg:items-start xl:gap-x-9">
                {/* The side panel: your numbers, your tiers, how they combine and the page links. */}
                <aside className="min-w-0 lg:sticky lg:top-0 lg:col-start-1 lg:row-start-1 lg:max-h-screen lg:self-start lg:overflow-y-auto">
                  <div className="sp-panel overflow-hidden">
                    <div className="flex items-center justify-between gap-3 px-5 py-4 sm:px-6">
                      <h2 className="flex items-center gap-0 text-[14px] font-semibold tracking-[-0.01em] text-fg">
                        Your numbers
                        <InfoTip text="Your parcels, badges and location from the rent calculator. The 'You' tags and highlights on this page come from these numbers." />
                      </h2>
                      <span className="inline-flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.16em] text-subtle">
                        <span className="size-1.5 rounded-[2px] bg-gold" /> Live
                      </span>
                    </div>

                    <div className="space-y-5 border-t border-line px-5 py-4 sm:px-6">
                      <div>
                        <GroupTitle title="Your rent multiplier" info="Your ad boost tier times your passport bonus. Both multiply your base rent, so your rent is this many times the base rate while your boost runs." aside="boost × passport" />
                        <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-[32px] font-semibold leading-none tracking-[-0.045em] text-fg tabular">
                          {formatMultiplier(r.boostedEffective)}
                        </p>
                        <p className="mt-2 text-[11px] leading-relaxed text-subtle">Every parcel's base rate is multiplied by this while your boost runs.</p>
                      </div>

                      <div className="border-t border-line pt-5">
                        <GroupTitle title="Your tiers" info="Where your parcels and badges put you: your ad boost tier, your passport bonus, and how Super Rent Boost treats your parcels." />
                        <div className="flex min-h-[52px] items-center justify-between gap-3 border-t border-line py-2.5 first:border-t-0">
                          <div className="min-w-0">
                            <p className="text-[12.5px] font-medium text-fg">Your ad boost</p>
                            <p className="mt-0.5 text-[10.5px] text-subtle">For {range(r.regular.tier.from, r.regular.tier.to === null ? undefined : r.regular.tier.to + 1)} parcels</p>
                          </div>
                          <p className="shrink-0 text-[15px] font-semibold text-accent tabular">{formatMultiplier(r.regular.multiplier)}</p>
                        </div>
                        <div className="flex min-h-[52px] items-center justify-between gap-3 border-t border-line py-2.5">
                          <div className="min-w-0">
                            <p className="text-[12.5px] font-medium text-fg">Your passport</p>
                            <p className="mt-0.5 truncate text-[10.5px] text-subtle">{next ? `${formatCount(next.minBadges - state.badges)} more badges for +${next.percent}%` : "Top tier reached"}</p>
                          </div>
                          <p className="shrink-0 text-[15px] font-semibold text-accent tabular">+{r.passport}%</p>
                        </div>
                        <div className="flex min-h-[52px] items-center justify-between gap-3 border-t border-line py-2.5">
                          <div className="min-w-0">
                            <p className="text-[12.5px] font-medium text-fg">Your Super Rent Boost</p>
                            <p className="mt-0.5 truncate text-[10.5px] text-subtle">
                              {r.srbCapped ? `Average: only ${formatCount(SRB_PARCEL_CAP)} parcels earn ${formatMultiplier(SRB_MULTIPLIER)}` : `On up to ${formatCount(SRB_PARCEL_CAP)} parcels`}
                            </p>
                          </div>
                          <p className="shrink-0 text-[15px] font-semibold text-gold tabular">{srb}</p>
                        </div>
                      </div>

                      <div className="border-t border-line pt-5">
                        <GroupTitle title="How they combine" info="Base rent times the ad boost, times the passport bonus, gives your rent while your boost runs." />
                        <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-[11.5px] text-muted">
                          <span className="rounded-[6px] bg-elevated px-2 py-1 font-medium text-fg">Base rent</span>
                          <span aria-hidden>×</span>
                          <span className="rounded-[6px] bg-accent-soft px-2 py-1 font-medium text-accent tabular">Ad boost {formatMultiplier(r.regular.multiplier)}</span>
                          <span aria-hidden>×</span>
                          <span className="rounded-[6px] bg-accent-soft px-2 py-1 font-medium text-accent tabular">Passport {passportFactor}×</span>
                          <span aria-hidden>=</span>
                          <span className="font-medium text-fg">your rent</span>
                        </div>
                      </div>

                      <nav aria-label="Sections" className="border-t border-line pt-5">
                        <GroupTitle title="On this page" info="Jump to a topic on this page. The link lights up for the part you are reading." />
                        <div className="mt-1 space-y-0.5">
                          {SECTIONS.map((s, i) => {
                            const isActive = active === s.id;
                            const goldSection = s.id === "super-rent-boost";
                            return (
                              <a
                                key={s.id}
                                href={`#${s.id}`}
                                aria-current={isActive ? "true" : undefined}
                                className={cx(
                                  "group flex items-center justify-between gap-3 rounded-[6px] px-3 py-2.5 text-[12.5px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/30",
                                  isActive ? "bg-accent-soft text-fg" : "text-muted hover:bg-elevated/60 hover:text-fg",
                                )}
                              >
                                <span className="flex items-center gap-2.5">
                                  <span className={cx("font-mono text-[10px] tabular", isActive ? (goldSection ? "text-gold" : "text-accent") : "text-subtle")}>{`0${i + 1}`}</span>
                                  {s.label}
                                </span>
                                <ArrowRight className={cx("size-3.5 transition-transform group-hover:translate-x-0.5", isActive ? (goldSection ? "text-gold" : "text-accent") : "text-subtle")} />
                              </a>
                            );
                          })}
                        </div>
                      </nav>

                      <p className="border-t border-line pt-5 text-[11px] leading-relaxed text-subtle">
                        Every number that sets your rent, in one place. Wherever a tier applies to you, it is lit up from your saved numbers.
                      </p>
                    </div>
                  </div>
                </aside>

                <div className="min-w-0 space-y-9 lg:col-start-2 lg:row-start-1 lg:space-y-10">
                  <Section
                    id="base-rent"
                    n="01"
                    icon={<Hash />}
                    title="Base rent"
                    info="The fixed rent each parcel pays every second, by rarity. This table shows the rates per parcel, before any boost or passport bonus."
                    aside={<Chip tone="accent">Your base {formatAmount(yourBase)}/s</Chip>}
                    lead="Each parcel earns a fixed rate every second, set by its rarity. Boosts and your passport then multiply the total."
                  >
                    {/* Small screens: one card per rarity instead of a table that has to squeeze. */}
                    <div className="grid gap-3 sm:grid-cols-2 lg:hidden">
                      {PARCELS.map((parcel) => {
                        const perSecond = parseAtto(RATES[parcel.id]) ?? 0n;
                        const rows: [string, string, boolean?][] = [
                          ["Per second", `$${RATES[parcel.id]}`],
                          ["Per hour", formatAmount(perSecond * 3_600n)],
                          ["Per day", formatAmount(perSecond * 86_400n), true],
                          ["You own", formatCount(state.counts[parcel.id])],
                        ];
                        return (
                          <div key={parcel.id} className={cx(tile, "p-4")}>
                            <p className="flex items-center gap-2.5 text-[14px] font-semibold text-fg">
                              <span className="size-2.5 rounded-[2px]" style={{ background: parcel.color }} />
                              {parcel.label}
                            </p>
                            <dl className="mt-2 text-[13px]">
                              {rows.map(([label, value, strong]) => (
                                <div key={label} className="flex items-baseline justify-between gap-4 border-t border-line py-2 first:border-t-0">
                                  <dt className="text-muted">{label}</dt>
                                  <dd className={cx("tabular text-right text-fg [overflow-wrap:anywhere]", strong && "font-semibold")}>{value}</dd>
                                </div>
                              ))}
                            </dl>
                          </div>
                        );
                      })}
                    </div>
                    <div className="hidden overflow-hidden rounded-[6px] bg-inset shadow-[inset_0_0_0_1px_var(--c-line)] lg:block">
                      {/* Fixed columns, so every figure fits on one line at every width. */}
                      <table className="w-full table-fixed">
                        <thead className="border-b border-line">
                          <tr>
                            <th className={th}>Rarity</th>
                            <th className={cx(th, "w-[124px] text-right xl:w-[140px]")}>Per second</th>
                            <th className={cx(th, "w-[112px] text-right xl:w-[128px]")}>Per hour</th>
                            <th className={cx(th, "w-[112px] text-right xl:w-[128px]")}>Per day</th>
                            <th className={cx(th, "w-[72px] text-right xl:w-[84px]")}>Yours</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-line">
                          {PARCELS.map((parcel) => {
                            const perSecond = parseAtto(RATES[parcel.id]) ?? 0n;
                            const share = Math.max(8, (Number(perSecond) / maxRate) * 100);
                            return (
                              <tr key={parcel.id} className="transition-colors hover:bg-elevated/60">
                                <td className={cx(td, "font-medium text-fg")}>
                                  <span className="flex items-center gap-2.5 xl:gap-3">
                                    <span className="size-2.5 shrink-0 rounded-[2px]" style={{ background: parcel.color }} />
                                    <span className="w-[74px] xl:w-[84px]">{parcel.label}</span>
                                    <span className="hidden h-1.5 w-20 overflow-hidden rounded-[3px] bg-inset shadow-[inset_0_0_0_1px_var(--c-line)] xl:block 2xl:w-24">
                                      <span className="block h-full rounded-[3px]" style={{ width: `${share}%`, background: parcel.color }} />
                                    </span>
                                  </span>
                                </td>
                                <td className={cx(td, "whitespace-nowrap text-right tabular text-muted")}>${RATES[parcel.id]}</td>
                                <td className={cx(td, "whitespace-nowrap text-right tabular text-muted")}>{formatAmount(perSecond * 3_600n)}</td>
                                <td className={cx(td, "whitespace-nowrap text-right font-semibold text-fg tabular")}>{formatAmount(perSecond * 86_400n)}</td>
                                <td className={cx(td, "whitespace-nowrap text-right tabular", state.counts[parcel.id] > 0 ? "font-semibold text-accent" : "text-subtle")}>{formatCount(state.counts[parcel.id])}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                    <p className="mt-3 text-[11px] text-subtle">Per parcel, before any boost or passport bonus.</p>
                  </Section>

                  <Section
                    id="ad-boost"
                    n="02"
                    icon={<Gauge />}
                    title="Ad boost"
                    info="A boost you start by watching an ad. It adds one hour each time. The size of the boost depends on how many parcels you own and your region. Your tier is lit."
                    aside={<Chip tone="accent">Your tier · {formatMultiplier(r.regular.multiplier)}</Chip>}
                    lead={`Each ad adds an hour of boost. Fewer parcels means a bigger boost: ${formatMultiplier(r.tiers[0].multiplier)} up to ${formatCount((r.tiers[1]?.minParcels ?? 2) - 1)} parcels, down to ${formatMultiplier(r.tiers[r.tiers.length - 1].multiplier)} from ${formatCount(r.tiers[r.tiers.length - 1].minParcels)} (${r.boostRegion.label} tiers). Change your location in the calculator to switch tables.`}
                  >
                    <div className="sp-panel p-2.5 sm:p-3.5">
                      <BoostLadder r={r} />
                    </div>
                  </Section>

                  <Section
                    id="passport"
                    n="03"
                    icon={<Stamp />}
                    title="Passport bonus"
                    info="Location badges raise your passport tier, and each tier adds a percent bonus to your rent. Your tier is lit."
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
                              "px-4 py-4 sm:py-5",
                              tile,
                              current && "bg-accent-soft shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--c-accent)_45%,transparent)]",
                              !reached && "opacity-55",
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
                    info={`Super Rent Boost events pay ${formatMultiplier(SRB_MULTIPLIER)} instead of your normal ad boost for ${SRB_EVENT_HOURS} hours. Only your first ${formatCount(SRB_PARCEL_CAP)} parcels get it. Events do not stack with your ad boost.`}
                    aside={<Chip tone="gold">{formatMultiplier(SRB_MULTIPLIER)} during events</Chip>}
                    lead={`During an event, a running ad boost pays ${formatMultiplier(SRB_MULTIPLIER)} instead of your normal boost. The two never stack, so keep your boost running.`}
                  >
                    <div className="grid gap-2.5 sm:grid-cols-3">
                      <Stat label="Boost during an event" value={formatMultiplier(SRB_MULTIPLIER)} tone="gold" sub="In place of your normal ad boost" />
                      <Stat label="Length of an event" value={`${SRB_EVENT_HOURS} h`} sub={`Two events a month is ${SRB_EVENT_HOURS * 2} boosted hours`} />
                      <Stat label="Parcel cap" value={formatCount(SRB_PARCEL_CAP)} sub="Parcels beyond this keep your normal boost" />
                    </div>
                  </Section>

                  <section className="sp-panel tone-normal flex flex-col items-start justify-between gap-5 p-5 sm:flex-row sm:items-center sm:p-8">
                    <div>
                      <h2 className="text-[18px] font-semibold tracking-[-0.025em] text-fg sm:text-[22px]">See what these mean for your land.</h2>
                      <p className="mt-1.5 text-[12.5px] text-muted sm:text-[13px]">Your numbers are already saved in the calculator.</p>
                    </div>
                    <a href={CALCULATOR_URL} className={cx(cta, "h-10 shrink-0 px-4 text-[13px]")}>
                      Open the calculator <ArrowRight className="size-4" />
                    </a>
                  </section>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
    </AppShell>
  );
}
