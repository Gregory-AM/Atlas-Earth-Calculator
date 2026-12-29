/**
 * The Profile page: a full dashboard of everything saved to the signed-in account — the rent calculator
 * and Atlas Bucks inputs, the live figures they produce, and a month-by-month log of parcels, badges and
 * Atlas Bucks. The inputs, the profile and the monthly history all sync to the cloud, so signing in on
 * another device shows the same numbers. Nothing here is shared with anyone but the signed-in account.
 */
import type { User } from "firebase/auth";
import {
  ArrowRight,
  Calculator,
  Check,
  Cloud,
  Coins,
  Gauge,
  Layers,
  Loader2,
  LogOut,
  Map as MapIcon,
  Medal,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Target,
  Trash2,
  TrendingUp,
  UserRound,
} from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { signOutUser, subscribeAuth } from "../backend/auth";
import { PARCELS, PASSPORT_TIERS } from "../config/game";
import { MONTH_DAYS, type Results } from "../engine";
import { bucksFor, daysToBucks } from "../engine/bucks";
import type { AppState } from "../models/types";
import { CLOUD_READY, loadCloudProfile, saveCloudProfile } from "../storage/cloud-profile";
import { savedPlayer } from "../storage/player";
import { captureMonth, loadProfile, mergeProfiles, monthKey, monthLabel, sanitizeProfile, saveProfile, upsertEntry, type MonthEntry, type Profile as ProfileData } from "../storage/profile";
import { formatAmount, formatCount, formatMultiplier } from "../utilities/money";
import { AppShell, ThemeButton } from "./app-shell";
import { BUCKS_URL, CALCULATOR_URL, MAP_URL, RATES_URL, SIGNIN_URL } from "./home";
import { Segmented, cx } from "./ui";

const Label = ({ children, className }: { children: ReactNode; className?: string }) => (
  <p className={cx("font-mono text-[9.5px] uppercase tracking-[0.16em] text-subtle", className)}>{children}</p>
);

const ICON_TONE = {
  accent: "bg-accent-soft text-accent shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--c-accent)_30%,transparent)]",
  gold: "bg-gold-soft text-gold shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--c-gold)_30%,transparent)]",
  plain: "bg-inset text-muted shadow-[inset_0_0_0_1px_var(--c-line)]",
};

function Bar({ pct, gold, className }: { pct: number; gold?: boolean; className?: string }) {
  return (
    <span className={cx("block h-1.5 overflow-hidden rounded-[2px] bg-[var(--c-line-strong)]", className)}>
      <span
        className={cx("block h-full rounded-[2px] bg-gradient-to-r transition-[width] duration-500", gold ? "from-[var(--c-gold)] to-[var(--c-gold-2)]" : "from-[var(--c-accent)] to-[var(--c-accent-2)]")}
        style={{ width: `${Math.max(2, Math.min(100, pct))}%` }}
      />
    </span>
  );
}

/** One widget on the dashboard: a titled card with an optional hint and action in its header. */
function Widget({ title, hint, action, className, children, tone }: { title: string; hint?: ReactNode; action?: ReactNode; className?: string; children: ReactNode; tone?: "gold" }) {
  return (
    <section className={cx("rc-surface flex min-w-0 flex-col overflow-hidden", tone === "gold" ? "tone-srb" : "tone-normal", className)}>
      <header className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-line px-4 py-3.5 sm:px-5">
        <div className="flex min-w-0 items-center gap-2.5">
          <h2 className="text-[13.5px] font-semibold tracking-[-0.01em] text-fg">{title}</h2>
          {hint ? <span className="truncate text-[11px] text-subtle">{hint}</span> : null}
        </div>
        {action ? <div className="shrink-0">{action}</div> : null}
      </header>
      {children}
    </section>
  );
}

/** A change chip: how much a figure moved since the month before. */
function Delta({ value, unit }: { value: number | null; unit: string }) {
  if (value === null) return null;
  const up = value > 0;
  const flat = value === 0;
  return (
    <span className={cx("inline-flex items-center gap-1 text-[11px] font-semibold tabular", up ? "text-accent" : flat ? "text-subtle" : "text-gold")}>
      {flat ? null : <TrendingUp className={cx("size-3 shrink-0", !up && "rotate-180")} strokeWidth={2.2} />}
      {up ? "+" : ""}
      {formatCount(value)} {unit}
    </span>
  );
}

/** A thin progress ring with a figure in the middle. */
function Ring({ pct, value, label, tone }: { pct: number; value: string; label: string; tone?: "gold" }) {
  const radius = 38;
  const length = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, pct));
  return (
    <div className="relative hidden size-[120px] shrink-0 sm:block">
      <svg viewBox="0 0 88 88" aria-hidden className="size-full -rotate-90">
        <circle cx="44" cy="44" r={radius} fill="none" stroke="var(--c-line-strong)" strokeWidth="5" />
        <circle
          cx="44"
          cy="44"
          r={radius}
          fill="none"
          stroke={tone === "gold" ? "var(--c-gold)" : "var(--c-accent)"}
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={length}
          strokeDashoffset={length * (1 - clamped / 100)}
          className="transition-[stroke-dashoffset] duration-700 ease-out"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-[18px] font-semibold leading-none tracking-[-0.035em] text-fg tabular">{value}</span>
        <span className="mt-1.5 font-mono text-[7.5px] uppercase tracking-[0.12em] text-subtle">{label}</span>
      </div>
    </div>
  );
}

/** A headline figure tile: an icon, a label, a big value and one quiet note. */
function StatTile({ icon, tone, label, value, note }: { icon: ReactNode; tone: "accent" | "gold" | "plain"; label: string; value: ReactNode; note?: ReactNode }) {
  return (
    <div className="rc-surface tone-normal group relative min-w-0 overflow-hidden p-4 transition-[box-shadow] duration-200 hover:shadow-[inset_0_0_0_1px_var(--c-line-strong)] sm:p-5">
      <span
        aria-hidden
        className={cx(
          "pointer-events-none absolute -right-8 -top-10 size-24 rounded-[12px] blur-2xl opacity-60",
          tone === "gold" ? "bg-[var(--c-gold-glow)]" : tone === "accent" ? "bg-[var(--c-glow-1)]" : "bg-[var(--c-elevated)]",
        )}
      />
      <div className="relative flex items-center justify-between gap-2">
        <Label>{label}</Label>
        <span className={cx("grid size-8 shrink-0 place-items-center rounded-[6px] [&>svg]:size-3.5 [&>svg]:stroke-[1.8]", ICON_TONE[tone])}>{icon}</span>
      </div>
      <p className="relative mt-3 break-all text-[22px] font-semibold leading-none tracking-[-0.04em] text-fg tabular sm:text-[26px]">{value}</p>
      {note ? <p className="relative mt-2.5 text-[11px] leading-snug text-subtle">{note}</p> : null}
    </div>
  );
}

