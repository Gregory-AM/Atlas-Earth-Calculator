/**
 * The Season pass page: this month at a glance. It shows the rewards collected, the Atlas Bucks left, the level
 * progress, the time until the reset and the challenge ticket status. Two cards open the Reward ladder and the
 * Challenges pages, where you tick rewards and challenges.
 */
import { ArrowRight, Crown, Layers, Ticket } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { loadChallengeCatalog, readRegion, readTicks, sumTickets, type ChallengeReward } from "../config/challenges";
import { LADDER, type Level, type Reward } from "../config/season";
import { AppShell, ProfileButton, SeasonToolsNav, ThemeButton } from "./app-shell";
import { SEASON_PASS_GUIDE } from "./guides";
import { CHALLENGES_URL, LADDER_URL } from "./home";
import { PageInfo } from "./page-info";
import { blank, Collected, fmt, Label, monthKey, sumBucks, useCountdown, useSeason } from "./season-shared";
import { cx } from "./ui";

type ChallengeStatus = {
  goal: number;
  completed: number;
  planned: number;
  potential: number;
  done: number;
  count: number;
  next: ChallengeReward | null;
  monthLabel: string;
};

/** This month's challenge marks, read from the catalog and the saved ticks, for the status card. */
function useChallengeStatus(): ChallengeStatus | null {
  const [status, setStatus] = useState<ChallengeStatus | null>(null);
  useEffect(() => {
    let alive = true;
    loadChallengeCatalog()
      .then((catalog) => {
        if (!alive) return;
        const region = readRegion();
        const ticks = readTicks(catalog.month, catalog.challenges);
        const totals = sumTickets(catalog.challenges, ticks, region);
        const count = catalog.challenges.filter((c) => !(region === "INT" && c.usaOnly)).length;
        const monthEnd = new Date(Number(catalog.month.slice(0, 4)), Number(catalog.month.slice(5, 7)), 0);
        setStatus({
          goal: catalog.goal,
          ...totals,
          count,
          next: catalog.rewards.find((r) => r.tickets > totals.potential) ?? null,
          monthLabel: monthEnd.toLocaleString("en-US", { month: "long", year: "numeric" }),
        });
      })
      .catch(() => {
        // Keep the card without numbers; the Challenges page shows the error.
      });
    return () => {
      alive = false;
    };
  }, []);
  return status;
}

