/**
 * Repository for the Atlas Earth player tracker backend.
 *
 * Every private document lives under users/{uid}. Profile updates, snapshots and events that must
 * stay in sync are written in one Firestore transaction, together with the public leaderboard doc.
 * The read-only config/boostTiers document supplies country boost tables (built-in US table as fallback).
 */
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit as fsLimit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  where,
  type DocumentData,
  type Firestore,
  type QueryConstraint,
  type Transaction,
  type Unsubscribe,
} from "firebase/firestore";
import {
  AB_ROLLUP_SOURCES,
  AB_TRANSACTION_CATEGORIES,
  GOAL_METRIC_VALUES,
  SNAPSHOT_REASONS,
  type AbRollupInput,
  type AbRollupSource,
  type AbTransactionInput,
  type ActiveTitles,
  type BadgePurchaseInput,
  type BoostSessionInput,
  type CashoutInput,
  type CreateProfileInput,
  type EventMetadata,
  type Goal,
  type GoalDoc,
  type GoalInput,
  type GoalPatch,
  type LeaderboardEntry,
  type ListEventsOptions,
  type ListSnapshotsOptions,
  type MinigameSessionInput,
  type ParcelUpdateInput,
  type PlayerEvent,
  type PlayerEventDoc,
  type Profile,
  type ProfileDoc,
  type ProfilePatch,
  type ProfileTotals,
  type PublicLeaderboardDoc,
  type Snapshot,
  type SnapshotDoc,
  type SnapshotReason,
  type StreakCheckpointInput,
} from "./types";
import {
  MINIGAME_GAMES,
  boostMultiplier,
  cleanBoostTiersConfig,
  cleanCounts,
  effectiveRatePerSec,
  passportBonusPct,
  streakRewardForDay,
  totalParcels,
  type BoostTiersConfig,
  type MinigameGame,
  type PassportBonusPct,
} from "../domain/tracker";
import { firebaseDb } from "../firebase";

/* ------------------------------------------------------------- helpers */

function db(): Firestore {
  const current = firebaseDb();
  if (!current) throw new Error("Firebase is not configured. Add the VITE_FIREBASE_* keys.");
  return current;
}

function requireUid(uid: string): string {
  if (!uid || typeof uid !== "string") throw new Error("A signed-in user id is required.");
  return uid;
}

const profileRef = (uid: string) => doc(db(), "users", uid);
const snapshotsCol = (uid: string) => collection(db(), "users", uid, "snapshots");
const eventsCol = (uid: string) => collection(db(), "users", uid, "events");
const goalsCol = (uid: string) => collection(db(), "users", uid, "goals");
const goalRef = (uid: string, goalId: string) => doc(db(), "users", uid, "goals", goalId);
const leaderboardRef = (uid: string) => doc(db(), "publicLeaderboards", uid);
const boostTiersRef = () => doc(db(), "config", "boostTiers");

const toDate = (value: unknown, fallback = new Date(0)): Date =>
  value instanceof Timestamp ? value.toDate() : value instanceof Date ? value : typeof value === "number" ? new Date(value) : fallback;

const clampInt = (value: unknown, min: number, max: number, fallback = min): number => {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.floor(n))) : fallback;
};

const cleanNumber = (value: unknown, fallback = 0): number => {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? Math.min(1e12, Math.max(-1e12, n)) : fallback;
};

const round = (value: number, digits = 6): number => {
  const f = 10 ** digits;
  return Math.round(value * f) / f;
};

const clampNumber = (value: unknown, min: number, max: number, fallback: number): number => {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};

const cleanNote = (note: unknown): string => (typeof note === "string" ? note.trim().slice(0, 280) : "");

export function cleanHandle(handle: unknown): string | undefined {
  if (typeof handle !== "string") return undefined;
  const trimmed = handle.trim();
  if (trimmed === "") return undefined;
  if (!/^[A-Za-z0-9 _.-]{3,24}$/.test(trimmed)) {
    throw new Error("Handle must be 3 to 24 letters, numbers, spaces, dots, dashes or underscores.");
  }
  return trimmed;
}

export function cleanCountryCode(countryCode: unknown): string {
  if (typeof countryCode !== "string") return "US";
  const code = countryCode.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(code)) throw new Error("Country code must be two letters, like US.");
  return code;
}

const emptyTotals = (): ProfileTotals => ({
  lifetimeRentUsd: 0,
  currentRentBalanceUsd: 0,
  withdrawnUsd: 0,
  rentConvertedToAbUsd: 0,
  outOfPocketSpendUsd: 0,
  adCyclesLogged: 0,
  minigameNetAb: 0,
  arcadeAb: 0,
  surveyAb: 0,
  wheelAb: 0,
  merchantAb: 0,
});

const emptyTitles = (): ActiveTitles => ({ mayor: 0, governor: 0, president: 0 });

function cleanTitles(input: Partial<ActiveTitles> | undefined, base: ActiveTitles = emptyTitles()): ActiveTitles {
  return {
    mayor: clampInt(input?.mayor, 0, 100_000, base.mayor),
    governor: clampInt(input?.governor, 0, 100_000, base.governor),
    president: clampInt(input?.president, 0, 100_000, base.president),
  };
}

function cleanTotals(input: Partial<ProfileTotals> | undefined, base: ProfileTotals = emptyTotals()): ProfileTotals {
  const nonneg = (key: keyof ProfileTotals) => round(Math.max(0, cleanNumber(input?.[key], base[key] as number)));
  const signed = (key: keyof ProfileTotals) => round(cleanNumber(input?.[key], base[key] as number));
  return {
    lifetimeRentUsd: nonneg("lifetimeRentUsd"),
    currentRentBalanceUsd: nonneg("currentRentBalanceUsd"),
    withdrawnUsd: nonneg("withdrawnUsd"),
    rentConvertedToAbUsd: nonneg("rentConvertedToAbUsd"),
    outOfPocketSpendUsd: nonneg("outOfPocketSpendUsd"),
    adCyclesLogged: clampInt(input?.adCyclesLogged, 0, 1_000_000_000, base.adCyclesLogged),
    minigameNetAb: signed("minigameNetAb"),
    arcadeAb: signed("arcadeAb"),
    surveyAb: signed("surveyAb"),
    wheelAb: signed("wheelAb"),
    merchantAb: signed("merchantAb"),
  };
}

