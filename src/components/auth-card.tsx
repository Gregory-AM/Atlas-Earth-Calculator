/**
 * Sign in or sign up card for the account pages: email with a password, or Google.
 * Accounts come from Firebase Auth. After a successful sign-in the page goes to the Profile page.
 */
import { Eye, EyeOff, Loader2, LogIn } from "lucide-react";
import { useState, type FormEvent } from "react";
import { authErrorMessage, resetPassword, signInWithEmail, signInWithGoogle, signUpWithEmail } from "../backend/auth";
import { CLOUD_READY } from "../storage/cloud-profile";
import { CALCULATOR_URL, SIGNIN_URL, SIGNUP_URL } from "./home";
import { cx } from "./ui";

const FIELD =
  "h-10 w-full rounded-[10px] bg-inset px-3 text-[13px] font-medium text-fg shadow-[inset_0_0_0_1px_var(--c-line)] outline-none transition-shadow placeholder:text-subtle focus:shadow-[inset_0_0_0_1px_var(--c-accent),0_0_0_4px_var(--c-accent-soft)]";

/** The four-colour Google mark. */
function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" aria-hidden className="size-4 shrink-0">
      <path fill="#FFC107" d="M43.611 20.083H42V20H24v8h11.303C33.654 32.657 29.223 36 24 36c-6.627 0-12-5.373-12-12s5.373-12 12-12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 12.955 4 4 12.955 4 24s8.955 20 20 20 20-8.955 20-20c0-1.341-.138-2.65-.389-3.917z" />
      <path fill="#FF3D00" d="M6.306 14.691l6.571 4.819C14.655 15.108 18.961 12 24 12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 16.318 4 9.656 8.337 6.306 14.691z" />
      <path fill="#4CAF50" d="M24 44c5.166 0 9.86-1.977 13.409-5.192l-6.19-5.238C29.211 35.091 26.715 36 24 36c-5.202 0-9.619-3.317-11.283-7.946l-6.522 5.025C9.505 39.556 16.227 44 24 44z" />
      <path fill="#1976D2" d="M43.611 20.083H42V20H24v8h11.303c-.792 2.237-2.231 4.166-4.087 5.571l6.19 5.238C36.971 39.205 44 34 44 24c0-1.341-.138-2.65-.389-3.917z" />
    </svg>
  );
}

