/**
 * The player tracker: a simple spreadsheet for Atlas Earth stats.
 * Sign in with a free account to save the sheet to the cloud, or keep rows in this browser.
 * Every row holds the player's counts; totals and rent per day are worked out from the engine.
 */
import {
  onAuthStateChanged,
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type User,
} from "firebase/auth";
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  Cloud,
  Download,
  Eye,
  EyeOff,
  LoaderCircle,
  Lock,
  LogOut,
  Mail,
  Plus,
  ShieldCheck,
  Table2,
  TrendingUp,
  X,
} from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { PARCELS } from "../config/game";
import { firebaseAuth, firebaseConfigured } from "../firebase";
import type { AppState } from "../models/types";
import { formatAmount, formatCount, formatMultiplier } from "../utilities/money";
import { loadCloudRows, saveCloudRows } from "../tracker/cloud";
import { PlayerDashboard } from "../tracker/dashboard";
import {
  byDateDesc,
  formatDay,
  loadLocalMode,
  loadLocalRows,
  mergeRows,
  rowFromLatest,
  rowFromState,
  rowRentPerDay,
  rowResult,
  rowTotal,
  saveLocalMode,
  saveLocalRows,
  toCsv,
  todayISO,
  type SheetRow,
} from "../tracker/sheet";
import { BUCKS_URL, CALCULATOR_URL, DashboardNav, RATES_URL, SiteFooter } from "./home";
import { Amount, cx } from "./ui";

type AuthMode = "signin" | "create";
type SaveStatus = "idle" | "saving" | "saved" | "error";

const QUIET_BUTTON =
  "inline-flex h-8 items-center justify-center gap-1.5 rounded-[5px] bg-elevated px-3 text-[12px] font-medium text-fg shadow-[inset_0_0_0_1px_var(--c-line)] transition-colors hover:shadow-[inset_0_0_0_1px_var(--c-line-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 disabled:pointer-events-none disabled:opacity-50";

function Label({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cx("font-mono text-[10.5px] uppercase tracking-[0.18em] text-subtle", className)}>{children}</p>;
}

/** Turns Firebase error codes into one plain sentence the player can act on. */
function authMessage(error: unknown): string {
  const code = (error as { code?: string } | null)?.code ?? "";
  switch (code) {
    case "auth/invalid-email":
      return "That email address does not look right.";
    case "auth/missing-password":
      return "Type your password.";
    case "auth/weak-password":
      return "Use at least 6 characters for your password.";
    case "auth/email-already-in-use":
      return "An account already uses this email. Sign in instead.";
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
      return "The email or password is not right.";
    case "auth/too-many-requests":
      return "Too many tries. Wait a minute and try again.";
    case "auth/network-request-failed":
      return "No connection to the account service. Check your internet and try again.";
    case "auth/operation-not-allowed":
      return "Email sign-in is not turned on for this site yet.";
    case "auth/user-disabled":
      return "This account is turned off.";
    case "auth/popup-closed-by-user":
    case "auth/cancelled-popup-request":
      return "The Google window closed before sign-in finished.";
    case "auth/popup-blocked":
      return "The browser blocked the Google window. Allow pop-ups for this site and try again.";
    case "auth/account-exists-with-different-credential":
      return "This email already has an account with another sign-in method. Use that method instead.";
    case "auth/unauthorized-domain":
      return "Google sign-in is not allowed for this web address yet. Add it to the authorized domains in Firebase.";
    default:
      return "Could not finish that. Try again.";
  }
}

function syncMessage(error: unknown): string {
  const code = (error as { code?: string } | null)?.code ?? "";
  if (code === "permission-denied") return "Your sheet could not be saved: the database rules blocked it. Check firestore.rules.";
  if (code === "unavailable") {
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      return "You are offline. Your changes save when the connection is back.";
    }
    return "Could not reach the database. Check that Cloud Firestore is turned on and set up in the Firebase project.";
  }
  return "Your sheet could not be saved. Try again.";
}

/* ------------------------------------------------------------- sign in */

/** The four-colour Google mark. */
function GoogleMark() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="size-[17px]">
      <path fill="#4285F4" d="M23.5 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.47a5.53 5.53 0 0 1-2.4 3.63v3h3.88c2.27-2.09 3.55-5.17 3.55-8.66Z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.96-1.07 7.95-2.9l-3.88-3.01c-1.08.72-2.45 1.15-4.07 1.15-3.13 0-5.78-2.11-6.73-4.96H1.27v3.11A12 12 0 0 0 12 24Z" />
      <path fill="#FBBC05" d="M5.27 14.28A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.56.37-2.28V6.61H1.27A12 12 0 0 0 0 12c0 1.94.46 3.77 1.27 5.39l4-3.11Z" />
      <path fill="#EA4335" d="M12 4.77c1.76 0 3.34.61 4.59 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.27 6.61l4 3.11C6.22 6.88 8.87 4.77 12 4.77Z" />
    </svg>
  );
}

const AUTH_FEATURES = [
  { icon: <Cloud />, title: "Sync on every device", text: "Your sheet saves to your account and loads anywhere." },
  { icon: <ShieldCheck />, title: "Private by design", text: "Only you can read or change your rows." },
  { icon: <TrendingUp />, title: "See your growth", text: "Charts for parcels, Atlas Bucks and rent over time." },
  { icon: <Download />, title: "Export any time", text: "Take your sheet out as a CSV file." },
];

const AUTH_INPUT_WRAP =
  "group flex h-11 items-center rounded-[9px] bg-inset px-3 shadow-[inset_0_0_0_1px_var(--c-line)] transition-shadow duration-200 focus-within:bg-surface-solid focus-within:shadow-[inset_0_0_0_1px_var(--c-accent),0_0_0_4px_var(--c-accent-soft)]";
const AUTH_INPUT =
  "h-full min-w-0 flex-1 bg-transparent text-[13px] text-fg outline-none placeholder:text-subtle/70";