/* ------------------------------------------------------------- converters */

function toProfile(uid: string, data: DocumentData): Profile {
  const raw = data as ProfileDoc;
  const badges = clampInt(raw.passportBadges, 0, 1_000_000);
  return {
    uid,
    ...(typeof raw.handle === "string" && raw.handle ? { handle: raw.handle } : {}),
    countryCode: typeof raw.countryCode === "string" ? raw.countryCode : "US",
    startedAt: toDate(raw.startedAt),
    parcels: cleanCounts(raw.parcels),
    passportBadges: badges,
    passportBonusPct: passportBonusPct(badges) as PassportBonusPct,
    explorerClub: Boolean(raw.explorerClub),
    ...(raw.activeTitles ? { activeTitles: cleanTitles(raw.activeTitles) } : {}),
    currentAbBalance: round(Math.max(0, cleanNumber(raw.currentAbBalance, 0))),
    streakDay: clampInt(raw.streakDay, 1, 90, 1),
    lastStreakDate: toDate(raw.lastStreakDate),
    totals: cleanTotals(raw.totals),
    updatedAt: toDate(raw.updatedAt),
  };
}

function toSnapshot(id: string, data: DocumentData): Snapshot {
  const raw = data as SnapshotDoc;
  const rarityCounts = cleanCounts(raw.rarityCounts);
  return {
    id,
    recordedAt: toDate(raw.recordedAt),
    reason: SNAPSHOT_REASONS.includes(raw.reason) ? raw.reason : "manual",
    totalParcels: clampInt(raw.totalParcels, 0, 4_000_000, totalParcels(rarityCounts)),
    rarityCounts,
    passportBonusPct: (typeof raw.passportBonusPct === "number" ? raw.passportBonusPct : 0) as PassportBonusPct,
    boostTierMultiplier: cleanNumber(raw.boostTierMultiplier, 1),
    effectiveRatePerSecUsd: Math.max(0, cleanNumber(raw.effectiveRatePerSecUsd, 0)),
    estimatedBoostUptimePct: clampNumber(raw.estimatedBoostUptimePct, 0, 100, 100),
    rentBalanceUsd: Math.max(0, cleanNumber(raw.rentBalanceUsd, 0)),
    cumulativeWithdrawnUsd: Math.max(0, cleanNumber(raw.cumulativeWithdrawnUsd, 0)),
    note: cleanNote(raw.note),
  };
}

function toEvent(id: string, data: DocumentData): PlayerEvent {
  const raw = data as PlayerEventDoc;
  return {
    id,
    type: raw.type ?? "parcels_delta",
    occurredAt: toDate(raw.occurredAt),
    abDelta: cleanNumber(raw.abDelta, 0),
    usdDelta: cleanNumber(raw.usdDelta, 0),
    parcelDelta: clampInt(raw.parcelDelta, -4_000_000, 4_000_000),
    metadata: raw.metadata && typeof raw.metadata === "object" ? raw.metadata : {},
  };
}

function toLeaderboardEntry(uid: string, data: DocumentData): LeaderboardEntry {
  const raw = data as PublicLeaderboardDoc;
  return {
    uid,
    handle: typeof raw.handle === "string" ? raw.handle : "Player",
    countryCode: typeof raw.countryCode === "string" ? raw.countryCode : "US",
    totalParcels: clampInt(raw.totalParcels, 0, 4_000_000),
    passportBonusPct: (typeof raw.passportBonusPct === "number" ? raw.passportBonusPct : 0) as PassportBonusPct,
    updatedAt: toDate(raw.updatedAt),
  };
}

/* ------------------------------------------------------------- payload writers */

function profilePayload(profile: Profile, now: Timestamp, opts: { creating?: boolean } = {}): DocumentData {
  return {
    ...(profile.handle ? { handle: profile.handle } : {}),
    countryCode: profile.countryCode,
    startedAt: opts.creating ? now : Timestamp.fromDate(profile.startedAt),
    parcels: cleanCounts(profile.parcels),
    passportBadges: profile.passportBadges,
    passportBonusPct: profile.passportBonusPct,
    explorerClub: profile.explorerClub,
    ...(profile.activeTitles ? { activeTitles: cleanTitles(profile.activeTitles) } : {}),
    currentAbBalance: round(Math.max(0, profile.currentAbBalance)),
    streakDay: profile.streakDay,
    lastStreakDate: Timestamp.fromDate(profile.lastStreakDate),
    totals: cleanTotals(profile.totals),
    updatedAt: now,
  };
}

function snapshotPayload(snapshot: Snapshot, now: Timestamp): DocumentData {
  return {
    recordedAt: now,
    reason: snapshot.reason,
    totalParcels: snapshot.totalParcels,
    rarityCounts: cleanCounts(snapshot.rarityCounts),
    passportBonusPct: snapshot.passportBonusPct,
    boostTierMultiplier: snapshot.boostTierMultiplier,
    effectiveRatePerSecUsd: round(snapshot.effectiveRatePerSecUsd, 12),
    estimatedBoostUptimePct: round(clampNumber(snapshot.estimatedBoostUptimePct, 0, 100, 100), 2),
    rentBalanceUsd: round(Math.max(0, snapshot.rentBalanceUsd)),
    cumulativeWithdrawnUsd: round(Math.max(0, snapshot.cumulativeWithdrawnUsd)),
    note: cleanNote(snapshot.note),
  };
}

function eventPayload(event: PlayerEvent, now: Timestamp): DocumentData {
  return {
    type: event.type,
    occurredAt: now,
    abDelta: round(event.abDelta),
    usdDelta: round(event.usdDelta),
    parcelDelta: event.parcelDelta,
    metadata: event.metadata,
  };
}

