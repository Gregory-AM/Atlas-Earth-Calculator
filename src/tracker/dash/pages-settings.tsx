/**
 * Settings: profile and totals, appearance, currency, overview layout, connection status,
 * exports, privacy and account deletion.
 */
import { AlertTriangle, Bell, CloudOff, Download, Eye, LogOut, Monitor, Moon, RefreshCw, Settings2, ShieldCheck, Sun, Target, Trash2 } from "lucide-react";
import { useState } from "react";
import { deleteUser } from "firebase/auth";
import { deleteAccountData } from "../../backend/repository";
import type { Profile } from "../../backend/types";
import { firebaseAuth } from "../../firebase";
import { CURRENCIES, OVERVIEW_SECTION_LABELS, type CurrencyCode, type OverviewSections } from "../prefs";
import { accountBackup, downloadText, eventsCsv, goalsCsv, ledgerCsv, snapshotsCsv, stamp } from "../export";
import { ProfileForm } from "./forms";
import { KeyValue, PageHeader, Panel, Tag } from "./kit";
import type { PageProps } from "./props";
import { DataNote, GHOST_BUTTON, INPUT, actionError, cx, dateTime } from "./ui";

function Toggle({ checked, onChange, label, hint }: { checked: boolean; onChange: (next: boolean) => void; label: string; hint?: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex w-full items-center justify-between gap-3 rounded-[6px] px-2 py-2 text-left transition-colors hover:bg-[var(--d-raised)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--d-accent)]/40"
    >
      <span className="min-w-0">
        <span className="block text-[12px] font-medium text-[var(--d-text)]">{label}</span>
        {hint ? <span className="mt-0.5 block text-[10.5px] leading-snug text-[var(--d-subtle)]">{hint}</span> : null}
      </span>
      <span
        className={cx(
          "relative inline-flex h-[18px] w-[32px] shrink-0 items-center rounded-full transition-colors",
          checked ? "bg-[var(--d-accent)]" : "border border-[var(--d-line-2)] bg-[var(--d-raised)]",
        )}
      >
        <span className={cx("block size-[12px] rounded-full bg-white shadow transition-transform", checked ? "translate-x-[16px]" : "translate-x-[2px]")} />
      </span>
    </button>
  );
}

