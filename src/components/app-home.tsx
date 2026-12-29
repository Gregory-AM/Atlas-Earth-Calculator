/**
 * The Home screen of the app: your account at a glance. It reads what this browser has saved (your parcels, boost,
 * passport, Atlas Bucks goal and this month's season pass). It tells you what you earn and what to do next.
 * Nothing is typed here; the other pages save the numbers. It uses the same design as the other pages: a flat
 * section list with one sticky side panel on wide screens, and a single scroll on phones.
 */
import { ArrowRight, Calculator, Check, Coins, Gift, Hash, Map as MapIcon, Medal, Trophy, TrendingUp } from "lucide-react";
import { useState, type ReactNode } from "react";
import { LOGIN_BASE, LOGIN_CYCLE_DAYS, LOGIN_MILESTONES, PARCELS } from "../config/game";
import { calculate, MONTH_DAYS, type PeriodId, type Results } from "../engine";
import { bucksFor, daysToBucks } from "../engine/bucks";
import type { AppState } from "../models/types";
import { savedPlayer } from "../storage/player";
import { formatAmount, formatCount, formatMultiplier } from "../utilities/money";
import { AppShell, ProfileButton, ThemeButton } from "./app-shell";
import { BUCKS_URL, CALCULATOR_URL, MAP_URL, RATES_URL, SEASON_URL } from "./home";
import { seasonSummary } from "./season-shared";
import { Amount, Chip, cx } from "./ui";

const Label = ({ children, className }: { children: ReactNode; className?: string }) => (
  <p className={cx("font-mono text-[9.5px] uppercase tracking-[0.16em] text-subtle", className)}>{children}</p>
);

const SAMPLE = { common: 100, rare: 30, epic: 15, legendary: 5 };
const PERIOD_TABS: { id: PeriodId; label: string; word: string }[] = [
  { id: "second", label: "Second", word: "every second" },
  { id: "hour", label: "Hour", word: "every hour" },
  { id: "day", label: "Day", word: "every day" },
  { id: "week", label: "Week", word: "every week" },
  { id: "month", label: "Month", word: "every month" },
  { id: "year", label: "Year", word: "every year" },
];

/** One thing worth doing next, with where to do it. */
function Todo({ href, icon, tone, title, text, value }: { href: string; icon: ReactNode; tone: "accent" | "gold"; title: string; text: string; value?: string }) {
  const gold = tone === "gold";
  return (
    <a
      href={href}
      className="group flex items-center gap-3 px-5 py-3.5 transition-colors hover:bg-elevated/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent/40 sm:px-6"
    >
      <span
        className={cx(
          "grid size-9 shrink-0 place-items-center rounded-[6px] [&>svg]:size-4 [&>svg]:stroke-[1.8]",
          gold ? "bg-gold-soft text-gold shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--c-gold)_30%,transparent)]" : "bg-accent-soft text-accent shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--c-accent)_30%,transparent)]",
        )}
      >
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] font-semibold tracking-[-0.015em] text-fg">{title}</span>
        <span className="mt-0.5 block text-[11.5px] leading-snug text-muted">{text}</span>
      </span>
      {value ? <span className={cx("shrink-0 text-[12px] font-semibold tabular", gold ? "text-gold" : "text-accent")}>{value}</span> : null}
      <ArrowRight className="size-3.5 shrink-0 text-subtle transition-transform group-hover:translate-x-0.5" />
    </a>
  );
}

function Bar({ pct, gold }: { pct: number; gold?: boolean }) {
  return (
    <span className="block h-1.5 overflow-hidden rounded-[2px] bg-[var(--c-line-strong)]">
      <span className={cx("block h-full rounded-[2px] transition-[width] duration-500", gold ? "bg-gold" : "bg-accent")} style={{ width: `${Math.max(2, Math.min(100, pct))}%` }} />
    </span>
  );
}

/** One figure in the rent strip: a small label and a value, split by hairlines. */
function HeroStat({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="min-w-0 px-3 first:pl-0 last:pr-0 sm:px-5">
      <dt className="truncate font-mono text-[8px] uppercase tracking-[0.1em] text-subtle sm:text-[9px] sm:tracking-[0.14em]">{label}</dt>
      <dd className="mt-1.5 truncate text-[12.5px] font-semibold tracking-[-0.02em] text-fg tabular sm:text-[15px]">{value}</dd>
    </div>
  );
}

