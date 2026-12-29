/**
 * The account pages: /signin/ and /signup/. Each one is a centred two-card layout in the app shell: a brand card
 * with a small product preview on the left, and the sign-in form on the right. On success the form sends the
 * player to the Profile page.
 */
import { ArrowLeft, Cloud, History, ShieldCheck } from "lucide-react";
import type { ReactNode } from "react";
import { calculate, type Results } from "../engine";
import type { AppState } from "../models/types";
import { loadProfile, monthLabel, type MonthEntry } from "../storage/profile";
import { formatAmount, formatCount } from "../utilities/money";
import { AppShell, ThemeButton } from "./app-shell";
import { AuthCard } from "./auth-card";
import { CALCULATOR_URL } from "./home";
import { cx } from "./ui";

const Label = ({ children, className }: { children: ReactNode; className?: string }) => (
  <p className={cx("font-mono text-[9.5px] uppercase tracking-[0.16em] text-subtle", className)}>{children}</p>
);

const PERKS: { icon: ReactNode; tone: "accent" | "gold"; title: string; text: string }[] = [
  { icon: <Cloud />, tone: "accent", title: "Saved to your account", text: "Parcels, badges and Atlas Bucks stay with you on every device." },
  { icon: <History />, tone: "gold", title: "A month-by-month log", text: "Log each month and watch how many parcels you add and how rent grows." },
  { icon: <ShieldCheck />, tone: "accent", title: "Private by default", text: "Only your account can read your profile. No ads and no trackers." },
];

