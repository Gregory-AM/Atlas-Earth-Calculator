/**
 * The Season pass page: an obsidian-and-gold pass card with a display serif headline, a refined ladder of free and
 * season pass rewards, and a calm control panel for the countdown, the track switch and the reset. Free rewards can
 * always be claimed; the pass rewards only with the season pass. Progress is kept in this browser and starts again
 * every month.
 */
import { ArrowRight, Check, Coins, Crown, Gem, Layers, LayoutDashboard, Lock, Medal, RotateCcw, Sparkles, Ticket } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode, type TouchEvent } from "react";
import { LADDER, REWARD_LABEL, rewardText, SEASON_STORAGE_KEY, type Level, type Reward, type RewardKind } from "../config/season";
import { BUCKS_URL } from "./home";
import { AppShell, ProfileButton, ThemeButton } from "./app-shell";
import { cx } from "./ui";

type Saved = { month: string; pass: boolean; free: number[]; premium: number[] };

const monthKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
const blank = (): Saved => ({ month: monthKey(), pass: false, free: [], premium: [] });

function load(): Saved {
  try {
    const raw = JSON.parse(localStorage.getItem(SEASON_STORAGE_KEY) ?? "null");
    const list = (v: unknown) => (Array.isArray(v) ? v.filter((n): n is number => Number.isInteger(n) && n >= 1 && n <= LADDER.length) : []);
    // A new month is a new ladder: keep only whether you own the pass.
    if (raw && raw.month === monthKey()) return { month: raw.month, pass: raw.pass === true, free: list(raw.free), premium: list(raw.premium) };
    return { ...blank(), pass: raw?.pass === true };
  } catch {
    return blank();
  }
}

function useSeason() {
  const [saved, setSaved] = useState<Saved>(load);
  useEffect(() => {
    try {
      localStorage.setItem(SEASON_STORAGE_KEY, JSON.stringify(saved));
    } catch {
      // Private browsing: the page still works, it just won't remember.
    }
  }, [saved]);
  return [saved, setSaved] as const;
}

/** Time left until the ladder resets at the start of next month: the reset date, whole days and whole hours. */
function ladderTimeLeft(now = new Date()) {
  const end = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  const total = Math.max(0, Math.floor((end.getTime() - now.getTime()) / 1000));
  return { end, total, days: Math.floor(total / 86400), hours: Math.floor((total % 86400) / 3600) };
}

/** Time left until the ladder resets at the end of the month, ticking every second. */
function useCountdown() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);
  const { end, total, days, hours } = ladderTimeLeft(now);
  return {
    now,
    end,
    days,
    hours,
    minutes: Math.floor((total % 3600) / 60),
    seconds: total % 60,
  };
}

/** Every kind of reward has its own colour, so the ladder can be read at a glance. */
const KIND_COLOR: Record<RewardKind, string> = {
  bucks: "var(--c-gold)",
  bidTokens: "#a78bfa",
  diamonds: "#38bdf8",
  badge: "var(--c-accent)",
  upgrade: "var(--c-gold-2)",
};

const ICONS: Record<RewardKind, ReactNode> = {
  bucks: <Coins />,
  bidTokens: <Ticket />,
  diamonds: <Gem />,
  badge: <Medal />,
  upgrade: <Sparkles />,
};

const toggle = (list: number[], n: number) => (list.includes(n) ? list.filter((x) => x !== n) : [...list, n].sort((a, b) => a - b));
const sumBucks = (rewards: Reward[]) => rewards.reduce((n, r) => n + (r.kind === "bucks" ? (r.amount ?? 0) : 0), 0);
const fmt = (n: number) => n.toLocaleString("en-US");
const pad = (n: number) => String(n).padStart(2, "0");

const Label = ({ children, className }: { children: ReactNode; className?: string }) => (
  <p className={cx("font-mono text-[9.5px] uppercase tracking-[0.16em] text-subtle", className)}>{children}</p>
);

/** The title of one group inside the controls panel. */
function GroupTitle({ title, aside }: { title: string; aside?: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 pb-1">
      <h3 className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-muted">{title}</h3>
      {aside ? <span className="font-mono text-[10px] text-subtle tabular">{aside}</span> : null}
    </div>
  );
}

/* ------------------------------------------------------------- reward tile */

