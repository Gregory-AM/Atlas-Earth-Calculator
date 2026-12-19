/**
 * Firestore Security Rules tests (run against the Firestore emulator).
 *
 *   npm run test:rules
 *
 * Start the emulator first (`npm run emulators`), or set FIRESTORE_EMULATOR_HOST to a running one
 * (default 127.0.0.1:8080).
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, before, describe, it } from "node:test";
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { collection, deleteDoc, doc, getDoc, getDocs, orderBy, query, setDoc, Timestamp, updateDoc, where } from "firebase/firestore";
import { PROJECT_ID, profileDocFor, SEED_USERS, seedEmulator, snapshotDocFor } from "./seed";

const host = process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8080";
const [hostname, portText] = host.split(":");

let env: RulesTestEnvironment;

const alice = SEED_USERS[0];

const dbFor = (uid: string | null) => (uid ? env.authenticatedContext(uid).firestore() : env.unauthenticatedContext().firestore());

const validProfile = () => profileDocFor(alice);
const validSnapshot = () => snapshotDocFor(alice, alice.snapshots[0]);
const validCashout = () => ({
  type: "cashout",
  occurredAt: Timestamp.now(),
  abDelta: 0,
  usdDelta: 1,
  parcelDelta: 0,
  metadata: { usdAmount: 1 },
});
const validRollup = () => ({
  type: "ab_rollup",
  occurredAt: Timestamp.now(),
  abDelta: 144,
  usdDelta: 0,
  parcelDelta: 0,
  metadata: { source: "ads", count: 72 },
});
const validMinigame = () => ({
  type: "minigame_session",
  occurredAt: Timestamp.now(),
  abDelta: 120,
  usdDelta: 0,
  parcelDelta: 0,
  metadata: { game: "racer", abSpent: 60, abWon: 180, netAb: 120, wins: 3, rank: 2, placementBracket: "top-10", region: "state" },
});
const validLeaderboard = () => ({
  handle: "Alice Atlas",
  countryCode: "US",
  totalParcels: 155,
  passportBonusPct: 10,
  updatedAt: Timestamp.now(),
});

before(async () => {
  env = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      host: hostname,
      port: Number(portText || 8080),
      rules: readFileSync("firestore.rules", "utf8"),
    },
  });
  await seedEmulator(env);
});

after(async () => {
  await env?.cleanup();
});

describe("signed-out visitors", () => {
  it("cannot read or write private player data", async () => {
    const db = dbFor(null);
    await assertFails(getDoc(doc(db, "users", "alice")));
    await assertFails(getDocs(collection(db, "users", "alice", "snapshots")));
    await assertFails(getDocs(collection(db, "users", "alice", "events")));
    await assertFails(setDoc(doc(db, "users", "alice"), validProfile()));
    await assertFails(setDoc(doc(db, "users", "alice", "snapshots", "s1"), validSnapshot()));
    await assertFails(setDoc(doc(db, "users", "alice", "events", "e1"), validRollup()));
    await assertFails(setDoc(doc(db, "publicLeaderboards", "alice"), validLeaderboard()));
  });

  it("can read the public leaderboard and the boost-tier config", async () => {
    const db = dbFor(null);
    await assertSucceeds(getDoc(doc(db, "publicLeaderboards", "alice")));
    const snap = await assertSucceeds(getDocs(query(collection(db, "publicLeaderboards"), orderBy("totalParcels", "desc"))));
    assert.ok(!snap.empty);

    const config = await assertSucceeds(getDoc(doc(db, "config", "boostTiers")));
    assert.equal(config.exists(), true);
    assert.equal(config.data()?.version, 1);
    assert.ok(Array.isArray(config.data()?.countries?.US));
  });
});

describe("reference config", () => {
  it("players can read the boost-tier config but cannot change it", async () => {
    const db = dbFor("alice");
    await assertSucceeds(getDoc(doc(db, "config", "boostTiers")));
    await assertFails(setDoc(doc(db, "config", "boostTiers"), { version: 2, countries: {}, updatedAt: Timestamp.now() }));
    await assertFails(updateDoc(doc(db, "config", "boostTiers"), { version: 9 }));
    await assertFails(deleteDoc(doc(db, "config", "boostTiers")));
    await assertFails(setDoc(doc(db, "config", "other"), { version: 1 }));
  });
});

describe("owner access", () => {
  it("reads own profile, snapshots and events", async () => {
    const db = dbFor("alice");
    const profile = await assertSucceeds(getDoc(doc(db, "users", "alice")));
    assert.equal(profile.exists(), true);

    const snaps = await assertSucceeds(getDocs(query(collection(db, "users", "alice", "snapshots"), orderBy("recordedAt", "desc"))));
    assert.ok(snaps.size >= 2);
    const dates = snaps.docs.map((d) => (d.data().recordedAt as Timestamp).toMillis());
    assert.deepEqual(dates, [...dates].sort((a, b) => b - a), "snapshots come newest first");
    assert.ok(snaps.docs.every((d) => typeof d.data().estimatedBoostUptimePct === "number"));

    const events = await assertSucceeds(getDocs(query(collection(db, "users", "alice", "events"), orderBy("occurredAt", "desc"))));
    assert.ok(events.size >= 5);
  });

  it("filters events by type, newest first", async () => {
    const db = dbFor("alice");
    const cashouts = await assertSucceeds(
      getDocs(query(collection(db, "users", "alice", "events"), where("type", "==", "cashout"), orderBy("occurredAt", "desc"))),
    );
    assert.equal(cashouts.size, 1);
    assert.equal(cashouts.docs[0].data().type, "cashout");
  });

  it("filters minigame sessions by game (metadata.game), newest first", async () => {
    const db = dbFor("alice");
    const racers = await assertSucceeds(
      getDocs(
        query(
          collection(db, "users", "alice", "events"),
          where("type", "==", "minigame_session"),
          where("metadata.game", "==", "racer"),
          orderBy("occurredAt", "desc"),
        ),
      ),
    );
    assert.equal(racers.size, 2);
    assert.ok(racers.docs.every((d) => d.data().metadata.game === "racer"));

    const byGame = await assertSucceeds(
      getDocs(query(collection(db, "users", "alice", "events"), where("metadata.game", "==", "fishing"), orderBy("occurredAt", "desc"))),
    );
    assert.equal(byGame.size, 1);
  });

  it("filters snapshots by reason, newest first", async () => {
    const db = dbFor("alice");
    const cashouts = await assertSucceeds(
      getDocs(query(collection(db, "users", "alice", "snapshots"), where("reason", "==", "cashout"), orderBy("recordedAt", "desc"))),
    );
    assert.equal(cashouts.size, 1);
  });
});

describe("multi-user isolation", () => {
  it("bob cannot read or write alice's data", async () => {
    const db = dbFor("bob");
    await assertFails(getDoc(doc(db, "users", "alice")));
    await assertFails(getDoc(doc(db, "users", "alice", "snapshots", "snap-01")));
    await assertFails(getDoc(doc(db, "users", "alice", "events", "evt-01")));
    await assertFails(getDocs(collection(db, "users", "alice", "snapshots")));
    await assertFails(getDocs(collection(db, "users", "alice", "events")));
    await assertFails(updateDoc(doc(db, "users", "alice"), { streakDay: 99 }));
    await assertFails(setDoc(doc(db, "users", "alice"), validProfile()));
    await assertFails(setDoc(doc(db, "users", "alice", "snapshots", "bob-1"), validSnapshot()));
    await assertFails(setDoc(doc(db, "users", "alice", "events", "bob-1"), validRollup()));
    await assertFails(setDoc(doc(db, "users", "alice", "events", "bob-2"), validMinigame()));
    await assertFails(setDoc(doc(db, "users", "alice", "sheets", "main"), { rows: [], updatedAt: Timestamp.now(), version: 1 }));
    await assertFails(setDoc(doc(db, "publicLeaderboards", "alice"), validLeaderboard()));
    await assertFails(deleteDoc(doc(db, "publicLeaderboards", "alice")));
  });
});

describe("profile validation", () => {
  it("owner can create a profile with valid data", async () => {
    const db = dbFor("new-user");
    const profile = { ...validProfile(), handle: "New Player" };
    await assertSucceeds(setDoc(doc(db, "users", "new-user"), profile));
  });

  it("accepts a profile without the optional fields (no handle, no titles)", async () => {
    const db = dbFor("bare-user");
    const base = validProfile();
    const { handle: _handle, activeTitles: _titles, ...bare } = base;
    void _handle;
    void _titles;
    await assertSucceeds(setDoc(doc(db, "users", "bare-user"), bare));
  });

  it("rejects a wrong passport bonus for the badge count", async () => {
    const db = dbFor("new-user");
    // 12 badges must give +10%, not +5%.
    await assertFails(setDoc(doc(db, "users", "new-user"), { ...validProfile(), passportBonusPct: 5 }));
    await assertFails(setDoc(doc(db, "users", "new-user"), { ...validProfile(), passportBonusPct: 7 }));
  });

  it("rejects bad portfolio, AB, streak and title values", async () => {
    const db = dbFor("new-user");
    const base = validProfile();
    await assertFails(setDoc(doc(db, "users", "new-user"), { ...base, parcels: { ...base.parcels, common: -1 } }));
    await assertFails(setDoc(doc(db, "users", "new-user"), { ...base, parcels: { ...base.parcels, common: 1.5 } }));
    await assertFails(setDoc(doc(db, "users", "new-user"), { ...base, parcels: { common: 1 } }));
    await assertFails(setDoc(doc(db, "users", "new-user"), { ...base, currentAbBalance: -1 }));
    await assertFails(setDoc(doc(db, "users", "new-user"), { ...base, currentAbBalance: "480" }));
    await assertFails(setDoc(doc(db, "users", "new-user"), { ...base, streakDay: 0 }));
    await assertFails(setDoc(doc(db, "users", "new-user"), { ...base, streakDay: 91 }));
    await assertFails(setDoc(doc(db, "users", "new-user"), { ...base, lastStreakDate: 123 }));
    await assertFails(setDoc(doc(db, "users", "new-user"), { ...base, activeTitles: { mayor: -1, governor: 0, president: 0 } }));
    await assertFails(setDoc(doc(db, "users", "new-user"), { ...base, activeTitles: { mayor: 1 } }));
    await assertFails(setDoc(doc(db, "users", "new-user"), { ...base, activeTitles: { mayor: 1, governor: 0, president: 0, king: 1 } }));
    await assertFails(setDoc(doc(db, "users", "new-user"), { ...base, countryCode: "usa" }));
    await assertFails(setDoc(doc(db, "users", "new-user"), { ...base, explorerClub: "yes" }));
    await assertFails(setDoc(doc(db, "users", "new-user"), { ...base, handle: "x" }));
    await assertFails(setDoc(doc(db, "users", "new-user"), { ...base, secret: "nope" }));
  });

  it("validates every totals field", async () => {
    const db = dbFor("new-user");
    const base = validProfile();
    await assertFails(setDoc(doc(db, "users", "new-user"), { ...base, totals: { ...base.totals, lifetimeRentUsd: -5 } }));
    await assertFails(setDoc(doc(db, "users", "new-user"), { ...base, totals: { ...base.totals, currentRentBalanceUsd: -0.01 } }));
    await assertFails(setDoc(doc(db, "users", "new-user"), { ...base, totals: { ...base.totals, withdrawnUsd: -1 } }));
    await assertFails(setDoc(doc(db, "users", "new-user"), { ...base, totals: { ...base.totals, outOfPocketSpendUsd: -1 } }));
    await assertFails(setDoc(doc(db, "users", "new-user"), { ...base, totals: { ...base.totals, adCyclesLogged: 1.5 } }));
    await assertFails(setDoc(doc(db, "users", "new-user"), { ...base, totals: { ...base.totals, minigameNetAb: "lots" } }));
    await assertFails(setDoc(doc(db, "users", "new-user"), { ...base, totals: { ...base.totals, arcadeAb: "20" } }));
    const { outOfPocketSpendUsd: _spend, ...missingSpend } = base.totals;
    void _spend;
    await assertFails(setDoc(doc(db, "users", "new-user"), { ...base, totals: missingSpend }));
    const { currentAbBalance: _ab, ...missingAb } = base;
    void _ab;
    await assertFails(setDoc(doc(db, "users", "new-user"), missingAb));
    const { lastStreakDate: _date, ...missingDate } = base;
    void _date;
    await assertFails(setDoc(doc(db, "users", "new-user"), missingDate));
  });

  it("owner can update the profile, but not with invalid values", async () => {
    const db = dbFor("alice");
    const current = validProfile();
    await assertSucceeds(
      setDoc(doc(db, "users", "alice"), {
        ...current,
        passportBadges: 31,
        passportBonusPct: 15,
        streakDay: 20,
        parcels: { common: 90, rare: 35, epic: 20, legendary: 10 },
      }),
    );
    // 31 badges need +15%, not +10%.
    await assertFails(setDoc(doc(db, "users", "alice"), { ...current, passportBadges: 31, passportBonusPct: 10 }));
    // Rules check the merged document, so a valid patch passes and an invalid one fails.
    await assertSucceeds(updateDoc(doc(db, "users", "alice"), { streakDay: 25 }));
    await assertFails(updateDoc(doc(db, "users", "alice"), { streakDay: 91 }));
    await assertFails(updateDoc(doc(db, "users", "alice"), { passportBonusPct: 20 }));
    await assertFails(updateDoc(doc(db, "users", "alice"), { currentAbBalance: -10 }));
  });

  it("another user cannot delete a profile", async () => {
    const db = dbFor("bob");
    await assertFails(deleteDoc(doc(db, "users", "alice")));
  });
});

describe("snapshot validation (append-only)", () => {
  it("accepts a valid snapshot", async () => {
    const db = dbFor("alice");
    await assertSucceeds(setDoc(doc(db, "users", "alice", "snapshots", "valid-1"), validSnapshot()));
  });

  it("rejects bad snapshots", async () => {
    const db = dbFor("alice");
    const base = validSnapshot();
    // Total must equal the sum of rarity counts.
    await assertFails(setDoc(doc(db, "users", "alice", "snapshots", "bad-1"), { ...base, totalParcels: 999 }));
    await assertFails(setDoc(doc(db, "users", "alice", "snapshots", "bad-2"), { ...base, reason: "bonus" }));
    await assertFails(setDoc(doc(db, "users", "alice", "snapshots", "bad-3"), { ...base, passportBonusPct: 12 }));
    await assertFails(setDoc(doc(db, "users", "alice", "snapshots", "bad-4"), { ...base, boostTierMultiplier: 500 }));
    await assertFails(setDoc(doc(db, "users", "alice", "snapshots", "bad-5"), { ...base, effectiveRatePerSecUsd: -1 }));
    await assertFails(setDoc(doc(db, "users", "alice", "snapshots", "bad-6"), { ...base, rentBalanceUsd: -2 }));
    await assertFails(setDoc(doc(db, "users", "alice", "snapshots", "bad-7"), { ...base, note: "x".repeat(281) }));
    await assertFails(setDoc(doc(db, "users", "alice", "snapshots", "bad-8"), { ...base, recordedAt: "yesterday" }));
    await assertFails(setDoc(doc(db, "users", "alice", "snapshots", "bad-9"), { ...base, extra: true }));
    // Boost uptime must be 0-100 and is required.
    await assertFails(setDoc(doc(db, "users", "alice", "snapshots", "bad-10"), { ...base, estimatedBoostUptimePct: 150 }));
    await assertFails(setDoc(doc(db, "users", "alice", "snapshots", "bad-11"), { ...base, estimatedBoostUptimePct: -5 }));
    const { estimatedBoostUptimePct: _uptime, ...missingUptime } = base;
    void _uptime;
    await assertFails(setDoc(doc(db, "users", "alice", "snapshots", "bad-12"), missingUptime));
  });

  it("snapshots cannot be changed or removed", async () => {
    const db = dbFor("alice");
    await assertSucceeds(getDoc(doc(db, "users", "alice", "snapshots", "valid-1")));
    await assertFails(updateDoc(doc(db, "users", "alice", "snapshots", "valid-1"), { note: "edited" }));
    await assertFails(deleteDoc(doc(db, "users", "alice", "snapshots", "valid-1")));
  });
});

describe("event validation (append-only)", () => {
  it("accepts valid cashout, rollup and minigame events", async () => {
    const db = dbFor("alice");
    await assertSucceeds(setDoc(doc(db, "users", "alice", "events", "valid-cashout"), validCashout()));
    await assertSucceeds(setDoc(doc(db, "users", "alice", "events", "valid-rollup"), validRollup()));
    await assertSucceeds(setDoc(doc(db, "users", "alice", "events", "valid-minigame"), validMinigame()));
    await assertSucceeds(
      setDoc(doc(db, "users", "alice", "events", "valid-rollup-2"), {
        ...validRollup(),
        metadata: { source: "mayor_royalties" },
      }),
    );
  });

  it("rejects bad events", async () => {
    const db = dbFor("alice");
    const base = validCashout();
    await assertFails(setDoc(doc(db, "users", "alice", "events", "bad-1"), { ...base, type: "mine" }));
    await assertFails(setDoc(doc(db, "users", "alice", "events", "bad-2"), { ...base, parcelDelta: 1.5 }));
    await assertFails(setDoc(doc(db, "users", "alice", "events", "bad-3"), { ...base, abDelta: "many" }));
    await assertFails(setDoc(doc(db, "users", "alice", "events", "bad-4"), { ...base, occurredAt: 123 }));
    const hugeMeta: Record<string, number> = {};
    for (let i = 0; i < 21; i++) hugeMeta[`k${i}`] = i;
    await assertFails(setDoc(doc(db, "users", "alice", "events", "bad-5"), { ...base, metadata: hugeMeta }));
    await assertFails(setDoc(doc(db, "users", "alice", "events", "bad-6"), { ...base, metadata: ["not", "a", "map"] }));
    await assertFails(setDoc(doc(db, "users", "alice", "events", "bad-7"), { ...base, metadata: {} }));
    await assertFails(setDoc(doc(db, "users", "alice", "events", "bad-8"), { ...base, extra: 1 }));
  });

  it("validates minigame_session metadata", async () => {
    const db = dbFor("alice");
    const base = validMinigame();
    const meta = base.metadata;
    await assertFails(setDoc(doc(db, "users", "alice", "events", "mg-1"), { ...base, metadata: { ...meta, game: "poker" } }));
    await assertFails(setDoc(doc(db, "users", "alice", "events", "mg-2"), { ...base, metadata: { game: "racer", abSpent: 60, abWon: 180 } }));
    await assertFails(setDoc(doc(db, "users", "alice", "events", "mg-3"), { ...base, metadata: { ...meta, abSpent: -1 } }));
    await assertFails(setDoc(doc(db, "users", "alice", "events", "mg-4"), { ...base, metadata: { ...meta, netAb: "120" } }));
    await assertFails(setDoc(doc(db, "users", "alice", "events", "mg-5"), { ...base, metadata: { ...meta, region: "world" } }));
    await assertFails(setDoc(doc(db, "users", "alice", "events", "mg-6"), { ...base, metadata: { ...meta, wins: 1.5 } }));
    await assertFails(setDoc(doc(db, "users", "alice", "events", "mg-7"), { ...base, metadata: { ...meta, placementBracket: "x".repeat(33) } }));
    await assertFails(setDoc(doc(db, "users", "alice", "events", "mg-8"), { ...base, metadata: { ...meta, player: "bob" } }));
    // Minimal metadata (game, abSpent, abWon, netAb) is fine.
    await assertSucceeds(
      setDoc(doc(db, "users", "alice", "events", "mg-ok"), {
        ...base,
        metadata: { game: "other", abSpent: 0, abWon: 0, netAb: 0 },
      }),
    );
  });

  it("validates ab_rollup metadata", async () => {
    const db = dbFor("alice");
    const base = validRollup();
    await assertFails(setDoc(doc(db, "users", "alice", "events", "roll-1"), { ...base, metadata: { source: "clicks" } }));
    await assertFails(setDoc(doc(db, "users", "alice", "events", "roll-2"), { ...base, metadata: { count: 72 } }));
    await assertFails(setDoc(doc(db, "users", "alice", "events", "roll-3"), { ...base, metadata: { source: "ads", count: -1 } }));
    await assertFails(setDoc(doc(db, "users", "alice", "events", "roll-4"), { ...base, metadata: { source: "ads", count: 1.5 } }));
    await assertFails(setDoc(doc(db, "users", "alice", "events", "roll-5"), { ...base, metadata: { source: "ads", day: "Friday" } }));
  });

  it("accepts boost logs, badge purchases and Atlas Bucks transactions", async () => {
    const db = dbFor("alice");
    const base = validCashout();
    await assertSucceeds(
      setDoc(doc(db, "users", "alice", "events", "valid-boost"), {
        ...base,
        type: "boost_session",
        abDelta: 0,
        usdDelta: 0,
        metadata: { date: "2026-03-01", hours: 18.5, multiplier: 30 },
      }),
    );
    await assertSucceeds(
      setDoc(doc(db, "users", "alice", "events", "valid-badge"), {
        ...base,
        type: "badge_purchase",
        abDelta: -200,
        usdDelta: 0,
        metadata: { kind: "city", name: "Cedar Park", region: "TX", costAb: 200, count: 1 },
      }),
    );
    await assertSucceeds(
      setDoc(doc(db, "users", "alice", "events", "valid-tx"), {
        ...base,
        type: "ab_transaction",
        abDelta: -1000,
        usdDelta: 0,
        metadata: { category: "parcel_purchase", label: "10 parcels", count: 10 },
      }),
    );
    await assertSucceeds(
      setDoc(doc(db, "users", "alice", "events", "valid-tx-2"), {
        ...base,
        type: "ab_transaction",
        abDelta: 50,
        usdDelta: 0,
        metadata: { category: "other_income" },
      }),
    );
  });

  it("rejects bad boost, badge and transaction events", async () => {
    const db = dbFor("alice");
    const base = validCashout();
    const boost = { ...base, type: "boost_session", abDelta: 0, usdDelta: 0, metadata: { date: "2026-03-01", hours: 18.5, multiplier: 30 } };
    await assertFails(setDoc(doc(db, "users", "alice", "events", "bboost-1"), { ...boost, metadata: { date: "2026-03-01", hours: 25, multiplier: 30 } }));
    await assertFails(setDoc(doc(db, "users", "alice", "events", "bboost-2"), { ...boost, metadata: { date: "March 1", hours: 12, multiplier: 30 } }));
    await assertFails(setDoc(doc(db, "users", "alice", "events", "bboost-3"), { ...boost, metadata: { date: "2026-03-01", hours: 12, multiplier: 300 } }));
    await assertFails(setDoc(doc(db, "users", "alice", "events", "bboost-4"), { ...boost, abDelta: 5 }));
    const badge = { ...base, type: "badge_purchase", abDelta: -200, usdDelta: 0, metadata: { kind: "state", name: "Texas" } };
    await assertFails(setDoc(doc(db, "users", "alice", "events", "bbadge-1"), { ...badge, metadata: { kind: "country", name: "Texas" } }));
    await assertFails(setDoc(doc(db, "users", "alice", "events", "bbadge-2"), { ...badge, metadata: { kind: "state", name: "" } }));
    await assertFails(setDoc(doc(db, "users", "alice", "events", "bbadge-3"), { ...badge, metadata: { kind: "state", name: "Texas", tier: "L2" } }));
    const tx = { ...base, type: "ab_transaction", abDelta: -100, usdDelta: 0, metadata: { category: "parcel_purchase" } };
    await assertFails(setDoc(doc(db, "users", "alice", "events", "btx-1"), { ...tx, metadata: { category: "gift" } }));
    await assertFails(setDoc(doc(db, "users", "alice", "events", "btx-2"), { ...tx, metadata: { category: "parcel_purchase", label: "x".repeat(61) } }));
    await assertFails(setDoc(doc(db, "users", "alice", "events", "btx-3"), { ...tx, metadata: { category: "parcel_purchase", count: 1.5 } }));
  });

  it("events cannot be changed or removed", async () => {
    const db = dbFor("alice");
    await assertFails(updateDoc(doc(db, "users", "alice", "events", "valid-cashout"), { usdDelta: 99 }));
    await assertFails(deleteDoc(doc(db, "users", "alice", "events", "valid-cashout")));
  });
});

describe("goals (users/{uid}/goals/{goalId})", () => {
  const validGoal = () => ({ metric: "parcels", target: 500, label: "Reach 500 parcels", createdAt: Timestamp.now(), updatedAt: Timestamp.now() });

  it("owner can create, edit and delete goals", async () => {
    const db = dbFor("alice");
    await assertSucceeds(setDoc(doc(db, "users", "alice", "goals", "g1"), validGoal()));
    await assertSucceeds(updateDoc(doc(db, "users", "alice", "goals", "g1"), { target: 750, updatedAt: Timestamp.now() }));
    await assertSucceeds(getDoc(doc(db, "users", "alice", "goals", "g1")));
    await assertSucceeds(getDocs(collection(db, "users", "alice", "goals")));
    await assertSucceeds(deleteDoc(doc(db, "users", "alice", "goals", "g1")));
  });

  it("rejects bad goals and other users", async () => {
    const db = dbFor("alice");
    await assertFails(setDoc(doc(db, "users", "alice", "goals", "g2"), { ...validGoal(), metric: "moon" }));
    await assertFails(setDoc(doc(db, "users", "alice", "goals", "g3"), { ...validGoal(), target: -5 }));
    await assertFails(setDoc(doc(db, "users", "alice", "goals", "g4"), { ...validGoal(), label: "x".repeat(41) }));
    await assertFails(setDoc(doc(db, "users", "alice", "goals", "g5"), { metric: "parcels", target: 500 }));
    await assertFails(setDoc(doc(db, "users", "alice", "goals", "g6"), { ...validGoal(), owner: "alice" }));
    await assertFails(setDoc(doc(dbFor("bob"), "users", "alice", "goals", "g7"), validGoal()));
    await assertFails(getDocs(collection(dbFor("bob"), "users", "alice", "goals")));
  });
});

describe("account deletion", () => {
  it("removes history only after the profile is gone, and only for the owner", async () => {
    const uid = "erasee";
    const clock = Timestamp.now();
    await env.withSecurityRulesDisabled(async (ctx) => {
      const admin = ctx.firestore();
      await setDoc(doc(admin, "users", uid), {
        handle: "Erasee",
        countryCode: "US",
        startedAt: clock,
        parcels: { common: 5, rare: 0, epic: 0, legendary: 0 },
        passportBadges: 0,
        passportBonusPct: 0,
        explorerClub: false,
        currentAbBalance: 100,
        streakDay: 1,
        lastStreakDate: clock,
        totals: { lifetimeRentUsd: 0, currentRentBalanceUsd: 0, withdrawnUsd: 0, rentConvertedToAbUsd: 0, outOfPocketSpendUsd: 0, adCyclesLogged: 0, minigameNetAb: 0, arcadeAb: 0, surveyAb: 0, wheelAb: 0, merchantAb: 0 },
        updatedAt: clock,
      });
      await setDoc(doc(admin, "users", uid, "snapshots", "s1"), { recordedAt: clock, reason: "manual", totalParcels: 5, rarityCounts: { common: 5, rare: 0, epic: 0, legendary: 0 }, passportBonusPct: 0, boostTierMultiplier: 30, effectiveRatePerSecUsd: 0, estimatedBoostUptimePct: 100, rentBalanceUsd: 0, cumulativeWithdrawnUsd: 0, note: "" });
      await setDoc(doc(admin, "users", uid, "events", "e1"), { type: "ab_transaction", occurredAt: clock, abDelta: -100, usdDelta: 0, parcelDelta: 0, metadata: { category: "parcel_purchase" } });
      await setDoc(doc(admin, "users", uid, "goals", "g1"), { metric: "parcels", target: 10, label: "Ten", createdAt: clock, updatedAt: clock });
      await setDoc(doc(admin, "publicLeaderboards", uid), { handle: "Erasee", countryCode: "US", totalParcels: 5, passportBonusPct: 0, updatedAt: clock });
    });
    const db = dbFor(uid);
    // While the profile exists, history stays append-only.
    await assertFails(deleteDoc(doc(db, "users", uid, "snapshots", "s1")));
    await assertFails(deleteDoc(doc(db, "users", uid, "events", "e1")));
    await assertFails(deleteDoc(doc(db, "publicLeaderboards", uid)));
    // Another user can never delete it.
    await assertFails(deleteDoc(doc(dbFor("bob"), "users", uid)));
    // The owner deletes the profile first, then the rest.
    await assertSucceeds(deleteDoc(doc(db, "users", uid)));
    await assertSucceeds(deleteDoc(doc(db, "users", uid, "snapshots", "s1")));
    await assertSucceeds(deleteDoc(doc(db, "users", uid, "events", "e1")));
    await assertSucceeds(deleteDoc(doc(db, "users", uid, "goals", "g1")));
    await assertSucceeds(deleteDoc(doc(db, "publicLeaderboards", uid)));
  });
});

describe("public leaderboard validation", () => {
  it("owner can write only the display fields", async () => {
    const db = dbFor("alice");
    await assertSucceeds(setDoc(doc(db, "publicLeaderboards", "alice"), validLeaderboard()));
    await assertFails(setDoc(doc(db, "publicLeaderboards", "alice"), { ...validLeaderboard(), email: "alice@example.com" }));
    await assertFails(setDoc(doc(db, "publicLeaderboards", "alice"), { ...validLeaderboard(), totals: {} }));
    await assertFails(setDoc(doc(db, "publicLeaderboards", "alice"), { ...validLeaderboard(), handle: "a" }));
    await assertFails(setDoc(doc(db, "publicLeaderboards", "alice"), { ...validLeaderboard(), countryCode: "USA" }));
    await assertFails(setDoc(doc(db, "publicLeaderboards", "alice"), { ...validLeaderboard(), totalParcels: -5 }));
    await assertFails(setDoc(doc(db, "publicLeaderboards", "alice"), { ...validLeaderboard(), passportBonusPct: 3 }));
    await assertFails(setDoc(doc(db, "publicLeaderboards", "alice"), { handle: "Alice Atlas" }));
  });

  it("leaderboard docs cannot be deleted", async () => {
    const db = dbFor("alice");
    await assertFails(deleteDoc(doc(db, "publicLeaderboards", "alice")));
  });
});

describe("tracker sheet (users/{uid}/sheets/main)", () => {
  it("owner can save a valid sheet, others cannot", async () => {
    const sheet = {
      rows: [{ id: "r1", date: "2026-01-01", common: 1, rare: 0, epic: 0, legendary: 0, badges: 0, balance: 0, note: "" }],
      updatedAt: Timestamp.now(),
      version: 1,
    };
    await assertSucceeds(setDoc(doc(dbFor("alice"), "users", "alice", "sheets", "main"), sheet));
    await assertFails(setDoc(doc(dbFor("bob"), "users", "alice", "sheets", "main"), sheet));
    await assertFails(setDoc(doc(dbFor("alice"), "users", "alice", "sheets", "other"), sheet));
    await assertFails(setDoc(doc(dbFor("alice"), "users", "alice", "sheets", "main"), { rows: "nope", updatedAt: Timestamp.now(), version: 1 }));
    await assertFails(getDocs(collection(dbFor("alice"), "users", "alice", "sheets")));
  });
});