export function AppHome({ state, r, dark, onToggleTheme }: { state: AppState; r: Results; dark: boolean; onToggleTheme: () => void }) {
  const [period, setPeriod] = useState<PeriodId>("day");
  const saved = savedPlayer();

  const today = new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });

  const empty = r.totalParcels === 0;
  const shown = empty ? calculate({ ...state, counts: SAMPLE, badges: 11, boostEnabled: true, boostedHoursPerDay: 24, srbEventsPerMonth: 2 }) : r;
  const counts = empty ? SAMPLE : state.counts;

  // Rent: what the parcels earn, and what the next boost tier and passport tier mean.
  const tierIndex = r.tiers.reduce((found, tier, i) => (r.totalParcels >= tier.minParcels ? i : found), 0);
  const nextTier = r.tiers[tierIndex + 1];
  const nextBadgeTier = r.nextPassport;

  // Atlas Bucks.
  const ads = bucksFor(state.bucksHoursPerDay, MONTH_DAYS);
  const needed = Math.max(0, state.bucksGoal - state.bucksOwned);
  const run = daysToBucks(needed, state.loginDay, state.explorerClub, ads.day);
  const days = needed === 0 ? 0 : run.days;
  const goalPct = (state.bucksOwned / Math.max(1, state.bucksGoal)) * 100;
  const milestone = LOGIN_MILESTONES.find((m) => m.day >= state.loginDay);
  const milestoneIn = milestone ? milestone.day - state.loginDay : null;

  // Season pass.
  const season = seasonSummary();
  const seasonLeft = season.daysLeft >= 1 ? `${season.daysLeft} ${season.daysLeft === 1 ? "day" : "days"}` : `${Math.max(1, season.hoursLeft)} h`;
  const seasonPct = season.count === 0 ? 0 : Math.round((season.got / season.count) * 100);

  const rarityTotal = PARCELS.reduce((n, p) => n + counts[p.id], 0);

  const todos: { key: string; node: ReactNode }[] = [];
  if (empty) todos.push({ key: "parcels", node: <Todo href={CALCULATOR_URL} icon={<Calculator />} tone="accent" title="Add your parcels" text="Enter how many of each rarity you own, or find yourself on the map." /> });
  if (!empty && nextBadgeTier) todos.push({ key: "passport", node: <Todo href={CALCULATOR_URL} icon={<Medal />} tone="accent" title="Next passport tier" text={`${formatCount(nextBadgeTier.minBadges - state.badges)} more ${nextBadgeTier.minBadges - state.badges === 1 ? "badge" : "badges"} raises your rent bonus.`} value={`+${nextBadgeTier.percent}%`} /> });
  if (!empty && nextTier) todos.push({ key: "tier", node: <Todo href={RATES_URL} icon={<TrendingUp />} tone="accent" title="Ad boost tier" text={`${formatCount(nextTier.minParcels - r.totalParcels)} more parcels and each ad boost drops to ${nextTier.multiplier}×.`} value={formatMultiplier(r.regular.multiplier)} /> });
  if (milestone && milestoneIn !== null) todos.push({ key: "login", node: <Todo href={BUCKS_URL} icon={<Gift />} tone="gold" title={milestoneIn === 0 ? "Login milestone today" : `Login milestone in ${milestoneIn} ${milestoneIn === 1 ? "day" : "days"}`} text={`Day ${milestone.day} of ${LOGIN_CYCLE_DAYS} pays ${state.explorerClub ? milestone.explorer : milestone.free} Atlas Bucks, instead of ${state.explorerClub ? LOGIN_BASE.explorer : LOGIN_BASE.free}.`} value={`${state.explorerClub ? milestone.explorer : milestone.free} AB`} /> });
  if (season.next) todos.push({ key: "season", node: <Todo href={SEASON_URL} icon={<Trophy />} tone="gold" title={`Season pass: level ${season.next.level}`} text={`Collect ${season.next.text} on the ${season.next.pass ? "season pass" : "free"} track. ${seasonLeft} left this month.`} value={`${formatCount(season.remaining)} AB left`} /> });
  if (needed > 0) todos.push({ key: "bucks", node: <Todo href={BUCKS_URL} icon={<Coins />} tone="gold" title="Atlas Bucks goal" text={`${formatCount(needed)} to go for ${formatCount(state.bucksGoal)} Atlas Bucks.`} value={`${days} ${days === 1 ? "day" : "days"}`} /> });

  const setup = [
    { done: !empty, label: "Add your parcels", href: CALCULATOR_URL },
    { done: state.bucksOwned > 0 || state.bucksGoal !== 500, label: "Set your Atlas Bucks goal", href: BUCKS_URL },
    { done: season.got > 0, label: "Start your season pass", href: SEASON_URL },
  ];
  const setupDone = setup.filter((s) => s.done).length;

  return (
    <AppShell page="home" dark={dark} onToggleTheme={onToggleTheme}>
      <main className="w-full pb-16 lg:pb-12">
        <div className="calc-shell calc-shell-full tone-normal">
          <div className="calc-body">
            <div className="mx-auto w-full max-w-[1280px] px-4 pb-4 pt-4 sm:px-6 sm:pb-6 sm:pt-6 lg:px-8">
              <header className="flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <Label>{today}</Label>
                  <h1 className="mt-1.5 truncate text-[22px] font-semibold leading-none tracking-[-0.04em] text-fg sm:text-[32px]">Overview</h1>
                  <p className="mt-2 hidden text-[12.5px] text-muted sm:block">Your rent, your Atlas Bucks and your season pass at a glance.</p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <p className="hidden items-center gap-2.5 font-mono text-[10.5px] uppercase tracking-[0.12em] text-subtle tabular md:flex">
                    <span>
                      <span className="font-semibold text-fg">{formatCount(r.totalParcels)}</span> parcels
                    </span>
                    <span aria-hidden className="size-1 rounded-[2px] bg-line-strong" />
                    <span>
                      Boost <span className="font-semibold text-fg">{empty ? "—" : state.boostEnabled ? formatMultiplier(r.regular.multiplier) : "off"}</span>
                    </span>
                    <span aria-hidden className="size-1 rounded-[2px] bg-line-strong" />
                    <span>
                      Passport <span className="font-semibold text-fg">+{r.passport}%</span>
                    </span>
                  </p>
                  <ProfileButton />
                  <ThemeButton dark={dark} onToggleTheme={onToggleTheme} className="lg:hidden" />
                </div>
              </header>
            </div>

            <div className="mx-auto w-full max-w-[1280px] px-4 pb-8 pt-4 sm:px-6 sm:pt-6 lg:px-8 lg:pb-12">
              <div className="grid grid-cols-1 gap-x-7 gap-y-8 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)] lg:items-start xl:gap-x-9">
                {/* Your rent and the periods. Phones show this first, right under the header. */}
                <div className="order-1 min-w-0 space-y-8 lg:col-start-2 lg:row-start-1 lg:space-y-9">
                  <section className="sp-panel tone-normal p-5 sm:p-7 lg:p-8">
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <span className="inline-flex items-center gap-2">
                          <span className="size-1.5 rounded-[2px] bg-[var(--tone)]" />
                          <Label className="text-muted">{empty ? "Example · 150 parcels" : "Your rent"}</Label>
                        </span>
                        <Chip tone="accent">{PERIOD_TABS.find((t) => t.id === period)?.label}</Chip>
                      </div>

                      <div className="mt-6 sm:mt-8">
                        <Label>Estimated rent</Label>
                      </div>
                      <p
                        key={`${period}-${shown.withBoosts[period].toString()}`}
                        className="animate-num -mb-[0.1em] mt-2.5 w-fit max-w-full break-all pb-[0.1em] text-[44px] font-semibold leading-[0.86] tracking-[-0.055em] text-fg tabular sm:text-[78px] xl:text-[86px]"
                      >
                        <Amount value={formatAmount(shown.withBoosts[period])} dimClass="opacity-40" />
                      </p>
                      <p className="mt-3.5 text-[12.5px] text-muted sm:mt-4 sm:text-[14px]">
                        {PERIOD_TABS.find((t) => t.id === period)?.word}
                        {empty
                          ? ` · example at ${formatMultiplier(shown.regular.multiplier)} ad boost and +${shown.passport}% passport.`
                          : ` · with your ${formatMultiplier(shown.regular.multiplier)} ad boost${shown.passport > 0 ? ` and +${shown.passport}% passport` : ""}.`}
                      </p>

                      <div className="mt-7">
                        <div className="flex items-center justify-between gap-3">
                          <Label>Your parcels</Label>
                          <span className="text-[12px] font-semibold text-fg tabular">{formatCount(rarityTotal)}</span>
                        </div>
                        <div className="mt-2.5 flex h-2 gap-[2px] overflow-hidden rounded-[2px]">
                          {PARCELS.filter((p) => counts[p.id] > 0).map((p) => (
                            <span key={p.id} className="h-full min-w-[3px]" style={{ flexGrow: counts[p.id], flexBasis: 0, background: p.color }} title={`${p.label}: ${counts[p.id]}`} />
                          ))}
                        </div>
                        <ul className="mt-3 grid grid-cols-2 gap-x-6 gap-y-1.5 sm:grid-cols-4">
                          {PARCELS.map((p) => (
                            <li key={p.id} className="flex items-center justify-between gap-2 text-[11.5px] text-muted sm:text-[12px]">
                              <span className="inline-flex items-center gap-1.5">
                                <span className="size-2 rounded-[2px]" style={{ background: p.color }} />
                                {p.label}
                              </span>
                              <span className="font-semibold text-fg tabular">{formatCount(counts[p.id])}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      <dl className="mt-6 grid grid-cols-3 divide-x divide-line border-t border-line pt-5">
                        <HeroStat label="Ad boost" value={formatMultiplier(shown.regular.multiplier)} />
                        <HeroStat label="Passport" value={`+${shown.passport}%`} />
                        <HeroStat label="Avg month" value={formatAmount(shown.averageMonth)} />
                      </dl>
                    </div>
                  </section>

                  {/* Every period at a glance: no tapping needed to compare them. Tap one to show it above. */}
                  <section aria-label="Rent at a glance">
                    <header className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                      <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-fg">Rent at a glance</h2>
                      <span className="text-[11px] text-subtle">{empty ? "Example numbers · tap a period" : "Tap a period to show it above"}</span>
                    </header>
                    <div className="mt-3.5 grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3">
                      {PERIOD_TABS.map((p) => {
                        const active = period === p.id;
                        const showSrb = p.id === "year" && shown.schedule.srbEnabled;
                        const value = showSrb ? shown.yearWithSrb : shown.withBoosts[p.id];
                        return (
                          <button
                            key={p.id}
                            type="button"
                            aria-pressed={active}
                            onClick={() => setPeriod(p.id)}
                            className={cx(
                              "group flex min-h-[76px] flex-col justify-between gap-2 rounded-[6px] p-3.5 text-left transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 active:scale-[0.98] sm:p-4",
                              active
                                ? "bg-accent-soft shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--c-accent)_45%,transparent)]"
                                : "bg-surface-solid shadow-[inset_0_0_0_1px_var(--c-line),inset_0_1px_0_var(--c-edge-top)] hover:shadow-[inset_0_0_0_1px_var(--c-line-strong)]",
                            )}
                          >
                            <span className="flex w-full items-center justify-between gap-2">
                              <span className="flex items-center gap-1.5">
                                <span className={cx("font-mono text-[9px] uppercase tracking-[0.14em]", active ? "text-accent" : "text-subtle")}>{p.label}</span>
                                {showSrb ? <span className="rounded-[3px] bg-gold-soft px-1 py-px font-mono text-[8px] uppercase tracking-[0.06em] text-gold">SRB</span> : null}
                              </span>
                              <span
                                className={cx(
                                  "grid size-4 shrink-0 place-items-center rounded-[4px] transition-colors",
                                  active ? "bg-accent text-on-tone" : "shadow-[inset_0_0_0_1px_var(--c-line-strong)]",
                                )}
                              >
                                {active ? <Check className="size-2.5" strokeWidth={3.2} /> : null}
                              </span>
                            </span>
                            <span className={cx("block break-all text-[13px] font-semibold leading-tight tracking-[-0.02em] tabular sm:text-[15px]", active ? "text-accent" : "text-fg")}>
                              <Amount value={formatAmount(value)} />
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </section>
                </div>

                {/* What to do now: under the summary on phones, in the left panel on desktop. */}
                <aside className="dl-scroll order-2 min-w-0 space-y-4 lg:sticky lg:top-0 lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:max-h-screen lg:self-start lg:overflow-y-auto">
                  <div className="sp-panel overflow-hidden">
                    <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4 sm:px-6 sm:py-5">
                      <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-fg">What to do now</h2>
                      <span className="font-mono text-[9px] uppercase tracking-[0.16em] text-subtle tabular">{empty ? `${setupDone}/3 set up` : "Up next"}</span>
                    </div>
                    <div className="divide-y divide-line">
                      {todos.length > 0 ? todos.map((t) => <div key={t.key}>{t.node}</div>) : (
                        <p className="flex items-center gap-2 px-5 py-5 text-[12.5px] text-muted sm:px-6">
                          <Check className="size-4 text-accent" /> You are all caught up.
                        </p>
                      )}
                    </div>
                    {empty ? (
                      <ul className="border-t border-line px-5 py-4 sm:px-6">
                        {setup.map((s) => (
                          <li key={s.label}>
                            <a href={s.href} className="flex items-center gap-3 py-1.5 text-[12px] text-muted transition-colors hover:text-fg">
                              <span className={cx("grid size-4 place-items-center rounded-[2px]", s.done ? "bg-accent text-on-tone" : "shadow-[inset_0_0_0_1.5px_var(--c-line-strong)]")}>{s.done ? <Check className="size-2.5" strokeWidth={3.5} /> : null}</span>
                              {s.label}
                            </a>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </div>

                  <div className="grid gap-2">
                    <a
                      href={CALCULATOR_URL}
                      className="inline-flex h-11 items-center justify-center gap-2 rounded-[6px] bg-fg px-4 text-[12.5px] font-semibold text-[var(--c-canvas)] transition-all hover:opacity-85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                    >
                      <Calculator className="size-4 shrink-0" strokeWidth={1.8} /> {empty ? "Add your parcels" : "Update my numbers"}
                    </a>
                    <a
                      href={MAP_URL}
                      className="inline-flex h-11 items-center justify-center gap-2 rounded-[6px] bg-inset px-4 text-[12.5px] font-medium text-fg shadow-[inset_0_0_0_1px_var(--c-line)] transition-colors hover:bg-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                    >
                      <MapIcon className="size-4 shrink-0 text-accent" strokeWidth={1.8} /> {saved ? "My parcels on the map" : "Find me on the map"}
                    </a>
                  </div>
                </aside>

                {/* Your Atlas Bucks, your season, and the numbers behind your rent. */}
                <div className="order-3 min-w-0 space-y-8 lg:col-start-2 lg:row-start-2">
                  <div className="grid gap-4 md:grid-cols-2">
                    <a
                      href={BUCKS_URL}
                      className="sp-panel tone-srb group block p-5 transition-shadow hover:shadow-[inset_0_0_0_1px_var(--c-line-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 sm:p-6"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <span className="flex items-center gap-3">
                          <span className="grid size-9 shrink-0 place-items-center rounded-[6px] bg-gold-soft text-gold shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--c-gold)_30%,transparent)]">
                            <Coins className="size-4" />
                          </span>
                          <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-fg">Atlas Bucks</h2>
                        </span>
                        <ArrowRight className="size-4 text-subtle transition-transform group-hover:translate-x-0.5" />
                      </div>
                      <p className="mt-5 text-[28px] font-semibold leading-none tracking-[-0.045em] text-fg tabular sm:text-[30px]">
                        {formatCount(state.bucksOwned)} <span className="text-[13px] font-medium tracking-normal text-subtle sm:text-[14px]">of {formatCount(state.bucksGoal)} AB</span>
                      </p>
                      <div className="mt-4">
                        <Bar pct={goalPct} gold />
                      </div>
                      <dl className="mt-4 grid grid-cols-3 gap-3 text-[12px]">
                        <div>
                          <dt><Label>To goal</Label></dt>
                          <dd className="mt-1.5 font-semibold text-fg tabular">{needed === 0 ? "Reached" : `${days} ${days === 1 ? "day" : "days"}`}</dd>
                        </div>
                        <div>
                          <dt><Label>Ads a day</Label></dt>
                          <dd className="mt-1.5 font-semibold text-fg tabular">{formatCount(ads.day)} AB</dd>
                        </div>
                        <div>
                          <dt><Label>Login day</Label></dt>
                          <dd className="mt-1.5 font-semibold text-fg tabular">{state.loginDay} of {LOGIN_CYCLE_DAYS}</dd>
                        </div>
                      </dl>
                    </a>

                    <a
                      href={SEASON_URL}
                      className="sp-panel tone-srb group block p-5 transition-shadow hover:shadow-[inset_0_0_0_1px_var(--c-line-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 sm:p-6"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <span className="flex items-center gap-3">
                          <span className="grid size-9 shrink-0 place-items-center rounded-[6px] bg-gold-soft text-gold shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--c-gold)_30%,transparent)]">
                            <Trophy className="size-4" />
                          </span>
                          <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-fg">Season pass</h2>
                        </span>
                        <ArrowRight className="size-4 text-subtle transition-transform group-hover:translate-x-0.5" />
                      </div>
                      <p className="mt-5 text-[28px] font-semibold leading-none tracking-[-0.045em] text-fg tabular sm:text-[30px]">
                        {season.got} <span className="text-[13px] font-medium tracking-normal text-subtle sm:text-[14px]">of {season.count} rewards</span>
                      </p>
                      <div className="mt-4">
                        <Bar pct={seasonPct} gold />
                      </div>
                      <dl className="mt-4 grid grid-cols-3 gap-3 text-[12px]">
                        <div>
                          <dt><Label>Track</Label></dt>
                          <dd className="mt-1.5 font-semibold text-fg">{season.pass ? "Season pass" : "Free"}</dd>
                        </div>
                        <div>
                          <dt><Label>Left</Label></dt>
                          <dd className="mt-1.5 font-semibold text-gold tabular">{formatCount(season.remaining)} AB</dd>
                        </div>
                        <div>
                          <dt><Label>Ends in</Label></dt>
                          <dd className="mt-1.5 font-semibold text-fg tabular">{seasonLeft}</dd>
                        </div>
                      </dl>
                    </a>

                    <a
                      href={RATES_URL}
                      className="sp-panel tone-normal group block p-5 transition-shadow hover:shadow-[inset_0_0_0_1px_var(--c-line-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 md:col-span-2 sm:p-6"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <span className="flex items-center gap-3">
                          <span className="grid size-9 shrink-0 place-items-center rounded-[6px] bg-accent-soft text-accent shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--c-accent)_30%,transparent)]">
                            <Hash className="size-4" />
                          </span>
                          <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-fg">Your tiers</h2>
                        </span>
                        <ArrowRight className="size-4 text-subtle transition-transform group-hover:translate-x-0.5" />
                      </div>
                      <div className="mt-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
                        <div className="min-w-0">
                          <p className="text-[28px] font-semibold leading-none tracking-[-0.045em] text-fg tabular sm:text-[30px]">
                            {formatMultiplier(shown.regular.multiplier)} <span className="text-[13px] font-medium tracking-normal text-subtle sm:text-[14px]">ad boost</span>
                          </p>
                          <div className="mt-4 flex flex-wrap gap-1.5">
                            {r.tiers.slice(0, 5).map((tier, i) => (
                              <span key={tier.minParcels} className={cx("rounded-[6px] px-2 py-1 text-[11.5px] tabular shadow-[inset_0_0_0_1px_var(--c-line)]", i === tierIndex && !empty ? "bg-accent-soft text-accent" : "bg-inset text-muted")}>
                                {formatCount(tier.minParcels)}+ <span className="font-semibold text-fg">{tier.multiplier}×</span>
                              </span>
                            ))}
                          </div>
                        </div>
                        <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-[12px]">
                          <div>
                            <dt><Label>Passport</Label></dt>
                            <dd className="mt-1.5 font-semibold text-fg tabular">+{shown.passport}%</dd>
                          </div>
                          <div>
                            <dt><Label>Super Rent Boost</Label></dt>
                            <dd className="mt-1.5 font-semibold text-gold tabular">{formatMultiplier(shown.srbMultiplier)}</dd>
                          </div>
                        </dl>
                      </div>
                    </a>
                  </div>

                  <footer className="border-t border-line pt-5 text-[11.5px] leading-relaxed text-subtle">
                    <p>
                      Everything on this screen comes from numbers saved in this browser. Clear this site's data and it starts fresh. <a href="/privacy/" className="underline underline-offset-4 transition-colors hover:text-fg">Privacy</a>
                    </p>
                  </footer>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
    </AppShell>
  );
}