/** Writes the small public leaderboard doc for a player (display fields only). */
function writeLeaderboard(tx: Transaction, uid: string, profile: Profile, now: Timestamp): void {
  const total = totalParcels(profile.parcels);
  const handle = profile.handle ?? `player-${uid.slice(0, 6)}`;
  tx.set(leaderboardRef(uid), {
    handle,
    countryCode: profile.countryCode,
    totalParcels: total,
    passportBonusPct: profile.passportBonusPct,
    updatedAt: now,
  } satisfies PublicLeaderboardDoc);
}

/** Snapshot state for the current portfolio at a given boost uptime. */
function stateFor(profile: Profile, config: BoostTiersConfig | null, boostUptimePct = 100) {
  const total = totalParcels(profile.parcels);
  const country = profile.countryCode;
  return {
    totalParcels: total,
    boostTierMultiplier: boostMultiplier(total, country, config),
    effectiveRatePerSecUsd: effectiveRatePerSec(profile.parcels, profile.passportBonusPct, country, boostUptimePct, config),
  };
}

/* ------------------------------------------------------------- reference config */

/** Reads the read-only `config/boostTiers` document. Returns null when it is missing. */
export async function getBoostTiersConfig(): Promise<BoostTiersConfig | null> {
  const snap = await getDoc(boostTiersRef());
  return snap.exists() ? cleanBoostTiersConfig(snap.data()) : null;
}

/** Real-time listener for `config/boostTiers`. */
export function subscribeBoostTiersConfig(onData: (config: BoostTiersConfig | null) => void, onError?: (error: Error) => void): Unsubscribe {
  return onSnapshot(
    boostTiersRef(),
    (snap) => onData(snap.exists() ? cleanBoostTiersConfig(snap.data()) : null),
    (error) => onError?.(error),
  );
}

async function loadConfigSafe(): Promise<BoostTiersConfig | null> {
  try {
    return await getBoostTiersConfig();
  } catch {
    // Missing config (or offline first run): the built-in tables still work.
    return null;
  }
}

/* ------------------------------------------------------------- profile */

export async function getProfile(uid: string): Promise<Profile | null> {
  const id = requireUid(uid);
  const snap = await getDoc(profileRef(id));
  return snap.exists() ? toProfile(id, snap.data()) : null;
}

/** Real-time listener for the player's profile. Fires null when the profile does not exist yet. */
export function subscribeProfile(uid: string, onData: (profile: Profile | null) => void, onError?: (error: Error) => void): Unsubscribe {
  const id = requireUid(uid);
  return onSnapshot(
    profileRef(id),
    (snap) => onData(snap.exists() ? toProfile(id, snap.data()) : null),
    (error) => onError?.(error),
  );
}

/** Creates the profile document for a new account. */
export async function createProfile(uid: string, input: CreateProfileInput = {}): Promise<Profile> {
  const id = requireUid(uid);
  const ref = profileRef(id);
  const handle = cleanHandle(input.handle);
  const now = Timestamp.now();
  const badges = clampInt(input.passportBadges, 0, 1_000_000);
  const profile: Profile = {
    uid: id,
    ...(handle ? { handle } : {}),
    countryCode: cleanCountryCode(input.countryCode),
    startedAt: now.toDate(),
    parcels: cleanCounts(input.parcels),
    passportBadges: badges,
    passportBonusPct: passportBonusPct(badges) as PassportBonusPct,
    explorerClub: Boolean(input.explorerClub),
    ...(input.activeTitles ? { activeTitles: cleanTitles(input.activeTitles) } : {}),
    currentAbBalance: round(Math.max(0, cleanNumber(input.currentAbBalance, 0))),
    streakDay: clampInt(input.streakDay, 1, 90, 1),
    lastStreakDate: now.toDate(),
    totals: cleanTotals(input.totals),
    updatedAt: now.toDate(),
  };
  await runTransaction(db(), async (tx) => {
    tx.set(ref, profilePayload(profile, now, { creating: true }));
    writeLeaderboard(tx, id, profile, now);
  });
  return profile;
}

/**
 * Updates profile fields. Badge changes recompute passportBonusPct.
 * Uses a transaction so the public leaderboard copy stays in step.
 */
export async function updateProfile(uid: string, patch: ProfilePatch): Promise<Profile> {
  const id = requireUid(uid);
  const ref = profileRef(id);
  const now = Timestamp.now();
  let updated!: Profile;
  await runTransaction(db(), async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new Error("No profile found for this account. Create the profile first.");
    const current = toProfile(id, snap.data());
    const badges = patch.passportBadges === undefined ? current.passportBadges : clampInt(patch.passportBadges, 0, 1_000_000);
    const nextHandle = patch.handle === undefined ? current.handle : cleanHandle(patch.handle);
    updated = {
      ...current,
      countryCode: patch.countryCode === undefined ? current.countryCode : cleanCountryCode(patch.countryCode),
      parcels: patch.parcels === undefined ? current.parcels : cleanCounts({ ...current.parcels, ...patch.parcels }),
      passportBadges: badges,
      passportBonusPct: passportBonusPct(badges) as PassportBonusPct,
      explorerClub: patch.explorerClub ?? current.explorerClub,
      activeTitles: patch.activeTitles === undefined ? current.activeTitles : cleanTitles(patch.activeTitles, current.activeTitles),
      currentAbBalance: patch.currentAbBalance === undefined ? current.currentAbBalance : round(Math.max(0, cleanNumber(patch.currentAbBalance))),
      streakDay: patch.streakDay === undefined ? current.streakDay : clampInt(patch.streakDay, 1, 90, current.streakDay),
      totals: patch.totals === undefined ? current.totals : cleanTotals(patch.totals, current.totals),
      updatedAt: now.toDate(),
    };
    if (nextHandle) updated = { ...updated, handle: nextHandle };
    else {
      updated = { ...updated };
      delete updated.handle;
    }
    tx.set(ref, profilePayload(updated, now));
    writeLeaderboard(tx, id, updated, now);
  });
  return updated;
}

/* ------------------------------------------------------------- snapshots */

