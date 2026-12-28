/**
 * The Season pass page: a premium pass dashboard in the same shell as the other pages. A gold pass banner shows what
 * is still to collect and how far along the month is; the control panel holds the countdown, the track switch and the
 * reset; and the monthly ladder lists every reward, level by level. Free rewards can always be claimed; the pass
 * rewards only with the season pass. Progress is kept in this browser and starts again every month.
 */
import { ArrowRight, Check, Coins, Gem, Layers, LayoutDashboard, Lock, Medal, RotateCcw, Sparkles, Ticket } from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { LADDER, REWARD_LABEL, rewardText, SEASON_STORAGE_KEY, type Level, type Reward, type RewardKind } from "../config/season";
import { BUCKS_URL, PrimaryLink } from "./home";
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
      <h3 className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted">{title}</h3>
      {aside ? <span className="font-mono text-[10px] text-subtle tabular">{aside}</span> : null}
    </div>
  );
}

/** One reward tile: a coloured icon, the amount and a check. A locked tile (pass reward without the pass) cannot be ticked. */
function Cell({ reward, lane, done, locked, onToggle }: { reward: Reward; lane: "free" | "pass"; done: boolean; locked: boolean; onToggle: () => void }) {
  const on = done && !locked;
  const label = REWARD_LABEL[reward.kind];
  const color = KIND_COLOR[reward.kind];
  const gold = lane === "pass";
  return (
    <button
      type="button"
      disabled={locked}
      aria-pressed={on}
      aria-label={`${reward.amount ?? ""} ${label}, ${gold ? "season pass" : "free"}${locked ? ", needs the season pass" : on ? ", collected" : ""}`.trim()}
      onClick={onToggle}
      className={cx(
        "group relative flex min-h-[62px] w-full items-center gap-3 rounded-[10px] px-3 py-2.5 text-left transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40",
        locked
          ? "cursor-not-allowed opacity-40 shadow-[inset_0_0_0_1px_var(--c-line)]"
          : on
            ? "bg-[color-mix(in_oklab,var(--cell)_10%,transparent)] shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--cell)_45%,transparent),0_12px_26px_-20px_var(--cell)]"
            : cx(
                "shadow-[inset_0_0_0_1px_var(--c-line)] hover:bg-elevated hover:shadow-[inset_0_0_0_1px_var(--c-line-strong)]",
                gold && "bg-[linear-gradient(135deg,color-mix(in_oklab,var(--c-gold)_7%,transparent),transparent_60%)]",
              ),
      )}
      style={{ ["--cell" as string]: color }}
    >
      <span
        className={cx(
          "grid size-10 shrink-0 place-items-center rounded-[10px] transition-transform duration-200 [&>svg]:size-[18px] [&>svg]:stroke-[1.7]",
          on ? "scale-100 opacity-90" : "opacity-100 group-hover:scale-105",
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
            <span className="hp-num block text-[22px] font-semibold leading-none tracking-[-0.04em] text-fg">{fmt(reward.amount)}</span>
            <span className="mt-1.5 block truncate text-[11.5px] leading-none text-muted">{label}</span>
          </>
        ) : (
          <>
            <span className="block text-[13.5px] font-semibold leading-tight tracking-[-0.015em] text-fg">{label}</span>
            <span className="mt-1 block text-[11px] leading-none text-subtle">Final reward</span>
          </>
        )}
      </span>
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
    </button>
  );
}

/** A ring that fills as you collect. */
function Ring({ pct, children }: { pct: number; children: ReactNode }) {
  const r = 46;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative grid size-[96px] shrink-0 place-items-center sm:size-[124px] lg:size-[136px]" role="img" aria-label={`${pct}% of your rewards collected`}>
      <svg viewBox="0 0 124 124" className="absolute inset-0 -rotate-90">
        <defs>
          <linearGradient id="season-ring" x1="0" x2="1" y1="0" y2="1">
            <stop offset="0%" stopColor="var(--c-gold)" />
            <stop offset="100%" stopColor="var(--c-gold-2)" />
          </linearGradient>
        </defs>
        <circle cx="62" cy="62" r={r} fill="none" stroke="var(--c-line-strong)" strokeWidth="7" />
        <circle cx="62" cy="62" r={r} fill="none" stroke="url(#season-ring)" strokeWidth="7" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - pct / 100)} style={{ transition: "stroke-dashoffset 0.6s ease" }} />
      </svg>
      <div className="relative text-center">{children}</div>
    </div>
  );
}