export function SettingsPage(props: PageProps & { email: string; onSignOut: () => void }) {
  const { uid, profile, email, onSignOut, prefs, updatePrefs, dark, onToggleTheme, go, snapshots, events, goals, derived, lastSyncAt, syncError } = props;
  const titles = profile.activeTitles ?? { mayor: 0, governor: 0, president: 0 };
  const [currency, setCurrency] = useState<CurrencyCode>(prefs.currency);
  const [rate, setRate] = useState(String(prefs.rate));
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleteNote, setDeleteNote] = useState<string | null>(null);
  const option = CURRENCIES.find((c) => c.code === currency) ?? CURRENCIES[0];
  const notificationsOn = Object.values(prefs.notifications).filter(Boolean).length;
  const overviewOn = (Object.keys(prefs.overview) as (keyof OverviewSections)[]).filter((key) => prefs.overview[key]).length;

  const changeCurrency = (code: CurrencyCode) => {
    const next = CURRENCIES.find((c) => c.code === code) ?? CURRENCIES[0];
    setCurrency(code);
    setRate(String(next.perUsd));
    updatePrefs({ currency: code, rate: next.perUsd });
  };

  const saveRate = () => {
    const n = Number(rate.replace(/,/g, ""));
    if (!Number.isFinite(n) || n <= 0) {
      setRate(String(prefs.rate));
      return;
    }
    updatePrefs({ rate: n });
  };

  const exportAll = () => {
    const day = stamp();
    downloadText(`atlas-earth-snapshots-${day}.csv`, snapshotsCsv(snapshots), "text/csv");
    downloadText(`atlas-earth-events-${day}.csv`, eventsCsv(events), "text/csv");
    downloadText(`atlas-earth-ab-ledger-${day}.csv`, ledgerCsv(derived.ledger), "text/csv");
    downloadText(`atlas-earth-goals-${day}.csv`, goalsCsv(goals), "text/csv");
    downloadText(`atlas-earth-backup-${day}.json`, accountBackup(profile as Profile, snapshots, events, goals), "application/json");
  };

  const deleteAccount = async () => {
    if (!window.confirm("Delete your account and all saved data? This removes your profile, history, goals, daily sheet and leaderboard entry. This cannot be undone.")) return;
    setDeleting(true);
    setDeleteError(null);
    setDeleteNote(null);
    try {
      await deleteAccountData(uid);
      const auth = firebaseAuth();
      const user = auth?.currentUser;
      let signInKept = false;
      if (user) {
        try {
          await deleteUser(user);
        } catch {
          // The sign-in may need a fresh login before it can be removed. The data is already gone.
          signInKept = true;
        }
      }
      if (signInKept) {
        setDeleteNote("Your data is deleted. Sign in again and out to remove the sign-in itself.");
        setDeleting(false);
        onSignOut();
        return;
      }
      onSignOut();
    } catch (err) {
      setDeleteError(actionError(err));
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-4 sm:space-y-5">
      <PageHeader page="settings" actions={<Tag tone="muted">Owner only</Tag>} />

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,360px)] xl:items-start">
        <div className="min-w-0 space-y-4">
          <Panel icon={Settings2} kicker="Profile" title="Profile & totals">
            <ProfileForm key={`${profile.uid}-${profile.updatedAt.getTime()}`} uid={uid} profile={profile} />
          </Panel>

          <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
            <Panel icon={Monitor} kicker="Appearance" title="Theme" aside={<Tag tone="muted">{dark ? "Dark" : "Light"}</Tag>}>
              <div className="grid grid-cols-2 gap-2" role="group" aria-label="Theme">
                {(
                  [
                    { id: "dark", label: "Dark", icon: Moon },
                    { id: "light", label: "Light", icon: Sun },
                  ] as const
                ).map((item) => {
                  const active = dark === (item.id === "dark");
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        if (!active) onToggleTheme();
                      }}
                      className={cx(
                        "flex h-10 items-center justify-center gap-2 rounded-[6px] border text-[12.5px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--d-accent)]/40",
                        active
                          ? "border-transparent bg-[var(--d-accent-soft)] text-[var(--d-accent)]"
                          : "border-[var(--d-line)] bg-[var(--d-raised)] text-[var(--d-muted)] hover:text-[var(--d-text)]",
                      )}
                    >
                      <Icon className="size-4" strokeWidth={1.8} /> {item.label}
                    </button>
                  );
                })}
              </div>
              <p className="mt-2.5 text-[11px] leading-snug text-[var(--d-subtle)]">The theme applies to every page and is saved with your calculator settings.</p>
            </Panel>

            <Panel icon={Download} kicker="Formatting" title="Currency & display" aside={<Tag tone={currency === "USD" ? "neutral" : "gold"}>{option.code}</Tag>}>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1 block text-[11.5px] font-medium text-[var(--d-text)]">Display currency</span>
                  <select value={currency} onChange={(e) => changeCurrency(e.target.value as CurrencyCode)} className={INPUT}>
                    {CURRENCIES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code} · {c.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className="mb-1 block text-[11.5px] font-medium text-[var(--d-text)]">Rate per 1 USD</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={currency === "USD" ? "1" : rate}
                    disabled={currency === "USD"}
                    onChange={(e) => setRate(e.target.value)}
                    onBlur={saveRate}
                    className={INPUT}
                    aria-label="Display currency units per US dollar"
                  />
                </label>
              </div>
              <p className="mt-2.5 text-[11px] leading-snug text-[var(--d-subtle)]">
                Your data and all calculations stay in USD. Other currencies change only how amounts are shown, using the rate you enter. No live exchange rate is used.
              </p>
            </Panel>

            <Panel icon={Eye} kicker="Layout" title="Overview sections" aside={<Tag tone="muted">{overviewOn} of {OVERVIEW_SECTION_LABELS.length} on</Tag>}>
              <div className="-mx-2 divide-y divide-[var(--d-line)]">
                {OVERVIEW_SECTION_LABELS.map((item) => (
                  <Toggle
                    key={item.key}
                    label={item.label}
                    hint={item.hint}
                    checked={prefs.overview[item.key]}
                    onChange={(next) => updatePrefs({ overview: { ...prefs.overview, [item.key]: next } })}
                  />
                ))}
              </div>
              <p className="mt-2 text-[10.5px] leading-snug text-[var(--d-subtle)]">Hidden sections are removed from the Overview page only. Their detail pages stay available.</p>
            </Panel>

            <Panel icon={Target} kicker="Summary" title="Your setup">
              <div className="divide-y divide-[var(--d-line)]">
                <KeyValue
                  className="first:pt-0"
                  label="Goals set"
                  value={
                    <button type="button" onClick={() => go("goals")} className="font-semibold text-[var(--d-accent)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--d-accent)]/40">
                      {goals.length} · manage
                    </button>
                  }
                />
                <KeyValue
                  label="Notification categories on"
                  value={
                    <button type="button" onClick={() => go("insights")} className="font-semibold text-[var(--d-accent)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--d-accent)]/40">
                      {notificationsOn} · manage
                    </button>
                  }
                />
                <KeyValue label="Saved snapshots" value={snapshots.length} />
                <KeyValue label="Ledger events" value={events.length} />
                <KeyValue label="Atlas Bucks ledger rows" value={derived.ledger.length} />
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-[var(--d-line)] pt-3 text-[11px]">
                <button type="button" onClick={() => go("growth")} className="font-medium text-[var(--d-muted)] hover:text-[var(--d-accent)]">
                  History & data
                </button>
                <button type="button" onClick={() => go("sheet")} className="font-medium text-[var(--d-muted)] hover:text-[var(--d-accent)]">
                  Daily sheet
                </button>
                <button type="button" onClick={() => go("portfolio")} className="font-medium text-[var(--d-muted)] hover:text-[var(--d-accent)]">
                  Portfolio
                </button>
              </div>
            </Panel>
          </div>

          <Panel icon={ShieldCheck} kicker="Data & privacy" title="Your data, exports and deletion">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="dl-raised p-3.5">
                <p className="text-[10.5px] font-medium text-[var(--d-subtle)]">Export your data</p>
                <p className="mt-1.5 text-[11.5px] leading-snug text-[var(--d-muted)]">CSV files for snapshots, events, Atlas Bucks ledger and goals, plus a full JSON backup.</p>
                <button type="button" onClick={exportAll} className={cx(GHOST_BUTTON, "mt-3 w-full")}>
                  <Download className="size-3.5" /> Download all files
                </button>
              </div>
              <div className="rounded-[8px] border border-[var(--d-line-2)] bg-[var(--d-danger-soft)] p-3.5">
                <p className="text-[10.5px] font-medium text-[var(--d-danger)]">Delete account</p>
                <p className="mt-1.5 text-[11.5px] leading-snug text-[var(--d-muted)]">Removes your profile, snapshots, events, goals, daily sheet and leaderboard entry. This cannot be undone.</p>
                <button
                  type="button"
                  onClick={() => void deleteAccount()}
                  disabled={deleting}
                  className="mt-3 inline-flex h-9 w-full items-center justify-center gap-2 rounded-[7px] border border-[var(--d-danger)] bg-transparent px-3.5 text-[12px] font-medium text-[var(--d-danger)] transition-colors hover:bg-[var(--d-danger-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--d-danger)]/40 disabled:opacity-50"
                >
                  <Trash2 className="size-3.5" /> {deleting ? "Deleting…" : "Delete account and data"}
                </button>
              </div>
            </div>
            {deleteError ? (
              <p role="alert" className="mt-3 flex items-start gap-2 text-[11.5px] leading-snug text-[var(--d-danger)]">
                <AlertTriangle className="mt-px size-3.5 shrink-0" /> {deleteError}
              </p>
            ) : null}
            {deleteNote ? (
              <p role="status" className="mt-3 text-[11.5px] leading-snug text-[var(--d-muted)]">
                {deleteNote}
              </p>
            ) : null}
            <ul className="mt-3.5 space-y-1.5 border-t border-[var(--d-line)] pt-3 text-[11px] leading-snug text-[var(--d-subtle)]">
              <li>Profile, snapshots, events, goals and the daily sheet live under your account only.</li>
              <li>Only your handle, country, parcel count and passport bonus appear on the public leaderboard.</li>
              <li>Single ad clicks and single minigame matches are never stored. Only rollups and session summaries.</li>
              <li>Your password is handled by Firebase Authentication and is never stored by this site.</li>
            </ul>
          </Panel>
        </div>

        <div className="min-w-0 space-y-4 xl:sticky xl:top-[4.5rem]">
          <Panel icon={ShieldCheck} kicker="Account" title="Signed-in identity">
            <div className="space-y-3.5">
              <div>
                <p className="text-[10.5px] font-medium text-[var(--d-subtle)]">Signed in as</p>
                <p className="mt-1 truncate text-[13px] font-semibold text-[var(--d-text)]" title={email}>
                  {email || "—"}
                </p>
              </div>
              <div className="divide-y divide-[var(--d-line)] border-y border-[var(--d-line)]">
                <KeyValue label="Handle" value={profile.handle ?? "player-" + profile.uid.slice(0, 6)} />
                <KeyValue label="Country" value={profile.countryCode} />
                <KeyValue label="Member since" value={profile.startedAt.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })} />
                <KeyValue label="Titles (mayor / gov / pres)" value={`${titles.mayor} / ${titles.governor} / ${titles.president}`} />
                <KeyValue label="Last saved" value={dateTime(profile.updatedAt)} />
              </div>
              <button type="button" onClick={onSignOut} className={cx(GHOST_BUTTON, "w-full")}>
                <LogOut className="size-3.5" /> Sign out
              </button>
            </div>
          </Panel>

          <Panel icon={CloudOff} kicker="Connection" title="Atlas Earth connection" aside={<Tag tone="gold">Manual data</Tag>}>
            <div className="space-y-3">
              <p className="flex items-start gap-2 text-[12px] font-medium leading-snug text-[var(--d-text)]">
                <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-[var(--d-gold)]" />
                Not connected to Atlas Earth
              </p>
              <p className="text-[11.5px] leading-snug text-[var(--d-muted)]">
                Atlas Earth has no public API for third-party dashboards. This dashboard does not ask for your Atlas Earth password or login code. You enter your game numbers yourself, and the
                game&apos;s published rates turn them into estimates.
              </p>
              <div className="divide-y divide-[var(--d-line)] rounded-[8px] border border-[var(--d-line)] bg-[var(--d-raised)] px-3 py-1">
                <KeyValue
                  label="Account sync (Firestore)"
                  value={<span className={syncError ? "text-[var(--d-danger)]" : "text-[var(--d-accent)]"}>{syncError ? "Interrupted" : "Live"}</span>}
                />
                <KeyValue label="Last successful sync" value={lastSyncAt ? dateTime(lastSyncAt) : "—"} />
                <KeyValue label="Data source" value="Player-entered" />
              </div>
              {syncError ? (
                <p role="alert" className="flex items-start gap-2 rounded-[8px] border border-[var(--d-line-2)] bg-[var(--d-danger-soft)] px-3 py-2 text-[11.5px] leading-snug text-[var(--d-danger)]">
                  <AlertTriangle className="mt-px size-3.5 shrink-0" /> {syncError}
                </p>
              ) : null}
              <button type="button" onClick={() => window.location.reload()} className={cx(GHOST_BUTTON, "w-full")}>
                <RefreshCw className="size-3.5" /> Reconnect and reload
              </button>
              <p className="flex items-start gap-2 text-[10.5px] leading-snug text-[var(--d-subtle)]">
                <Bell className="mt-px size-3.5 shrink-0" /> Sync errors also appear in Insights and as a notice at the top of the dashboard.
              </p>
            </div>
          </Panel>

          <Panel icon={Target} kicker="Storage" title="How your data is saved">
            <ul className="space-y-2 text-[11.5px] leading-snug text-[var(--d-muted)]">
              <li>Profile, snapshots, events, goals and the daily sheet live under your account only.</li>
              <li>History is append-only. A sync or update never overwrites past snapshots or events.</li>
              <li>Display preferences (theme, currency, layout, notifications) stay in this browser.</li>
            </ul>
          </Panel>
        </div>
      </div>

      <DataNote>Atlas Earth is a trademark of Atlas Reality, Inc. This dashboard is an independent companion tool and is not affiliated with or endorsed by Atlas Reality.</DataNote>
    </div>
  );
}
