/**
 * Shared pieces for the player dashboard: number formatting, small card parts and event labels.
 */
import { Award, CalendarCheck, Coins, Gamepad2, Info, Layers, PiggyBank, ReceiptText, Wallet, Zap, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import type { PlayerEvent, Snapshot } from "../../backend/types";
import { cx } from "../../components/ui";
import { PARCELS } from "../../config/game";
import { AB_SOURCE_LABELS, MINIGAME_GAMES, MINIGAME_LABELS, type AbSourceKey, type MinigameGame, type Rarity } from "../../domain/tracker";
import { formatCount } from "../../utilities/money";

/* ------------------------------------------------------------- numbers */

/** Display-only currency conversion, set from the player's saved preferences. */
let DISPLAY_MONEY = { symbol: "$", perUsd: 1, code: "USD" };

export function setDisplayMoney(next: { symbol: string; perUsd: number; code: string }): void {
  DISPLAY_MONEY = { symbol: next.symbol || "$", perUsd: Number.isFinite(next.perUsd) && next.perUsd > 0 ? next.perUsd : 1, code: next.code || "USD" };
}

export function displayMoney(): { symbol: string; perUsd: number; code: string } {
  return DISPLAY_MONEY;
}

export function money(value: number, digits?: number): string {
  if (!Number.isFinite(value)) return `${DISPLAY_MONEY.symbol}0.00`;
  const shown = value * DISPLAY_MONEY.perUsd;
  const abs = Math.abs(shown);
  const d = digits ?? (abs === 0 ? 2 : abs < 0.01 ? 6 : abs < 1 ? 4 : 2);
  return `${shown < 0 ? "−" : ""}${DISPLAY_MONEY.symbol}${abs.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d })}`;
}

export function shortMoney(value: number): string {
  if (!Number.isFinite(value)) return `${DISPLAY_MONEY.symbol}0.00`;
  const shown = value * DISPLAY_MONEY.perUsd;
  const abs = Math.abs(shown);
  if (abs >= 1_000_000) return `${shown < 0 ? "−" : ""}${DISPLAY_MONEY.symbol}${(abs / 1_000_000).toFixed(2)}M`;
  if (abs >= 10_000) return `${shown < 0 ? "−" : ""}${DISPLAY_MONEY.symbol}${(abs / 1_000).toFixed(1)}k`;
  return money(value, abs >= 100 ? 0 : 2);
}

export const signedAb = (value: number): string => `${value > 0 ? "+" : value < 0 ? "−" : ""}${formatCount(Math.abs(Math.round(value)))} AB`;

export const signedCount = (value: number): string => `${value > 0 ? "+" : value < 0 ? "−" : ""}${formatCount(Math.abs(Math.round(value)))}`;

export function shortDate(date: Date): string {
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function dateTime(date: Date): string {
  return date.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

export function actionError(error: unknown): string {
  const code = (error as { code?: string } | null)?.code ?? "";
  if (code === "permission-denied") return "The database rules blocked this action. Publish firestore.rules.";
  if (code === "unavailable") return "Could not reach the database. Check your internet and that Firestore is set up.";
  return error instanceof Error && error.message ? error.message : "Could not save that. Try again.";
}

/* ------------------------------------------------------------- labels and icons */

export const RARITY_COLORS: Record<Rarity, string> = Object.fromEntries(PARCELS.map((p) => [p.id, p.color])) as Record<Rarity, string>;

export const REASON_LABEL: Record<Snapshot["reason"], string> = {
  manual: "Manual check",
  parcel_purchase: "Parcel purchase",
  badge_tier_up: "Passport tier up",
  cashout: "Cashout",
  tier_jump: "Boost tier jump",
};

export const EVENT_META: Record<PlayerEvent["type"], { label: string; icon: LucideIcon }> = {
  parcels_delta: { label: "Parcels", icon: Layers },
  badge_purchase: { label: "Passport badges", icon: Award },
  cashout: { label: "Cashout", icon: Wallet },
  rent_to_ab: { label: "Rent to Atlas Bucks", icon: PiggyBank },
  streak_milestone: { label: "Login streak", icon: CalendarCheck },
  srb_session: { label: "Super Rent Boost", icon: Zap },
  ab_rollup: { label: "Atlas Bucks rollup", icon: Coins },
  minigame_session: { label: "Minigame session", icon: Gamepad2 },
  boost_session: { label: "Boost day", icon: Zap },
  ab_transaction: { label: "Atlas Bucks transaction", icon: ReceiptText },
};

export const EVENT_LABELS: Record<PlayerEvent["type"], string> = Object.fromEntries(
  Object.entries(EVENT_META).map(([key, value]) => [key, value.label]),
) as Record<PlayerEvent["type"], string>;

export const REASON_TONE: Record<Snapshot["reason"], "neutral" | "accent" | "gold" | "danger"> = {
  manual: "neutral",
  parcel_purchase: "accent",
  badge_tier_up: "gold",
  cashout: "gold",
  tier_jump: "danger",
};

function metaNumber(meta: Record<string, unknown>, key: string): number | undefined {
  return typeof meta[key] === "number" && Number.isFinite(meta[key]) ? (meta[key] as number) : undefined;
}

function metaString(meta: Record<string, unknown>, key: string): string | undefined {
  return typeof meta[key] === "string" ? (meta[key] as string) : undefined;
}

export function asGame(value: unknown): MinigameGame {
  return typeof value === "string" && (MINIGAME_GAMES as string[]).includes(value) ? (value as MinigameGame) : "other";
}

export function eventTitle(event: PlayerEvent): string {
  const meta = event.metadata;
  switch (event.type) {
    case "ab_rollup": {
      const source = metaString(meta, "source") as AbSourceKey | undefined;
      return source && AB_SOURCE_LABELS[source] ? AB_SOURCE_LABELS[source] : "Atlas Bucks rollup";
    }
    case "minigame_session":
      return `${MINIGAME_LABELS[asGame(meta.game)]} session`;
    case "streak_milestone": {
      const day = metaNumber(meta, "streakDay");
      return day ? `Login streak · day ${day}` : "Login streak";
    }
    default:
      return EVENT_META[event.type].label;
  }
}

export function eventDetail(event: PlayerEvent): string | null {
  const meta = event.metadata;
  switch (event.type) {
    case "ab_rollup": {
      const count = metaNumber(meta, "count");
      return count !== undefined ? `${formatCount(count)} logged` : null;
    }
    case "minigame_session": {
      const spent = metaNumber(meta, "abSpent") ?? 0;
      const won = metaNumber(meta, "abWon") ?? 0;
      const rank = metaNumber(meta, "rank");
      const parts = [`spent ${formatCount(spent)}`, `won ${formatCount(won)}`];
      if (rank !== undefined) parts.push(`rank #${formatCount(rank)}`);
      const region = metaString(meta, "region");
      if (region) parts.push(region);
      return parts.join(" · ");
    }
    case "parcels_delta": {
      const reason = metaString(meta, "reason");
      return reason && reason in REASON_LABEL ? REASON_LABEL[reason as Snapshot["reason"]] : null;
    }
    case "cashout": {
      const amount = metaNumber(meta, "usdAmount");
      return amount !== undefined ? `Cashed out ${money(amount)}` : null;
    }
    case "badge_purchase": {
      const name = metaString(meta, "name") ?? metaString(meta, "badge");
      const kind = metaString(meta, "kind");
      const count = metaNumber(meta, "count");
      if (!name) return null;
      return `${kind === "state" ? "State" : kind === "city" ? "City" : ""} badge ${name}${count && count > 1 ? ` ×${count}` : ""}`.trim();
    }
    case "boost_session": {
      const hours = metaNumber(meta, "hours");
      const multiplier = metaNumber(meta, "multiplier");
      if (hours === undefined || multiplier === undefined) return null;
      return `${hours} h at ${multiplier}×`;
    }
    case "ab_transaction": {
      const count = metaNumber(meta, "count");
      const label = metaString(meta, "label");
      return [label, count !== undefined ? `${formatCount(count)} logged` : null].filter(Boolean).join(" · ") || null;
    }
    case "srb_session": {
      const hours = metaNumber(meta, "hours");
      const multiplier = metaNumber(meta, "multiplier");
      return hours !== undefined && multiplier !== undefined ? `${hours} h at ${multiplier}×` : null;
    }
    default:
      return null;
  }
}

/* ------------------------------------------------------------- class strings */

export const INPUT =
  "h-9 w-full rounded-[7px] border border-[var(--d-line,var(--c-line))] bg-[var(--d-raised,var(--c-inset))] px-2.5 text-[12.5px] text-fg outline-none transition-colors placeholder:text-subtle/60 focus:border-[var(--d-accent,var(--c-accent))] focus:ring-2 focus:ring-[var(--d-accent-soft,var(--c-accent-soft))] disabled:opacity-50";

export const PRIMARY_BUTTON =
  "inline-flex h-9 items-center justify-center gap-1.5 rounded-[7px] bg-[var(--d-accent,var(--c-accent))] px-3.5 text-[12px] font-semibold text-[var(--d-accent-ink,var(--c-on-tone))] transition-colors hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--d-accent,var(--c-accent))]/40 disabled:pointer-events-none disabled:opacity-55";

export const GHOST_BUTTON =
  "inline-flex h-9 items-center justify-center gap-1.5 rounded-[7px] border border-[var(--d-line,var(--c-line))] bg-transparent px-3 text-[12px] font-medium text-fg transition-colors hover:border-[var(--d-line-2,var(--c-line-strong))] hover:bg-[var(--d-raised,var(--c-elevated))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--d-accent,var(--c-accent))]/40 disabled:pointer-events-none disabled:opacity-50";

/* ------------------------------------------------------------- components */

export function Eyebrow({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cx("text-[11px] font-medium tracking-[0.01em] text-subtle", className)}>{children}</p>;
}

export function Card({
  icon,
  title,
  aside,
  children,
  className,
  bodyClassName,
}: {
  icon?: LucideIcon;
  title: string;
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  const Icon = icon;
  return (
    <section className={cx("dash-card flex min-w-0 flex-col overflow-hidden", className)}>
      <header className="flex items-center justify-between gap-3 border-b border-line px-4 py-3.5 sm:px-5">
        <div className="flex min-w-0 items-center gap-2.5">
          {Icon ? (
            <span className="grid size-7 shrink-0 place-items-center rounded-[8px] bg-accent-soft text-accent shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--c-accent)_22%,transparent)]">
              <Icon className="size-[14px]" strokeWidth={1.8} />
            </span>
          ) : null}
          <h2 className="truncate text-[12.5px] font-semibold tracking-[-0.005em] text-muted">{title}</h2>
        </div>
        {aside ? <div className="shrink-0">{aside}</div> : null}
      </header>
      <div className={cx("flex-1 p-4 sm:p-5", bodyClassName)}>{children}</div>
    </section>
  );
}

export function Stat({ label, value, sub, tone, className }: { label: string; value: ReactNode; sub?: ReactNode; tone?: "accent" | "gold"; className?: string }) {
  return (
    <div className={cx("min-w-0 rounded-[10px] bg-inset px-3.5 py-3 shadow-[inset_0_0_0_1px_var(--c-line)]", className)}>
      <p className="truncate text-[10.5px] font-medium tracking-[0.01em] text-subtle">{label}</p>
      <p className={cx("tabular mt-1.5 break-words text-[18px] font-semibold leading-tight tracking-[-0.03em]", tone === "accent" ? "text-accent" : tone === "gold" ? "text-gold" : "text-fg")}>
        {value}
      </p>
      {sub ? <p className="tabular mt-1 text-[11px] leading-snug text-muted">{sub}</p> : null}
    </div>
  );
}

export function Meter({ value, color, className }: { value: number; color?: string; className?: string }) {
  const pct = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0)) * 100;
  return (
    <div className={cx("h-1.5 w-full overflow-hidden rounded-full bg-elevated", className)}>
      <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${pct}%`, background: color ?? "linear-gradient(90deg, var(--c-accent), var(--c-accent-2))" }} />
    </div>
  );
}

export function Pill({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "accent" | "gold" | "danger" }) {
  const tones = {
    neutral: "bg-inset text-muted shadow-[inset_0_0_0_1px_var(--c-line)]",
    accent: "bg-accent-soft text-accent shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--c-accent)_28%,transparent)]",
    gold: "bg-gold-soft text-gold shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--c-gold)_30%,transparent)]",
    danger: "bg-[color-mix(in_oklab,var(--c-warn,#e5484d)_12%,transparent)] text-warn shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--c-warn)_28%,transparent)]",
  };
  return <span className={cx("tabular inline-flex items-center gap-1 whitespace-nowrap rounded-[5px] px-2 py-0.5 text-[10px] font-medium", tones[tone])}>{children}</span>;
}

export function FormField({ label, hint, children, className }: { label: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <label className={cx("block min-w-0", className)}>
      <span className="mb-1 block text-[11.5px] font-medium text-fg">{label}</span>
      {children}
      {hint ? <span className="mt-1 block text-[10.5px] leading-snug text-subtle">{hint}</span> : null}
    </label>
  );
}

export function FormNote({ error, ok }: { error: string | null; ok: string | null }) {
  if (error) {
    return (
      <p role="alert" className="rounded-[8px] bg-[color-mix(in_oklab,var(--c-warn,#e5484d)_12%,transparent)] px-3 py-2 text-[11.5px] leading-snug text-warn">
        {error}
      </p>
    );
  }
  if (ok) {
    return (
      <p role="status" className="rounded-[8px] bg-accent-soft px-3 py-2 text-[11.5px] leading-snug text-accent">
        {ok}
      </p>
    );
  }
  return null;
}

export function EmptyState({ children }: { children: ReactNode }) {
  return (
    <div className="grid place-items-center rounded-[10px] bg-inset px-4 py-9 text-center text-[11.5px] leading-snug text-muted shadow-[inset_0_0_0_1px_var(--c-line)]">
      {children}
    </div>
  );
}

/* ------------------------------------------------------------- data source tags */

/**
 * Where a number comes from. Every statistic in the dashboard carries one of these so the
 * player can tell saved account data from calculated values and estimates.
 */
export type DataSource = "account" | "history" | "entered" | "calculated" | "estimated";

const SOURCE_META: Record<DataSource, { label: string; hint: string; tone: string }> = {
  account: { label: "Account", hint: "Saved by you for your account. Atlas Earth has no public API, so these numbers are entered by the player.", tone: "text-fg" },
  history: { label: "History", hint: "From a saved snapshot or ledger entry.", tone: "text-muted" },
  entered: { label: "Entered", hint: "Typed in by the player.", tone: "text-muted" },
  calculated: { label: "Calculated", hint: "Worked out from your saved numbers with the game's published rates.", tone: "text-accent" },
  estimated: { label: "Estimate", hint: "A projection. Real results depend on boosts, badges and the game's rates.", tone: "text-gold" },
};

export function SourceTag({ source, className }: { source: DataSource; className?: string }) {
  const meta = SOURCE_META[source];
  return (
    <span
      title={meta.hint}
      className={cx(
        "inline-flex shrink-0 items-center gap-1 rounded-[4px] bg-inset px-1.5 py-0.5 text-[9px] font-medium tracking-[0.02em] shadow-[inset_0_0_0_1px_var(--c-line)]",
        meta.tone,
        className,
      )}
    >
      {meta.label}
    </span>
  );
}

export function DataNote({ children, icon: Icon = Info }: { children: ReactNode; icon?: LucideIcon }) {
  return (
    <p className="flex items-start gap-2 rounded-[8px] bg-inset px-3 py-2 text-[11px] leading-snug text-subtle shadow-[inset_0_0_0_1px_var(--c-line)]">
      <Icon className="mt-px size-3.5 shrink-0" strokeWidth={1.8} />
      <span>{children}</span>
    </p>
  );
}

export { cx };