export async function listSnapshots(uid: string, opts: ListSnapshotsOptions = {}): Promise<Snapshot[]> {
  const id = requireUid(uid);
  const constraints: QueryConstraint[] = [];
  if (opts.reason) constraints.push(where("reason", "==", opts.reason));
  if (opts.from) constraints.push(where("recordedAt", ">=", Timestamp.fromDate(opts.from)));
  if (opts.to) constraints.push(where("recordedAt", "<=", Timestamp.fromDate(opts.to)));
  constraints.push(orderBy("recordedAt", "desc"), fsLimit(clampInt(opts.limit ?? 100, 1, 500)));
  const snap = await getDocs(query(snapshotsCol(id), ...constraints));
  return snap.docs.map((d) => toSnapshot(d.id, d.data()));
}

/** Real-time listener for snapshots, newest first. */
export function subscribeSnapshots(
  uid: string,
  onData: (snapshots: Snapshot[]) => void,
  opts: ListSnapshotsOptions = {},
  onError?: (error: Error) => void,
): Unsubscribe {
  const id = requireUid(uid);
  const constraints: QueryConstraint[] = [];
  if (opts.reason) constraints.push(where("reason", "==", opts.reason));
  if (opts.from) constraints.push(where("recordedAt", ">=", Timestamp.fromDate(opts.from)));
  if (opts.to) constraints.push(where("recordedAt", "<=", Timestamp.fromDate(opts.to)));
  constraints.push(orderBy("recordedAt", "desc"), fsLimit(clampInt(opts.limit ?? 100, 1, 500)));
  return onSnapshot(
    query(snapshotsCol(id), ...constraints),
    (snap) => onData(snap.docs.map((d) => toSnapshot(d.id, d.data()))),
    (error) => onError?.(error),
  );
}

export async function getLatestSnapshot(uid: string): Promise<Snapshot | null> {
  const rows = await listSnapshots(uid, { limit: 1 });
  return rows[0] ?? null;
}

/* ------------------------------------------------------------- events */

export async function listEvents(uid: string, opts: ListEventsOptions = {}): Promise<PlayerEvent[]> {
  const id = requireUid(uid);
  const constraints: QueryConstraint[] = [];
  if (opts.type) constraints.push(where("type", "==", opts.type));
  if (opts.game) constraints.push(where("metadata.game", "==", opts.game));
  if (opts.from) constraints.push(where("occurredAt", ">=", Timestamp.fromDate(opts.from)));
  if (opts.to) constraints.push(where("occurredAt", "<=", Timestamp.fromDate(opts.to)));
  constraints.push(orderBy("occurredAt", "desc"), fsLimit(clampInt(opts.limit ?? 100, 1, 500)));
  const snap = await getDocs(query(eventsCol(id), ...constraints));
  return snap.docs.map((d) => toEvent(d.id, d.data()));
}

/** Real-time listener for the event ledger, newest first. */
export function subscribeEvents(
  uid: string,
  onData: (events: PlayerEvent[]) => void,
  opts: ListEventsOptions = {},
  onError?: (error: Error) => void,
): Unsubscribe {
  const id = requireUid(uid);
  const constraints: QueryConstraint[] = [];
  if (opts.type) constraints.push(where("type", "==", opts.type));
  if (opts.game) constraints.push(where("metadata.game", "==", opts.game));
  if (opts.from) constraints.push(where("occurredAt", ">=", Timestamp.fromDate(opts.from)));
  if (opts.to) constraints.push(where("occurredAt", "<=", Timestamp.fromDate(opts.to)));
  constraints.push(orderBy("occurredAt", "desc"), fsLimit(clampInt(opts.limit ?? 100, 1, 500)));
  return onSnapshot(
    query(eventsCol(id), ...constraints),
    (snap) => onData(snap.docs.map((d) => toEvent(d.id, d.data()))),
    (error) => onError?.(error),
  );
}

/* ------------------------------------------------------------- public leaderboard */

/** Public leaderboard, biggest land first. Reads are allowed for everyone. */
export async function listLeaderboard(limit = 50): Promise<LeaderboardEntry[]> {
  const snap = await getDocs(query(collection(db(), "publicLeaderboards"), orderBy("totalParcels", "desc"), fsLimit(clampInt(limit, 1, 100))));
  return snap.docs.map((d) => toLeaderboardEntry(d.id, d.data()));
}

/* ------------------------------------------------------------- recorded actions */

export interface RecordResult {
  profile: Profile;
  snapshot: Snapshot;
  event: PlayerEvent;
}

export interface LedgerResult {
  profile: Profile;
  event: PlayerEvent;
}

/**
 * Records new parcel counts (and optionally new badge count) for the player.
 * In one transaction: updates the profile, adds a growth snapshot, adds a ledger event, syncs the leaderboard.
 */