/** A small, non-interactive view of the Profile page, using this browser's real parcel count, rent and Atlas Bucks. */
function Preview({ parcels, rentMonth, bucks, entries, example }: { parcels: number; rentMonth: string; bucks: number; entries: MonthEntry[]; example: boolean }) {
  const recent = entries.slice(-8);
  const top = Math.max(1, ...recent.map((e) => e.parcels));
  const last = entries[entries.length - 1];
  const before = entries[entries.length - 2];
  const added = last && before ? last.parcels - before.parcels : null;
  const chip = example
    ? "Example · 150 parcels"
    : added !== null
      ? `${added >= 0 ? "+" : ""}${formatCount(added)} ${Math.abs(added) === 1 ? "parcel" : "parcels"}`
      : entries.length === 1
        ? "1 month logged"
        : "Nothing logged yet";
  const ghost = [36, 50, 44, 58, 52, 68, 62, 80];
  return (
    <div aria-hidden className="relative z-10 mt-8 hidden sm:block">
      <div className="rounded-[12px] border border-line bg-[color-mix(in_oklab,var(--c-surface-solid)_82%,transparent)] p-4 shadow-[0_28px_70px_-34px_rgba(0,0,0,0.75),inset_0_1px_0_var(--c-edge-top)] backdrop-blur-xl">
        <div className="flex items-center justify-between gap-3">
          <Label>Monthly history</Label>
          <span
            className={cx(
              "inline-flex shrink-0 items-center gap-1 rounded-[6px] px-2 py-1 text-[10.5px] font-semibold tabular",
              added !== null && added > 0
                ? "bg-accent-soft text-accent shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--c-accent)_30%,transparent)]"
                : "bg-inset text-muted shadow-[inset_0_0_0_1px_var(--c-line)]",
            )}
          >
            {chip}
          </span>
        </div>
        <div className="mt-3.5 flex h-[72px] items-end gap-1.5">
          {recent.length > 0
            ? recent.map((e, i) => (
                <div key={e.month} className="flex h-full min-w-0 flex-1 flex-col items-center gap-1.5">
                  <div className="flex min-h-0 w-full flex-1 items-end justify-center">
                    <span
                      className={cx(
                        "block w-full max-w-[34px] rounded-t-[4px]",
                        i === recent.length - 1 ? "bg-gradient-to-t from-[var(--c-accent)] to-[var(--c-accent-2)] shadow-[0_0_18px_-4px_var(--c-accent)]" : "bg-[color-mix(in_oklab,var(--c-accent)_32%,transparent)]",
                      )}
                      style={{ height: `${Math.max(4, (e.parcels / top) * 100)}%` }}
                    />
                  </div>
                  <span className="truncate font-mono text-[8px] uppercase tracking-[0.06em] text-subtle">{monthLabel(e.month, true)}</span>
                </div>
              ))
            : ghost.map((height, i) => (
                <div key={i} className="flex h-full min-w-0 flex-1 flex-col items-center gap-1.5">
                  <div className="flex min-h-0 w-full flex-1 items-end justify-center">
                    <span className="block w-full max-w-[34px] rounded-t-[4px] border border-dashed border-line-strong" style={{ height: `${height}%` }} />
                  </div>
                  <span className="font-mono text-[8px] text-subtle">&nbsp;</span>
                </div>
              ))}
        </div>
        <dl className="mt-1 grid grid-cols-3 divide-x divide-line border-t border-line pt-3">
          <div className="min-w-0 pr-3">
            <dt><Label>Parcels</Label></dt>
            <dd className="mt-1 break-all text-[14px] font-semibold tracking-[-0.03em] text-fg tabular sm:text-[15px]">{formatCount(parcels)}</dd>
          </div>
          <div className="min-w-0 px-3">
            <dt><Label>Rent / month</Label></dt>
            <dd className="mt-1 break-all text-[14px] font-semibold tracking-[-0.03em] text-fg tabular sm:text-[15px]">{formatAmount(BigInt(rentMonth))}</dd>
          </div>
          <div className="min-w-0 pl-3">
            <dt><Label>Atlas Bucks</Label></dt>
            <dd className="mt-1 break-all text-[14px] font-semibold tracking-[-0.03em] text-gold tabular sm:text-[15px]">{formatCount(bucks)}</dd>
          </div>
        </dl>
        {example ? <p className="mt-2.5 text-[10.5px] leading-snug text-subtle">Example: 150 parcels at your location's ad boost and +10% passport. Enter your own parcels to see your numbers.</p> : null}
      </div>
    </div>
  );
}

const SAMPLE = { common: 100, rare: 30, epic: 15, legendary: 5 };

export function AuthPage({ mode, state, r, dark, onToggleTheme }: { mode: "signin" | "signup"; state: AppState; r: Results; dark: boolean; onToggleTheme: () => void }) {
  const signup = mode === "signup";
  const example = r.totalParcels === 0;
  // Same example portfolio as the Home page, so the figures match the rest of the site.
  const shown = example ? calculate({ ...state, counts: SAMPLE, badges: 11, boostEnabled: true, boostedHoursPerDay: 24, srbEventsPerMonth: 2 }) : r;
  const entries = loadProfile().entries;
  return (
    <AppShell page="legal" dark={dark} onToggleTheme={onToggleTheme}>
      <main className="w-full pb-16 lg:pb-12">
        <div className="calc-shell calc-shell-full tone-normal">
          <div className="calc-body">
            <div className="mx-auto flex min-h-[calc(100dvh-90px)] w-full max-w-[1120px] flex-col px-4 pb-8 pt-4 sm:px-6 sm:pb-12 sm:pt-6 lg:min-h-dvh lg:px-8">
              <div className="flex items-center justify-between gap-3">
                <a
                  href={CALCULATOR_URL}
                  className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-[6px] bg-inset px-3 text-[12px] font-medium text-muted shadow-[inset_0_0_0_1px_var(--c-line)] transition-colors hover:text-fg hover:shadow-[inset_0_0_0_1px_var(--c-line-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                >
                  <ArrowLeft className="size-3.5" /> Calculator
                </a>
                <ThemeButton dark={dark} onToggleTheme={onToggleTheme} className="lg:hidden" />
              </div>

              <div className="mt-6 grid flex-1 items-center gap-5 sm:mt-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,430px)] lg:gap-9 xl:gap-12">
                {/* The form card. Phones show it first; desktop puts it on the right. */}
                <section className="rc-surface tone-normal order-1 self-center p-5 sm:p-7 lg:order-2 lg:p-8">
                  <Label>{signup ? "New account" : "Welcome back"}</Label>
                  <h1 className="mt-2.5 text-[27px] font-semibold leading-none tracking-[-0.045em] text-fg sm:text-[34px]">{signup ? "Create account" : "Sign in"}</h1>
                  <p className="mt-3 text-[12.5px] leading-relaxed text-muted">
                    {signup
                      ? "Keep your parcels, Atlas Bucks and monthly history on every device."
                      : "Your profile follows you once you sign in. Pick up where you left off."}
                  </p>
                  <div className="mt-6">
                    <AuthCard mode={mode} />
                  </div>
                </section>

                {/* The brand card: headline, points and a sample of the Profile page. Phones show it under the form. */}
                <section className="rc-hero tone-normal order-2 flex flex-col justify-center p-5 sm:p-7 lg:order-1 lg:min-h-[540px] lg:p-9">
                  <div className="relative z-10">
                    <Label className="flex items-center gap-2">
                      <span className="live-dot" /> Your account
                    </Label>
                    <h2 className="mt-4 max-w-[460px] text-[30px] font-semibold leading-[0.98] tracking-[-0.05em] text-fg sm:text-[42px] xl:text-[46px]">
                      Your land, <em className="block italic text-accent">in sync.</em>
                    </h2>
                    <p className="mt-4 max-w-[420px] text-[13px] leading-relaxed text-muted sm:text-[13.5px]">
                      One private profile for your parcels, your Atlas Bucks and your monthly history. Sign in on your phone and your numbers are there too.
                    </p>

                    <Preview parcels={shown.totalParcels} rentMonth={shown.withBoosts.month.toString()} bucks={state.bucksOwned} entries={entries} example={example} />

                    <ul className="mt-7 divide-y divide-line border-y border-line">
                      {PERKS.map((perk) => (
                        <li key={perk.title} className="flex items-start gap-3 py-3.5">
                          <span
                            className={cx(
                              "grid size-8 shrink-0 place-items-center rounded-[6px] [&>svg]:size-4 [&>svg]:stroke-[1.8]",
                              perk.tone === "gold"
                                ? "bg-gold-soft text-gold shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--c-gold)_30%,transparent)]"
                                : "bg-accent-soft text-accent shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--c-accent)_30%,transparent)]",
                            )}
                          >
                            {perk.icon}
                          </span>
                          <div className="min-w-0 flex-1 sm:flex sm:items-baseline sm:justify-between sm:gap-5">
                            <span className="block text-[13px] font-semibold tracking-[-0.01em] text-fg">{perk.title}</span>
                            <span className="mt-0.5 block text-[11.5px] leading-snug text-muted sm:mt-0 sm:max-w-[240px] sm:text-right">{perk.text}</span>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <p className="relative z-10 mt-6 text-[11px] leading-relaxed text-subtle">
                    By continuing you agree to the{" "}
                    <a href="/terms/" className="underline underline-offset-4 transition-colors hover:text-fg">
                      Terms
                    </a>{" "}
                    and{" "}
                    <a href="/privacy/" className="underline underline-offset-4 transition-colors hover:text-fg">
                      Privacy Policy
                    </a>
                    .
                  </p>
                </section>
              </div>

              <p className="mt-6 flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-[11px] text-subtle">
                <span>Your numbers stay in this browser until you sign in.</span>
                <span aria-hidden className="hidden size-1 rounded-[2px] bg-line-strong sm:block" />
                <a href="/privacy/" className="underline underline-offset-4 transition-colors hover:text-fg">
                  Privacy
                </a>
              </p>
            </div>
          </div>
        </div>
      </main>
    </AppShell>
  );
}
