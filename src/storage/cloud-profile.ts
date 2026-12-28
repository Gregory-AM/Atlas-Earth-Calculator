/**
 * Cloud copy of the player's saved data in Firestore at profiles/{uid}: the profile (name and monthly
 * history) plus the rent calculator and Atlas Bucks inputs. Firestore rules let only the signed-in
 * account read and write its own document. When Firebase is not configured the caller keeps everything
 * in this browser only.
 */
import { doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";
import { firebaseDb, firebaseConfigured } from "../firebase";
import type { AppState } from "../models/types";
import type { Profile } from "./profile";

/** True when this build has the Firebase keys, so accounts and cloud save can work. */
export const CLOUD_READY = firebaseConfigured;

/** One read of the cloud document: the profile, the raw saved inputs and when they last changed. */
export interface CloudSnapshot {
  profile: Profile | null;
  /** Raw saved calculator state. The caller runs sanitizeState on it. */
  state: unknown;
  /** When the saved inputs last changed (epoch ms). 0 = the cloud has no inputs yet. */
  stateUpdatedAt: number;
}

/** Reads the cloud document for this account. Returns null when signed out or when nothing was saved yet. */
export async function loadCloudProfile(uid: string): Promise<CloudSnapshot | null> {
  const db = firebaseDb();
  if (!db) return null;
  const snap = await getDoc(doc(db, "profiles", uid));
  if (!snap.exists()) return null;
  const data = snap.data() as { name?: unknown; entries?: unknown; state?: unknown; stateUpdatedAt?: unknown };
  return {
    profile: {
      name: typeof data.name === "string" ? data.name : "",
      entries: Array.isArray(data.entries) ? (data.entries as Profile["entries"]) : [],
    },
    state: data.state ?? null,
    stateUpdatedAt: typeof data.stateUpdatedAt === "number" && Number.isFinite(data.stateUpdatedAt) ? data.stateUpdatedAt : 0,
  };
}

/** Saves the profile to the cloud without touching the saved calculator inputs. */
export async function saveCloudProfile(uid: string, profile: Profile): Promise<void> {
  const db = firebaseDb();
  if (!db) throw new Error("Firebase is not ready.");
  await setDoc(
    doc(db, "profiles", uid),
    {
      name: profile.name,
      entries: profile.entries,
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  );
}

/** Saves the rent calculator and Atlas Bucks inputs to the cloud without touching the profile. */
export async function saveCloudState(uid: string, state: AppState, stateUpdatedAt: number): Promise<void> {
  const db = firebaseDb();
  if (!db) throw new Error("Firebase is not ready.");
  await setDoc(
    doc(db, "profiles", uid),
    {
      state,
      stateUpdatedAt,
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  );
}