export async function recordParcelUpdate(uid: string, input: ParcelUpdateInput): Promise<RecordResult> {
  const id = requireUid(uid);
  const ref = profileRef(id);
  const now = Timestamp.now();
  const config = await loadConfigSafe();
  const uptime = round(clampNumber(input.estimatedBoostUptimePct, 0, 100, 100), 2);
  let result!: RecordResult;

  await runTransaction(db(), async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new Error("No profile found for this account. Create the profile first.");
    const current = toProfile(id, snap.data());
    const parcels = cleanCounts({ ...current.parcels, ...input.parcels });
    const badges = input.passportBadges === undefined ? current.passportBadges : clampInt(input.passportBadges, 0, 1_000_000);
    const pct = passportBonusPct(badges) as PassportBonusPct;
    const state = stateFor({ ...current, parcels, passportBonusPct: pct }, config, uptime);
    const oldTotal = totalParcels(current.parcels);
    const oldMultiplier = boostMultiplier(oldTotal, current.countryCode, config);
    const parcelDelta = state.totalParcels - oldTotal;
    const reason: SnapshotReason =
      input.reason ?? (pct !== current.passportBonusPct ? "badge_tier_up" : parcelDelta === 0 ? "manual" : oldMultiplier !== state.boostTierMultiplier ? "tier_jump" : "parcel_purchase");
    const rentBalance = Math.max(0, cleanNumber(input.rentBalanceUsd, current.totals.currentRentBalanceUsd));
    const abDelta = cleanNumber(input.abDelta, 0);
    const totals: ProfileTotals = { ...current.totals, currentRentBalanceUsd: round(rentBalance) };
    const updated: Profile = {
      ...current,
      parcels,
      passportBadges: badges,
      passportBonusPct: pct,
      currentAbBalance: round(Math.max(0, current.currentAbBalance + abDelta)),
      totals,
      updatedAt: now.toDate(),
    };
    const snapshot: Snapshot = {
      id: doc(snapshotsCol(id)).id,
      recordedAt: now.toDate(),
      reason,
      totalParcels: state.totalParcels,
      rarityCounts: parcels,
      passportBonusPct: pct,
      boostTierMultiplier: state.boostTierMultiplier,
      effectiveRatePerSecUsd: state.effectiveRatePerSecUsd,
      estimatedBoostUptimePct: uptime,
      rentBalanceUsd: rentBalance,
      cumulativeWithdrawnUsd: totals.withdrawnUsd,
      note: cleanNote(input.note),
    };
    const event: PlayerEvent = {
      id: doc(eventsCol(id)).id,
      type: "parcels_delta",
      occurredAt: now.toDate(),
      abDelta,
      usdDelta: 0,
      parcelDelta,
      metadata: {
        reason,
        common: parcels.common,
        rare: parcels.rare,
        epic: parcels.epic,
        legendary: parcels.legendary,
        boostTierMultiplier: state.boostTierMultiplier,
        passportBonusPct: pct,
        estimatedBoostUptimePct: uptime,
        previousTotalParcels: oldTotal,
      },
    };
    tx.set(ref, profilePayload(updated, now));
    tx.set(doc(snapshotsCol(id), snapshot.id), snapshotPayload(snapshot, now));
    tx.set(doc(eventsCol(id), event.id), eventPayload(event, now));
    writeLeaderboard(tx, id, updated, now);
    result = { profile: updated, snapshot, event };
  });

  return result;
}

/**
 * Records a cashout: adds to withdrawn and rent balance totals, writes a cashout snapshot and event.
 */
export async function recordCashout(uid: string, input: CashoutInput): Promise<RecordResult> {
  const id = requireUid(uid);
  const amount = round(Math.max(0, cleanNumber(input.usdAmount, 0)));
  if (!(amount > 0)) throw new Error("Cashout amount must be greater than zero.");
  const ref = profileRef(id);
  const now = Timestamp.now();
  const config = await loadConfigSafe();
  let result!: RecordResult;

  await runTransaction(db(), async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new Error("No profile found for this account. Create the profile first.");
    const current = toProfile(id, snap.data());
    const state = stateFor(current, config);
    const abDelta = cleanNumber(input.abDelta, 0);
    const withdrawn = round(current.totals.withdrawnUsd + amount);
    const spend = round(current.totals.outOfPocketSpendUsd + Math.max(0, cleanNumber(input.outOfPocketSpendUsdDelta, 0)));
    const converted = round(current.totals.rentConvertedToAbUsd + Math.max(0, cleanNumber(input.rentConvertedToAbUsd, 0)));
    const rentBalance = Math.max(0, cleanNumber(input.rentBalanceUsd, current.totals.currentRentBalanceUsd));
    const totals: ProfileTotals = {
      ...current.totals,
      withdrawnUsd: withdrawn,
      outOfPocketSpendUsd: spend,
      rentConvertedToAbUsd: converted,
      currentRentBalanceUsd: round(rentBalance),
    };
    const currentAbBalance = round(Math.max(0, current.currentAbBalance + abDelta));
    const updated: Profile = { ...current, totals, currentAbBalance, updatedAt: now.toDate() };
    const snapshot: Snapshot = {
      id: doc(snapshotsCol(id)).id,
      recordedAt: now.toDate(),
      reason: "cashout",
      totalParcels: state.totalParcels,
      rarityCounts: current.parcels,
      passportBonusPct: current.passportBonusPct,
      boostTierMultiplier: state.boostTierMultiplier,
      effectiveRatePerSecUsd: state.effectiveRatePerSecUsd,
      estimatedBoostUptimePct: 100,
      rentBalanceUsd: rentBalance,
      cumulativeWithdrawnUsd: withdrawn,
      note: cleanNote(input.note),
    };
    const event: PlayerEvent = {
      id: doc(eventsCol(id)).id,
      type: "cashout",
      occurredAt: now.toDate(),
      abDelta,
      usdDelta: amount,
      parcelDelta: 0,
      metadata: {
        usdAmount: amount,
        withdrawnUsd: withdrawn,
        rentConvertedToAbUsd: converted,
        outOfPocketSpendUsd: spend,
        currentAbBalance,
      },
    };
    tx.set(ref, profilePayload(updated, now));
    tx.set(doc(snapshotsCol(id), snapshot.id), snapshotPayload(snapshot, now));
    tx.set(doc(eventsCol(id), event.id), eventPayload(event, now));
    writeLeaderboard(tx, id, updated, now);
    result = { profile: updated, snapshot, event };
  });

  return result;
}

/**
 * Records the daily login streak checkpoint. Advances the streak by one day when streakDay is not given.
 * Adds the day's login bonus to the Atlas Bucks balance and the ledger.
 */