export function SeasonPage({ dark, onToggleTheme }: { dark: boolean; onToggleTheme: () => void }) {
  const [s, setS] = useSeason();
  const cd = useCountdown();
  // Phones show one screen at a time: the overview or the reward ladder.
  const [view, setView] = useState<"overview" | "ladder">("overview");
  const pick = (next: typeof view) => {
    setView(next);
    window.scrollTo({ top: 0 });
  };

  // A new month is a new ladder, even if the page was left open past midnight.
  useEffect(() => {
    if (s.month !== monthKey(cd.now)) setS({ ...blank(), pass: s.pass });
  }, [cd.now, s.month, s.pass, setS]);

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
    <div role="radiogroup" aria-label="Your track" className="grid w-full grid-cols-2 gap-1.5 rounded-[12px] bg-inset p-1.5 shadow-[inset_0_0_0_1px_var(--c-line)]">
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
              "flex min-h-[64px] flex-col items-center justify-center gap-1.5 rounded-[9px] px-2 py-2.5 transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40",
              on
                ? o.pass
                  ? "bg-[linear-gradient(180deg,color-mix(in_oklab,var(--c-gold)_20%,var(--c-surface-solid)),var(--c-surface-solid))] text-gold shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--c-gold)_55%,transparent),0_10px_24px_-16px_var(--c-gold)]"
                  : "bg-fg text-[var(--c-canvas)] shadow-[0_10px_24px_-16px_rgba(0,0,0,0.8)]"
                : "text-muted hover:bg-elevated hover:text-fg",
            )}
          >
            <span className="flex items-center gap-1.5 text-[13px] font-semibold leading-none tracking-[-0.015em]">{o.icon}{o.label}</span>
            <span className={cx("font-mono text-[10px] leading-none tabular", on ? "opacity-75" : "text-subtle")}>{o.sub}</span>
          </button>
        );
      })}
    </div>
  );

  return (
    <AppShell page="season" dark={dark} onToggleTheme={onToggleTheme}>
      <main className="w-full pb-16 lg:pb-12">
        <div className="calc-shell calc-shell-full tone-srb">
          <div className="calc-body">
            <div className="mx-auto w-full max-w-[1280px] px-4 pb-4 pt-4 sm:px-6 sm:pb-6 sm:pt-6 lg:px-8">
              <header className="flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <Label>Atlas Earth</Label>
                  <h1 className="mt-1.5 truncate text-[22px] font-semibold leading-none tracking-[-0.04em] text-fg sm:text-[32px]">Season pass</h1>
                  <p className="mt-2 hidden text-[12.5px] text-muted sm:block">Collect the rewards on this month's ladder.</p>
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
            <nav aria-label="Season pass screens" className="sticky top-[env(safe-area-inset-top)] z-30 border-y border-line bg-[color-mix(in_oklab,var(--c-canvas)_88%,transparent)] backdrop-blur-md lg:hidden">
              <div className="mx-auto w-full max-w-[1280px] px-4 py-2.5 sm:px-6">
                <div role="tablist" aria-label="Season pass screens" className="grid grid-cols-2 gap-1 rounded-[12px] bg-inset p-1 shadow-[inset_0_0_0_1px_var(--c-line)]">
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
                        "inline-flex h-10 items-center justify-center gap-1.5 rounded-[9px] text-[12.5px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40",
                        view === tab.id ? "bg-surface-solid text-fg shadow-[0_1px_3px_rgba(0,0,0,0.2),inset_0_0_0_1px_var(--c-line-strong)]" : "text-muted hover:text-fg",
                      )}
                    >
                      {tab.icon} {tab.label}
                    </button>
                  ))}
                </div>
              </div>
            </nav>

            <div className="mx-auto w-full max-w-[1280px] px-4 pb-8 pt-4 sm:px-6 sm:pt-6 lg:px-8 lg:pb-12">
              <div className="grid grid-cols-1 gap-x-7 gap-y-8 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)] lg:items-start xl:gap-x-9">
                {/* Overview screen on phones. On wide screens the banner spans both columns and the controls sit below it. */}
                <div id="season-panel-overview" role="tabpanel" aria-labelledby="season-tab-overview" className="contents">
                  <section className={cx("rc-hero tone-srb order-1 p-4 sm:p-7 lg:col-span-2 lg:row-start-1 lg:p-10", view !== "overview" && "max-lg:hidden")}>
                    <div className="relative z-10">
                      <div className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between sm:gap-8">
                        <div className="min-w-0">
                          <Label className="flex items-center gap-2">
                            <span className="size-1.5 animate-pulse rounded-full bg-gold" /> Season pass
                          </Label>
                          <div className="mt-5 flex flex-wrap items-end gap-x-3 gap-y-1 sm:mt-6">
                            <p className="tone-text -mb-[0.14em] w-fit pb-[0.14em] text-[48px] font-semibold leading-[0.86] tracking-[-0.055em] tabular sm:text-[80px] lg:text-[92px]">{fmt(remaining)}</p>
                            <span className="pb-1 text-[12.5px] font-medium text-muted sm:pb-1.5 sm:text-[13.5px]">Atlas Bucks left to collect</span>
                          </div>
                          <p className="mt-3 text-[12.5px] text-muted sm:text-[14px]">
                            On your <span className={s.pass ? "font-semibold text-gold" : "font-semibold text-fg"}>{s.pass ? "season pass" : "free"} track</span> · resets {endsOn}
                          </p>
                        </div>
                        <Ring pct={pct}>
                          <p className="text-[22px] font-semibold leading-none tracking-[-0.04em] text-fg tabular sm:text-[26px] lg:text-[30px]">{pct}%</p>
                          <p className="mt-1 font-mono text-[8px] uppercase tracking-[0.12em] text-subtle sm:text-[8.5px]">collected</p>
                        </Ring>
                      </div>

                      {/* One step per level: lit gold once the level is done, and glowing on the next level. */}
                      <div className="mt-6 flex items-center gap-[3px] sm:mt-8 sm:gap-1.5" role="img" aria-label={`${doneLevels} of ${LADDER.length} levels complete`}>
                        {LADDER.map((l) => {
                          const done = levelDone(l);
                          const next = l.level === nextLevel;
                          return (
                            <span
                              key={l.level}
                              className={cx(
                                "h-1.5 flex-1 rounded-full transition-colors duration-300",
                                done ? "bg-gradient-to-r from-[var(--c-gold)] to-[var(--c-gold-2)]" : next ? "bg-[color-mix(in_oklab,var(--c-gold)_45%,var(--c-line-strong))]" : "bg-[var(--c-line-strong)]",
                              )}
                            />
                          );
                        })}
                      </div>
                      <div className="mt-4 flex flex-wrap gap-x-6 gap-y-1.5 border-t border-line pt-4 text-[12px] text-subtle sm:text-[12.5px]">
                        <span><span className="font-semibold text-fg tabular">{fmt(t.claimedBucks)} AB</span> collected</span>
                        <span><span className="font-semibold text-fg tabular">{t.got} of {t.count}</span> rewards</span>
                        <span><span className="font-semibold text-gold tabular">{doneLevels} of {LADDER.length}</span> levels done</span>
                      </div>
                    </div>
                  </section>
                </div>

                {/* Controls on phones (Overview screen), sticky panel on wide screens. */}
                <aside
                  role="timer"
                  aria-label="Time left on this month's ladder"
                  className={cx("order-2 min-w-0 lg:sticky lg:top-0 lg:col-start-1 lg:row-start-2 lg:max-h-screen lg:self-start lg:overflow-y-auto", view !== "overview" && "max-lg:hidden")}
                >
                  <div className="rc-surface overflow-hidden max-sm:-mx-4 max-sm:rounded-none max-sm:border-y max-sm:border-line max-sm:shadow-none">
                    <div className="flex items-center justify-between gap-3 px-4 py-4 sm:px-5">
                      <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-fg">This month</h2>
                      <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-subtle">Live</span>
                    </div>

                    <div className="space-y-5 border-t border-line px-4 py-4 sm:px-5">
                      {/* Countdown to the reset. */}
                      <div>
                        <GroupTitle title="Ladder resets in" aside={endsOn} />
                        <div className="mt-2 grid grid-cols-4 gap-2">
                          {[
                            { v: cd.days, l: "Days" },
                            { v: cd.hours, l: "Hrs" },
                            { v: cd.minutes, l: "Min" },
                            { v: cd.seconds, l: "Sec" },
                          ].map((u, i) => (
                            <div key={u.l} className={cx("rounded-[10px] py-3 text-center shadow-[inset_0_0_0_1px_var(--c-line)] sm:py-3.5", i === 0 ? "bg-gold-soft" : "bg-inset")}>
                              <p className={cx("text-[24px] font-semibold leading-none tracking-[-0.04em] tabular sm:text-[28px]", i === 0 ? "text-gold" : "text-fg")}>{pad(u.v)}</p>
                              <p className="mt-1.5 font-mono text-[8.5px] uppercase tracking-[0.14em] text-subtle">{u.l}</p>
                            </div>
                          ))}
                        </div>
                        <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-[var(--c-line-strong)]">
                          <div className="h-full rounded-full bg-gradient-to-r from-[var(--c-gold)] to-[var(--c-gold-2)] transition-[width] duration-500" style={{ width: `${elapsed}%` }} />
                        </div>
                        <p className="mt-2 text-[11px] text-subtle">{Math.round(elapsed)}% of {monthName} gone</p>
                      </div>

                      {/* Track switch. */}
                      <div className="border-t border-line pt-5">
                        <GroupTitle title="Your track" aside={s.pass ? "Season pass" : "Free"} />
                        <div className="mt-2">{trackToggle}</div>
                        <p className="mt-3 text-[11.5px] leading-relaxed text-subtle">
                          {s.pass ? "Every reward on the ladder is yours to claim." : `Switch to the season pass to unlock ${fmt(t.premiumBucks)} more Atlas Bucks, Diamonds and a Legendary parcel upgrade.`}
                        </p>
                      </div>

                      {/* Reset. */}
                      <div className="border-t border-line pt-5">
                        <button
                          type="button"
                          onClick={() => setS({ ...s, free: [], premium: [] })}
                          className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-[10px] bg-inset text-[12.5px] font-medium text-muted shadow-[inset_0_0_0_1px_var(--c-line)] transition-colors hover:bg-elevated hover:text-fg hover:shadow-[inset_0_0_0_1px_var(--c-line-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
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
                  className={cx("order-3 min-w-0 space-y-8 lg:col-start-2 lg:row-start-2 lg:space-y-9", view !== "ladder" && "max-lg:hidden")}
                >
                  <section className="rc-surface @container overflow-hidden">
                    <header className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-4 py-4 sm:px-6 sm:py-5">
                      <div className="min-w-0">
                        <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-fg">The ladder</h2>
                        <p className="mt-1 text-[12px] leading-snug text-muted">Tick a reward once you collect it, or tap a level number to collect everything up to it.</p>
                      </div>
                      <div aria-hidden className="flex shrink-0 gap-[3px] pt-1">
                        {LADDER.map((l) => (
                          <span key={l.level} className={cx("h-7 w-1.5 rounded-full transition-colors duration-300", levelDone(l) ? "bg-gradient-to-b from-[var(--c-gold)] to-[var(--c-gold-2)]" : l.level === nextLevel ? "bg-[color-mix(in_oklab,var(--c-gold)_45%,var(--c-line-strong))]" : "bg-[var(--c-line-strong)]")} />
                        ))}
                      </div>
                    </header>

                    <div className="hidden grid-cols-[64px_minmax(0,1fr)_minmax(0,1fr)] gap-3 border-b border-line bg-inset px-6 py-2.5 @xl:grid @3xl:grid-cols-[64px_minmax(0,1fr)_minmax(0,1fr)_88px]">
                      <Label>Level</Label>
                      <Label className="flex items-center gap-2 text-accent"><span className="size-1.5 rounded-full bg-accent" /> Free</Label>
                      <Label className="flex items-center gap-2 text-gold"><span className="size-1.5 rounded-full bg-gold" /> Season pass</Label>
                      <Label className="hidden text-right @3xl:block">Total AB</Label>
                    </div>

                    <ol className="@xl:divide-y @xl:divide-line">
                      {LADDER.map((l, i) => {
                        const done = levelDone(l);
                        const isNext = l.level === nextLevel;
                        const last = i === LADDER.length - 1;
                        return (
                          <li
                            key={l.level}
                            className={cx(
                              "relative mx-3 my-2 grid grid-cols-[44px_minmax(0,1fr)] items-center gap-x-3 gap-y-2 rounded-[12px] px-3.5 py-3 shadow-[inset_0_0_0_1px_var(--c-line)] transition-colors duration-300 @xl:mx-0 @xl:my-0 @xl:grid-cols-[64px_minmax(0,1fr)_minmax(0,1fr)] @xl:rounded-none @xl:px-6 @xl:py-3.5 @xl:shadow-none @xl:hover:bg-[color-mix(in_oklab,var(--c-elevated)_55%,transparent)] @3xl:grid-cols-[64px_minmax(0,1fr)_minmax(0,1fr)_88px]",
                              done ? "bg-[color-mix(in_oklab,var(--c-gold)_4%,var(--c-surface-solid))] @xl:bg-[color-mix(in_oklab,var(--c-gold)_4%,transparent)]" : "bg-[var(--c-surface-solid)] @xl:bg-transparent",
                              last && "bg-[linear-gradient(90deg,color-mix(in_oklab,var(--c-gold)_9%,transparent),transparent)]",
                            )}
                          >
                            {isNext ? <span aria-hidden className="absolute inset-y-3 left-0 w-[2px] rounded-full bg-gold @xl:inset-y-0" /> : null}
                            <div className="row-span-2 flex flex-col items-center gap-1.5 @xl:row-span-1 @xl:items-start">
                              <button
                                type="button"
                                onClick={() => through(l.level)}
                                aria-label={`Level ${l.level}: ${done ? "undo this level and the ones after it" : "collect everything up to this level"}`}
                                title={done ? "Undo this level and later ones" : "Collect everything up to here"}
                                className={cx(
                                  "grid size-10 place-items-center rounded-full font-mono text-[13px] font-semibold tabular transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40",
                                  done
                                    ? "bg-gradient-to-b from-[var(--c-gold)] to-[var(--c-gold-2)] text-[#1a1304] shadow-[0_0_0_4px_var(--c-gold-soft),0_8px_18px_-8px_var(--c-gold)]"
                                    : "bg-[var(--c-surface-solid)] text-muted shadow-[inset_0_0_0_1.5px_var(--c-line-strong)] hover:text-fg hover:shadow-[inset_0_0_0_1.5px_var(--c-gold)]",
                                )}
                              >
                                {done ? <Check className="size-4" strokeWidth={3} /> : l.level}
                              </button>
                              {last ? <span className="font-mono text-[8.5px] uppercase tracking-[0.14em] text-gold">Final</span> : isNext ? <span className="font-mono text-[8.5px] uppercase tracking-[0.14em] text-gold">Next</span> : null}
                            </div>
                            <Cell reward={l.free} lane="free" done={s.free.includes(l.level)} locked={false} onToggle={() => setS({ ...s, free: toggle(s.free, l.level) })} />
                            <Cell reward={l.premium} lane="pass" done={s.premium.includes(l.level)} locked={!s.pass} onToggle={() => setS({ ...s, premium: toggle(s.premium, l.level) })} />
                            <p className="hidden text-right text-[14px] font-semibold text-muted tabular @3xl:block">
                              {fmt(t.running[i])}
                              <span className="ml-1 text-[10px] font-medium text-subtle">AB</span>
                            </p>
                          </li>
                        );
                      })}
                    </ol>
                  </section>

                  <section className="rc-hero tone-srb p-4 sm:p-6">
                    <div className="relative z-10 flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
                      <div className="min-w-0">
                        <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-fg sm:text-[17px]">Plan what your Atlas Bucks are for.</h2>
                        <p className="mt-1 text-[12.5px] leading-relaxed text-muted">The planner shows how many days it takes to reach a goal from logins, ads and rewards like these.</p>
                      </div>
                      <PrimaryLink href={BUCKS_URL} className="relative z-10 h-10 shrink-0 gap-1.5 px-4 text-[13px]">
                        Open the Atlas Bucks planner <ArrowRight className="size-4" />
                      </PrimaryLink>
                    </div>
                  </section>

                  <p className="text-[11.5px] leading-relaxed text-subtle">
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
          "rc-surface fixed inset-x-3 bottom-[calc(84px+env(safe-area-inset-bottom))] z-20 flex items-center justify-between gap-3 py-2.5 pl-4 pr-2.5 text-left shadow-[0_18px_40px_-20px_rgba(0,0,0,0.7)] transition-all duration-300 lg:hidden",
          "tone-srb",
          view === "overview" ? "pointer-events-none translate-y-[140%] opacity-0" : "translate-y-0 opacity-100",
        )}
      >
        <span className="min-w-0">
          <span className="block font-mono text-[9px] uppercase tracking-[0.14em] text-subtle">Still to collect</span>
          <span className="mt-0.5 block truncate text-[16px] font-semibold tracking-[-0.02em] tone-text tabular">{fmt(remaining)} AB</span>
        </span>
        <span className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-gradient-to-br from-[var(--tone)] to-[var(--tone-2)] px-3.5 text-[12px] font-semibold text-on-tone">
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
