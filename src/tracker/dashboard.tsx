/**
 * The signed-in analytics workspace: a full-width application shell with a grouped sidebar,
 * a context top bar and twelve pages.
 *
 * Atlas Earth has no public API, so account numbers are entered by the player and saved to
 * Firestore (users/{uid}, snapshots, events, goals). Rent figures are calculated from the saved
 * numbers with the game's published rates. Live second-by-second rent is not stored.
 */
import { AlertTriangle, LogOut, LoaderCircle, Menu, Moon, ShieldCheck, Sun, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createProfile, subscribeBoostTiersConfig, subscribeEvents, subscribeGoals, subscribeProfile, subscribeSnapshots } from "../backend/repository";
import type { CreateProfileInput, Goal, PlayerEvent, Profile, Snapshot } from "../backend/types";
import { cx } from "../components/ui";
import type { AppState } from "../models/types";
import { usePrefs } from "./prefs";
import { deriveDashboard } from "./dash/derive";
import { PAGE_GROUPS, PAGE_META, pageFromHash, type PageId } from "./dash/nav";
import { GrowthPage, MinigamesPage, PortfolioPage, type PageProps } from "./dash/pages";
import { PageHeader } from "./dash/kit";
import { BuckPage } from "./dash/pages-bucks";
import { BoostPage } from "./dash/pages-boost";
import { EarningsPage } from "./dash/pages-earnings";
import { GoalsPage } from "./dash/pages-goals";
import { InsightsPage } from "./dash/pages-insights";
import { OverviewPage } from "./dash/pages-overview";
import { PassportPage } from "./dash/pages-passport";
import { SettingsPage } from "./dash/pages-settings";
import { actionError, dateTime } from "./dash/ui";
import { byDateDesc, countsOf, type SheetRow } from "./sheet";

export interface DashboardPreview {
  profile: Profile;
  snapshots: Snapshot[];
  events: PlayerEvent[];
  goals?: Goal[];
  config: Parameters<typeof deriveDashboard>[3];
}

function seedProfile(rows: SheetRow[], state: AppState, email: string): CreateProfileInput {
  const latest = [...rows].sort(byDateDesc)[0];
  const counts = latest ? countsOf(latest) : state.counts;
  const badges = latest ? latest.badges : state.badges;
  const balance = latest ? latest.balance : state.bucksOwned;
  const fromEmail = (email.split("@")[0] ?? "").replace(/[^A-Za-z0-9 _.-]/g, "").slice(0, 24);
  const handle = fromEmail.length >= 3 ? fromEmail : "player";
  return {
    handle,
    countryCode: "US",
    parcels: { common: counts.common, rare: counts.rare, epic: counts.epic, legendary: counts.legendary },
    passportBadges: badges,
    currentAbBalance: balance,
    streakDay: 1,
  };
}

function usePlayerData(uid: string, seed: () => CreateProfileInput, enabled = true) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [profileKnown, setProfileKnown] = useState(false);
  const [snapshots, setSnapshots] = useState<Snapshot[]>([]);
  const [events, setEvents] = useState<PlayerEvent[]>([]);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [config, setConfig] = useState<DashboardPreview["config"]>(null);
  const [error, setError] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [lastSyncAt, setLastSyncAt] = useState<Date | null>(null);
  const seedRef = useRef(seed);
  seedRef.current = seed;
  const triedCreate = useRef(false);

  useEffect(() => {
    if (!enabled) {
      setProfileKnown(true);
      return;
    }
    triedCreate.current = false;
    setProfileKnown(false);
    setError(null);
    setSyncError(null);
    setLastSyncAt(null);
    const touch = () => {
      setLastSyncAt(new Date());
      setSyncError(null);
    };
    const onSyncError = (err: Error) => setSyncError(actionError(err));
    const stopProfile = subscribeProfile(
      uid,
      (next) => {
        setProfileKnown(true);
        touch();
        if (next) {
          setProfile(next);
          return;
        }
        if (triedCreate.current) return;
        triedCreate.current = true;
        createProfile(uid, seedRef.current())
          .then((created) => setProfile(created))
          .catch((err) => setError(actionError(err)));
      },
      (err) => {
        setProfileKnown(true);
        setError(actionError(err));
      },
    );
    const stopSnapshots = subscribeSnapshots(
      uid,
      (rows) => {
        setSnapshots(rows);
        touch();
      },
      { limit: 200 },
      onSyncError,
    );
    const stopEvents = subscribeEvents(
      uid,
      (rows) => {
        setEvents(rows);
        touch();
      },
      { limit: 400 },
      onSyncError,
    );
    const stopGoals = subscribeGoals(
      uid,
      (rows) => {
        setGoals(rows);
        touch();
      },
      onSyncError,
    );
    const stopConfig = subscribeBoostTiersConfig(setConfig);
    return () => {
      stopProfile();
      stopSnapshots();
      stopEvents();
      stopGoals();
      stopConfig();
    };
  }, [uid, enabled]);

  return { profile, profileKnown, snapshots, events, goals, config, error, syncError, lastSyncAt };
}