/** One row in the "saved inputs" panel: a label on the left, a value on the right. */
function InputRow({ label, value, tone }: { label: string; value: ReactNode; tone?: "gold" | "accent" }) {
  return (
    <div className="flex items-center justify-between gap-3 border-t border-line py-2.5 first:border-t-0">
      <dt className="min-w-0 truncate text-[12px] text-muted">{label}</dt>
      <dd className={cx("shrink-0 text-right text-[12.5px] font-semibold tabular", tone === "gold" ? "text-gold" : tone === "accent" ? "text-accent" : "text-fg")}>{value}</dd>
    </div>
  );
}

/** One goal card: an icon, a label, a figure, a progress bar and a quiet note. */
function GoalCard({ href, icon, tone, title, value, detail, pct, note }: { href: string; icon: ReactNode; tone: "accent" | "gold"; title: string; value: ReactNode; detail?: string; pct: number; note: string }) {
  return (
    <a
      href={href}
      className={cx(
        "rc-surface group relative block min-w-0 overflow-hidden p-4 transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-[inset_0_0_0_1px_var(--c-line-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 sm:p-5",
        tone === "gold" ? "tone-srb" : "tone-normal",
      )}
    >
      <span
        aria-hidden
        className={cx("pointer-events-none absolute -right-10 -top-12 size-28 rounded-[12px] blur-2xl opacity-50", tone === "gold" ? "bg-[var(--c-gold-glow)]" : "bg-[var(--c-glow-1)]")}
      />
      <div className="relative flex items-center justify-between gap-3">
        <span className="flex min-w-0 items-center gap-2.5">
          <span className={cx("grid size-8 shrink-0 place-items-center rounded-[6px] [&>svg]:size-[15px] [&>svg]:stroke-[1.8]", ICON_TONE[tone])}>{icon}</span>
          <h3 className="truncate text-[13.5px] font-semibold tracking-[-0.015em] text-fg">{title}</h3>
        </span>
        <ArrowRight className="size-4 shrink-0 text-subtle transition-transform group-hover:translate-x-0.5" />
      </div>
      <p className="relative mt-4 flex flex-wrap items-baseline gap-x-2 text-[24px] font-semibold leading-none tracking-[-0.045em] text-fg tabular">
        {value}
        {detail ? <span className="text-[12px] font-medium tracking-normal text-subtle">{detail}</span> : null}
      </p>
      <div className="relative mt-3.5">
        <Bar pct={pct} gold={tone === "gold"} />
      </div>
      <p className="relative mt-2.5 text-[11px] leading-relaxed text-muted">{note}</p>
    </a>
  );
}

/** The small month and year tile used in the log. */
function MonthBadge({ month }: { month: string }) {
  const year = month.split("-")[0];
  return (
    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[6px] bg-inset shadow-[inset_0_0_0_1px_var(--c-line)]">
      <span className="block font-mono text-[8px] uppercase leading-none tracking-[0.1em] text-subtle">{monthLabel(month, true)}</span>
      <span className="mt-1 block text-[10.5px] font-semibold leading-none text-fg tabular">{year}</span>
    </span>
  );
}

const AutoChip = () => (
  <span className="rounded-[4px] bg-inset px-1.5 py-0.5 font-mono text-[8px] font-medium uppercase tracking-[0.08em] text-subtle shadow-[inset_0_0_0_1px_var(--c-line)]">Auto</span>
);

type HistoryRow = MonthEntry & { added: number | null; after: string | null };

const addedNote = (entry: HistoryRow): string => {
  if (entry.added === null) return "First month logged";
  if (entry.added === 0) return `Same as ${entry.after}`;
  return `${entry.added > 0 ? "+" : ""}${formatCount(entry.added)} ${Math.abs(entry.added) === 1 ? "parcel" : "parcels"} since ${entry.after}`;
};

type SyncState = "connecting" | "syncing" | "synced" | "local" | "signedout";

const SyncPill = ({ sync }: { sync: SyncState }) => {
  const label = sync === "synced" ? "Synced" : sync === "local" ? "Saved here" : sync === "signedout" ? "Not signed in" : sync === "syncing" ? "Syncing…" : "Connecting…";
  return (
    <span
      title={sync === "synced" ? "Saved to your cloud profile" : sync === "local" ? "Cloud save is not available; this stays in this browser" : "Connecting to your cloud profile"}
      className={cx(
        "inline-flex h-7 shrink-0 items-center gap-1.5 rounded-[6px] px-2.5 font-mono text-[9.5px] uppercase tracking-[0.1em] shadow-[inset_0_0_0_1px_var(--c-line)]",
        sync === "synced" ? "bg-accent-soft text-accent shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--c-accent)_30%,transparent)]" : "bg-inset text-subtle",
      )}
    >
      {sync === "synced" ? (
        <Check className="size-3" strokeWidth={2.6} />
      ) : (
        <span className={cx("size-1.5 rounded-[2px]", sync === "syncing" || sync === "connecting" ? "animate-pulse bg-subtle" : "bg-line-strong")} />
      )}
      {label}
    </span>
  );
};