export function AuthCard({ mode }: { mode: "signin" | "signup" }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState<"email" | "google" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [resetSent, setResetSent] = useState(false);

  if (!CLOUD_READY) {
    return (
      <p className="rounded-[10px] bg-inset px-3.5 py-3 text-[12px] leading-relaxed text-muted shadow-[inset_0_0_0_1px_var(--c-line)]">
        Accounts are not set up for this site right now. Your profile still works and stays in this browser.
      </p>
    );
  }

  // The profile page is hidden until it is released, so go back to the calculator.
  const goToProfile = () => window.location.assign(CALCULATOR_URL);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setError(null);
    setResetSent(false);
    const mail = email.trim();
    if (!/^\S+@\S+\.\S+$/.test(mail)) {
      setError("Type your email address.");
      return;
    }
    if (password.length < 6) {
      setError("Use at least 6 characters for your password.");
      return;
    }
    setBusy("email");
    try {
      if (mode === "signup") await signUpWithEmail(mail, password);
      else await signInWithEmail(mail, password);
      goToProfile();
    } catch (err) {
      setError(authErrorMessage(err));
      setBusy(null);
    }
  };

  const google = async () => {
    if (busy) return;
    setError(null);
    setResetSent(false);
    setBusy("google");
    try {
      await signInWithGoogle();
      goToProfile();
    } catch (err) {
      setError(authErrorMessage(err));
      setBusy(null);
    }
  };

  const forgot = async () => {
    const mail = email.trim();
    if (!/^\S+@\S+\.\S+$/.test(mail)) {
      setError("Type your email address first, then tap Forgot password.");
      return;
    }
    setError(null);
    try {
      await resetPassword(mail);
      setResetSent(true);
    } catch (err) {
      setError(authErrorMessage(err));
    }
  };

  return (
    <div>
      <button
        type="button"
        onClick={google}
        disabled={busy !== null}
        className="inline-flex h-11 w-full items-center justify-center gap-2.5 rounded-[12px] bg-inset px-3 text-[13px] font-semibold text-fg shadow-[inset_0_0_0_1px_var(--c-line-strong)] transition-colors hover:bg-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 disabled:opacity-60"
      >
        {busy === "google" ? <Loader2 className="size-4 animate-spin" /> : <GoogleMark />}
        Continue with Google
      </button>

      <div className="my-4 flex items-center gap-3">
        <span aria-hidden className="h-px flex-1 bg-line" />
        <span className="font-mono text-[9px] uppercase tracking-[0.16em] text-subtle">or with email</span>
        <span aria-hidden className="h-px flex-1 bg-line" />
      </div>

      <form onSubmit={submit} noValidate>
        <label className="block">
          <span className="font-mono text-[9.5px] uppercase tracking-[0.16em] text-subtle">Email</span>
          <input
            type="email"
            inputMode="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@example.com"
            className={cx(FIELD, "mt-1.5")}
          />
        </label>
        <label className="mt-3.5 block">
          <span className="font-mono text-[9.5px] uppercase tracking-[0.16em] text-subtle">Password</span>
          <span className="relative mt-1.5 block">
            <input
              type={show ? "text" : "password"}
              autoComplete={mode === "signup" ? "new-password" : "current-password"}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder={mode === "signup" ? "At least 6 characters" : "Your password"}
              className={cx(FIELD, "pr-10")}
            />
            <button
              type="button"
              onClick={() => setShow((v) => !v)}
              aria-label={show ? "Hide password" : "Show password"}
              className="absolute right-1 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-[8px] text-subtle transition-colors hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
            >
              {show ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
            </button>
          </span>
        </label>

        {error ? (
          <p role="alert" className="mt-3.5 rounded-[8px] bg-[color-mix(in_oklab,var(--c-gold)_10%,transparent)] px-3 py-2 text-[11.5px] leading-snug text-gold shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--c-gold)_30%,transparent)]">
            {error}
          </p>
        ) : null}
        {resetSent ? (
          <p role="status" className="mt-3.5 rounded-[8px] bg-accent-soft px-3 py-2 text-[11.5px] leading-snug text-accent shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--c-accent)_30%,transparent)]">
            Password reset email sent to {email.trim()}. Check your inbox.
          </p>
        ) : null}

        <button
          type="submit"
          disabled={busy !== null}
          className="mt-4 inline-flex h-11 w-full items-center justify-center gap-2 rounded-[12px] bg-fg px-4 text-[13px] font-semibold text-[var(--c-canvas)] transition-opacity hover:opacity-85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 disabled:opacity-60"
        >
          {busy === "email" ? <Loader2 className="size-4 animate-spin" /> : <LogIn className="size-4" strokeWidth={1.8} />}
          {mode === "signup" ? "Create account" : "Sign in"}
        </button>
      </form>

      {mode === "signin" ? (
        <>
          <button type="button" onClick={forgot} className="mt-3 w-full text-center text-[12px] font-medium text-muted transition-colors hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40">
            Forgot password?
          </button>
          <p className="mt-4 border-t border-line pt-4 text-center text-[12px] text-muted">
            New here?{" "}
            <a href={SIGNUP_URL} className="font-semibold text-accent underline-offset-4 transition-colors hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40">
              Create an account
            </a>
          </p>
        </>
      ) : (
        <>
          <p className="mt-3 text-center text-[11px] leading-relaxed text-subtle">Use at least 6 characters. Firebase handles your password, not this site.</p>
          <p className="mt-4 border-t border-line pt-4 text-center text-[12px] text-muted">
            Already have an account?{" "}
            <a href={SIGNIN_URL} className="font-semibold text-accent underline-offset-4 transition-colors hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40">
              Sign in
            </a>
          </p>
        </>
      )}
    </div>
  );
}