/* ------------------------------------------------------------- sidebar */

function SidebarBody({
  profile,
  page,
  go,
  pending,
  lastSyncAt,
  syncError,
  email,
  onSignOut,
  unread,
  onNavigate,
}: {
  profile: Profile;
  page: PageId;
  go: (page: PageId) => void;
  pending: string | null;
  lastSyncAt: Date | null;
  syncError: string | null;
  email: string;
  onSignOut: () => void;
  unread: number;
  onNavigate?: () => void;
}) {
  const handle = profile.handle ?? `player-${profile.uid.slice(0, 6)}`;
  const initial = (profile.handle ?? profile.countryCode).slice(0, 1).toUpperCase();
  const grouped = PAGE_GROUPS.map((group) => ({ ...group, items: PAGE_META.filter((item) => item.group === group.id) }));

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex h-14 shrink-0 items-center gap-2.5 px-4">
        <span className="grid size-6 shrink-0 place-items-center rounded-[5px] bg-[var(--d-accent)] text-[10px] font-bold text-[var(--d-accent-ink)]">AE</span>
        <p className="truncate text-[13px] font-semibold tracking-[-0.01em] text-[var(--d-text)]">Atlas Earth</p>
      </div>

      <nav className="dl-scroll min-h-0 flex-1 space-y-5 overflow-y-auto px-2.5 pb-4 pt-2" aria-label="Workspace pages">
        {grouped.map((group) => (
          <div key={group.id}>
            <p className="px-2 pb-1.5 text-[10.5px] font-medium text-[var(--d-subtle)]">{group.label}</p>
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = page === item.id;
                const badge = item.id === "insights" && unread > 0 ? unread : 0;
                return (
                  <li key={item.id}>
                    <a
                      href={`#/${item.id}`}
                      aria-current={active ? "page" : undefined}
                      onClick={(event) => {
                        event.preventDefault();
                        go(item.id);
                        onNavigate?.();
                      }}
                      className={cx(
                        "group relative flex h-8 items-center gap-2.5 rounded-[6px] px-2 text-[12.5px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--d-accent)]/40",
                        active ? "bg-[var(--d-raised)] text-[var(--d-text)]" : "text-[var(--d-muted)] hover:bg-[var(--d-hover)] hover:text-[var(--d-text)]",
                      )}
                    >
                      {active ? <span aria-hidden className="absolute -left-2.5 top-1.5 h-5 w-[2px] rounded-r bg-[var(--d-accent)]" /> : null}
                      <Icon className={cx("size-[15px] shrink-0", active ? "text-[var(--d-accent)]" : "text-[var(--d-subtle)] group-hover:text-[var(--d-muted)]")} strokeWidth={1.8} />
                      <span className="flex-1 truncate">{item.label}</span>
                      {badge > 0 ? <span className="tabular rounded-[4px] bg-[var(--d-accent-soft)] px-1.5 font-mono text-[9px] font-semibold leading-[16px] text-[var(--d-accent)]">{badge}</span> : null}
                    </a>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="shrink-0 border-t border-[var(--d-line)] px-4 py-2.5">
        <p className="flex items-center gap-2 text-[11px] text-[var(--d-muted)]">
          <span className={cx("size-1.5 rounded-full", syncError ? "bg-[var(--d-danger)]" : "bg-[var(--d-accent)]")} />
          {syncError ? "Sync interrupted" : pending ? "Saving…" : `Saved · ${lastSyncAt ? dateTime(lastSyncAt) : dateTime(profile.updatedAt)}`}
        </p>
        {syncError ? <p className="mt-1 text-[10.5px] leading-snug text-[var(--d-danger)]">{syncError}</p> : null}
      </div>

      <div className="flex shrink-0 items-center gap-2.5 border-t border-[var(--d-line)] px-3.5 py-3">
        <span className="grid size-7 shrink-0 place-items-center rounded-full border border-[var(--d-line-2)] bg-[var(--d-raised)] text-[11px] font-semibold text-[var(--d-text)]">{initial}</span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[12px] font-semibold leading-tight text-[var(--d-text)]">{handle}</p>
          <p className="truncate text-[10.5px] text-[var(--d-subtle)]">{email || `${profile.countryCode} · streak day ${profile.streakDay}`}</p>
        </div>
        <button
          type="button"
          onClick={onSignOut}
          aria-label="Sign out"
          title="Sign out"
          className="grid size-7 shrink-0 place-items-center rounded-[6px] text-[var(--d-subtle)] transition-colors hover:bg-[var(--d-hover)] hover:text-[var(--d-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--d-accent)]/40"
        >
          <LogOut className="size-3.5" strokeWidth={1.8} />
        </button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------- dashboard */

function LoadingShell({ text }: { text: string }) {
  return (
    <div className="dl grid min-h-[calc(100vh-56px)] lg:grid-cols-[236px_minmax(0,1fr)]">
      <div className="hidden border-r border-[var(--d-line)] bg-[var(--d-side)] p-4 lg:block">
        <div className="dl-skeleton h-7 w-32 rounded-[6px]" />
        <div className="mt-8 space-y-2">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="dl-skeleton h-7 rounded-[6px]" />
          ))}
        </div>
      </div>
      <div className="p-5 sm:p-8">
        <div className="dl-skeleton h-4 w-24 rounded-[4px]" />
        <div className="dl-skeleton mt-3 h-7 w-48 rounded-[6px]" />
        <p role="status" className="mt-6 flex items-center gap-2 text-[12.5px] text-[var(--d-muted)]">
          <LoaderCircle className="size-4 animate-spin" /> {text}
        </p>
        <div className="mt-6 grid gap-4 xl:grid-cols-[1.4fr_1fr]">
          <div className="dl-panel h-56 p-5">
            <div className="dl-skeleton h-3 w-28 rounded-[4px]" />
            <div className="dl-skeleton mt-4 h-10 w-56 rounded-[6px]" />
            <div className="dl-skeleton mt-5 h-20 w-full rounded-[6px]" />
          </div>
          <div className="dl-panel h-56 p-5">
            <div className="dl-skeleton h-3 w-24 rounded-[4px]" />
            <div className="dl-skeleton mt-4 h-32 w-full rounded-[6px]" />
          </div>
        </div>
      </div>
    </div>
  );
}

export function PlayerDashboard({
  uid,
  email,
  state,
  rows,
  onSignOut,
  dark,
  onToggleTheme,
  preview,
  children,
}: {
  uid: string;
  email: string;
  state: AppState;
  rows: SheetRow[];
  onSignOut: () => void;
  dark: boolean;
  onToggleTheme: () => void;
  /** The daily sheet, shown on the Daily sheet page. */
  children?: ReactNode;
  /** Static data for a design preview or demo. Skips the live listeners. */
  preview?: DashboardPreview;
}) {
  const live = usePlayerData(uid, () => seedProfile(rows, state, email), !preview);
  const profile = preview ? preview.profile : live.profile;
  const profileKnown = preview ? true : live.profileKnown;
  const snapshots = preview ? preview.snapshots : live.snapshots;
  const events = preview ? preview.events : live.events;
  const goals = preview ? preview.goals ?? [] : live.goals;
  const config = preview ? preview.config : live.config;
  const dataError = preview ? null : live.error;
  const syncError = preview ? null : live.syncError;
  const lastSyncAt = preview ? new Date() : live.lastSyncAt;
  void state;

  const { prefs, update: updatePrefs, markSeen } = usePrefs();

  const [pending, setPending] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [page, setPage] = useState<PageId>(() => (typeof window === "undefined" ? "overview" : pageFromHash(window.location.hash)));

  useEffect(() => {
    const onHash = () => setPage(pageFromHash(window.location.hash));
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setMenuOpen(false);
    window.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [menuOpen]);

  const go = (next: PageId) => {
    setPage(next);
    setActionMessage(null);
    setMenuOpen(false);
    if (typeof window !== "undefined") {
      window.history.replaceState(null, "", `#/${next}`);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const run = async (key: string, action: () => Promise<unknown>, okText: string): Promise<boolean> => {
    setPending(key);
    setActionMessage(null);
    try {
      await action();
      setActionMessage({ kind: "ok", text: okText });
      return true;
    } catch (err) {
      setActionMessage({ kind: "error", text: actionError(err) });
      return false;
    } finally {
      setPending(null);
    }
  };

  const derived = useMemo(
    () =>
      profile
        ? deriveDashboard(profile, snapshots, events, config, {
            boostOverride: prefs.manualBoostMultiplier,
            lastSyncAt,
            syncError,
          })
        : null,
    [profile, snapshots, events, config, prefs.manualBoostMultiplier, lastSyncAt, syncError],
  );

  if (dataError) {
    return (
      <div className="dl grid min-h-[50vh] place-items-center px-4 py-12">
        <div role="alert" className="dl-panel max-w-[440px] p-5">
          <p className="text-[13px] font-semibold text-[var(--d-danger)]">{dataError}</p>
          <p className="mt-1.5 text-[12px] leading-snug text-[var(--d-muted)]">Your daily sheet still works. Fix the database, then reload the page.</p>
        </div>
      </div>
    );
  }

  if (!profileKnown && !profile) return <LoadingShell text="Loading your player profile…" />;
  if (!profile || !derived) return <LoadingShell text="Setting up your player profile…" />;

  const meta = PAGE_META.find((item) => item.id === page) ?? PAGE_META[0];
  const group = PAGE_GROUPS.find((item) => item.id === meta.group)?.label ?? "";
  const pageProps: PageProps = {
    uid,
    profile,
    snapshots,
    events,
    goals,
    derived,
    pending,
    go,
    run,
    prefs,
    updatePrefs,
    markSeen,
    dark,
    onToggleTheme,
    lastSyncAt,
    syncError,
  };

  const renderPage = () => {
    switch (page) {
      case "portfolio":
        return <PortfolioPage {...pageProps} />;
      case "earnings":
        return <EarningsPage {...pageProps} />;
      case "boost":
        return <BoostPage {...pageProps} />;
      case "passport":
        return <PassportPage {...pageProps} />;
      case "bucks":
        return <BuckPage {...pageProps} />;
      case "minigames":
        return <MinigamesPage {...pageProps} />;
      case "goals":
        return <GoalsPage {...pageProps} />;
      case "insights":
        return <InsightsPage {...pageProps} />;
      case "growth":
        return <GrowthPage {...pageProps} />;
      case "settings":
        return <SettingsPage {...pageProps} email={email} onSignOut={onSignOut} />;
      case "sheet":
        return (
          <div className="space-y-4 sm:space-y-5">
            <PageHeader page="sheet" />
            {children}
          </div>
        );
      default:
        return <OverviewPage {...pageProps} />;
    }
  };

  const unreadInsights = derived.insights.filter((insight) => prefs.notifications[insight.category] && !prefs.seen.includes(insight.id)).length;
  const sidebarProps = {
    profile,
    page,
    go,
    pending,
    lastSyncAt,
    syncError,
    email,
    onSignOut,
    unread: unreadInsights,
  };

  return (
    <div className="dl">
      <div className="grid min-h-[calc(100vh-56px)] lg:grid-cols-[236px_minmax(0,1fr)]">
        {/* Sidebar (desktop) */}
        <aside className="sticky top-0 hidden h-screen border-r border-[var(--d-line)] bg-[var(--d-side)] lg:block">
          <SidebarBody {...sidebarProps} />
        </aside>

        <div className="min-w-0">
          {/* Top bar */}
          <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-[var(--d-line)] bg-[color-mix(in_oklab,var(--d-bg)_88%,transparent)] px-4 backdrop-blur-md sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-2.5">
              <button
                type="button"
                onClick={() => setMenuOpen(true)}
                aria-label="Open navigation"
                aria-expanded={menuOpen}
                className="grid size-8 shrink-0 place-items-center rounded-[6px] border border-[var(--d-line)] text-[var(--d-text)] transition-colors hover:bg-[var(--d-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--d-accent)]/40 lg:hidden"
              >
                <Menu className="size-4" strokeWidth={1.8} />
              </button>
              <p className="flex min-w-0 items-center gap-1.5 font-mono text-[9.5px] font-medium uppercase tracking-[0.14em] text-[var(--d-subtle)]">
                <span className="hidden sm:inline">{group}</span>
                <span aria-hidden className="hidden text-[var(--d-line-2)] sm:inline">/</span>
                <span className="truncate text-[var(--d-text)]">{meta.label}</span>
              </p>
              {pending ? (
                <span className="ml-1 inline-flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.1em] text-[var(--d-muted)]">
                  <LoaderCircle className="size-3 animate-spin" /> Saving
                </span>
              ) : null}
            </div>
            <div className="flex min-w-0 shrink-0 items-center gap-1">
              {prefs.currency !== "USD" ? (
                <span className="hidden items-center rounded-[4px] border border-[var(--d-line)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--d-gold)] sm:inline-flex">
                  {prefs.currency} display
                </span>
              ) : null}
              <button
                type="button"
                onClick={onToggleTheme}
                aria-label={dark ? "Switch to light theme" : "Switch to dark theme"}
                title={dark ? "Switch to light theme" : "Switch to dark theme"}
                className="grid size-8 place-items-center rounded-[6px] border border-transparent text-[var(--d-muted)] transition-colors hover:border-[var(--d-line)] hover:bg-[var(--d-raised)] hover:text-[var(--d-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--d-accent)]/40"
              >
                {dark ? <Sun className="size-4" strokeWidth={1.8} /> : <Moon className="size-4" strokeWidth={1.8} />}
              </button>
            </div>
          </header>

          <main className="mx-auto w-full max-w-[1360px] px-4 py-6 sm:px-7 lg:px-10 lg:py-9">
            {syncError ? (
              <p role="alert" className="mb-4 flex items-start gap-2 rounded-[8px] border border-[var(--d-line-2)] bg-[var(--d-danger-soft)] px-3.5 py-2.5 text-[12px] leading-snug text-[var(--d-danger)]">
                <AlertTriangle className="mt-px size-3.5 shrink-0" /> Account sync interrupted: {syncError} Your data stays saved; the page updates when the connection returns.
              </p>
            ) : null}

            {actionMessage ? (
              <p
                role={actionMessage.kind === "error" ? "alert" : "status"}
                className={cx(
                  "mb-4 rounded-[8px] border px-3.5 py-2.5 text-[12px] leading-snug",
                  actionMessage.kind === "error"
                    ? "border-[var(--d-line-2)] bg-[var(--d-danger-soft)] text-[var(--d-danger)]"
                    : "border-[var(--d-line)] bg-[var(--d-accent-soft)] text-[var(--d-accent)]",
                )}
              >
                {actionMessage.text}
              </p>
            ) : null}

            <div key={page} className="dl-enter">
              {renderPage()}
            </div>

            <footer className="mt-8 flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 border-t border-[var(--d-line)] pt-4 text-[10.5px] leading-snug text-[var(--d-subtle)]">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="size-3.5" /> Private to your account · saved to Firestore
              </span>
              <span>Rent figures are estimates from your saved data.</span>
            </footer>
          </main>
        </div>
      </div>

      {/* Mobile navigation drawer */}
      {menuOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Workspace navigation">
          <button type="button" aria-label="Close navigation" onClick={() => setMenuOpen(false)} className="absolute inset-0 bg-black/55 backdrop-blur-[2px]" />
          <div className="dl absolute inset-y-0 left-0 w-[272px] max-w-[86vw] border-r border-[var(--d-line)] bg-[var(--d-side)] shadow-[24px_0_60px_-30px_rgba(0,0,0,0.8)]">
            <button
              type="button"
              onClick={() => setMenuOpen(false)}
              aria-label="Close navigation"
              className="absolute right-2.5 top-3 z-10 grid size-8 place-items-center rounded-[6px] text-[var(--d-muted)] hover:bg-[var(--d-hover)] hover:text-[var(--d-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--d-accent)]/40"
            >
              <X className="size-4" strokeWidth={1.8} />
            </button>
            <SidebarBody {...sidebarProps} onNavigate={() => setMenuOpen(false)} />
          </div>
        </div>
      ) : null}
    </div>
  );
}

export default PlayerDashboard;
