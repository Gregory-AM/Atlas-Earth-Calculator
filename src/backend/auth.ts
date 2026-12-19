/**
 * Account helpers for the tracking dashboard: email/password and Google Sign-In.
 * The tracker page keeps its own inline form; these helpers are for new UI built on the service layer.
 */
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type Unsubscribe,
  type User,
} from "firebase/auth";
import { firebaseAuth } from "../firebase";

function authOrThrow() {
  const auth = firebaseAuth();
  if (!auth) throw new Error("Firebase is not configured. Add the VITE_FIREBASE_* keys.");
  return auth;
}

export function subscribeAuth(next: (user: User | null) => void): Unsubscribe {
  const auth = firebaseAuth();
  if (!auth) {
    next(null);
    return () => undefined;
  }
  return onAuthStateChanged(auth, next);
}

export async function signUpWithEmail(email: string, password: string): Promise<User> {
  const cred = await createUserWithEmailAndPassword(authOrThrow(), email.trim(), password);
  return cred.user;
}

export async function signInWithEmail(email: string, password: string): Promise<User> {
  const cred = await signInWithEmailAndPassword(authOrThrow(), email.trim(), password);
  return cred.user;
}

/** Google Sign-In with a popup. */
export async function signInWithGoogle(): Promise<User> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  const cred = await signInWithPopup(authOrThrow(), provider);
  return cred.user;
}

export async function resetPassword(email: string): Promise<void> {
  await sendPasswordResetEmail(authOrThrow(), email.trim());
}

export async function signOutUser(): Promise<void> {
  await signOut(authOrThrow());
}

/** One plain sentence for an auth error code. */
export function authErrorMessage(error: unknown): string {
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
    case "auth/popup-closed-by-user":
    case "auth/cancelled-popup-request":
      return "The Google window closed before sign-in finished.";
    case "auth/popup-blocked":
      return "The browser blocked the Google window. Allow pop-ups for this site and try again.";
    case "auth/account-exists-with-different-credential":
      return "This email already has an account with another sign-in method. Use that method instead.";
    case "auth/operation-not-allowed":
      return "This sign-in method is not turned on for this site yet.";
    case "auth/user-disabled":
      return "This account is turned off.";
    default:
      return "Could not finish that. Try again.";
  }
}