export function Profile({ state, r, dark, onToggleTheme }: { state: AppState; r: Results; dark: boolean; onToggleTheme: () => void }) {
  const [profile, setProfile] = useState<ProfileData>(() => {
    // Roll the last month into the log first, so a new month's entry shows right away.
    captureMonth({ parcels: r.totalParcels, counts: { ...state.counts }, badges: state.badges, bucks: state.bucksOwned, rentMonth: r.withBoosts.month.toString() });
    return loadProfile();
  });
  const [justSaved, setJustSaved] = useState(false);
  // Which figure the history chart draws.
  const [metric, setMetric] = useState<"parcels" | "bucks" | "rent">("parcels");
  // Cloud save: "synced" when Firestore has the latest copy, "local" when only this browser does,
  // "signedout" when no account is signed in yet.
  const [sync, setSync] = useState<SyncState>("connecting");
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const latest = useRef(profile);
  const pushTimer = useRef<number | null>(null);
  const saved = savedPlayer();

  const currentMonth = monthKey();
  const entries = profile.entries;
  const loggedThisMonth = entries.some((e) => e.month === currentMonth);
  const empty = r.totalParcels === 0;

  // Atlas Bucks plan, the same figures the other pages use.
  const ads = bucksFor(state.bucksHoursPerDay, MONTH_DAYS);
  const needed = Math.max(0, state.bucksGoal - state.bucksOwned);
  const run = daysToBucks(needed, state.loginDay, state.explorerClub, ads.day);
  const days = needed === 0 ? 0 : run.days;
  const goalPct = (state.bucksOwned / Math.max(1, state.bucksGoal)) * 100;

  // Tiers: the one you are on and the one after it.
  const tierIndex = r.tiers.reduce((found, tier, i) => (r.totalParcels >= tier.minParcels ? i : found), 0);
  const boostTier = r.tiers[tierIndex];
  const nextTier = r.tiers[tierIndex + 1];
  const boostPct = nextTier ? ((r.totalParcels - boostTier.minParcels) / Math.max(1, nextTier.minParcels - boostTier.minParcels)) * 100 : 100;
  const passportTier = PASSPORT_TIERS.reduce((found, tier) => (state.badges >= tier.minBadges ? tier : found), PASSPORT_TIERS[0]);
  const nextPassport = r.nextPassport;
  const passportPct = nextPassport ? ((state.badges - passportTier.minBadges) / Math.max(1, nextPassport.minBadges - passportTier.minBadges)) * 100 : 100;
  const rarityTotal = PARCELS.reduce((n, p) => n + state.counts[p.id], 0);

  // Watch the signed-in account. Old anonymous sessions from the first cloud version are cleared.
  useEffect(() => {
    const stop = subscribeAuth((next) => {
      if (next?.isAnonymous) {
        setUser(null);
        setAuthReady(true);
        void signOutUser().catch(() => undefined);
        return;
      }
      setUser(next);
      setAuthReady(true);
    });
    return () => {
      stop();
      if (pushTimer.current) window.clearTimeout(pushTimer.current);
    };
  }, []);

  // Once an account is signed in, join the cloud copy with this browser's copy (newer month wins) and save.
  useEffect(() => {
    if (!authReady) return;
    if (!CLOUD_READY) {
      setSync("local");
      return;
    }
    if (!user) {
      setSync("signedout");
      return;
    }
    let alive = true;
    setSync("connecting");
    loadCloudProfile(user.uid)
      .then((raw) => {
        if (!alive) return;
        const cloud = raw?.profile ? sanitizeProfile(raw.profile) : null;
        const merged = cloud ? mergeProfiles(latest.current, cloud) : latest.current;
        const named: ProfileData = !merged.name.trim() && user.displayName ? { ...merged, name: user.displayName.slice(0, 40) } : merged;
        const differs = !cloud || JSON.stringify(named) !== JSON.stringify(cloud);
        setProfile(named);
        latest.current = named;
        saveProfile(named);
        setSync("synced");
        if (differs) {
          saveCloudProfile(user.uid, named).catch(() => {
            if (alive) setSync("local");
          });
        }
      })
      .catch(() => {
        if (alive) setSync("local");
      });
    return () => {
      alive = false;
    };
  }, [user, authReady]);

  // The profile page needs an account: send signed-out visitors to the sign in page.
  useEffect(() => {
    if (authReady && !user) window.location.replace(SIGNIN_URL);
  }, [authReady, user]);

  const update = (next: ProfileData, delay = 500) => {
    setProfile(next);
    latest.current = next;
    saveProfile(next);
    if (!user || !CLOUD_READY) {
      setSync(user ? "local" : "signedout");
      return;
    }
    setSync("syncing");
    if (pushTimer.current) window.clearTimeout(pushTimer.current);
    const uid = user.uid;
    pushTimer.current = window.setTimeout(() => {
      saveCloudProfile(uid, next)
        .then(() => setSync("synced"))
        .catch(() => setSync("local"));
    }, delay);
  };

  const signOutNow = () => {
    void signOutUser().catch(() => undefined);
  };

  const logThisMonth = () => {
    const entry: MonthEntry = {
      month: currentMonth,
      parcels: r.totalParcels,
      counts: { ...state.counts },
      badges: state.badges,
      bucks: state.bucksOwned,
      rentMonth: r.withBoosts.month.toString(),
      savedAt: Date.now(),
    };
    update({ ...profile, entries: upsertEntry(entries, entry) });
    setJustSaved(true);
    window.setTimeout(() => setJustSaved(false), 2000);
  };

  const remove = (month: string) => {
    if (!window.confirm(`Remove the saved entry for ${monthLabel(month)}?`)) return;
    update({ ...profile, entries: entries.filter((e) => e.month !== month) });
  };

  // Newest first, with the change since the month before each entry.
  const history: HistoryRow[] = entries
    .map((entry, index) => {
      const before = index > 0 ? entries[index - 1] : null;
      return { ...entry, added: before ? entry.parcels - before.parcels : null, after: before ? monthLabel(before.month) : null };
    })
    .reverse();

  const lastEntry = entries[entries.length - 1];
  const prevEntry = entries[entries.length - 2];
  const firstEntry = entries[0];
  const deltaBucks = lastEntry && prevEntry ? lastEntry.bucks - prevEntry.bucks : null;
  const deltaBadges = lastEntry && prevEntry ? lastEntry.badges - prevEntry.badges : null;
  const changes = history.filter((h) => h.added !== null) as (HistoryRow & { added: number })[];
  const totalAdded = entries.length > 1 ? lastEntry.parcels - firstEntry.parcels : null;
  const best = changes.length > 0 ? changes.reduce((top, h) => (h.added > top.added ? h : top)) : null;
  const avgAdded = changes.length > 0 ? Math.round(changes.reduce((sum, h) => sum + h.added, 0) / changes.length) : null;

  const lastChange = lastEntry && prevEntry ? lastEntry.parcels - prevEntry.parcels : null;
  const chart = entries.slice(-12);
  const rentDollars = (e: MonthEntry) => Number(e.rentMonth) / 1e18;
  const metricValue = (e: MonthEntry) => (metric === "parcels" ? e.parcels : metric === "bucks" ? e.bucks : rentDollars(e));
  const chartTop = Math.max(metric === "parcels" ? 1 : 1e-9, ...chart.map(metricValue));
  const metricText = (e: MonthEntry) =>
    metric === "parcels" ? `${formatCount(e.parcels)} ${e.parcels === 1 ? "parcel" : "parcels"}` : metric === "bucks" ? `${formatCount(e.bucks)} AB` : formatAmount(BigInt(e.rentMonth));

  const displayName = profile.name.trim() || user?.displayName || "Atlas Earth player";
  const firstName = displayName.split(/\s+/)[0] || displayName;
  const email = user?.email ?? "Google account";
  const initials = profile.name.trim()
    ? profile.name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((word) => word[0]?.toUpperCase() ?? "")
        .join("")
    : displayName
        .split(/\s+/)
        .slice(0, 2)
        .map((word) => word[0]?.toUpperCase() ?? "")
        .join("") || "YOU";

  const caption = empty
    ? "Add your parcels in the calculator to start your history."
    : loggedThisMonth
      ? `Logged for ${monthLabel(currentMonth)}. Save again to update this month.`
      : `Not logged for ${monthLabel(currentMonth)} yet. Save it to add this month to your history.`;

  // Never show the dashboard unless an account is signed in.
  if (!authReady || !user) {
    return (
      <AppShell page="profile" dark={dark} onToggleTheme={onToggleTheme}>
        <main className="w-full pb-16 lg:pb-12">
          <div className="calc-shell calc-shell-full tone-normal">
            <div className="calc-body">
              <div className="flex min-h-[60dvh] flex-col items-center justify-center px-4 text-center">
                {authReady ? null : <Loader2 className="size-5 animate-spin text-subtle" />}
                <p className={cx("text-[13px] font-semibold text-fg", authReady ? "" : "mt-3")}>{authReady ? "Taking you to sign in…" : "Checking your account…"}</p>
                <p className="mt-1.5 text-[12px] text-muted">The profile page needs an account.</p>
                {authReady ? (
                  <a href={SIGNIN_URL} className="mt-4 inline-flex h-10 items-center justify-center rounded-[6px] bg-fg px-4 text-[12.5px] font-semibold text-[var(--c-canvas)] transition-opacity hover:opacity-85">
                    Go to sign in
                  </a>
                ) : null}
              </div>
            </div>
          </div>
        </main>
      </AppShell>
    );
  }

  return (
    <AppShell page="profile" dark={dark} onToggleTheme={onToggleTheme}>
      <main className="w-full pb-16 lg:pb-12">
        <div className="calc-shell calc-shell-full tone-normal">
          <div className="calc-body">
            {/* Top bar */}
            <header className="border-b border-line bg-[color-mix(in_oklab,var(--c-surface-solid)_72%,transparent)] backdrop-blur-xl">
              <div className="mx-auto flex max-w-[1360px] items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
                <div className="flex min-w-0 items-center gap-2.5 font-mono text-[9.5px] font-medium uppercase tracking-[0.14em] text-subtle">
                  <span className="hidden sm:inline">Dashboard</span>
                  <span aria-hidden className="hidden text-line-strong sm:inline">/</span>
                  <span className="truncate text-fg">Profile</span>
                </div>
                <div className="flex min-w-0 shrink-0 items-center gap-2">
                  <span className="hidden sm:inline-flex">
                    <SyncPill sync={sync} />
                  </span>
                  <ThemeButton dark={dark} onToggleTheme={onToggleTheme} className="lg:hidden" />
                  <button
                    type="button"
                    onClick={signOutNow}
                    aria-label="Sign out"
                    title="Sign out"
                    className="grid size-9 shrink-0 place-items-center rounded-[6px] bg-inset text-muted shadow-[inset_0_0_0_1px_var(--c-line)] transition-colors hover:text-fg hover:shadow-[inset_0_0_0_1px_var(--c-line-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                  >
                    <LogOut className="size-4" />
                  </button>
                </div>
              </div>
            </header>

            <div className="mx-auto w-full max-w-[1360px] px-4 pb-8 pt-5 sm:px-6 sm:pb-10 sm:pt-6 lg:px-8 lg:pb-12">
              {/* Page title */}
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div className="min-w-0">
                  <Label className="flex items-center gap-2">
                    <span className="live-dot" /> Your dashboard
                  </Label>
                  <h1 className="mt-2 truncate text-[26px] font-semibold leading-none tracking-[-0.045em] text-fg sm:text-[34px]">
                    Welcome back, {firstName}
                  </h1>
                  <p className="mt-2.5 max-w-[620px] text-[12.5px] leading-relaxed text-muted">
                    Every number from your rent calculator, Atlas Bucks plan and monthly log, saved to your account and ready on every device.
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <a
                    href={CALCULATOR_URL}
                    className="inline-flex h-10 items-center justify-center gap-2 rounded-[6px] bg-inset px-3.5 text-[12px] font-medium text-fg shadow-[inset_0_0_0_1px_var(--c-line)] transition-colors hover:bg-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                  >
                    <Calculator className="size-3.5 text-accent" strokeWidth={1.8} /> {empty ? "Add your parcels" : "Open calculator"}
                  </a>
                  <button
                    type="button"
                    onClick={logThisMonth}
                    className="inline-flex h-10 items-center justify-center gap-2 rounded-[6px] bg-fg px-4 text-[12.5px] font-semibold text-[var(--c-canvas)] transition-opacity hover:opacity-85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50"
                  >
                    {justSaved ? <Check className="size-4" strokeWidth={2.2} /> : <TrendingUp className="size-4" strokeWidth={1.8} />}
                    {justSaved ? "Saved" : loggedThisMonth ? "Update this month" : "Log this month"}
                  </button>
                </div>
              </div>

              {/* Bento grid */}
              <div className="mt-6 grid grid-cols-1 gap-4 xl:grid-cols-12 xl:items-stretch">
                {/* Overview hero */}
                <section className="rc-hero tone-normal relative overflow-hidden p-5 sm:p-7 xl:col-span-8 xl:row-span-1">
                  <div className="relative z-10 flex h-full flex-col">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        {user.photoURL ? (
                          <img src={user.photoURL} alt="" width={44} height={44} loading="lazy" referrerPolicy="no-referrer" className="size-11 shrink-0 rounded-full object-cover ring-2 ring-[color-mix(in_oklab,var(--c-accent)_34%,transparent)]" />
                        ) : (
                          <span className="grid size-11 shrink-0 place-items-center rounded-[6px] bg-gradient-to-br from-[var(--c-accent)] to-[var(--c-accent-2)] text-[13px] font-semibold tracking-[0.02em] text-[#04140f] shadow-[inset_0_1px_0_rgba(255,255,255,0.4),0_8px_20px_-8px_var(--c-accent)]">
                            {initials}
                          </span>
                        )}
                        <div className="min-w-0">
                          <p className="truncate text-[14px] font-semibold tracking-[-0.015em] text-fg">{displayName}</p>
                          <p className="mt-0.5 truncate text-[11.5px] text-subtle">{email}</p>
                        </div>
                      </div>
                      <span className={cx("inline-flex h-6 shrink-0 items-center gap-1.5 rounded-[6px] px-2.5 text-[11px] font-semibold", loggedThisMonth ? "bg-accent-soft text-accent shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--c-accent)_30%,transparent)]" : "bg-inset text-muted shadow-[inset_0_0_0_1px_var(--c-line)]")}>
                        {loggedThisMonth ? <><Check className="size-3" strokeWidth={2.6} /> {monthLabel(currentMonth, true)} logged</> : "Not logged yet"}
                      </span>
                    </div>

                    <div className="mt-7 flex items-end justify-between gap-5">
                      <div className="min-w-0">
                        <Label>Parcels owned</Label>
                        <div className="mt-2.5 flex flex-wrap items-end gap-x-3 gap-y-2">
                          <p className="tone-text -mb-[0.1em] w-fit max-w-full break-all pb-[0.1em] text-[46px] font-semibold leading-[0.86] tracking-[-0.055em] tabular sm:text-[76px] xl:text-[82px]">{formatCount(r.totalParcels)}</p>
                          {lastChange !== null ? (
                            <span className={cx("mb-1 inline-flex items-center gap-1 rounded-[6px] px-2 py-1 text-[11.5px] font-semibold tabular sm:mb-2", lastChange > 0 ? "bg-accent-soft text-accent" : "bg-inset text-muted shadow-[inset_0_0_0_1px_var(--c-line)]")}>
                              <TrendingUp className="size-3.5" strokeWidth={2} />
                              {lastChange > 0 ? "+" : ""}
                              {formatCount(lastChange)} last month
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-3.5 text-[12.5px] leading-snug text-muted sm:mt-4">{caption}</p>
                      </div>
                      <Ring pct={boostPct} value={formatMultiplier(r.regular.multiplier)} label="Ad boost" />
                    </div>

                    <div className="mt-auto grid gap-5 border-t border-line pt-5 sm:grid-cols-2 sm:gap-0 sm:divide-x sm:divide-line">
                      <div className="min-w-0 sm:pr-6">
                        <div className="flex items-baseline justify-between gap-3">
                          <Label>Ad boost tier</Label>
                          <span className="text-[11.5px] font-semibold text-accent tabular">{formatMultiplier(r.regular.multiplier)}</span>
                        </div>
                        <Bar pct={boostPct} className="mt-2.5" />
                        <p className="mt-2 text-[11px] leading-snug text-subtle">
                          {nextTier
                            ? `${formatCount(nextTier.minParcels - r.totalParcels)} more ${nextTier.minParcels - r.totalParcels === 1 ? "parcel" : "parcels"} for ${formatMultiplier(nextTier.multiplier)} at ${formatCount(nextTier.minParcels)}.`
                            : "Top ad boost tier reached."}
                        </p>
                      </div>
                      <div className="min-w-0 sm:pl-6">
                        <div className="flex items-baseline justify-between gap-3">
                          <Label>Passport badges</Label>
                          <span className="text-[11.5px] font-semibold text-accent tabular">+{r.passport}%</span>
                        </div>
                        <Bar pct={passportPct} className="mt-2.5" />
                        <p className="mt-2 text-[11px] leading-snug text-subtle">
                          {nextPassport
                            ? `${formatCount(nextPassport.minBadges - state.badges)} more ${nextPassport.minBadges - state.badges === 1 ? "badge" : "badges"} for +${nextPassport.percent}%.`
                            : "Top passport tier reached."}
                        </p>
                      </div>
                    </div>
                  </div>
                </section>

                {/* Account and sync */}
                <Widget
                  title="Account & sync"
                  className="xl:col-span-4"
                  action={<span className="sm:hidden"><SyncPill sync={sync} /></span>}
                >
                  <div className="space-y-3.5 px-4 py-4 sm:px-5">
                    <label className="block">
                      <span className="flex items-center gap-1.5">
                        <UserRound className="size-3.5 text-subtle" />
                        <Label>Display name</Label>
                      </span>
                      <input
                        type="text"
                        value={profile.name}
                        maxLength={40}
                        placeholder="Your name"
                        onChange={(event) => update({ ...profile, name: event.target.value })}
                        className="mt-2 h-10 w-full rounded-[6px] bg-inset px-3 text-[13px] font-medium text-fg shadow-[inset_0_0_0_1px_var(--c-line)] outline-none transition-shadow placeholder:text-subtle focus:shadow-[inset_0_0_0_1px_var(--c-accent),0_0_0_4px_var(--c-accent-soft)]"
                      />
                    </label>

                    <button
                      type="button"
                      onClick={logThisMonth}
                      className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-[6px] bg-fg px-4 text-[12.5px] font-semibold text-[var(--c-canvas)] transition-opacity hover:opacity-85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50"
                    >
                      {justSaved ? <Check className="size-4" strokeWidth={2.2} /> : <TrendingUp className="size-4" strokeWidth={1.8} />}
                      {justSaved ? "Saved" : loggedThisMonth ? "Update this month" : "Log this month"}
                    </button>
                    <p className="text-[11px] leading-relaxed text-subtle">
                      {loggedThisMonth ? `Saves your current numbers over ${monthLabel(currentMonth)}.` : `Saves your current numbers for ${monthLabel(currentMonth)}.`} Numbers also log by themselves when a new month starts.
                    </p>

                    <div className={cx("flex items-start gap-2.5 rounded-[6px] px-3 py-2.5 text-[11px] leading-relaxed shadow-[inset_0_0_0_1px_var(--c-line)]", sync === "local" ? "bg-gold-soft text-gold" : "bg-inset text-subtle")}>
                      {sync === "synced" ? <ShieldCheck className="mt-px size-3.5 shrink-0 text-accent" strokeWidth={1.9} /> : <Cloud className="mt-px size-3.5 shrink-0" strokeWidth={1.9} />}
                      <span>
                        {sync === "signedout"
                          ? "Sign in to save your profile to the cloud. Until then it stays in this browser."
                          : sync === "local"
                            ? "Cloud save is not available right now. Your data stays in this browser and is sent when it works again."
                            : "Your inputs, profile and monthly log are saved to your account. Sign in on another device and they are there."}
                      </span>
                    </div>
                  </div>

                  {lastEntry ? (
                    <div className="flex items-center justify-between gap-3 border-t border-line px-4 py-3.5 sm:px-5">
                      <div className="min-w-0">
                        <Label>Last logged</Label>
                        <p className="mt-1 flex items-center gap-1.5 text-[12.5px] font-semibold text-fg">
                          {monthLabel(lastEntry.month)}
                          {lastEntry.auto ? <AutoChip /> : null}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-[13px] font-semibold text-fg tabular">{formatCount(lastEntry.parcels)} parcels</p>
                        <p className="mt-0.5 text-[11px] text-gold tabular">{formatCount(lastEntry.bucks)} AB</p>
                      </div>
                    </div>
                  ) : null}

                  <div className="mt-auto grid gap-2 border-t border-line px-4 py-4 sm:px-5">
                    <a
                      href={CALCULATOR_URL}
                      className="inline-flex h-10 items-center justify-center gap-2 rounded-[6px] bg-inset px-4 text-[12px] font-medium text-fg shadow-[inset_0_0_0_1px_var(--c-line)] transition-colors hover:bg-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                    >
                      <Calculator className="size-3.5 shrink-0 text-accent" strokeWidth={1.8} /> {empty ? "Add your parcels" : "Update my numbers"}
                    </a>
                    <a
                      href={MAP_URL}
                      className="inline-flex h-10 items-center justify-center gap-2 rounded-[6px] bg-inset px-4 text-[12px] font-medium text-fg shadow-[inset_0_0_0_1px_var(--c-line)] transition-colors hover:bg-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                    >
                      <MapIcon className="size-3.5 shrink-0 text-accent" strokeWidth={1.8} /> {saved ? "My parcels on the map" : "Find me on the map"}
                    </a>
                  </div>
                </Widget>

                {/* Headline figures */}
                <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:col-span-12 xl:grid-cols-4">
                  <StatTile
                    icon={<TrendingUp />}
                    tone="accent"
                    label="Atlas Bucks"
                    value={`${formatCount(state.bucksOwned)} AB`}
                    note={
                      deltaBucks !== null ? (
                        <>
                          <Delta value={deltaBucks} unit="AB" /> <span className="text-subtle">since last month</span>
                        </>
                      ) : needed === 0 ? (
                        "Goal reached"
                      ) : (
                        `${formatCount(needed)} to go · ${formatCount(days)} ${days === 1 ? "day" : "days"}`
                      )
                    }
                  />
                  <StatTile
                    icon={<Coins />}
                    tone="gold"
                    label="Rent / month"
                    value={formatAmount(r.withBoosts.month)}
                    note={`${formatMultiplier(r.regular.multiplier)} boost${r.passport > 0 ? ` · +${r.passport}% passport` : ""}`}
                  />
                  <StatTile
                    icon={<Medal />}
                    tone="accent"
                    label="Badges"
                    value={formatCount(state.badges)}
                    note={
                      deltaBadges !== null && deltaBadges !== 0 ? (
                        <>
                          <Delta value={deltaBadges} unit={Math.abs(deltaBadges) === 1 ? "badge" : "badges"} /> <span className="text-subtle">since last month</span>
                        </>
                      ) : nextPassport ? (
                        `Next tier +${nextPassport.percent}% at ${formatCount(nextPassport.minBadges)}`
                      ) : (
                        "Top passport tier"
                      )
                    }
                  />
                  <StatTile
                    icon={<Check />}
                    tone="plain"
                    label="Months logged"
                    value={formatCount(entries.length)}
                    note={totalAdded !== null ? `${totalAdded >= 0 ? "+" : ""}${formatCount(totalAdded)} parcels since ${monthLabel(firstEntry.month, true)}` : "Log this month to begin"}
                  />
                </div>

                {/* Saved calculator inputs */}
                <Widget
                  title="Saved calculator inputs"
                  hint="Synced to your account"
                  className="xl:col-span-7"
                  action={
                    <a
                      href={CALCULATOR_URL}
                      className="inline-flex h-8 items-center gap-1.5 rounded-[6px] bg-inset px-2.5 text-[11.5px] font-medium text-muted shadow-[inset_0_0_0_1px_var(--c-line)] transition-colors hover:text-fg hover:shadow-[inset_0_0_0_1px_var(--c-line-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                    >
                      <SlidersHorizontal className="size-3.5" /> Edit
                    </a>
                  }
                >
                  <div className="grid gap-0 sm:grid-cols-2 sm:divide-x sm:divide-line">
                    <div className="px-4 py-4 sm:px-5">
                      <div className="flex items-center gap-2 pb-2">
                        <span className={cx("grid size-6 place-items-center rounded-[6px] [&>svg]:size-3.5 [&>svg]:stroke-[1.9]", ICON_TONE.accent)}><Calculator /></span>
                        <h3 className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted">Rent calculator</h3>
                      </div>
                      <dl>
                        <InputRow label="Total parcels" value={formatCount(r.totalParcels)} />
                        {PARCELS.map((p) => (
                          <InputRow key={p.id} label={`${p.label} parcels`} value={formatCount(state.counts[p.id])} />
                        ))}
                        <InputRow label="Passport badges" value={formatCount(state.badges)} />
                        <InputRow label="Ad boost" value={state.boostEnabled ? `On · ${formatCount(state.boostedHoursPerDay)} h/day` : "Off"} tone={state.boostEnabled ? "accent" : undefined} />
                        <InputRow label="Super Rent Boost" value={state.srbEventsPerMonth > 0 ? `${formatCount(state.srbEventsPerMonth)} / month` : "Off"} tone={state.srbEventsPerMonth > 0 ? "gold" : undefined} />
                      </dl>
                    </div>
                    <div className="border-t border-line px-4 py-4 sm:border-t-0 sm:px-5">
                      <div className="flex items-center gap-2 pb-2">
                        <span className={cx("grid size-6 place-items-center rounded-[6px] [&>svg]:size-3.5 [&>svg]:stroke-[1.9]", ICON_TONE.gold)}><Coins /></span>
                        <h3 className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted">Atlas Bucks plan</h3>
                      </div>
                      <dl>
                        <InputRow label="Atlas Bucks goal" value={`${formatCount(state.bucksGoal)} AB`} tone="gold" />
                        <InputRow label="Atlas Bucks owned" value={`${formatCount(state.bucksOwned)} AB`} tone="gold" />
                        <InputRow label="Ad hours a day" value={`${formatCount(state.bucksHoursPerDay)} h`} />
                        <InputRow label="Login cycle day" value={`${formatCount(state.loginDay)} of 90`} />
                        <InputRow label="Explorer Club" value={state.explorerClub ? "Yes" : "No"} tone={state.explorerClub ? "accent" : undefined} />
                        <InputRow label="Days to goal" value={needed === 0 ? "Reached" : `${formatCount(days)} ${days === 1 ? "day" : "days"}`} />
                      </dl>
                    </div>
                  </div>
                  <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-line bg-inset/40 px-4 py-3 text-[11px] text-subtle sm:px-5">
                    <span className="inline-flex items-center gap-1.5"><Cloud className="size-3.5 text-accent" strokeWidth={1.9} /> These inputs sync to every device you sign in on.</span>
                    <span className="inline-flex items-center gap-1.5 text-accent tabular"><Sparkles className="size-3.5" /> Rent {formatAmount(r.withBoosts.day)}/day</span>
                  </div>
                </Widget>

                {/* Parcel mix */}
                <Widget title="Your parcels" hint={`${formatCount(rarityTotal)} total`} className="xl:col-span-5">
                  <div className="flex flex-1 flex-col p-4 sm:p-5">
                    <div className="flex h-2.5 gap-[2px] overflow-hidden rounded-[6px] bg-[var(--c-line-strong)]">
                      {PARCELS.filter((p) => state.counts[p.id] > 0).map((p) => (
                        <span key={p.id} className="h-full min-w-[3px]" style={{ flexGrow: state.counts[p.id], flexBasis: 0, background: p.color }} title={`${p.label}: ${state.counts[p.id]}`} />
                      ))}
                    </div>
                    <ul className="mt-4 grid grid-cols-2 gap-x-5 gap-y-2.5">
                      {PARCELS.map((p) => (
                        <li key={p.id} className="flex items-center justify-between gap-2 text-[12.5px] text-muted">
                          <span className="inline-flex items-center gap-2">
                            <span className="size-2.5 rounded-[3px]" style={{ background: p.color }} />
                            {p.label}
                          </span>
                          <span className="font-semibold text-fg tabular">{formatCount(state.counts[p.id])}</span>
                        </li>
                      ))}
                    </ul>
                    <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 border-t border-line pt-4">
                      <div>
                        <dt><Label>Ad boost tier</Label></dt>
                        <dd className="mt-1.5 text-[13px] font-semibold text-accent tabular">{formatCount(boostTier.minParcels)}+ parcels</dd>
                      </div>
                      <div>
                        <dt><Label>Next tier</Label></dt>
                        <dd className="mt-1.5 text-[13px] font-semibold text-fg tabular">{nextTier ? `${formatCount(nextTier.minParcels - r.totalParcels)} to go` : "Top tier"}</dd>
                      </div>
                      <div>
                        <dt><Label>Passport tier</Label></dt>
                        <dd className="mt-1.5 text-[13px] font-semibold text-accent tabular">+{passportTier.percent}%</dd>
                      </div>
                      <div>
                        <dt><Label>Rent per day</Label></dt>
                        <dd className="mt-1.5 break-all text-[13px] font-semibold text-fg tabular">{formatAmount(r.withBoosts.day)}</dd>
                      </div>
                    </dl>
                  </div>
                </Widget>

                {/* Monthly history */}
                <Widget
                  title="Monthly history"
                  hint={entries.length === 0 ? "Nothing logged yet" : "Last 12 months"}
                  className="xl:col-span-8"
                  action={
                    entries.length > 0 ? (
                      <Segmented
                        label="Chart figure"
                        size="sm"
                        value={metric}
                        onChange={setMetric}
                        className="w-[206px]"
                        options={[
                          { value: "parcels", label: "Parcels" },
                          { value: "bucks", label: "Bucks" },
                          { value: "rent", label: "Rent" },
                        ]}
                      />
                    ) : null
                  }
                >
                  {chart.length > 0 ? (
                    <>
                      <div className="px-4 pb-4 pt-5 sm:px-5">
                        <div aria-hidden className="relative h-36">
                          <div className="pointer-events-none absolute inset-x-0 top-0 flex h-[calc(100%-22px)] flex-col justify-between">
                            <span className="border-t border-dashed border-line" />
                            <span className="border-t border-dashed border-line" />
                            <span className="border-t border-dashed border-line" />
                          </div>
                          <div className="relative flex h-full items-end gap-1.5 sm:gap-2.5" role="img" aria-label="Your chosen figure for each logged month">
                            {chart.map((e) => (
                              <div key={e.month} className="flex h-full min-w-0 flex-1 flex-col items-center gap-1.5">
                                <div className="flex min-h-0 w-full flex-1 items-end justify-center">
                                  <span
                                    title={`${monthLabel(e.month)}: ${metricText(e)}`}
                                    className={cx(
                                      "block w-full max-w-[46px] rounded-t-[5px] transition-[height] duration-500",
                                      e.month === currentMonth
                                        ? "bg-gradient-to-t from-[var(--c-accent)] to-[var(--c-accent-2)] shadow-[0_0_18px_-4px_var(--c-accent)]"
                                        : "bg-[color-mix(in_oklab,var(--c-accent)_34%,transparent)]",
                                    )}
                                    style={{ height: `${Math.max(5, (metricValue(e) / chartTop) * 100)}%` }}
                                  />
                                </div>
                                <span className="truncate font-mono text-[9px] uppercase tracking-[0.06em] text-subtle">{monthLabel(e.month, true)}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>

                      <dl className="mt-auto grid grid-cols-3 divide-x divide-line border-t border-line">
                        <div className="min-w-0 px-4 py-3.5 sm:px-5">
                          <dt><Label>Total added</Label></dt>
                          <dd className={cx("mt-1.5 text-[17px] font-semibold tracking-[-0.03em] tabular sm:text-[20px]", totalAdded !== null && totalAdded > 0 ? "text-accent" : "text-fg")}>
                            {totalAdded === null ? "—" : `${totalAdded > 0 ? "+" : ""}${formatCount(totalAdded)}`}
                          </dd>
                          <dd className="mt-0.5 text-[10.5px] text-subtle">{totalAdded === null ? "Needs two months" : `since ${monthLabel(firstEntry.month, true)}`}</dd>
                        </div>
                        <div className="min-w-0 px-4 py-3.5 sm:px-5">
                          <dt><Label>Best month</Label></dt>
                          <dd className="mt-1.5 truncate text-[17px] font-semibold tracking-[-0.03em] text-fg tabular sm:text-[20px]">
                            {best ? `${best.added > 0 ? "+" : ""}${formatCount(best.added)}` : "—"}
                          </dd>
                          <dd className="mt-0.5 truncate text-[10.5px] text-subtle">{best ? monthLabel(best.month, true) : "No change yet"}</dd>
                        </div>
                        <div className="min-w-0 px-4 py-3.5 sm:px-5">
                          <dt><Label>Avg / month</Label></dt>
                          <dd className="mt-1.5 truncate text-[17px] font-semibold tracking-[-0.03em] text-fg tabular sm:text-[20px]">{avgAdded === null ? "—" : `${avgAdded > 0 ? "+" : ""}${formatCount(avgAdded)}`}</dd>
                          <dd className="mt-0.5 text-[10.5px] text-subtle">{changes.length > 0 ? `over ${changes.length} ${changes.length === 1 ? "month" : "months"}` : "Needs two months"}</dd>
                        </div>
                      </dl>
                    </>
                  ) : (
                    <p className="px-4 py-8 text-center text-[12.5px] leading-relaxed text-muted sm:px-5">
                      No months logged yet. Your numbers log by themselves when a new month starts, or use <span className="font-semibold text-fg">Log this month</span> to save a snapshot now.
                    </p>
                  )}
                </Widget>

                {/* Goals */}
                <section aria-label="Goals" className="flex min-w-0 flex-col gap-3 xl:col-span-4">
                  <div className="flex items-baseline justify-between gap-3 px-1">
                    <h2 className="text-[13.5px] font-semibold tracking-[-0.01em] text-fg">Goals and milestones</h2>
                    <span className="text-[11px] text-subtle">Live inputs</span>
                  </div>
                  <div className="grid flex-1 gap-3">
                    <GoalCard
                      href={BUCKS_URL}
                      icon={<Target />}
                      tone="gold"
                      title="Atlas Bucks goal"
                      value={formatCount(state.bucksOwned)}
                      detail={`of ${formatCount(state.bucksGoal)} AB`}
                      pct={goalPct}
                      note={needed === 0 ? `Goal reached. You have ${formatCount(state.bucksOwned - state.bucksGoal)} AB over it.` : `${formatCount(needed)} AB to go, about ${formatCount(days)} ${days === 1 ? "day" : "days"} at ${formatCount(ads.day)} AB a day.`}
                    />
                    <GoalCard
                      href={CALCULATOR_URL}
                      icon={<Medal />}
                      tone="accent"
                      title="Passport tier"
                      value={`+${r.passport}%`}
                      detail={`${formatCount(state.badges)} ${state.badges === 1 ? "badge" : "badges"}`}
                      pct={passportPct}
                      note={nextPassport ? `${formatCount(nextPassport.minBadges - state.badges)} more ${nextPassport.minBadges - state.badges === 1 ? "badge" : "badges"} raises your rent to +${nextPassport.percent}%.` : "Top passport tier reached. Every badge keeps this bonus."}
                    />
                    <GoalCard
                      href={RATES_URL}
                      icon={<Gauge />}
                      tone="accent"
                      title="Ad boost tier"
                      value={formatMultiplier(r.regular.multiplier)}
                      detail={`${formatCount(r.totalParcels)} parcels`}
                      pct={boostPct}
                      note={nextTier ? `${formatCount(nextTier.minParcels - r.totalParcels)} more parcels and your boost drops to ${formatMultiplier(nextTier.multiplier)} at ${formatCount(nextTier.minParcels)}.` : `Top ad boost tier reached (${formatMultiplier(r.tiers[r.tiers.length - 1].multiplier)} at ${formatCount(r.tiers[r.tiers.length - 1].minParcels)} parcels).`}
                    />
                  </div>
                </section>

                {/* Monthly log */}
                <Widget title="Monthly log" hint={history.length > 0 ? `${history.length} ${history.length === 1 ? "month" : "months"} · newest first` : undefined} className="xl:col-span-12">
                  {history.length > 0 ? (
                    <>
                      {/* Tablets and desktop: a real table with aligned figures. */}
                      <div className="hidden sm:block">
                        <table className="w-full table-fixed">
                          <thead className="bg-inset">
                            <tr className="border-b border-line">
                              <th className="w-[34%] px-5 py-2.5 text-left font-mono text-[9.5px] font-medium uppercase tracking-[0.14em] text-subtle">Month</th>
                              <th className="w-[12%] px-3 py-2.5 text-right font-mono text-[9.5px] font-medium uppercase tracking-[0.14em] text-subtle">Parcels</th>
                              <th className="w-[12%] px-3 py-2.5 text-right font-mono text-[9.5px] font-medium uppercase tracking-[0.14em] text-subtle">Added</th>
                              <th className="w-[16%] px-3 py-2.5 text-right font-mono text-[9.5px] font-medium uppercase tracking-[0.14em] text-subtle">Atlas Bucks</th>
                              <th className="w-[20%] px-3 py-2.5 text-right font-mono text-[9.5px] font-medium uppercase tracking-[0.14em] text-subtle">Rent / month</th>
                              <th className="w-[48px] px-3 py-2.5" aria-label="Remove" />
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-line">
                            {history.map((entry) => (
                              <tr key={entry.month} className="group transition-colors hover:bg-elevated/40">
                                <td className="px-5 py-3">
                                  <div className="flex items-center gap-3">
                                    <MonthBadge month={entry.month} />
                                    <div className="min-w-0">
                                      <p className="flex flex-wrap items-center gap-1.5 text-[13px] font-semibold tracking-[-0.01em] text-fg">
                                        {monthLabel(entry.month)}
                                        {entry.auto ? <AutoChip /> : null}
                                      </p>
                                      <p className="mt-0.5 truncate text-[11px] text-subtle">{addedNote(entry)}</p>
                                    </div>
                                  </div>
                                </td>
                                <td className="px-3 py-3 text-right text-[13px] font-semibold text-fg tabular">{formatCount(entry.parcels)}</td>
                                <td className={cx("px-3 py-3 text-right text-[13px] font-semibold tabular", entry.added !== null && entry.added > 0 ? "text-accent" : "text-muted")}>
                                  {entry.added === null ? "—" : `${entry.added > 0 ? "+" : ""}${formatCount(entry.added)}`}
                                </td>
                                <td className="whitespace-nowrap px-3 py-3 text-right text-[13px] font-semibold text-gold tabular">{formatCount(entry.bucks)} AB</td>
                                <td className="break-all px-3 py-3 text-right text-[12.5px] font-semibold text-fg tabular">{formatAmount(BigInt(entry.rentMonth))}</td>
                                <td className="px-3 py-3 text-right">
                                  <button
                                    type="button"
                                    onClick={() => remove(entry.month)}
                                    aria-label={`Remove ${monthLabel(entry.month)}`}
                                    title="Remove this month"
                                    className="grid size-8 place-items-center rounded-[6px] text-subtle transition-colors hover:bg-elevated hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
                                  >
                                    <Trash2 className="size-3.5" />
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      {/* Phones: one stacked card per month. */}
                      <ul className="divide-y divide-line sm:hidden">
                        {history.map((entry) => (
                          <li key={entry.month} className="px-4 py-3.5">
                            <div className="flex items-start gap-3">
                              <MonthBadge month={entry.month} />
                              <div className="min-w-0 flex-1">
                                <p className="flex flex-wrap items-center gap-1.5 text-[13px] font-semibold tracking-[-0.01em] text-fg">
                                  {monthLabel(entry.month)}
                                  {entry.auto ? <AutoChip /> : null}
                                </p>
                                <p className="mt-0.5 text-[11px] text-subtle">{addedNote(entry)}</p>
                              </div>
                              <button
                                type="button"
                                onClick={() => remove(entry.month)}
                                aria-label={`Remove ${monthLabel(entry.month)}`}
                                title="Remove this month"
                                className="grid size-8 shrink-0 place-items-center rounded-[6px] text-subtle transition-colors hover:bg-elevated hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                              >
                                <Trash2 className="size-3.5" />
                              </button>
                            </div>
                            <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2.5">
                              <div>
                                <dt><Label>Parcels</Label></dt>
                                <dd className="mt-1 text-[13px] font-semibold text-fg tabular">{formatCount(entry.parcels)}</dd>
                              </div>
                              <div>
                                <dt><Label>Added</Label></dt>
                                <dd className={cx("mt-1 text-[13px] font-semibold tabular", entry.added !== null && entry.added > 0 ? "text-accent" : "text-muted")}>
                                  {entry.added === null ? "—" : `${entry.added > 0 ? "+" : ""}${formatCount(entry.added)}`}
                                </dd>
                              </div>
                              <div>
                                <dt><Label>Atlas Bucks</Label></dt>
                                <dd className="mt-1 text-[13px] font-semibold text-gold tabular">{formatCount(entry.bucks)} AB</dd>
                              </div>
                              <div className="min-w-0">
                                <dt><Label>Rent / month</Label></dt>
                                <dd className="mt-1 break-all text-[13px] font-semibold text-fg tabular">{formatAmount(BigInt(entry.rentMonth))}</dd>
                              </div>
                            </dl>
                          </li>
                        ))}
                      </ul>
                    </>
                  ) : (
                    <p className="px-4 py-8 text-center text-[12.5px] leading-relaxed text-muted sm:px-5">
                      Your months will appear here. Each entry shows parcels, the change since the month before, Atlas Bucks and rent.
                    </p>
                  )}
                </Widget>
              </div>

              <footer className="mt-6 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-line pt-5 text-[11.5px] leading-relaxed text-subtle">
                <p className="inline-flex items-center gap-2">
                  <ShieldCheck className="size-3.5 shrink-0" strokeWidth={1.8} />
                  Your profile, calculator inputs and monthly history are saved in this browser and to your cloud account.
                </p>
                <span className="inline-flex items-center gap-3">
                  <a href={RATES_URL} className="inline-flex items-center gap-1 transition-colors hover:text-fg"><Layers className="size-3.5" /> Rates &amp; tiers</a>
                  <span aria-hidden className="size-1 rounded-[2px] bg-line-strong" />
                  <a href="/privacy/" className="underline underline-offset-4 transition-colors hover:text-fg">Privacy</a>
                </span>
              </footer>
            </div>
          </div>
        </div>
      </main>
    </AppShell>
  );
}
