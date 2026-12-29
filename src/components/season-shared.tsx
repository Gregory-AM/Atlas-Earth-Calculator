/**
 * Shared pieces of the Season pass pages (the Season pass status page, the Reward ladder and the Challenges page):
 * the saved tick state, the countdown to the monthly reset, the reward maths and the reward tile.
 */
import { Check, Coins, Gem, Lock, Medal, Sparkles, Ticket } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { LADDER, REWARD_LABEL, rewardText, SEASON_STORAGE_KEY, type Reward, type RewardKind } from "../config/season";
import { InfoTip, cx } from "./ui";

export type Saved = { month: string; pass: boolean; free: number[]; premium: number[] };

export const monthKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
export const blank = (): Saved => ({ month: monthKey(), pass: false, free: [], premium: [] });

export function load(): Saved {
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

export function useSeason() {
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
export function ladderTimeLeft(now = new Date()) {
  const end = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  const total = Math.max(0, Math.floor((end.getTime() - now.getTime()) / 1000));
  return { end, total, days: Math.floor(total / 86400), hours: Math.floor((total % 86400) / 3600) };
}

/** Time left until the ladder resets at the end of the month, ticking every second. */
export function useCountdown() {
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
export const KIND_COLOR: Record<RewardKind, string> = {
  bucks: "var(--c-gold)",
  bidTokens: "#a78bfa",
  diamonds: "#38bdf8",
  badge: "var(--c-accent)",
  upgrade: "var(--c-gold-2)",
};

export const ICONS: Record<RewardKind, ReactNode> = {
  bucks: <Coins />,
  bidTokens: <Ticket />,
  diamonds: <Gem />,
  badge: <Medal />,
  upgrade: <Sparkles />,
};

export const toggle = (list: number[], n: number) => (list.includes(n) ? list.filter((x) => x !== n) : [...list, n].sort((a, b) => a - b));
export const sumBucks = (rewards: Reward[]) => rewards.reduce((n, r) => n + (r.kind === "bucks" ? (r.amount ?? 0) : 0), 0);
export const fmt = (n: number) => n.toLocaleString("en-US");
export const pad = (n: number) => String(n).padStart(2, "0");

export const Label = ({ children, className }: { children: ReactNode; className?: string }) => (
  <p className={cx("font-mono text-[9.5px] uppercase tracking-[0.16em] text-subtle", className)}>{children}</p>
);

/** The title of one group inside the controls panel. */
export function GroupTitle({ title, info, aside }: { title: string; info?: string; aside?: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 pb-1">
      <div className="flex items-center gap-0">
        <h3 className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-muted">{title}</h3>
        {info ? <InfoTip text={info} /> : null}
      </div>
      {aside ? <span className="font-mono text-[10px] text-subtle tabular">{aside}</span> : null}
    </div>
  );
}

/* ------------------------------------------------------------- reward tile */

/** One reward card: its lane name and status mark on top, icon, amount and reward name below. A locked card (pass reward without the pass) cannot be ticked. */
export function RewardTile({ reward, lane, done, locked, onToggle }: { reward: Reward; lane: "free" | "pass"; done: boolean; locked: boolean; onToggle: () => void }) {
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
      title={locked ? "Needs the season pass. Switch to the season pass track to claim it." : on ? "Collected. Tap to untick it." : "Tap to tick it when you collect it."}
      onClick={onToggle}
      className={cx(
        "group relative flex h-full w-full flex-col rounded-[6px] p-2.5 text-left transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 sm:p-3",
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
            <span className="grid size-5 place-items-center rounded-[4px] text-[#0b0f0d]" style={{ background: color }}>
              <Check className="size-3.5" strokeWidth={3.2} />
            </span>
          ) : (
            <span className="size-5 rounded-[6px] shadow-[inset_0_0_0_1.5px_var(--c-line-strong)] transition-shadow group-hover:shadow-[inset_0_0_0_1.5px_var(--c-subtle)]" />
          )}
        </span>
      </span>
      <span className="mt-2.5 flex w-full items-center gap-2.5">
        <span
          className={cx(
            "grid size-8 shrink-0 place-items-center rounded-[6px] transition-transform duration-200 [&>svg]:size-[16px] [&>svg]:stroke-[1.75]",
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

/* ------------------------------------------------------------- hero percent */

/** How much of the month's rewards are collected, as a plain figure. */
export function Collected({ pct }: { pct: number }) {
  return (
    <div className="shrink-0 text-right" role="img" aria-label={`${pct}% of your rewards collected`}>
      <p className="text-[32px] font-semibold leading-none tracking-[-0.04em] text-gold tabular sm:text-[44px] lg:text-[48px]">
        {pct}
        <span className="text-[0.55em] font-medium">%</span>
      </p>
      <p className="mt-1.5 font-mono text-[8px] uppercase tracking-[0.16em] text-subtle sm:text-[9px]">collected</p>
    </div>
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