export function SeasonPage({ dark, onToggleTheme }: { dark: boolean; onToggleTheme: () => void }) {
  const [s, setS] = useSeason();
  const cd = useCountdown();
  const status = useChallengeStatus();

  // A new month is a new ladder, even if the page was left open past midnight.
  useEffect(() => {
    if (s.month !== monthKey(cd.now)) setS({ ...blank(), pass: s.pass });
  }, [cd.now, s.month, s.pass, setS]);

  // Tints the page background gold while this page is open (see index.css).
  useEffect(() => {
    document.body.classList.add("season-page");
    return () => document.body.classList.remove("season-page");
  }, []);

  const t = useMemo(() => {
    const claimed: Reward[] = [];
    const available: Reward[] = [];
    for (const l of LADDER) {
      available.push(l.free);
      if (s.pass) available.push(l.premium);
      if (s.free.includes(l.level)) claimed.push(l.free);
      if (s.pass && s.premium.includes(l.level)) claimed.push(l.premium);
    }
    return {
      freeBucks: sumBucks(LADDER.map((l) => l.free)),
      premiumBucks: sumBucks(LADDER.map((l) => l.premium)),
      availableBucks: sumBucks(available),
      claimedBucks: sumBucks(claimed),
      count: available.length,
      got: claimed.length,
    };
  }, [s]);

  const monthName = cd.now.toLocaleString("en-US", { month: "long", year: "numeric" });
  const endsOn = cd.end.toLocaleString("en-US", { month: "long", day: "numeric" });
  const remaining = t.availableBucks - t.claimedBucks;
  const pct = t.count === 0 ? 0 : Math.round((t.got / t.count) * 100);
  const resetsIn = cd.days > 0 ? `${cd.days}d ${cd.hours}h` : `${cd.hours}h ${cd.minutes}m`;

  const levelDone = (l: Level) => s.free.includes(l.level) && (!s.pass || s.premium.includes(l.level));
  const doneLevels = LADDER.filter(levelDone).length;
  const nextLevel = LADDER.find((l) => !levelDone(l))?.level ?? null;

  // Challenge ticket card numbers.
  const ticketPct = status ? Math.round((Math.min(status.completed, status.goal) / status.goal) * 100) : 0;
  const ticketCompletedWidth = status ? (Math.min(status.completed, status.goal) / status.goal) * 100 : 0;
  const ticketPlannedWidth = status ? (Math.min(status.planned, Math.max(0, status.goal - status.completed)) / status.goal) * 100 : 0;

  return (
    <AppShell page="season" dark={dark} onToggleTheme={onToggleTheme}>
      <main className="w-full pb-20 lg:pb-12">
        <div className="calc-shell calc-shell-full tone-srb">
          <div className="calc-body">
            <div className="mx-auto w-full max-w-[1280px] px-4 pb-4 pt-4 sm:px-6 sm:pb-6 sm:pt-6 lg:px-8">
              <header className="flex items-end justify-between gap-4">
                <div className="min-w-0">
                  <Label className="hidden sm:block">Atlas Earth</Label>
                  <h1 className="truncate text-[22px] font-semibold leading-none tracking-[-0.04em] text-fg sm:mt-1.5 sm:text-[32px]">Season pass</h1>
                  <p className="mt-2 hidden text-[12.5px] text-muted sm:block">This month at a glance: rewards, challenge tickets and time left.</p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <p className="hidden items-center gap-2.5 font-mono text-[10.5px] uppercase tracking-[0.12em] text-subtle tabular md:flex">
                    <span>{monthName}</span>
                    <span aria-hidden className="size-1 rounded-[2px] bg-line-strong" />
                    <span>
                      Ends <span className="font-semibold text-gold">{endsOn}</span>
                    </span>
                  </p>
                  <PageInfo guide={SEASON_PASS_GUIDE} />
                  <ProfileButton />
                  <ThemeButton dark={dark} onToggleTheme={onToggleTheme} className="lg:hidden" />
                </div>
              </header>
            </div>

            <div className="mx-auto -mt-1 w-full max-w-[1280px] px-4 pb-4 sm:px-6 lg:px-8">
              <SeasonToolsNav current="season" />
            </div>

            <div className="mx-auto w-full max-w-[1280px] px-4 pb-8 pt-4 sm:px-6 sm:pt-6 lg:px-8 lg:pb-12">
              <div className="mx-auto w-full max-w-[1040px] space-y-5 sm:space-y-6">
                {/* This month's status: rewards collected, Atlas Bucks left and the reset countdown. */}
                <section aria-label="Season pass status" className="sp-panel animate-fade-in p-5 sm:p-7 lg:p-8">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span
                      className={cx(
                        "inline-flex items-center gap-1.5 rounded-[6px] px-2.5 py-1 font-mono text-[9.5px] uppercase tracking-[0.14em] shadow-[inset_0_0_0_1px_currentColor]",
                        s.pass ? "bg-gold-soft text-gold" : "bg-elevated text-muted",
                      )}
                    >
                      {s.pass ? <Crown className="size-3.5" strokeWidth={1.9} /> : <Layers className="size-3.5" strokeWidth={1.9} />}
                      {s.pass ? "Season pass" : "Free track"}
                    </span>
                    <span className="font-mono text-[9.5px] uppercase tracking-[0.14em] text-subtle tabular">
                      {monthName} · resets in <span className="font-semibold text-gold">{resetsIn}</span>
                    </span>
                  </div>

                  <div className="mt-5 flex items-center justify-between gap-4 sm:mt-6 sm:gap-8">
                    <div className="min-w-0">
                      <Label>Atlas Bucks left to collect</Label>
                      <p
                        aria-live="polite"
                        className="mt-2 w-fit max-w-full break-all text-[44px] font-semibold leading-[0.9] tracking-[-0.05em] text-fg tabular sm:mt-2.5 sm:text-[72px] lg:text-[80px]"
                      >
                        {fmt(remaining)}
                        <span className="ml-2 text-[14px] font-medium tracking-normal text-muted sm:ml-3 sm:text-[16px]">AB</span>
                      </p>
                      <p className="mt-3 text-[12.5px] leading-snug text-muted sm:text-[13.5px]">
                        On your <span className={s.pass ? "font-semibold text-gold" : "font-semibold text-fg"}>{s.pass ? "season pass" : "free"} track</span> ·{" "}
                        <span className="whitespace-nowrap">resets {endsOn}</span>
                      </p>
                    </div>
                    <Collected pct={pct} />
                  </div>

                  {/* One step per level: lit gold once the level is done, and brighter on the next level. */}
                  <div className="mt-6 sm:mt-7">
                    <div className="flex items-center gap-[3px] sm:gap-1.5" role="img" aria-label={`${doneLevels} of ${LADDER.length} levels complete`}>
                      {LADDER.map((l) => {
                        const done = levelDone(l);
                        const next = l.level === nextLevel;
                        return (
                          <span
                            key={l.level}
                            className={cx(
                              "h-1.5 flex-1 rounded-[2px] transition-colors duration-300",
                              done ? "bg-gold" : next ? "bg-[color-mix(in_oklab,var(--c-gold)_40%,transparent)]" : "bg-[var(--c-line-strong)]",
                            )}
                          />
                        );
                      })}
                    </div>
                    <div className="mt-2.5 flex items-center justify-between gap-3 font-mono text-[9px] uppercase tracking-[0.14em] text-subtle tabular sm:text-[9.5px]">
                      <span>{nextLevel === null ? "All levels complete" : `Next · level ${nextLevel}`}</span>
                      <span>
                        {doneLevels} of {LADDER.length} done · {pct}%
                      </span>
                    </div>
                  </div>

                  <dl className="mt-6 grid grid-cols-3 gap-4 border-t border-line pt-5 sm:mt-7 sm:gap-8">
                    <div className="min-w-0">
                      <dt className="font-mono text-[8.5px] uppercase tracking-[0.14em] text-subtle sm:text-[9px]">AB collected</dt>
                      <dd className="mt-1.5 text-[15px] font-semibold tracking-[-0.02em] text-fg tabular sm:text-[19px]">{fmt(t.claimedBucks)}</dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="font-mono text-[8.5px] uppercase tracking-[0.14em] text-subtle sm:text-[9px]">Rewards</dt>
                      <dd className="mt-1.5 text-[15px] font-semibold tracking-[-0.02em] text-fg tabular sm:text-[19px]">
                        {t.got}
                        <span className="font-medium text-subtle"> / {t.count}</span>
                      </dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="font-mono text-[8.5px] uppercase tracking-[0.14em] text-subtle sm:text-[9px]">Resets</dt>
                      <dd className="mt-1.5 truncate text-[15px] font-semibold tracking-[-0.02em] text-fg sm:text-[19px]">{endsOn}</dd>
                    </div>
                  </dl>
                </section>

                {/* Open the two tools under the Season pass: the Reward ladder and the Challenges. */}
                <div className="grid grid-cols-1 gap-4 sm:gap-5 md:grid-cols-2">
                  <a
                    href={LADDER_URL}
                    className="sp-panel group flex flex-col p-5 transition-shadow hover:shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--c-gold)_40%,transparent),0_26px_56px_-44px_rgba(0,0,0,0.8)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 sm:p-6"
                  >
                    <span className="flex items-center justify-between gap-3">
                      <span className="hp-kicker flex items-center gap-2 text-gold">
                        <Layers className="size-3.5" strokeWidth={1.9} /> Reward ladder
                      </span>
                      <ArrowRight className="size-4 text-subtle transition-all group-hover:translate-x-0.5 group-hover:text-gold" />
                    </span>
                    <h2 className="mt-2.5 text-[18px] font-semibold leading-tight tracking-[-0.03em] text-fg">Free and season pass rewards</h2>
                    <p className="mt-1.5 text-[12px] leading-snug text-muted">Tick each reward as you collect it in the game. {LADDER.length} levels, free and pass.</p>

                    <div className="mt-5 flex items-baseline gap-2">
                      <span className="text-[32px] font-semibold leading-none tracking-[-0.04em] text-fg tabular">
                        {doneLevels}
                        <span className="text-[0.5em] font-medium text-subtle"> / {LADDER.length}</span>
                      </span>
                      <span className="text-[12px] text-muted">levels done</span>
                    </div>
                    <div className="mt-3 flex items-center gap-[3px]" role="img" aria-label={`${doneLevels} of ${LADDER.length} levels complete`}>
                      {LADDER.map((l) => (
                        <span
                          key={l.level}
                          className={cx("h-1.5 flex-1 rounded-[2px]", levelDone(l) ? "bg-gold" : "bg-[var(--c-line-strong)]")}
                        />
                      ))}
                    </div>
                    <p className="mt-3 text-[12px] leading-snug text-muted">
                      {remaining > 0
                        ? `${fmt(remaining)} AB still to collect on your ${s.pass ? "season pass" : "free"} track.`
                        : "Every reward on your track is collected."}
                    </p>
                    <span className="mt-5 inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-gold">
                      Open the reward ladder <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
                    </span>
                  </a>

                  <a
                    href={CHALLENGES_URL}
                    className="sp-panel group flex flex-col p-5 transition-shadow hover:shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--c-gold)_40%,transparent),0_26px_56px_-44px_rgba(0,0,0,0.8)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 sm:p-6"
                  >
                    <span className="flex items-center justify-between gap-3">
                      <span className="hp-kicker flex items-center gap-2 text-gold">
                        <Ticket className="size-3.5" strokeWidth={1.9} /> Challenges
                      </span>
                      <ArrowRight className="size-4 text-subtle transition-all group-hover:translate-x-0.5 group-hover:text-gold" />
                    </span>
                    <h2 className="mt-2.5 text-[18px] font-semibold leading-tight tracking-[-0.03em] text-fg">Challenge tickets</h2>
                    <p className="mt-1.5 text-[12px] leading-snug text-muted">Plan the monthly challenges you will do and count the Challenge Tickets they pay.</p>

                    {status ? (
                      <>
                        <div className="mt-5 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                          <span className="flex items-baseline gap-2">
                            <span className="text-[32px] font-semibold leading-none tracking-[-0.04em] text-fg tabular">
                              {ticketPct}
                              <span className="text-[0.5em] font-medium">%</span>
                            </span>
                            <span className="text-[12px] text-muted">of {fmt(status.goal)} tickets</span>
                          </span>
                          <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-subtle tabular">
                            {status.monthLabel}
                          </span>
                        </div>
                        <div
                          role="progressbar"
                          aria-label="Completed and planned challenge tickets"
                          aria-valuemin={0}
                          aria-valuemax={status.goal}
                          aria-valuenow={Math.min(status.completed, status.goal)}
                          className="mt-3 flex h-3.5 w-full overflow-hidden rounded-full bg-[var(--c-line-strong)]"
                        >
                          <div className="h-full bg-accent" style={{ width: `${ticketCompletedWidth}%` }} />
                          <div className="h-full bg-gold" style={{ width: `${ticketPlannedWidth}%` }} />
                        </div>
                        <dl className="mt-4 grid grid-cols-3 gap-3">
                          <div>
                            <dt className="font-mono text-[8.5px] uppercase tracking-[0.14em] text-subtle">Completed</dt>
                            <dd className="mt-1 text-[17px] font-semibold tracking-[-0.02em] text-accent tabular">{fmt(status.completed)}</dd>
                          </div>
                          <div>
                            <dt className="font-mono text-[8.5px] uppercase tracking-[0.14em] text-subtle">Planned</dt>
                            <dd className="mt-1 text-[17px] font-semibold tracking-[-0.02em] text-gold tabular">{fmt(status.planned)}</dd>
                          </div>
                          <div>
                            <dt className="font-mono text-[8.5px] uppercase tracking-[0.14em] text-subtle">Total potential</dt>
                            <dd className="mt-1 text-[17px] font-semibold tracking-[-0.02em] text-fg tabular">{fmt(status.potential)}</dd>
                          </div>
                        </dl>
                        <p className="mt-3 text-[12px] leading-snug text-muted">
                          {status.potential >= status.goal
                            ? `Your completed and planned challenges reach the ${fmt(status.goal)}-ticket goal!`
                            : `${fmt(status.goal - status.potential)} tickets remaining to reach the Badge / LPU milestone. ${
                                status.next ? `Next: ${status.next.free} free, ${status.next.premium} premium at ${fmt(status.next.tickets)}.` : ""
                              }`}
                        </p>
                        <p className="mt-1.5 text-[11.5px] leading-snug text-subtle">
                          {status.done} of {status.count} challenge levels done.
                        </p>
                      </>
                    ) : (
                      <p className="mt-5 text-[12px] leading-snug text-muted">Open the Challenges page to see this month's list and your ticket progress.</p>
                    )}
                    <span className="mt-5 inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-gold">
                      Open the challenges <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
                    </span>
                  </a>
                </div>

                <p className="px-1 text-[11.5px] leading-relaxed text-subtle">
                  Challenge Tickets expire at the end of each month. Redeem your tickets and claim your rewards in Atlas Earth before {endsOn}. Your ticks are
                  saved only in this browser and start fresh each month.
                </p>
              </div>
            </div>
          </div>
        </div>
      </main>
    </AppShell>
  );
}