function AuthCard({ onLocal }: { onLocal: () => void }) {
  const [mode, setMode] = useState<AuthMode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setError(null);
    setNotice(null);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const auth = firebaseAuth();
    if (!auth) return;
    const mail = email.trim();
    if (!mail) return setError("Type your email address.");
    if (!password) return setError("Type your password.");
    if (mode === "create" && password.length < 6) return setError("Use at least 6 characters for your password.");
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      if (mode === "create") await createUserWithEmailAndPassword(auth, mail, password);
      else await signInWithEmailAndPassword(auth, mail, password);
      // The signed-in view takes over through onAuthStateChanged.
    } catch (err) {
      setError(authMessage(err));
      setBusy(false);
    }
  };

  const reset = async () => {
    const auth = firebaseAuth();
    const mail = email.trim();
    if (!auth) return;
    if (!mail) return setError("Type your email address first, then select Forgot password.");
    setBusy(true);
    setError(null);
    try {
      await sendPasswordResetEmail(auth, mail);
      setNotice("Password reset email sent. Check your inbox.");
    } catch (err) {
      setError(authMessage(err));
    } finally {
      setBusy(false);
    }
  };

  /* Google Sign-In: a Google window opens, the player picks an account, and the signed-in view takes over. */
  const google = async () => {
    const auth = firebaseAuth();
    if (!auth) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" });
      await signInWithPopup(auth, provider);
    } catch (err) {
      setError(authMessage(err));
      setBusy(false);
    }
  };

  return (
    <div className="calc-card hero tone-normal overflow-hidden rounded-[18px] shadow-[0_40px_90px_-50px_rgba(0,0,0,0.9)]">
      <div className="grid lg:grid-cols-[1.02fr_minmax(0,0.98fr)]">
        {/* Brand panel */}
        <div className="relative flex flex-col justify-between gap-8 p-7 sm:p-9 lg:p-11">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full bg-elevated/70 px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.16em] text-fg shadow-[inset_0_0_0_1px_var(--c-line-strong)] backdrop-blur">
              <span className="live-dot" /> Player dashboard
            </span>
            <h2 className="mt-6 text-[30px] font-semibold leading-[0.98] tracking-[-0.045em] text-fg sm:text-[38px] lg:text-[42px]">
              Keep your stats
              <br />
              <span className="tone-normal tone-text">in one place.</span>
            </h2>
            <p className="mt-4 max-w-[40ch] text-[13.5px] leading-relaxed text-muted">
              Sign in or make a free account. Your sheet saves to your account and loads on every device.
            </p>

            <ul className="mt-8 hidden gap-4 lg:grid">
              {AUTH_FEATURES.map((feature) => (
                <li key={feature.title} className="flex items-start gap-3.5">
                  <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-[8px] bg-elevated text-accent shadow-[inset_0_0_0_1px_var(--c-line)] [&>svg]:size-[15px] [&>svg]:stroke-[1.8]">
                    {feature.icon}
                  </span>
                  <div className="min-w-0">
                    <p className="text-[13px] font-semibold tracking-[-0.01em] text-fg">{feature.title}</p>
                    <p className="mt-0.5 text-[12px] leading-snug text-muted">{feature.text}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
          <p className="hidden font-mono text-[9.5px] uppercase tracking-[0.16em] text-subtle lg:block">
            Private by default · Free to use
          </p>
        </div>

        {/* Form panel */}
        <div className="relative border-t border-line bg-[color-mix(in_oklab,var(--c-canvas)_38%,var(--c-surface-solid))] p-6 sm:p-8 lg:border-l lg:border-t-0 lg:p-10">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="eyebrow">{mode === "create" ? "New account" : "Welcome back"}</p>
              <h3 className="mt-1.5 text-[21px] font-semibold leading-tight tracking-[-0.03em] text-fg sm:text-[23px]">
                {mode === "create" ? "Create your account" : "Sign in to your tracker"}
              </h3>
            </div>
            <span className="hidden size-9 shrink-0 place-items-center rounded-full bg-accent-soft text-accent shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--c-accent)_30%,transparent)] sm:grid">
              <Lock className="size-4" strokeWidth={1.8} />
            </span>
          </div>

          {firebaseConfigured ? (
            <>
              <button
                type="button"
                onClick={google}
                disabled={busy}
                className="mt-6 inline-flex h-11 w-full items-center justify-center gap-2.5 rounded-[9px] bg-surface-solid px-4 text-[13px] font-semibold text-fg shadow-[inset_0_0_0_1px_var(--c-line-strong),inset_0_1px_0_rgba(255,255,255,0.07),0_10px_24px_-16px_rgba(0,0,0,0.9)] transition-all duration-200 hover:-translate-y-px hover:bg-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 active:translate-y-0 disabled:pointer-events-none disabled:opacity-60"
              >
                {busy ? <LoaderCircle className="size-4 animate-spin" /> : <GoogleMark />}
                Continue with Google
              </button>

              <div className="my-5 flex items-center gap-3">
                <span className="hairline flex-1" />
                <span className="font-mono text-[9.5px] uppercase tracking-[0.14em] text-subtle">or use email</span>
                <span className="hairline flex-1" />
              </div>

              <div
                className="relative grid grid-cols-2 rounded-[10px] bg-inset p-1 shadow-[inset_0_0_0_1px_var(--c-line)]"
                role="tablist"
                aria-label="Account action"
              >
                <span
                  aria-hidden
                  className={cx(
                    "absolute bottom-1 left-1 top-1 w-[calc(50%-4px)] rounded-[7px] bg-surface-solid shadow-[0_1px_3px_rgba(0,0,0,0.22),inset_0_0_0_1px_var(--c-line-strong)] transition-transform duration-300 ease-[cubic-bezier(0.3,0.8,0.3,1)]",
                    mode === "create" ? "translate-x-full" : "translate-x-0",
                  )}
                />
                {(
                  [
                    { id: "signin", label: "Sign in" },
                    { id: "create", label: "Create account" },
                  ] as { id: AuthMode; label: string }[]
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={mode === tab.id}
                    onClick={() => switchMode(tab.id)}
                    className={cx(
                      "relative z-10 h-9 rounded-[7px] text-[12.5px] font-semibold transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40",
                      mode === tab.id ? "text-fg" : "text-muted hover:text-fg",
                    )}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <form onSubmit={submit} className="mt-5 space-y-4" noValidate>
                <div>
                  <label htmlFor="tracker-email" className="mb-1.5 block text-[12px] font-medium text-fg">
                    Email
                  </label>
                  <div className={AUTH_INPUT_WRAP}>
                    <Mail className="mr-2.5 size-4 shrink-0 text-subtle transition-colors group-focus-within:text-accent" strokeWidth={1.8} />
                    <input
                      id="tracker-email"
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className={AUTH_INPUT}
                    />
                  </div>
                </div>
                <div>
                  <div className="mb-1.5 flex items-center justify-between gap-3">
                    <label htmlFor="tracker-password" className="block text-[12px] font-medium text-fg">
                      Password
                    </label>
                    {mode === "signin" ? (
                      <button
                        type="button"
                        onClick={reset}
                        disabled={busy}
                        className="rounded-[4px] text-[11.5px] font-medium text-muted transition-colors hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 disabled:pointer-events-none disabled:opacity-50"
                      >
                        Forgot password?
                      </button>
                    ) : null}
                  </div>
                  <div className={AUTH_INPUT_WRAP}>
                    <Lock className="mr-2.5 size-4 shrink-0 text-subtle transition-colors group-focus-within:text-accent" strokeWidth={1.8} />
                    <input
                      id="tracker-password"
                      type={showPassword ? "text" : "password"}
                      autoComplete={mode === "create" ? "new-password" : "current-password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={mode === "create" ? "At least 6 characters" : "Your password"}
                      className={AUTH_INPUT}
                    />
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={() => setShowPassword((value) => !value)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      className="ml-2 grid size-7 shrink-0 place-items-center rounded-[6px] text-subtle transition-colors hover:bg-elevated hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                    >
                      {showPassword ? <EyeOff className="size-4" strokeWidth={1.8} /> : <Eye className="size-4" strokeWidth={1.8} />}
                    </button>
                  </div>
                </div>

                {error ? (
                  <p
                    role="alert"
                    className="flex items-start gap-2 rounded-[9px] bg-[color-mix(in_oklab,var(--c-warn,#e5484d)_12%,transparent)] px-3 py-2.5 text-[12px] leading-snug text-warn shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--c-warn)_28%,transparent)]"
                  >
                    <AlertCircle className="mt-px size-3.5 shrink-0" strokeWidth={2} />
                    <span>{error}</span>
                  </p>
                ) : null}
                {notice ? (
                  <p
                    role="status"
                    className="flex items-start gap-2 rounded-[9px] bg-accent-soft px-3 py-2.5 text-[12px] leading-snug text-accent shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--c-accent)_28%,transparent)]"
                  >
                    <CheckCircle2 className="mt-px size-3.5 shrink-0" strokeWidth={2} />
                    <span>{notice}</span>
                  </p>
                ) : null}

                <button
                  type="submit"
                  disabled={busy}
                  className="tone-normal group inline-flex h-11 w-full items-center justify-center gap-2 rounded-[9px] bg-gradient-to-r from-[var(--tone)] to-[var(--tone-2)] text-[13.5px] font-semibold text-on-tone shadow-[0_14px_30px_-14px_var(--tone),inset_0_1px_0_rgba(255,255,255,0.28)] transition-all duration-200 hover:brightness-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 active:scale-[0.995] disabled:pointer-events-none disabled:opacity-60"
                >
                  {busy ? <LoaderCircle className="size-4 animate-spin" /> : null}
                  {mode === "create" ? "Create account" : "Sign in"}
                  {!busy ? <ArrowRight className="size-4 transition-transform duration-200 group-hover:translate-x-0.5" strokeWidth={2.2} /> : null}
                </button>
              </form>

              {mode === "create" ? (
                <p className="mt-3 text-[11.5px] leading-snug text-subtle">Your data is tied to this email. Use an email you check.</p>
              ) : null}
            </>
          ) : (
            <div className="mt-6 rounded-[10px] bg-inset px-4 py-3.5 text-[12px] leading-relaxed text-muted shadow-[inset_0_0_0_1px_var(--c-line)]">
              <p className="font-semibold text-fg">Accounts are not ready on this site yet.</p>
              <p className="mt-1">The site owner needs to add the Firebase keys. Until then, you can use the tracker in this browser.</p>
            </div>
          )}

          <button
            type="button"
            onClick={onLocal}
            className="mt-6 inline-flex h-10 w-full items-center justify-center gap-2 rounded-[9px] bg-transparent px-3 text-[12px] font-medium text-muted transition-colors duration-200 hover:bg-elevated hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
          >
            Use without an account · saves in this browser
          </button>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------- sheet */

function NumberCell({ value, label, onChange }: { value: number; label: string; onChange: (next: number) => void }) {
  return (
    <input
      type="text"
      inputMode="numeric"
      value={value === 0 ? "" : String(value)}
      placeholder="0"
      aria-label={label}
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => {
        const digits = e.target.value.replace(/[^\d]/g, "");
        onChange(Math.min(1_000_000_000, Number(digits || 0)));
      }}
      className="tabular h-10 w-full min-w-[64px] bg-transparent px-2.5 text-right text-[12.5px] font-medium text-fg outline-none placeholder:text-subtle/60 focus:bg-accent-soft focus:shadow-[inset_0_0_0_1.5px_var(--c-accent)]"
    />
  );
}

const TH =
  "sticky top-0 z-10 whitespace-nowrap border-b border-line bg-[var(--c-surface-solid)] px-2.5 py-2 text-left font-mono text-[9.5px] font-medium uppercase tracking-[0.12em] text-subtle";

function SheetTable({
  rows,
  state,
  dark,
  onChange,
  onDelete,
}: {
  rows: SheetRow[];
  state: AppState;
  dark: boolean;
  onChange: (id: string, patch: Partial<SheetRow>) => void;
  onDelete: (id: string) => void;
}) {
  const computed = useMemo(() => {
    const map = new Map<string, { total: number; rent: string }>();
    for (const row of rows) map.set(row.id, { total: rowTotal(row), rent: rowRentPerDay(row, state) });
    return map;
  }, [rows, state]);

  return (
    <div className="max-h-[62vh] overflow-auto overscroll-contain">
      <table className="w-full min-w-[1080px] border-separate border-spacing-0 text-left">
        <thead>
          <tr>
            <th scope="col" className={cx(TH, "w-11 border-r text-center")}>
              #
            </th>
            <th scope="col" className={TH}>
              Date
            </th>
            <th scope="col" className={cx(TH, "text-right")}>
              Common
            </th>
            <th scope="col" className={cx(TH, "text-right")}>
              Rare
            </th>
            <th scope="col" className={cx(TH, "text-right")}>
              Epic
            </th>
            <th scope="col" className={cx(TH, "text-right")}>
              Legendary
            </th>
            <th scope="col" className={cx(TH, "text-right")}>
              Badges
            </th>
            <th scope="col" className={cx(TH, "text-right")}>
              Atlas Bucks
            </th>
            <th scope="col" className={cx(TH, "text-right text-accent")}>
              Total
            </th>
            <th scope="col" className={cx(TH, "text-right text-accent")}>
              Rent / day
            </th>
            <th scope="col" className={TH}>
              Note
            </th>
            <th scope="col" className={cx(TH, "w-10 border-l")}>
              <span className="sr-only">Remove row</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={12} className="border-b border-line px-4 py-10 text-center text-[12.5px] text-muted">
                No rows yet. Select <span className="font-semibold text-fg">Add row</span> to log your numbers for today.
              </td>
            </tr>
          ) : null}
          {rows.map((row, index) => {
            const calc = computed.get(row.id);
            const day = formatDay(row.date);
            const last = index === rows.length - 1;
            const cell = cx("border-r border-line p-0", !last && "border-b");
            return (
              <tr key={row.id} className="group hover:bg-elevated/40">
                <td className={cx(cell, "border-l bg-inset/40 text-center font-mono text-[10px] text-subtle tabular")}>{index + 1}</td>
                <td className={cell}>
                  <input
                    type="date"
                    aria-label={`Date for row ${index + 1}`}
                    value={row.date}
                    onChange={(e) => onChange(row.id, { date: e.target.value || todayISO() })}
                    style={{ colorScheme: dark ? "dark" : "light" }}
                    className="h-10 w-full min-w-[138px] bg-transparent px-2.5 text-[12.5px] font-medium text-fg outline-none focus:bg-accent-soft focus:shadow-[inset_0_0_0_1.5px_var(--c-accent)]"
                  />
                </td>
                <td className={cell}>
                  <NumberCell value={row.common} label={`Common parcels, ${day}`} onChange={(n) => onChange(row.id, { common: n })} />
                </td>
                <td className={cell}>
                  <NumberCell value={row.rare} label={`Rare parcels, ${day}`} onChange={(n) => onChange(row.id, { rare: n })} />
                </td>
                <td className={cell}>
                  <NumberCell value={row.epic} label={`Epic parcels, ${day}`} onChange={(n) => onChange(row.id, { epic: n })} />
                </td>
                <td className={cell}>
                  <NumberCell value={row.legendary} label={`Legendary parcels, ${day}`} onChange={(n) => onChange(row.id, { legendary: n })} />
                </td>
                <td className={cell}>
                  <NumberCell value={row.badges} label={`Passport badges, ${day}`} onChange={(n) => onChange(row.id, { badges: n })} />
                </td>
                <td className={cell}>
                  <NumberCell value={row.balance} label={`Atlas Bucks balance, ${day}`} onChange={(n) => onChange(row.id, { balance: n })} />
                </td>
                <td className={cx(cell, "bg-inset/40 px-2.5 py-2 text-right text-[12.5px] font-semibold text-fg tabular")}>
                  {formatCount(calc?.total ?? 0)}
                </td>
                <td className={cx(cell, "bg-inset/40 px-2.5 py-2 text-right text-[12.5px] font-semibold text-accent tabular")}>
                  {calc?.rent ?? "—"}
                </td>
                <td className={cell}>
                  <input
                    type="text"
                    value={row.note}
                    maxLength={280}
                    placeholder="Add a note"
                    aria-label={`Note for ${day}`}
                    onChange={(e) => onChange(row.id, { note: e.target.value })}
                    className="h-10 w-full min-w-[160px] bg-transparent px-2.5 text-[12.5px] text-fg outline-none placeholder:text-subtle/60 focus:bg-accent-soft focus:shadow-[inset_0_0_0_1.5px_var(--c-accent)]"
                  />
                </td>
                <td className={cx(cell, "border-r-0 text-center")}>
                  <button
                    type="button"
                    onClick={() => onDelete(row.id)}
                    aria-label={`Remove row ${index + 1}, ${day}`}
                    title="Remove row"
                    className="mx-auto grid size-7 place-items-center rounded-[4px] text-subtle transition-colors hover:bg-elevated hover:text-warn focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                  >
                    <X className="size-3.5" />
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/* ------------------------------------------------------------- charts and cards */

/** A simple line chart of one value over time, built from the sheet rows. */
function TrendChart({
  title,
  points,
  color,
  unit,
}: {
  title: string;
  points: { date: string; value: number }[];
  color: string;
  unit: string;
}) {
  const gid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const first = points[0];
  const last = points[points.length - 1];
  const hasTrend = points.length >= 2;
  const delta = hasTrend ? last.value - first.value : 0;
  const W = 300;
  const H = 100;
  const values = points.map((p) => p.value);
  const lo = hasTrend ? Math.min(...values) : 0;
  const hi = hasTrend ? Math.max(...values) : 0;
  const span = hi - lo || 1;
  const coords = points.map((p, i) => ({
    x: points.length === 1 ? W / 2 : (i / (points.length - 1)) * W,
    y: H - 6 - ((p.value - lo) / span) * (H - 12),
  }));
  const line = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(" ");
  const area = coords.length > 0 ? `${coords[0].x.toFixed(1)},${H} ${line} ${coords[coords.length - 1].x.toFixed(1)},${H}` : "";

  return (
    <div className="calc-card flex flex-col overflow-hidden">
      <header className="flex items-center justify-between gap-3 border-b border-line px-4 py-3 sm:px-5">
        <Label>{title}</Label>
        {hasTrend ? (
          <span
            className={cx(
              "rounded-[4px] px-2 py-0.5 font-mono text-[9.5px] uppercase tracking-[0.1em] tabular",
              delta > 0 ? "bg-accent-soft text-accent" : "bg-elevated text-muted",
            )}
          >
            {delta > 0 ? "+" : delta < 0 ? "−" : ""}
            {formatCount(Math.abs(delta))} {unit}
          </span>
        ) : null}
      </header>
      <div className="px-4 py-4 sm:px-5">
        {hasTrend ? (
          <>
            <div className="flex items-center justify-between font-mono text-[9px] uppercase tracking-[0.12em] text-subtle tabular">
              <span>High {formatCount(hi)}</span>
              <span>Low {formatCount(lo)}</span>
            </div>
            <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="mt-2 h-[128px] w-full" role="img" aria-label={`${title} chart`}>
              <defs>
                <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={color} stopOpacity="0.28" />
                  <stop offset="100%" stopColor={color} stopOpacity="0" />
                </linearGradient>
              </defs>
              {[0.25, 0.5, 0.75].map((f) => (
                <line key={f} x1="0" x2={W} y1={H * f} y2={H * f} stroke="var(--c-line)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
              ))}
              <polygon points={area} fill={`url(#${gid})`} />
              <polyline points={line} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
            </svg>
            <div className="mt-2 flex items-center justify-between font-mono text-[9px] uppercase tracking-[0.12em] text-subtle">
              <span>{formatDay(first.date)}</span>
              <span>{formatDay(last.date)}</span>
            </div>
          </>
        ) : (
          <div className="grid h-[160px] place-items-center rounded-[8px] bg-inset px-4 text-center text-[11.5px] leading-snug text-subtle shadow-[inset_0_0_0_1px_var(--c-line)]">
            {points.length === 1 ? "Log one more row to see the trend." : "Your trend shows here after your first rows."}
          </div>
        )}
      </div>
    </div>
  );
}

/** The answer card: latest daily rent in big figures, then a band with your latest counts. */
function HeroCard({ row, result, since }: { row?: SheetRow; result: ReturnType<typeof rowResult> | null; since: string | null }) {
  const cells: { label: string; value: string; color?: string }[] = row
    ? [
        ...PARCELS.map((parcel) => ({ label: parcel.label, value: formatCount(row[parcel.id]), color: parcel.color })),
        { label: "Badges", value: formatCount(row.badges) },
        { label: "Atlas Bucks", value: formatCount(row.balance) },
      ]
    : [
        ...PARCELS.map((parcel) => ({ label: parcel.label, value: "0", color: parcel.color })),
        { label: "Badges", value: "0" },
        { label: "Atlas Bucks", value: "0" },
      ];
  const boostNote = row && result
    ? `At ${formatMultiplier(result.regular.multiplier)}${result.passport > 0 ? ` and +${result.passport}% passport` : ", no passport bonus"}, ad boost on.`
    : "Log your first row to see your numbers.";
  return (
    <div className="calc-card hero tone-normal overflow-hidden">
      <div className="p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="inline-flex items-center gap-2">
            <span className="live-dot" />
            <Label className="text-muted">Estimated rent a day</Label>
          </span>
          <Label>{row ? `Latest row · ${formatDay(row.date)}` : "No rows yet"}</Label>
        </div>
        <p className="mt-5 break-all text-[40px] font-semibold leading-[0.95] tracking-[-0.05em] text-fg sm:text-[52px]">
          {row && result ? (
            <Amount
              value={formatAmount(result.withBoosts.day)}
              prefixClass="mr-[0.04em] inline-block -translate-y-[0.44em] text-[0.44em] font-medium tracking-normal text-muted"
              dimClass="text-subtle"
            />
          ) : (
            "—"
          )}
        </p>
        <p className="mt-3 text-[12.5px] text-muted">{boostNote}</p>

        <div className="mt-5 grid grid-cols-3 gap-px overflow-hidden rounded-[8px] bg-[var(--c-line)] shadow-[inset_0_0_0_1px_var(--c-line)] sm:grid-cols-6">
          {cells.map((cell) => (
            <div key={cell.label} className="min-w-0 bg-[var(--c-surface-solid)] px-3.5 py-3">
              <p className="flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.14em] text-subtle">
                {cell.color ? <span className="size-1.5 shrink-0 rounded-[1px]" style={{ background: cell.color }} /> : null}
                {cell.label}
              </p>
              <p className="mt-1.5 text-[16px] font-semibold leading-none tracking-[-0.02em] text-fg tabular">{cell.value}</p>
            </div>
          ))}
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
          <p className="text-[11.5px] text-subtle">{since ?? "Your first row is the start of your record."}</p>
          <a href={CALCULATOR_URL} className="group inline-flex items-center gap-1.5 text-[12px] font-semibold text-accent">
            Open the rent calculator <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
          </a>
        </div>
      </div>
    </div>
  );
}

/** The sidebar card that compares your latest row with your first one. */
function GrowthCard({ items, hasCompare }: { items: { label: string; value: string; delta: string | null }[]; hasCompare: boolean }) {
  return (
    <div className="calc-card overflow-hidden">
      <header className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
        <Label>Since your first row</Label>
        {hasCompare ? <span className="font-mono text-[9.5px] uppercase tracking-[0.1em] text-subtle">Change</span> : null}
      </header>
      <ul className="divide-y divide-line">
        {items.map((item) => (
          <li key={item.label} className="flex items-center justify-between gap-3 px-5 py-3">
            <div className="min-w-0">
              <p className="text-[12px] font-medium text-muted">{item.label}</p>
              <p className="mt-1 break-all text-[15px] font-semibold leading-none tracking-[-0.02em] text-fg tabular">{item.value}</p>
            </div>
            {item.delta ? (
              <span
                className={cx(
                  "shrink-0 rounded-[4px] px-2 py-0.5 font-mono text-[9.5px] font-semibold uppercase tracking-[0.08em] tabular",
                  item.delta.startsWith("+") ? "bg-accent-soft text-accent" : "bg-elevated text-muted",
                )}
              >
                {item.delta}
              </span>
            ) : null}
          </li>
        ))}
      </ul>
      {!hasCompare ? <p className="border-t border-line px-5 py-2.5 text-[11px] text-subtle">Add a second row to compare.</p> : null}
    </div>
  );
}

/* ------------------------------------------------------------- page */

function SheetCard({
  title,
  rows,
  state,
  dark,
  status,
  statusText,
  syncError,
  onExport,
  onAdd,
  onChange,
  onDelete,
}: {
  title: string;
  rows: SheetRow[];
  state: AppState;
  dark: boolean;
  status: SaveStatus;
  statusText: string;
  syncError: string | null;
  onExport: () => void;
  onAdd: () => void;
  onChange: (id: string, patch: Partial<SheetRow>) => void;
  onDelete: (id: string) => void;
}) {
  return (
    <div className="dash-card overflow-hidden">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3.5 sm:px-5">
        <div className="flex flex-wrap items-center gap-2.5">
          <Label>{title}</Label>
          <span className="rounded-[4px] bg-inset px-2 py-0.5 font-mono text-[9.5px] uppercase tracking-[0.1em] text-muted tabular shadow-[inset_0_0_0_1px_var(--c-line)]">
            {formatCount(rows.length)} {rows.length === 1 ? "row" : "rows"}
          </span>
          <span
            className={cx(
              "inline-flex items-center gap-1.5 font-mono text-[9.5px] uppercase tracking-[0.1em]",
              status === "error" ? "text-warn" : status === "saving" ? "text-muted" : "text-subtle",
            )}
          >
            {status === "saving" ? <LoaderCircle className="size-3 animate-spin" /> : status === "error" ? null : <Check className="size-3" />}
            {statusText}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={onExport} disabled={rows.length === 0} className={QUIET_BUTTON}>
            <Download className="size-3.5" /> Export CSV
          </button>
          <button
            type="button"
            onClick={onAdd}
            className="inline-flex h-8 items-center justify-center gap-1.5 rounded-[5px] bg-gradient-to-r from-[var(--c-accent)] to-[var(--c-accent-2)] px-3 text-[12px] font-semibold text-on-tone transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
          >
            <Plus className="size-3.5" strokeWidth={2.4} /> Add row
          </button>
        </div>
      </header>
      {syncError ? (
        <p role="alert" className="border-b border-line bg-inset px-4 py-2.5 text-[11.5px] leading-snug text-warn sm:px-5">
          {syncError}
        </p>
      ) : null}
      <SheetTable rows={rows} state={state} dark={dark} onChange={onChange} onDelete={onDelete} />
      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-2.5 text-[11px] text-subtle sm:px-5">
        <span>
          New rows start with your last row's numbers. <span className="text-accent">Total</span> and{" "}
          <span className="text-accent">Rent / day</span> work themselves out.
        </span>
        <span className="whitespace-nowrap font-mono text-[9.5px] uppercase tracking-[0.1em]">Scroll sideways for more</span>
      </footer>
    </div>
  );
}

export function TrackerPage({ state, dark, onToggleTheme }: { state: AppState; dark: boolean; onToggleTheme: () => void }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(!firebaseConfigured);
  const [localMode, setLocalMode] = useState(() => loadLocalMode());
  const [rows, setRows] = useState<SheetRow[]>(() => loadLocalRows());
  const [status, setStatus] = useState<SaveStatus>("idle");
  const [syncError, setSyncError] = useState<string | null>(null);
  const syncedUser = useRef<string | null>(null);

  /* Remember the choice to use the tracker in this browser, so a reload keeps the sheet open. */
  useEffect(() => {
    if (!user) saveLocalMode(localMode);
  }, [localMode, user]);

  /* Follow the account: signed out, signed in, or signed out again. */
  useEffect(() => {
    const auth = firebaseAuth();
    if (!auth) return;
    return onAuthStateChanged(auth, (next) => {
      setUser(next);
      setAuthReady(true);
      setSyncError(null);
      if (!next) {
        syncedUser.current = null;
        setStatus("idle");
        setRows(loadLocalRows());
        return;
      }
      saveLocalMode(false);
      setLocalMode(false);
      syncedUser.current = null;
      setStatus("saving");
      (async () => {
        try {
          const cloud = await loadCloudRows(next.uid);
          const local = loadLocalRows();
          const merged = mergeRows(cloud ?? [], local);
          setRows(merged);
          if (!cloud || merged.length !== cloud.length) await saveCloudRows(next.uid, merged);
          if (local.length > 0) saveLocalRows([]);
          syncedUser.current = next.uid;
          setStatus("saved");
        } catch (err) {
          setStatus("error");
          setSyncError(syncMessage(err));
          // Let the player keep working even if the cloud is down; the next change tries to save again.
          syncedUser.current = next.uid;
        }
      })();
    });
  }, []);

  /* Save on change: to the account when signed in, or to this browser. */
  useEffect(() => {
    if (!user) {
      if (localMode) {
        saveLocalRows(rows);
        setStatus("saved");
      }
      return;
    }
    if (syncedUser.current !== user.uid) return;
    setStatus("saving");
    const timer = window.setTimeout(() => {
      saveCloudRows(user.uid, rows)
        .then(() => {
          setStatus("saved");
          setSyncError(null);
        })
        .catch((err) => {
          setStatus("error");
          setSyncError(syncMessage(err));
        });
    }, 700);
    return () => window.clearTimeout(timer);
  }, [rows, user, localMode]);

  /* Oldest first, so the charts read left to right. */
  const ordered = useMemo(() => [...rows].sort((a, b) => a.date.localeCompare(b.date)), [rows]);
  const newest = ordered[ordered.length - 1];
  const oldest = ordered[0];
  const daysLogged = useMemo(() => new Set(rows.map((r) => r.date)).size, [rows]);
  const hasCompare = ordered.length >= 2;

  const signed = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${formatCount(Math.abs(n))}`;

  const newestResult = useMemo(() => (newest ? rowResult(newest, state) : null), [newest, state]);
  const oldestResult = useMemo(() => (hasCompare && oldest ? rowResult(oldest, state) : null), [hasCompare, oldest, state]);
  const rentPct =
    newestResult && oldestResult && oldestResult.withBoosts.day > 0n
      ? (Number(newestResult.withBoosts.day - oldestResult.withBoosts.day) / Number(oldestResult.withBoosts.day)) * 100
      : null;
  const since =
    hasCompare && newest && oldest
      ? `${signed(rowTotal(newest) - rowTotal(oldest))} parcels and ${signed(newest.balance - oldest.balance)} AB since your first row.`
      : null;
  const growth = [
    {
      label: "Total parcels",
      value: newest ? formatCount(rowTotal(newest)) : "—",
      delta: hasCompare && newest && oldest ? signed(rowTotal(newest) - rowTotal(oldest)) : null,
    },
    {
      label: "Atlas Bucks",
      value: newest ? formatCount(newest.balance) : "—",
      delta: hasCompare && newest && oldest ? `${signed(newest.balance - oldest.balance)} AB` : null,
    },
    {
      label: "Passport badges",
      value: newest ? formatCount(newest.badges) : "—",
      delta: hasCompare && newest && oldest ? signed(newest.badges - oldest.badges) : null,
    },
    {
      label: "Rent a day",
      value: newestResult ? formatAmount(newestResult.withBoosts.day) : "—",
      delta: rentPct === null ? null : `${rentPct >= 0 ? "+" : "−"}${Math.abs(rentPct).toFixed(1)}%`,
    },
  ];
  const parcelPoints = useMemo(() => ordered.map((row) => ({ date: row.date, value: rowTotal(row) })), [ordered]);
  const bucksPoints = useMemo(() => ordered.map((row) => ({ date: row.date, value: row.balance })), [ordered]);

  const addRow = () => {
    setRows((prev) => {
      const latest = [...prev].sort(byDateDesc)[0];
      return [latest ? rowFromLatest(latest) : rowFromState(state), ...prev];
    });
  };

  const changeRow = (id: string, patch: Partial<SheetRow>) => {
    setRows((prev) => prev.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  };

  const removeRow = (id: string) => {
    setRows((prev) => prev.filter((row) => row.id !== id));
  };

  const exportCsv = () => {
    const blob = new Blob([`\uFEFF${toCsv(rows, state)}`], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `atlas-earth-tracker-${todayISO()}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const signOutNow = () => {
    const auth = firebaseAuth();
    if (auth) void signOut(auth);
  };

  const view: "loading" | "auth" | "app" = !authReady && firebaseConfigured ? "loading" : user || localMode ? "app" : "auth";

  const statusText =
    status === "saving" ? "Saving…" : status === "error" ? "Not saved" : user ? "Saved to account" : "Saved in browser";

  return (
    <div className="min-h-screen">
      <main className="w-full pb-16">
        <div className="calc-shell calc-shell-full tone-normal">
          <DashboardNav page="tracker" dark={dark} onToggleTheme={onToggleTheme} />

          {/* The sign-in screen keeps only the site nav: it hides the tracker page header. */}
          <header className={cx("mx-auto flex w-full max-w-[1320px] flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6", (view === "auth" || Boolean(user)) && "hidden")}>
            <div className="flex min-w-0 items-center gap-3.5">
              <span className="grid size-10 shrink-0 place-items-center rounded-[8px] bg-accent-soft text-accent shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--c-accent)_30%,transparent)]">
                <Table2 className="size-[18px]" strokeWidth={1.8} />
              </span>
              <div className="min-w-0">
                <Label>Atlas Earth dashboard</Label>
                <h1 className="mt-1 text-[22px] font-semibold leading-none tracking-[-0.035em] text-fg sm:text-[26px]">Everything you own, in one view</h1>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex h-9 items-center gap-1.5 rounded-[6px] bg-inset px-3 text-[12px] text-muted shadow-[inset_0_0_0_1px_var(--c-line)] tabular">
                <span className="font-semibold text-fg">{formatCount(rows.length)}</span> {rows.length === 1 ? "row" : "rows"}
              </span>
              {daysLogged > 0 ? (
                <span className="hidden h-9 items-center gap-1.5 rounded-[6px] bg-inset px-3 text-[12px] text-muted shadow-[inset_0_0_0_1px_var(--c-line)] tabular sm:inline-flex">
                  <span className="font-semibold text-fg">{formatCount(daysLogged)}</span> {daysLogged === 1 ? "day" : "days"}
                </span>
              ) : null}
              {user ? (
                <>
                  <span className="hidden h-9 max-w-[230px] items-center gap-2 truncate rounded-[6px] bg-inset px-3 text-[12px] text-muted shadow-[inset_0_0_0_1px_var(--c-line)] md:inline-flex">
                    <span className="size-1.5 shrink-0 rounded-[6px] bg-accent" />
                    <span className="truncate">{user.email}</span>
                  </span>
                  <button type="button" onClick={signOutNow} className={cx(QUIET_BUTTON, "hidden sm:inline-flex")}>
                    <LogOut className="size-3.5" /> Sign out
                  </button>
                </>
              ) : null}
            </div>
          </header>

          <div className="calc-body border-t border-line">
            {view === "loading" ? (
              <div className="mx-auto flex w-full max-w-[1320px] items-center justify-center gap-2 px-4 py-20 text-[12.5px] text-muted sm:px-6">
                <LoaderCircle className="size-4 animate-spin" /> Checking your account…
              </div>
            ) : view === "auth" ? (
              <div className="mx-auto w-full max-w-[1000px] px-4 py-8 sm:px-6 sm:py-12">
                <AuthCard onLocal={() => setLocalMode(true)} />
              </div>
            ) : user ? (
              <div className="w-full">
                <PlayerDashboard uid={user.uid} email={user.email ?? ""} state={state} rows={rows} onSignOut={signOutNow} dark={dark} onToggleTheme={onToggleTheme}>
                  <SheetCard
                    title="Daily sheet"
                    rows={rows}
                    state={state}
                    dark={dark}
                    status={status}
                    statusText={statusText}
                    syncError={syncError}
                    onExport={exportCsv}
                    onAdd={addRow}
                    onChange={changeRow}
                    onDelete={removeRow}
                  />
                </PlayerDashboard>
              </div>
            ) : (
              <div className="mx-auto grid w-full max-w-[1320px] grid-cols-1 gap-4 px-4 py-4 sm:px-6 sm:py-5 lg:grid-cols-[300px_minmax(0,1fr)] lg:items-start">
                <div className="min-w-0 space-y-4 lg:col-start-2 lg:row-start-1">
                  <HeroCard row={newest} result={newestResult} since={since} />

                  <div className="grid gap-4 xl:grid-cols-2">
                    <TrendChart title="Parcels over time" points={parcelPoints} color="var(--c-accent)" unit="parcels" />
                    <TrendChart title="Atlas Bucks over time" points={bucksPoints} color="var(--c-gold)" unit="AB" />
                  </div>

                  <SheetCard
                    title="Sheet"
                    rows={rows}
                    state={state}
                    dark={dark}
                    status={status}
                    statusText={statusText}
                    syncError={syncError}
                    onExport={exportCsv}
                    onAdd={addRow}
                    onChange={changeRow}
                    onDelete={removeRow}
                  />
                </div>

                <aside className="min-w-0 space-y-4 lg:sticky lg:top-4 lg:col-start-1 lg:row-start-1">
                  <div className="calc-card overflow-hidden">
                    <header className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
                      <Label>Your account</Label>
                      <span className="font-mono text-[9.5px] uppercase tracking-[0.1em] text-subtle">This browser</span>
                    </header>
                    <div className="p-5">
                      <p className="text-[13px] font-medium text-fg">Saved in this browser</p>
                      <p className="mt-1.5 text-[11.5px] leading-snug text-muted">
                        Your rows stay on this device. Sign in to keep them on every device.
                      </p>
                      <button type="button" onClick={() => setLocalMode(false)} className={cx(QUIET_BUTTON, "mt-4 w-full")}>
                        Sign in or create account
                      </button>
                    </div>
                  </div>

                  <GrowthCard items={growth} hasCompare={hasCompare} />

                  <div className="calc-card overflow-hidden">
                    <header className="border-b border-line px-5 py-3.5">
                      <Label>What you can track</Label>
                    </header>
                    <ul className="divide-y divide-line">
                      {[
                        { title: "Parcels by rarity", text: "Common, rare, epic and legendary. The total adds up." },
                        { title: "Atlas Bucks", text: "Your balance each day, and how much it grew." },
                        { title: "Passport badges", text: "Badges change your rent. Keep them with each row." },
                        { title: "Rent a day", text: "Each row works out your daily rent with the ad boost on." },
                      ].map((item) => (
                        <li key={item.title} className="px-5 py-3">
                          <p className="text-[12.5px] font-medium text-fg">{item.title}</p>
                          <p className="mt-0.5 text-[11.5px] leading-snug text-muted">{item.text}</p>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="calc-card overflow-hidden">
                    <header className="border-b border-line px-5 py-3.5">
                      <Label>More tools</Label>
                    </header>
                    <ul className="divide-y divide-line">
                      {[
                        { href: CALCULATOR_URL, label: "Rent calculator", note: "Every period, from a second to a year" },
                        { href: BUCKS_URL, label: "Atlas Bucks calculator", note: "Turn ad time into a date" },
                        { href: RATES_URL, label: "Rates & tiers", note: "Base rates, boosts and passport" },
                      ].map((link) => (
                        <li key={link.href}>
                          <a href={link.href} className="group flex items-center justify-between gap-3 px-5 py-3 transition-colors hover:bg-elevated/50">
                            <span className="min-w-0">
                              <span className="block text-[12.5px] font-medium text-fg">{link.label}</span>
                              <span className="mt-0.5 block text-[11px] text-subtle">{link.note}</span>
                            </span>
                            <ArrowRight className="size-3.5 shrink-0 text-subtle transition-transform group-hover:translate-x-0.5 group-hover:text-fg" />
                          </a>
                        </li>
                      ))}
                    </ul>
                  </div>
                </aside>
              </div>
            )}
          </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