/** One reward card: its lane name and status mark on top, icon, amount and reward name below. A locked card (pass reward without the pass) cannot be ticked. */
function RewardTile({ reward, lane, done, locked, onToggle }: { reward: Reward; lane: "free" | "pass"; done: boolean; locked: boolean; onToggle: () => void }) {
  const on = done && !locked;
  const label = REWARD_LABEL[reward.kind];
  const color = KIND_COLOR[reward.kind];
  const pass = lane === "pass";
  return (
    <button
      type="button"
      disabled={locked}
      aria-pressed={on}
      aria-label={`${reward.amount ?? ""} ${label}, ${pass ? "season pass" : "free"}${locked ? ", needs the season pass" : on ? ", collected" : ""}`.trim()}
      onClick={onToggle}
      className={cx(
        "group relative flex h-full w-full flex-col rounded-[12px] p-2.5 text-left transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 sm:p-3",
        locked
          ? "cursor-not-allowed bg-inset/40 opacity-45 shadow-[inset_0_0_0_1px_var(--c-line)]"
          : on
            ? "bg-[color-mix(in_oklab,var(--cell)_10%,transparent)] shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--cell)_45%,transparent)]"
            : cx(
                "shadow-[inset_0_0_0_1px_var(--c-line)] hover:bg-elevated hover:shadow-[inset_0_0_0_1px_var(--c-line-strong)]",
                pass ? "bg-[color-mix(in_oklab,var(--c-gold)_5%,transparent)]" : "bg-inset/40",
              ),
      )}
      style={{ ["--cell" as string]: color }}
    >
      <span className="flex w-full items-center justify-between gap-2">
        <span className={cx("truncate font-mono text-[8.5px] uppercase tracking-[0.12em]", pass ? "text-gold" : "text-accent")}>{pass ? "Season pass" : "Free"}</span>
        <span aria-hidden className="grid size-5 shrink-0 place-items-center">
          {locked ? (
            <Lock className="size-3.5 text-subtle" />
          ) : on ? (
            <span className="grid size-5 place-items-center rounded-full text-[#0b0f0d]" style={{ background: color }}>
              <Check className="size-3.5" strokeWidth={3.2} />
            </span>
          ) : (
            <span className="size-5 rounded-full shadow-[inset_0_0_0_1.5px_var(--c-line-strong)] transition-shadow group-hover:shadow-[inset_0_0_0_1.5px_var(--c-subtle)]" />
          )}
        </span>
      </span>
      <span className="mt-2.5 flex w-full items-center gap-2.5">
        <span
          className={cx(
            "grid size-8 shrink-0 place-items-center rounded-[9px] transition-transform duration-200 [&>svg]:size-[16px] [&>svg]:stroke-[1.75]",
            on ? "scale-100" : "group-hover:scale-105",
          )}
          style={{
            color,
            background: `color-mix(in oklab, ${color} 14%, transparent)`,
            boxShadow: `inset 0 0 0 1px color-mix(in oklab, ${color} ${on ? "45%" : "28%"}, transparent)`,
          }}
        >
          {ICONS[reward.kind]}
        </span>
        <span className="min-w-0 flex-1">
          {reward.amount !== undefined ? (
            <>
              <span className="hp-num block text-[19px] font-semibold leading-none tracking-[-0.035em] text-fg tabular">{fmt(reward.amount)}</span>
              <span className="mt-1.5 block text-[10.5px] leading-tight text-muted">{label}</span>
            </>
          ) : (
            <>
              <span className="block text-[12px] font-semibold leading-tight tracking-[-0.01em] text-fg">{label}</span>
              <span className="mt-1 block text-[10px] leading-tight text-subtle">Final reward</span>
            </>
          )}
        </span>
      </span>
    </button>
  );
}

/* ------------------------------------------------------------- hero ring */

/** A flat ring that fills as you collect. */
function Ring({ pct }: { pct: number }) {
  const r = 46;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative grid size-[88px] shrink-0 place-items-center sm:size-[120px] lg:size-[132px]" role="img" aria-label={`${pct}% of your rewards collected`}>
      <svg viewBox="0 0 124 124" className="absolute inset-0 -rotate-90">
        <circle cx="62" cy="62" r={r} fill="none" stroke="var(--c-line-strong)" strokeWidth="5" />
        <circle
          cx="62"
          cy="62"
          r={r}
          fill="none"
          stroke="var(--c-gold)"
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - pct / 100)}
          style={{ transition: "stroke-dashoffset 0.6s ease" }}
        />
      </svg>
      <div className="relative text-center">
        <p className="text-[22px] font-semibold leading-none tracking-[-0.04em] text-fg tabular sm:text-[30px] lg:text-[34px]">
          {pct}
          <span className="text-[0.6em] font-medium text-subtle">%</span>
        </p>
        <p className="mt-1.5 font-mono text-[7.5px] uppercase tracking-[0.16em] text-subtle sm:text-[8.5px]">collected</p>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------- page */