export async function recordStreakCheckpoint(uid: string, input: StreakCheckpointInput = {}): Promise<RecordResult> {
  const id = requireUid(uid);
  const ref = profileRef(id);
  const now = Timestamp.now();
  const config = await loadConfigSafe();
  let result!: RecordResult;

  await runTransaction(db(), async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new Error("No profile found for this account. Create the profile first.");
    const current = toProfile(id, snap.data());
    const state = stateFor(current, config);
    const nextDay = input.streakDay === undefined ? (current.streakDay >= 90 ? 1 : current.streakDay + 1) : clampInt(input.streakDay, 1, 90, current.streakDay);
    const explorerClub = input.explorerClub ?? current.explorerClub;
    const rewardAb = streakRewardForDay(nextDay, explorerClub);
    const currentAbBalance = round(current.currentAbBalance + rewardAb);
    const updated: Profile = { ...current, streakDay: nextDay, explorerClub, lastStreakDate: now.toDate(), currentAbBalance, updatedAt: now.toDate() };
    const snapshot: Snapshot = {
      id: doc(snapshotsCol(id)).id,
      recordedAt: now.toDate(),
      reason: "manual",
      totalParcels: state.totalParcels,
      rarityCounts: current.parcels,
      passportBonusPct: current.passportBonusPct,
      boostTierMultiplier: state.boostTierMultiplier,
      effectiveRatePerSecUsd: state.effectiveRatePerSecUsd,
      estimatedBoostUptimePct: 100,
      rentBalanceUsd: current.totals.currentRentBalanceUsd,
      cumulativeWithdrawnUsd: current.totals.withdrawnUsd,
      note: cleanNote(input.note) || `Streak day ${nextDay}`,
    };
    const event: PlayerEvent = {
      id: doc(eventsCol(id)).id,
      type: "streak_milestone",
      occurredAt: now.toDate(),
      abDelta: rewardAb,
      usdDelta: 0,
      parcelDelta: 0,
      metadata: { streakDay: nextDay, explorerClub, rewardAb },
    };
    tx.set(ref, profilePayload(updated, now));
    tx.set(doc(snapshotsCol(id), snapshot.id), snapshotPayload(snapshot, now));
    tx.set(doc(eventsCol(id), event.id), eventPayload(event, now));
    writeLeaderboard(tx, id, updated, now);
    result = { profile: updated, snapshot, event };
  });

  return result;
}

/**
 * Records a daily or weekly Atlas Bucks rollup for one source (never a single ad click).
 * Updates the profile balance and source totals, and adds an `ab_rollup` event.
 */
export async function recordAbRollup(uid: string, input: AbRollupInput): Promise<LedgerResult> {
  const id = requireUid(uid);
  if (!AB_ROLLUP_SOURCES.includes(input.source)) throw new Error("Unknown Atlas Bucks source.");
  const ref = profileRef(id);
  const now = Timestamp.now();
  const count = input.count === undefined ? undefined : clampInt(input.count, 0, 1_000_000);
  let result!: LedgerResult;

  await runTransaction(db(), async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new Error("No profile found for this account. Create the profile first.");
    const current = toProfile(id, snap.data());
    const abDelta = cleanNumber(input.abDelta, 0);
    const totals: ProfileTotals = { ...current.totals };
    switch (input.source) {
      case "arcade":
        totals.arcadeAb = round(totals.arcadeAb + abDelta);
        break;
      case "surveys":
        totals.surveyAb = round(totals.surveyAb + abDelta);
        break;
      case "wheel_spin":
        totals.wheelAb = round(totals.wheelAb + abDelta);
        break;
      case "merchant":
        totals.merchantAb = round(totals.merchantAb + abDelta);
        break;
      case "ads":
        totals.adCyclesLogged = clampInt(totals.adCyclesLogged + (count ?? 0), 0, 1_000_000_000);
        break;
      case "mayor_royalties":
        // Royalties move the Atlas Bucks balance only; they have no separate totals field.
        break;
    }
    const updated: Profile = {
      ...current,
      totals,
      currentAbBalance: round(Math.max(0, current.currentAbBalance + abDelta)),
      updatedAt: now.toDate(),
    };
    const event: PlayerEvent = {
      id: doc(eventsCol(id)).id,
      type: "ab_rollup",
      occurredAt: now.toDate(),
      abDelta,
      usdDelta: cleanNumber(input.usdDelta, 0),
      parcelDelta: 0,
      metadata: {
        source: input.source,
        ...(count === undefined ? {} : { count }),
      },
    };
    tx.set(ref, profilePayload(updated, now));
    tx.set(doc(eventsCol(id), event.id), eventPayload(event, now));
    result = { profile: updated, event };
  });

  return result;
}

/**
 * Records one post-event minigame summary (not individual matches).
 * Updates the Atlas Bucks balance and minigame total, and adds a `minigame_session` event.
 */
export async function recordMinigameSession(uid: string, input: MinigameSessionInput): Promise<LedgerResult> {
  const id = requireUid(uid);
  if (!MINIGAME_GAMES.includes(input.game)) throw new Error("Unknown minigame.");
  const ref = profileRef(id);
  const now = Timestamp.now();
  const abSpent = round(Math.max(0, cleanNumber(input.abSpent, 0)));
  const abWon = round(Math.max(0, cleanNumber(input.abWon, 0)));
  const netAb = round(abWon - abSpent);
  const metadata: EventMetadata = { game: input.game, abSpent, abWon, netAb };
  if (input.wins !== undefined) metadata.wins = clampInt(input.wins, 0, 1_000_000);
  if (input.rank !== undefined) metadata.rank = clampInt(input.rank, 1, 1_000_000);
  if (input.placementBracket !== undefined && input.placementBracket !== "") metadata.placementBracket = input.placementBracket.trim().slice(0, 32);
  if (input.region === "state" || input.region === "country") metadata.region = input.region;
  let result!: LedgerResult;

  await runTransaction(db(), async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new Error("No profile found for this account. Create the profile first.");
    const current = toProfile(id, snap.data());
    const totals: ProfileTotals = { ...current.totals, minigameNetAb: round(current.totals.minigameNetAb + netAb) };
    const updated: Profile = {
      ...current,
      totals,
      currentAbBalance: round(Math.max(0, current.currentAbBalance + netAb)),
      updatedAt: now.toDate(),
    };
    const event: PlayerEvent = {
      id: doc(eventsCol(id)).id,
      type: "minigame_session",
      occurredAt: now.toDate(),
      abDelta: netAb,
      usdDelta: 0,
      parcelDelta: 0,
      metadata,
    };
    tx.set(ref, profilePayload(updated, now));
    tx.set(doc(eventsCol(id), event.id), eventPayload(event, now));
    result = { profile: updated, event };
  });

  return result;
}

