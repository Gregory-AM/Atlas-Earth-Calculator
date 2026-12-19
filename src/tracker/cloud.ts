/**
 * Cloud copy of the tracker sheet: one document per player at users/{uid}/sheets/main.
 * Firestore rules (see firestore.rules) only let that player read and write it.
 */
import { doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";
import { firebaseDb } from "../firebase";
import { sanitizeRows, type SheetRow } from "./sheet";

function sheetRef(uid: string) {
  const db = firebaseDb();
  if (!db) throw new Error("Firebase is not configured.");
  return doc(db, "users", uid, "sheets", "main");
}

/** Reads the player's saved rows. Returns null when they have not saved a sheet yet. */
export async function loadCloudRows(uid: string): Promise<SheetRow[] | null> {
  const snap = await getDoc(sheetRef(uid));
  if (!snap.exists()) return null;
  return sanitizeRows(snap.data().rows);
}

export async function saveCloudRows(uid: string, rows: SheetRow[]): Promise<void> {
  await setDoc(sheetRef(uid), {
    rows: rows.map((row) => ({
      id: row.id,
      date: row.date,
      common: row.common,
      rare: row.rare,
      epic: row.epic,
      legendary: row.legendary,
      badges: row.badges,
      balance: row.balance,
      note: row.note,
    })),
    updatedAt: serverTimestamp(),
    version: 1,
  });
}
