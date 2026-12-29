/**
 * The Reward ladder page: an obsidian-and-gold pass card with the month's Atlas Bucks left, a refined ladder of free
 * and season pass rewards, and a calm control panel for the countdown, the track switch and the reset. Free rewards
 * can always be claimed; the pass rewards only with the season pass. Progress is kept in this browser and starts again
 * every month.
 */
import { ArrowRight, Check, Crown, Layers, RotateCcw, Sparkles } from "lucide-react";
import { useEffect, useMemo } from "react";
import { LADDER, type Level, type Reward } from "../config/season";
import { AppShell, ProfileButton, SeasonToolsNav, ThemeButton } from "./app-shell";
import { SEASON_PASS_GUIDE } from "./guides";
import { BUCKS_URL } from "./home";
import { PageInfo } from "./page-info";
import {
  blank,
  Collected,
  fmt,
  GroupTitle,
  Label,
  monthKey,
  pad,
  RewardTile,
  sumBucks,
  toggle,
  useCountdown,
  useSeason,
} from "./season-shared";
import { InfoTip, cx } from "./ui";

export function LadderPage({ dark, onToggleTheme }: { dark: boolean; onToggleTheme: () => void }) {
  const [s, setS] = useSeason();
  const cd = useCountdown();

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
    // Atlas Bucks you would have after each level on your track.
    let run = 0;
    const running = LADDER.map((l) => {
      run += sumBucks([l.free]) + (s.pass ? sumBucks([l.premium]) : 0);
      return run;
    });
    return {
      running,
      freeBucks: sumBucks(LADDER.map((l) => l.free)),
      premiumBucks: sumBucks(LADDER.map((l) => l.premium)),
      availableBucks: sumBucks(available),
      claimedBucks: sumBucks(claimed),
      left: available.length - claimed.length,
      count: available.length,
      got: claimed.length,
    };
  }, [s]);

  const monthStart = new Date(cd.end.getFullYear(), cd.end.getMonth() - 1, 1).getTime();
  const elapsed = Math.min(100, Math.max(0, ((cd.now.getTime() - monthStart) / (cd.end.getTime() - monthStart)) * 100));
  const monthName = cd.now.toLocaleString("en-US", { month: "long", year: "numeric" });
  const endsOn = cd.end.toLocaleString("en-US", { month: "long", day: "numeric" });
  const remaining = t.availableBucks - t.claimedBucks;
  const pct = t.count === 0 ? 0 : Math.round((t.got / t.count) * 100);

  const levelDone = (l: Level) => s.free.includes(l.level) && (!s.pass || s.premium.includes(l.level));
  const doneLevels = LADDER.filter(levelDone).length;
  const nextLevel = LADDER.find((l) => !levelDone(l))?.level ?? null;

  /** Tick every reward you can claim up to and including this level, or take them off again if they are all ticked. */
  const through = (n: number) => {
    const upTo = LADDER.filter((l) => l.level <= n).map((l) => l.level);
    const allDone = upTo.every((lv) => s.free.includes(lv) && (!s.pass || s.premium.includes(lv)));
    if (allDone) {
      const keep = (list: number[]) => list.filter((lv) => lv < n);
      setS({ ...s, free: keep(s.free), premium: keep(s.premium) });
    } else {
      const merge = (list: number[]) => [...new Set([...list, ...upTo])].sort((a, b) => a - b);
      setS({ ...s, free: merge(s.free), premium: s.pass ? merge(s.premium) : s.premium });
    }
  };

  const trackToggle = (
    <div role="radiogroup" aria-label="Your track" className="grid w-full grid-cols-2 gap-2">
      {[
        { pass: false, label: "Free track", sub: `${fmt(t.freeBucks)} AB`, icon: <Layers className="size-4" strokeWidth={1.9} /> },
        { pass: true, label: "Season pass", sub: `${fmt(t.freeBucks + t.premiumBucks)} AB`, icon: <Sparkles className="size-4" strokeWidth={1.9} /> },
      ].map((o) => {
        const on = s.pass === o.pass;
        return (
          <button
            key={o.label}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => setS({ ...s, pass: o.pass })}
            className={cx(
              "flex min-h-[76px] flex-col items-center justify-center gap-1.5 rounded-[6px] px-2 py-3 transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 active:scale-[0.98]",
              on
                ? o.pass
                  ? "bg-gold-soft text-gold shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--c-gold)_45%,transparent)]"
                  : "bg-fg text-[var(--c-canvas)] shadow-[0_10px_24px_-16px_rgba(0,0,0,0.8)]"
                : "bg-inset text-muted shadow-[inset_0_0_0_1px_var(--c-line)] hover:bg-elevated hover:text-fg",
            )}
          >
            <span className="flex items-center gap-1.5 text-[13px] font-semibold leading-none tracking-[-0.015em]">
              {o.icon}
              {o.label}
            </span>
            <span className={cx("font-mono text-[10px] leading-none tabular", on ? "opacity-70" : "text-subtle")}>{o.sub}</span>
          </button>
        );
      })}
    </div>
  );

  return (
    <AppShell page="season" dark={dark} onToggleTheme={onToggleTheme}>
      <main className="w-full pb-20 lg:pb-12">
        <div className="calc-shell calc-shell-full tone-srb">
          <div className="calc-body">
            <div className="mx-auto w-full max-w-[1280px] px-4 pb-4 pt-4 sm:px-6 sm:pb-6 sm:pt-6 lg:px-8">
              <header className="flex items-end justify-between gap-4">
                <div className="min-w-0">
                  <Label className="hidden sm:block">Atlas Earth</Label>
                  <h1 className="truncate text-[22px] font-semibold leading-none tracking-[-0.04em] text-fg sm:mt-1.5 sm:text-[32px]">Reward ladder</h1>
                  <p className="mt-2 hidden text-[12.5px] text-muted sm:block">Your monthly ladder of free and season pass rewards.</p>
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
              <SeasonToolsNav current="ladder" />
            </div>

            <div className="mx-auto w-full max-w-[1280px] px-4 pb-8 pt-4 sm:px-6 sm:pt-6 lg:px-8 lg:pb-12">
              <div className="grid grid-cols-1 gap-x-7 gap-y-6 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)] lg:items-start lg:gap-y-7 xl:gap-x-9">
                {/* The pass card: Atlas Bucks left, percent collected and level progress. */}
                <section aria-label="Season pass summary" className="sp-panel animate-fade-in order-1 lg:col-span-2 lg:row-start-1">
                  <div className="p-5 sm:p-7 lg:p-8">
                    <div className="flex items-center justify-between gap-3">
                      <span
                        className={cx(
                          "inline-flex items-center gap-1.5 rounded-[6px] px-2.5 py-1 font-mono text-[9.5px] uppercase tracking-[0.14em] shadow-[inset_0_0_0_1px_currentColor]",
                          s.pass ? "bg-gold-soft text-gold" : "bg-elevated text-muted",
                        )}
                      >
                        {s.pass ? <Crown className="size-3.5" strokeWidth={1.9} /> : <Layers className="size-3.5" strokeWidth={1.9} />}
                        {s.pass ? "Season pass" : "Free track"}
                      </span>
                      <span className="font-mono text-[9.5px] uppercase tracking-[0.14em] text-subtle">{monthName}</span>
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
                  </div>
                </section>

                {/* Controls: below the pass card on phones, sticky panel on wide screens. */}
                <aside role="timer" aria-label="Time left on this month's ladder" className="order-2 min-w-0 lg:sticky lg:top-6 lg:col-start-1 lg:row-start-2">
                  <div className="sp-panel overflow-hidden">
                    <div className="flex items-center justify-between gap-3 px-5 py-4 sm:px-6 sm:py-5">
                      <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-fg">This month</h2>
                      <span className="inline-flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.16em] text-subtle">
                        <span className="size-1.5 rounded-[2px] bg-gold" /> Live
                      </span>
                    </div>

                    <div className="space-y-6 border-t border-line px-5 py-5 sm:px-6">
                      {/* Countdown to the reset. */}
                      <div>
                        <GroupTitle title="Ladder resets in" aside={endsOn} />
                        <div className="mt-3 grid grid-cols-4 gap-2">
                          {[
                            { v: cd.days, l: "Days" },
                            { v: cd.hours, l: "Hrs" },
                            { v: cd.minutes, l: "Min" },
                            { v: cd.seconds, l: "Sec" },
                          ].map((u, i) => (
                            <div
                              key={u.l}
                              className={cx(
                                "rounded-[6px] px-1 py-3.5 text-center",
                                i === 0
                                  ? "bg-gold-soft shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--c-gold)_30%,transparent)]"
                                  : "bg-inset shadow-[inset_0_0_0_1px_var(--c-line)]",
                              )}
                            >
                              <p className={cx("text-[24px] font-semibold leading-none tracking-[-0.04em] tabular sm:text-[28px]", i === 0 ? "text-gold" : "text-fg")}>{pad(u.v)}</p>
                              <p className="mt-2 font-mono text-[8px] uppercase tracking-[0.16em] text-subtle">{u.l}</p>
                            </div>
                          ))}
                        </div>
                        <div className="mt-4 flex items-center justify-between gap-3 text-[11px] text-subtle">
                          <span>
                            {Math.round(elapsed)}% of {monthName} gone
                          </span>
                          <span className="tabular">
                            {cd.days}d {cd.hours}h left
                          </span>
                        </div>
                        <div className="mt-2 h-1 overflow-hidden rounded-[2px] bg-[var(--c-line-strong)]">
                          <div className="h-full rounded-[2px] bg-gold transition-[width] duration-500" style={{ width: `${elapsed}%` }} />
                        </div>
                      </div>

                      {/* Track switch. */}
                      <div className="border-t border-line pt-5">
                        <GroupTitle title="Your track" aside={s.pass ? "Season pass" : "Free"} />
                        <div className="mt-3">{trackToggle}</div>
                        <p className="mt-3 text-[11.5px] leading-relaxed text-subtle">
                          {s.pass
                            ? "Every reward on the ladder is yours to claim."
                            : `Switch to the season pass to unlock ${fmt(t.premiumBucks)} more Atlas Bucks, Diamonds and a Legendary parcel upgrade.`}
                        </p>
                      </div>

                      {/* Reset. */}
                      <div className="border-t border-line pt-5">
                        <button
                          type="button"
                          onClick={() => setS({ ...s, free: [], premium: [] })}
                          className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-[6px] bg-inset text-[12.5px] font-medium text-muted shadow-[inset_0_0_0_1px_var(--c-line)] transition-colors hover:bg-elevated hover:text-fg hover:shadow-[inset_0_0_0_1px_var(--c-line-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 sm:h-10"
                        >
                          <RotateCcw className="size-3.5" /> Clear all ticks
                        </button>
                      </div>
                    </div>
                  </div>
                </aside>

                {/* The ladder itself. */}
                <div className="order-3 min-w-0 space-y-6 lg:col-start-2 lg:row-start-2 lg:space-y-7">
                  <section className="sp-panel overflow-hidden" aria-label="Reward ladder">
                    <header className="border-b border-line px-4 py-4 sm:px-6">
                      <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-fg">Reward ladder</h2>
                      <p className="mt-1 max-w-[58ch] text-[12px] leading-snug text-muted">
                        Tap a reward when you collect it. Tap a level number to tick every level up to it.
                      </p>
                    </header>

                    <ol className="divide-y divide-line">
                      {LADDER.map((l) => {
                        const done = levelDone(l);
                        const isNext = l.level === nextLevel;
                        const last = l.level === LADDER.length;
                        return (
                          <li
                            key={l.level}
                            className={cx(
                              "grid grid-cols-[44px_minmax(0,1fr)_minmax(0,1fr)] items-stretch gap-2 px-3 py-3 transition-colors sm:gap-4 sm:px-6 sm:py-3.5",
                              isNext && "bg-[color-mix(in_oklab,var(--c-gold)_4%,transparent)]",
                              last && !isNext && "bg-[color-mix(in_oklab,var(--c-gold)_3%,transparent)]",
                            )}
                          >
                            <div className="flex flex-col items-center justify-center gap-1">
                              <button
                                type="button"
                                onClick={() => through(l.level)}
                                aria-label={`Level ${l.level}: ${done ? "undo this level and the ones after it" : "collect everything up to this level"}`}
                                title={done ? "Undo this level and later ones" : "Collect everything up to here"}
                                className={cx(
                                  "grid size-11 place-items-center rounded-[6px] font-mono text-[12.5px] font-semibold tabular transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 active:scale-95 sm:size-10",
                                  done
                                    ? "sp-medal-done"
                                    : isNext
                                      ? "bg-[var(--c-surface-solid)] text-gold shadow-[inset_0_0_0_1.5px_var(--c-gold),0_0_0_4px_var(--c-gold-soft)] hover:shadow-[inset_0_0_0_1.5px_var(--c-gold),0_0_0_6px_var(--c-gold-soft)]"
                                      : "bg-[var(--c-surface-solid)] text-muted shadow-[inset_0_0_0_1.5px_var(--c-line-strong)] hover:text-fg hover:shadow-[inset_0_0_0_1.5px_var(--c-gold)]",
                                )}
                              >
                                {done ? <Check className="size-4" strokeWidth={3} /> : l.level}
                              </button>
                              {isNext ? (
                                <span className="font-mono text-[8px] uppercase tracking-[0.14em] text-gold">Next</span>
                              ) : last ? (
                                <span className="font-mono text-[8px] uppercase tracking-[0.14em] text-gold">Final</span>
                              ) : null}
                            </div>
                            <RewardTile reward={l.free} lane="free" done={s.free.includes(l.level)} locked={false} onToggle={() => setS({ ...s, free: toggle(s.free, l.level) })} />
                            <RewardTile
                              reward={l.premium}
                              lane="pass"
                              done={s.premium.includes(l.level)}
                              locked={!s.pass}
                              onToggle={() => setS({ ...s, premium: toggle(s.premium, l.level) })}
                            />
                          </li>
                        );
                      })}
                    </ol>
                  </section>

                  <section className="sp-panel p-5 sm:p-6" aria-label="Plan your Atlas Bucks">
                    <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
                      <div className="min-w-0">
                        <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-fg sm:text-[16px]">Put your Atlas Bucks to work.</h2>
                        <p className="mt-1.5 flex max-w-[56ch] flex-wrap items-center gap-x-1.5 gap-y-1 text-[12.5px] leading-relaxed text-muted">
                          <InfoTip text="The Atlas Bucks planner and goal planner show how many days it takes to reach a goal from logins, ads and rewards like these." />
                          <span>The planner shows how many days it takes to reach a goal from logins, ads and rewards like these.</span>
                        </p>
                      </div>
                      <a
                        href={BUCKS_URL}
                        className="inline-flex h-11 w-full shrink-0 items-center justify-center gap-2 rounded-[6px] bg-gold px-4 text-[13px] font-semibold text-on-tone shadow-[0_10px_24px_-14px_var(--c-gold)] transition-all duration-150 hover:brightness-[1.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 active:scale-[0.98] sm:h-10 sm:w-auto"
                      >
                        Open the Atlas Bucks planner <ArrowRight className="size-4" />
                      </a>
                    </div>
                  </section>

                  <p className="px-1 text-[11.5px] leading-relaxed text-subtle">
                    Rewards are listed as they appear in the game and can change from month to month. Your ticks are saved only in this browser and start fresh each month.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
    </AppShell>
  );
}