/** Type guard helper for callers filtering rollups by source. */
export const isAbRollupSource = (value: unknown): value is AbRollupSource => typeof value === "string" && (AB_ROLLUP_SOURCES as string[]).includes(value);

/** Type guard helper for callers filtering minigames by name. */
export const isMinigameGame = (value: unknown): value is MinigameGame => typeof value === "string" && (MINIGAME_GAMES as string[]).includes(value);

/** Kept for scripts and tests that create a fresh timestamp. */
export const serverTime = serverTimestamp;

/* ------------------------------------------------------------- goals */

const cleanGoalTarget = (value: unknown): number => {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n) || n < 0) throw new Error("The goal target must be zero or more.");
  return round(Math.min(1e12, n));
};

const cleanGoalLabel = (value: unknown, fallback: string): string =>
  (typeof value === "string" && value.trim() ? value.trim() : fallback).slice(0, 40);

function cleanGoalMetric(value: unknown): Goal["metric"] {
  if (typeof value === "string" && (GOAL_METRIC_VALUES as string[]).includes(value)) return value as Goal["metric"];
  throw new Error("Choose a valid goal type.");
}

function toGoal(id: string, data: DocumentData): Goal {
  const raw = data as GoalDoc;
  const metric = (GOAL_METRIC_VALUES as string[]).includes(raw.metric) ? raw.metric : "parcels";
  return {
    id,
    metric,
    target: Math.max(0, cleanNumber(raw.target, 0)),
    label: typeof raw.label === "string" && raw.label ? raw.label : "Goal",
    createdAt: toDate(raw.createdAt),
    updatedAt: toDate(raw.updatedAt),
  };
}

/** Real-time listener for the player's goals, newest first. */
export function subscribeGoals(uid: string, onData: (goals: Goal[]) => void, onError?: (error: Error) => void): Unsubscribe {
  const id = requireUid(uid);
  return onSnapshot(
    query(goalsCol(id), orderBy("createdAt", "desc")),
    (snap) => onData(snap.docs.map((d) => toGoal(d.id, d.data()))),
    (error) => onError?.(error),
  );
}

/** Saves a new goal and returns it. */
export async function createGoal(uid: string, input: GoalInput): Promise<Goal> {
  const id = requireUid(uid);
  const metric = cleanGoalMetric(input.metric);
  const target = cleanGoalTarget(input.target);
  if (!(target > 0)) throw new Error("The goal target must be greater than zero.");
  const now = Timestamp.now();
  const label = cleanGoalLabel(input.label, goalLabelFor(metric, target));
  const ref = doc(goalsCol(id));
  const data: GoalDoc = { metric, target, label, createdAt: now, updatedAt: now };
  await setDoc(ref, data);
  return { id: ref.id, metric, target, label, createdAt: now.toDate(), updatedAt: now.toDate() };
}

/** Changes a goal's target, metric or label. */
export async function updateGoal(uid: string, goalId: string, patch: GoalPatch): Promise<Goal> {
  const id = requireUid(uid);
  const ref = goalRef(id, goalId);
  const snap = await getDoc(ref);
  if (!snap.exists()) throw new Error("That goal no longer exists.");
  const current = toGoal(goalId, snap.data());
  const metric = patch.metric === undefined ? current.metric : cleanGoalMetric(patch.metric);
  const target = patch.target === undefined ? current.target : cleanGoalTarget(patch.target);
  if (!(target > 0)) throw new Error("The goal target must be greater than zero.");
  const label = patch.label === undefined ? current.label : cleanGoalLabel(patch.label, current.label);
  const now = Timestamp.now();
  const data: GoalDoc = { metric, target, label, createdAt: Timestamp.fromDate(current.createdAt), updatedAt: now };
  await setDoc(ref, data);
  return { ...current, metric, target, label, updatedAt: now.toDate() };
}

/** Removes one goal. */
export async function deleteGoal(uid: string, goalId: string): Promise<void> {
  const id = requireUid(uid);
  await deleteDoc(goalRef(id, goalId));
}

function goalLabelFor(metric: Goal["metric"], target: number): string {
  switch (metric) {
    case "parcels":
      return `Reach ${Math.round(target).toLocaleString("en-US")} parcels`;
    case "legendary":
      return `Own ${Math.round(target).toLocaleString("en-US")} Legendary parcels`;
    case "rent_balance":
      return `Hold $${target.toLocaleString("en-US")} rent balance`;
    case "lifetime_rent":
      return `Earn $${target.toLocaleString("en-US")} lifetime rent`;
    case "badges":
      return `Collect ${Math.round(target).toLocaleString("en-US")} badges`;
    case "atlas_bucks":
      return `Reach ${Math.round(target).toLocaleString("en-US")} Atlas Bucks`;
  }
}

/* ------------------------------------------------------------- boost log */

const cleanIsoDate = (value: unknown): string => {
  const text = typeof value === "string" ? value.trim() : "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
};

/** Records one manually entered boost day: hours the ad boost ran and the multiplier used. */
export async function recordBoostSession(uid: string, input: BoostSessionInput): Promise<LedgerResult> {
  const id = requireUid(uid);
  const hours = round(clampNumber(input.hours, 0, 24, 0), 2);
  const multiplier = round(clampNumber(input.multiplier, 1, 100, 1), 2);
  if (!(hours > 0)) throw new Error("Enter at least some boosted hours for this day (0–24).");
  const ref = profileRef(id);
  const now = Timestamp.now();
  const metadata: EventMetadata = { date: cleanIsoDate(input.date), hours, multiplier };
  const note = cleanNote(input.note);
  if (note) metadata.note = note;
  let result!: LedgerResult;
  await runTransaction(db(), async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new Error("No profile found for this account. Create the profile first.");
    const current = toProfile(id, snap.data());
    const event: PlayerEvent = {
      id: doc(eventsCol(id)).id,
      type: "boost_session",
      occurredAt: now.toDate(),
      abDelta: 0,
      usdDelta: 0,
      parcelDelta: 0,
      metadata,
    };
    tx.set(doc(eventsCol(id), event.id), eventPayload(event, now));
    result = { profile: current, event };
  });
  return result;
}