export function SeasonPage({ dark, onToggleTheme }: { dark: boolean; onToggleTheme: () => void }) {
  const [s, setS] = useSeason();
  const cd = useCountdown();
  // Phones show one screen at a time: the overview or the reward ladder.
  type View = "overview" | "ladder";
  const viewFromHash = (): View => (window.location.hash === "#ladder" ? "ladder" : "overview");
  const [view, setView] = useState<View>(viewFromHash);
  const pick = (next: View) => {
    setView(next);
    // Keep the chosen screen in the address, so a refresh stays on it.
    window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}${next === "ladder" ? "#ladder" : ""}`);
    window.scrollTo({ top: 0 });
  };
  // A horizontal swipe moves between the two phone screens, like a native app.
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const onTouchStart = (event: TouchEvent) => {
    if (window.matchMedia("(min-width: 1024px)").matches) return;
    if ((event.target as HTMLElement).closest("input, select, textarea")) return;
    const point = event.touches[0];
    swipe.current = { x: point.clientX, y: point.clientY };
  };
  const onTouchEnd = (event: TouchEvent) => {
    const start = swipe.current;
    swipe.current = null;
    if (!start) return;
    const point = event.changedTouches[0];
    const dx = point.clientX - start.x;
    const dy = point.clientY - start.y;
    if (Math.abs(dx) < 64 || Math.abs(dx) < Math.abs(dy) * 1.6) return;
    const next: View | null = view === "overview" ? (dx < 0 ? "ladder" : null) : dx > 0 ? "overview" : null;
    if (next) pick(next);
  };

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
              "flex min-h-[76px] flex-col items-center justify-center gap-1.5 rounded-[14px] px-2 py-3 transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 active:scale-[0.98]",
              on
                ? o.pass
                  ? "bg-gold-soft text-gold shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--c-gold)_45%,transparent)]"
                  : "bg-fg text-[var(--c-canvas)] shadow-[0_10px_24px_-16px_rgba(0,0,0,0.8)]"
                : "bg-inset text-muted shadow-[inset_0_0_0_1px_var(--c-line)] hover:bg-elevated hover:text-fg",
            )}
          >
            <span className="flex items-center gap-1.5 text-[13px] font-semibold leading-none tracking-[-0.015em]">{o.icon}{o.label}</span>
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
                  <h1 className="truncate text-[22px] font-semibold leading-none tracking-[-0.04em] text-fg sm:mt-1.5 sm:text-[32px]">Season pass</h1>
                  <p className="mt-2 hidden text-[12.5px] text-muted sm:block">Your monthly ladder of free and season pass rewards.</p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <p className="hidden items-center gap-2.5 font-mono text-[10.5px] uppercase tracking-[0.12em] text-subtle tabular md:flex">
                    <span>{monthName}</span>
                    <span aria-hidden className="size-1 rounded-full bg-line-strong" />
                    <span>
                      Ends <span className="font-semibold text-gold">{endsOn}</span>
                    </span>
                  </p>
                  <ProfileButton />
                  <ThemeButton dark={dark} onToggleTheme={onToggleTheme} className="lg:hidden" />
                </div>
              </header>
            </div>

            {/* Phones: two screens, like app tabs. Sticks to the top when you scroll. */}
            <nav aria-label="Season pass screens" className="sticky top-[env(safe-area-inset-top)] z-30 border-y border-line bg-[color-mix(in_oklab,var(--c-canvas)_86%,transparent)] backdrop-blur-xl lg:hidden">
              <div className="mx-auto w-full max-w-[1280px] px-4 py-2.5 sm:px-6">
                <div role="tablist" aria-label="Season pass screens" className="grid grid-cols-2 gap-1 rounded-[14px] bg-inset p-1 shadow-[inset_0_0_0_1px_var(--c-line)]">
                  {([
                    { id: "overview", label: "Overview", icon: <LayoutDashboard className="size-3.5" strokeWidth={1.9} /> },
                    { id: "ladder", label: "Ladder", icon: <Layers className="size-3.5" strokeWidth={1.9} /> },
                  ] as const).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      id={`season-tab-${tab.id}`}
                      aria-controls={`season-panel-${tab.id}`}
                      aria-selected={view === tab.id}
                      onClick={() => pick(tab.id)}
                      className={cx(
                        "inline-flex h-11 items-center justify-center gap-1.5 rounded-[10px] text-[12.5px] font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 active:scale-[0.98]",
                        view === tab.id
                          ? "bg-gold-soft text-gold shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--c-gold)_34%,transparent)]"
                          : "text-muted hover:text-fg",
                      )}
                    >
                      {tab.icon} {tab.label}
                    </button>
                  ))}
                </div>
              </div>
            </nav>

            <div className="mx-auto w-full max-w-[1280px] px-4 pb-8 pt-4 sm:px-6 sm:pt-6 lg:px-8 lg:pb-12">
              <div
                className="grid grid-cols-1 gap-x-7 gap-y-6 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)] lg:items-start lg:gap-y-7 xl:gap-x-9"
                onTouchStart={onTouchStart}
                onTouchEnd={onTouchEnd}
              >
                {/* Overview screen on phones. On wide screens the pass card spans both columns and the controls sit below it. */}
                <div id="season-panel-overview" role="tabpanel" aria-labelledby="season-tab-overview" className="contents">
                  <section
                    aria-label="Season pass summary"
                    className={cx("sp-panel animate-fade-in order-1 lg:col-span-2 lg:row-start-1", view !== "overview" && "max-lg:hidden")}
                  >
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
                            On your <span className={s.pass ? "font-semibold text-gold" : "font-semibold text-fg"}>{s.pass ? "season pass" : "free"} track</span> · <span className="whitespace-nowrap">resets {endsOn}</span>
                          </p>
                        </div>
                        <Ring pct={pct} />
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
                                  "h-1.5 flex-1 rounded-full transition-colors duration-300",
                                  done ? "bg-gold" : next ? "bg-[color-mix(in_oklab,var(--c-gold)_40%,transparent)]" : "bg-[var(--c-line-strong)]",
                                )}
                              />
                            );
                          })}
                        </div>
                        <div className="mt-2.5 flex items-center justify-between gap-3 font-mono text-[9px] uppercase tracking-[0.14em] text-subtle tabular sm:text-[9.5px]">
                          <span>{nextLevel === null ? "All levels complete" : `Next · level ${nextLevel}`}</span>
                          <span>{doneLevels} of {LADDER.length} done · {pct}%</span>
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
                </div>

                {/* Controls on phones (Overview screen), sticky panel on wide screens. */}
                <aside
                  role="timer"
                  aria-label="Time left on this month's ladder"
                  className={cx("order-2 min-w-0 lg:sticky lg:top-6 lg:col-start-1 lg:row-start-2", view !== "overview" && "max-lg:hidden")}
                >
                  <div className="sp-panel overflow-hidden">
                    <div className="flex items-center justify-between gap-3 px-5 py-4 sm:px-6 sm:py-5">
                      <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-fg">This month</h2>
                      <span className="inline-flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.16em] text-subtle">
                        <span className="size-1.5 rounded-full bg-gold" /> Live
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
                                "rounded-[14px] px-1 py-3.5 text-center",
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
                          <span>{Math.round(elapsed)}% of {monthName} gone</span>
                          <span className="tabular">{cd.days}d {cd.hours}h left</span>
                        </div>
                        <div className="mt-2 h-1 overflow-hidden rounded-full bg-[var(--c-line-strong)]">
                          <div
                            className="h-full rounded-full bg-gold transition-[width] duration-500"
                            style={{ width: `${elapsed}%` }}
                          />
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
                          className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-inset text-[12.5px] font-medium text-muted shadow-[inset_0_0_0_1px_var(--c-line)] transition-colors hover:bg-elevated hover:text-fg hover:shadow-[inset_0_0_0_1px_var(--c-line-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 sm:h-10"
                        >
                          <RotateCcw className="size-3.5" /> Clear all ticks
                        </button>
                      </div>
                    </div>
                  </div>
                </aside>

                {/* Ladder screen on phones, lower half of the right column on wide screens. */}
                <div
                  id="season-panel-ladder"
                  role="tabpanel"
                  aria-labelledby="season-tab-ladder"
                  className={cx("order-3 min-w-0 space-y-6 lg:col-start-2 lg:row-start-2 lg:space-y-7", view !== "ladder" && "max-lg:hidden")}
                >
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
                                  "grid size-11 place-items-center rounded-full font-mono text-[12.5px] font-semibold tabular transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 active:scale-95 sm:size-10",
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
                            <RewardTile reward={l.premium} lane="pass" done={s.premium.includes(l.level)} locked={!s.pass} onToggle={() => setS({ ...s, premium: toggle(s.premium, l.level) })} />
                          </li>
                        );
                      })}
                    </ol>
                  </section>

                  <section className="sp-panel p-5 sm:p-6" aria-label="Plan your Atlas Bucks">
                    <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
                      <div className="min-w-0">
                        <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-fg sm:text-[16px]">Put your Atlas Bucks to work.</h2>
                        <p className="mt-1.5 max-w-[56ch] text-[12.5px] leading-relaxed text-muted">
                          The planner shows how many days it takes to reach a goal from logins, ads and rewards like these.
                        </p>
                      </div>
                      <a
                        href={BUCKS_URL}
                        className="inline-flex h-11 w-full shrink-0 items-center justify-center gap-2 rounded-[10px] bg-gold px-4 text-[13px] font-semibold text-on-tone shadow-[0_10px_24px_-14px_var(--c-gold)] transition-all duration-150 hover:brightness-[1.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 active:scale-[0.98] sm:h-10 sm:w-auto"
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

      {/* Phones: the rewards still to collect float above the tab bar on the Ladder screen. Tap to go back. */}
      <button
        type="button"
        onClick={() => pick("overview")}
        aria-label={`Still to collect: ${fmt(remaining)} Atlas Bucks. Show the overview screen.`}
        aria-hidden={view === "overview"}
        tabIndex={view === "overview" ? -1 : 0}
        className={cx(
          "sp-panel fixed inset-x-3 bottom-[calc(84px+env(safe-area-inset-bottom))] z-20 flex items-center justify-between gap-3 rounded-[18px] py-3 pl-4 pr-2.5 text-left shadow-[0_18px_40px_-20px_rgba(0,0,0,0.7)] transition-all duration-300 lg:hidden",
          view === "overview" ? "pointer-events-none translate-y-[140%] opacity-0" : "translate-y-0 opacity-100",
        )}
      >
        <span className="min-w-0">
          <span className="block font-mono text-[9px] uppercase tracking-[0.14em] text-subtle">Still to collect</span>
          <span className="mt-0.5 block truncate text-[16px] font-semibold tracking-[-0.02em] text-gold tabular">{fmt(remaining)} AB</span>
        </span>
        <span className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-gold px-3.5 text-[12px] font-semibold text-on-tone">
          Overview <ArrowRight className="size-4" strokeWidth={2.4} />
        </span>
      </button>
    </AppShell>
  );
}

/** What the Home screen shows about this month's ladder, read from what this browser saved. */
export function seasonSummary() {
  const saved = load();
  let got = 0;
  let count = 0;
  let remaining = 0;
  for (const l of LADDER) {
    count += 1;
    if (saved.free.includes(l.level)) got += 1;
    else remaining += sumBucks([l.free]);
    if (saved.pass) {
      count += 1;
      if (saved.premium.includes(l.level)) got += 1;
      else remaining += sumBucks([l.premium]);
    }
  }
  // Whole days and hours left, the same numbers the season page counts down.
  const { days: daysLeft, hours: hoursLeft } = ladderTimeLeft();
  // The first reward still to collect on your track, so Home can say what is next.
  let next: { level: number; text: string; pass: boolean } | null = null;
  for (const l of LADDER) {
    if (!saved.free.includes(l.level)) {
      next = { level: l.level, text: rewardText(l.free), pass: false };
      break;
    }
    if (saved.pass && !saved.premium.includes(l.level)) {
      next = { level: l.level, text: rewardText(l.premium), pass: true };
      break;
    }
  }
  return { pass: saved.pass, got, count, remaining, daysLeft, hoursLeft, next };
}