/* ------------------------------------------------------------- passport badges */

/**
 * Records one badge purchase (or a batch of badges): adds the badges, updates the passport bonus
 * tier, removes the Atlas Bucks paid, and writes a `badge_purchase` event. A tier change also
 * saves a `badge_tier_up` snapshot so history shows the jump.
 */
export async function recordBadgePurchase(uid: string, input: BadgePurchaseInput): Promise<RecordResult> {
  const id = requireUid(uid);
  if (input.kind !== "city" && input.kind !== "state") throw new Error("Choose a city or state badge.");
  const name = (typeof input.name === "string" ? input.name.trim() : "").slice(0, 60);
  if (!name) throw new Error("Type the badge name.");
  const count = clampInt(input.count ?? 1, 1, 1000, 1);
  const costAb = round(Math.max(0, cleanNumber(input.costAb ?? 200, 200)));
  const totalCost = round(costAb * count);
  const region = typeof input.region === "string" ? input.region.trim().slice(0, 60) : "";
  const ref = profileRef(id);
  const now = Timestamp.now();
  const config = await loadConfigSafe();
  let result!: RecordResult;
  await runTransaction(db(), async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new Error("No profile found for this account. Create the profile first.");
    const current = toProfile(id, snap.data());
    const badges = clampInt(current.passportBadges + count, 0, 1_000_000);
    const pct = passportBonusPct(badges) as PassportBonusPct;
    const state = stateFor({ ...current, passportBonusPct: pct }, config);
    const updated: Profile = {
      ...current,
      passportBadges: badges,
      passportBonusPct: pct,
      currentAbBalance: round(Math.max(0, current.currentAbBalance - totalCost)),
      updatedAt: now.toDate(),
    };
    const tierUp = pct !== current.passportBonusPct;
    const snapshot: Snapshot = {
      id: doc(snapshotsCol(id)).id,
      recordedAt: now.toDate(),
      reason: tierUp ? "badge_tier_up" : "manual",
      totalParcels: state.totalParcels,
      rarityCounts: current.parcels,
      passportBonusPct: pct,
      boostTierMultiplier: state.boostTierMultiplier,
      effectiveRatePerSecUsd: state.effectiveRatePerSecUsd,
      estimatedBoostUptimePct: 100,
      rentBalanceUsd: current.totals.currentRentBalanceUsd,
      cumulativeWithdrawnUsd: current.totals.withdrawnUsd,
      note: cleanNote(input.note) || `${name} badge${count > 1 ? ` ×${count}` : ""}`,
    };
    const metadata: EventMetadata = { kind: input.kind, name, costAb, count };
    if (region) metadata.region = region;
    const event: PlayerEvent = {
      id: doc(eventsCol(id)).id,
      type: "badge_purchase",
      occurredAt: now.toDate(),
      abDelta: -totalCost,
      usdDelta: 0,
      parcelDelta: 0,
      metadata,
    };
    tx.set(ref, profilePayload(updated, now));
    tx.set(doc(snapshotsCol(id), snapshot.id), snapshotPayload(snapshot, now));
    tx.set(doc(eventsCol(id), event.id), eventPayload(event, now));
    writeLeaderboard(tx, id, updated, now);
    result = { profile: updated, snapshot, event };
  });
  return result;
}

/* ------------------------------------------------------------- Atlas Bucks transactions */

/** Records one manual Atlas Bucks transaction: parcel spend, badge spend, rent conversion or other. */
export async function recordAbTransaction(uid: string, input: AbTransactionInput): Promise<LedgerResult> {
  const id = requireUid(uid);
  if (!AB_TRANSACTION_CATEGORIES.includes(input.category)) throw new Error("Choose a transaction category.");
  const abDelta = round(cleanNumber(input.abDelta, 0));
  if (abDelta === 0) throw new Error("Enter an Atlas Bucks amount. Use a negative number for spending.");
  const ref = profileRef(id);
  const now = Timestamp.now();
  const label = typeof input.label === "string" ? input.label.trim().slice(0, 60) : "";
  const metadata: EventMetadata = { category: input.category };
  if (label) metadata.label = label;
  if (input.count !== undefined) metadata.count = clampInt(input.count, 0, 1_000_000);
  const note = cleanNote(input.note);
  if (note) metadata.note = note;
  let result!: LedgerResult;
  await runTransaction(db(), async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new Error("No profile found for this account. Create the profile first.");
    const current = toProfile(id, snap.data());
    const updated: Profile = {
      ...current,
      currentAbBalance: round(Math.max(0, current.currentAbBalance + abDelta)),
      updatedAt: now.toDate(),
    };
    const event: PlayerEvent = {
      id: doc(eventsCol(id)).id,
      type: "ab_transaction",
      occurredAt: now.toDate(),
      abDelta,
      usdDelta: 0,
      parcelDelta: 0,
      metadata,
    };
    tx.set(ref, profilePayload(updated, now));
    tx.set(doc(eventsCol(id), event.id), eventPayload(event, now));
    result = { profile: updated, event };
  });
  return result;
}

/* ------------------------------------------------------------- account deletion */

/**
 * Removes every document that belongs to the player: profile first (which unlocks the
 * append-only history for deletion under the rules), then goals, events, snapshots, the tracker
 * sheet and the public leaderboard entry. The caller may then delete the sign-in itself.
 */
export async function deleteAccountData(uid: string): Promise<void> {
  const id = requireUid(uid);
  await deleteDoc(profileRef(id));
  const subs: string[] = ["goals", "events", "snapshots", "sheets"];
  for (const sub of subs) {
    const snap = await getDocs(collection(db(), "users", id, sub));
    await Promise.all(snap.docs.map((d) => deleteDoc(d.ref)));
  }
  try {
    await deleteDoc(leaderboardRef(id));
  } catch {
    // The leaderboard entry may already be gone; nothing else to clean.
  }
}
