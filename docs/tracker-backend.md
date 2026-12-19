# Player tracker backend

This is the service layer for the multi-user player tracking dashboard. The tracker page at `/tracker/` keeps its simple sheet (saved to `users/{uid}/sheets/main`). New UI for the full dashboard uses the code below.

## Files

| Path | What it does |
| --- | --- |
| `src/domain/tracker.ts` | Pure math: rent, boost tiers, passport bonus, SRB, annual projection, minigame and Atlas Bucks analytics, streak cycle, snapshot diff. |
| `src/backend/types.ts` | Firestore schema types, event metadata shapes and input types. |
| `src/backend/auth.ts` | Email/password and Google Sign-In helpers, plus plain error messages. |
| `src/backend/repository.ts` | Typed reads, real-time listeners, config loader and transaction actions. |
| `firestore.rules` | Security Rules (owner-only data, append-only history, validated leaderboard, read-only config). |
| `firestore.indexes.json` | Composite indexes for snapshots, events (type and game filters) and the leaderboard. |
| `firebase.json` | Emulator settings for Firestore. |
| `tests/domain.test.ts` | Unit tests for the math. |
| `tests/rules.test.ts` | Security Rules tests against the Firestore emulator. |
| `tests/seed.ts` | Emulator seed data (3 demo players + boost-tier config). |
| `scripts/seed-emulator.ts` | Writes the seed data to a running emulator. |

## Firestore data

### `users/{uid}` (owner only)

| Field | Type | Notes |
| --- | --- | --- |
| `handle` | string, optional | 3–24 letters, numbers, spaces, `. _ -`. Shown on the public leaderboard. |
| `countryCode` | string | Two uppercase letters, e.g. `US`. |
| `startedAt` | timestamp | When the player joined the tracker. |
| `parcels` | map | `{ common, rare, epic, legendary }`, whole numbers 0–1,000,000. |
| `passportBadges` | int | 0 or more. |
| `passportBonusPct` | int | Must match the badge tier: 1–10 = 5, 11–30 = 10, 31–60 = 15, 61–100 = 20, 101+ = 25, else 0. |
| `explorerClub` | bool | |
| `activeTitles` | map, optional | `{ mayor, governor, president }` title counts. |
| `currentAbBalance` | number | Atlas Bucks the player has now. |
| `streakDay` | int | 1–90. |
| `lastStreakDate` | timestamp | Last day the login streak was checked. |
| `totals` | map | `lifetimeRentUsd`, `currentRentBalanceUsd`, `withdrawnUsd`, `rentConvertedToAbUsd`, `outOfPocketSpendUsd`, `adCyclesLogged`, `minigameNetAb`, `arcadeAb`, `surveyAb`, `wheelAb`, `merchantAb`. |
| `updatedAt` | timestamp | |

### `users/{uid}/snapshots/{snapshotId}` (owner only, append-only)

Written on meaningful changes only (not clicks): `recordedAt` (timestamp), `reason` (`manual | parcel_purchase | badge_tier_up | cashout | tier_jump`), `totalParcels` (must equal the sum of `rarityCounts`), `rarityCounts`, `passportBonusPct`, `boostTierMultiplier`, `effectiveRatePerSecUsd`, `estimatedBoostUptimePct` (0–100), `rentBalanceUsd`, `cumulativeWithdrawnUsd`, `note` (up to 280 characters).

### `users/{uid}/events/{eventId}` (owner only, append-only)

`type` (`parcels_delta | badge_purchase | cashout | rent_to_ab | streak_milestone | srb_session | ab_rollup | minigame_session`), `occurredAt` (timestamp), `abDelta`, `usdDelta`, `parcelDelta`, `metadata` (1–20 keys).

- `minigame_session` metadata: `{ game: racer | fishing | golf | warship | bowling | other, abSpent, abWon, netAb, wins?, rank?, placementBracket?, region?: state | country }`.
- `ab_rollup` metadata: `{ source: ads | arcade | surveys | wheel_spin | merchant | mayor_royalties, count? }`.

### `config/boostTiers` (read-only for players)

`{ version, countries: { US: [{ minParcels, multiplier }, ...], ... }, updatedAt }`. Players read it; only the console or an admin can write it. When a country is missing the built-in table is used (US table: 150 parcels = 30×, 151 = 20×, down to 2× from 1,501).

### `publicLeaderboards/{uid}` (read by anyone, written only by the owner)

`handle`, `countryCode`, `totalParcels`, `passportBonusPct`, `updatedAt`. No emails, totals or event logs. The repository updates it in the same transaction as the profile.

### `users/{uid}/sheets/main` (existing tracker page)

`{ rows, updatedAt, version }`, owner only. Kept so the current tracker page keeps working.

### What is not stored

- No single 20-minute ad clicks and no single minigame matches. Store rollups (`ab_rollup`) and post-event summaries (`minigame_session`).
- No live second-by-second rent balance. The UI works out live accrual from the latest snapshot's `effectiveRatePerSecUsd` and `recordedAt`.

## Service API (`src/backend/repository.ts`)

```ts
// Profile
await createProfile(uid, { handle, countryCode, parcels, passportBadges, explorerClub, activeTitles, currentAbBalance, streakDay, totals });
await getProfile(uid);
const stop = subscribeProfile(uid, (profile) => { ... });
await updateProfile(uid, { parcels, passportBadges, ... }); // recomputes passportBonusPct, syncs leaderboard

// History (newest first)
await listSnapshots(uid, { limit: 100, reason, from, to });
subscribeSnapshots(uid, (snapshots) => { ... }, { limit: 100 });
await getLatestSnapshot(uid);
await listEvents(uid, { limit: 100, type, game, from, to }); // game filters metadata.game
subscribeEvents(uid, (events) => { ... }, { type, game });

// Reference config
await getBoostTiersConfig();          // config/boostTiers, falls back to built-in tables
subscribeBoostTiersConfig((config) => { ... });

// Recorded actions (one transaction each)
await recordParcelUpdate(uid, { parcels, passportBadges, abDelta, estimatedBoostUptimePct, rentBalanceUsd, note });
await recordCashout(uid, { usdAmount, abDelta, rentConvertedToAbUsd, outOfPocketSpendUsdDelta, rentBalanceUsd, note });
await recordStreakCheckpoint(uid, { streakDay, explorerClub, note });
await recordAbRollup(uid, { source, abDelta, count, usdDelta });          // profile + event (no snapshot)
await recordMinigameSession(uid, { game, abSpent, abWon, wins, rank, placementBracket, region }); // profile + event

// Public leaderboard
await listLeaderboard(50);
```

- `recordParcelUpdate`, `recordCashout` and `recordStreakCheckpoint` write the profile, a snapshot, an event and the leaderboard doc in one transaction.
- `recordAbRollup` and `recordMinigameSession` update `currentAbBalance` and totals, and add one event. No snapshot.
- `recordStreakCheckpoint` adds the day's login bonus to the balance and the ledger.
- `recordParcelUpdate` picks the snapshot reason when none is given: badge tier change → `badge_tier_up`, boost tier change → `tier_jump`, new parcels → `parcel_purchase`, nothing changed → `manual`.

## Domain math (`src/domain/tracker.ts`)

- `baseRentPerSec(counts)` — `common 1.1e-9`, `rare 1.6e-9`, `epic 2.2e-9`, `legendary 4.4e-9` USD/sec.
- `passportBonusPct(badges)`, `nextPassportTier(badges)`.
- `tiersForCountry(countryCode, config)`, `boostMultiplier(total, country, config)`, `boostTierFor`, `nextBoostTier`.
- `effectiveRatePerSec(counts, passportPct, country, boostUptimePct, config)` — `(base × boost × u + base × (1 − u)) × (1 + pct / 100)`, with `u = uptime / 100`.
- `nextTierJump(counts, passportPct, country, config)` — parcels to the next tier, AB cost at 25 AB (base) and 33 AB (month end), and the rent change (often a drop at 150 → 151).
- `srbWindowEstimate(counts, passportPct, country, hours, config)` — 50× for 32 hours on the first 150,000 parcels.
- `annualRentProjection(counts, passportPct, country, { boostUptimePct, srbEventsPerMonth, config })` — yearly base, yearly SRB uplift, daily and monthly averages.
- `rarityDistribution(counts)` — portfolio share per rarity against odds (50/30/15/5).
- `diffSnapshots(from, to, { outOfPocketSpendUsd })` — parcels gained, rarity drift, rate change, rent earned, net cash ROI, break-even dollars and days, cashout speed.
- `analyzeMinigames(sessions)` — net AB, ROI %, average profit per event, best session, win rate and breakdown by game; most and least profitable game.
- `abSourceBreakdown({ ads, minigames, arcade, surveys, wheel_spin, merchant, mayor_royalties })` — share by source and by group (passive ads, minigames, extras).
- `streakCycle(streakDay, explorerClub)`, `streakRewardForDay(day, explorerClub)` — 90-day cycle: Day 7: 8, Day 14: 25, Day 30: 50, Day 60: 80, Day 90: 200 AB, with Explorer Club rewards (90 AB a day, bigger milestones).

## Tests

```bash
npm run test:domain     # pure math unit tests (no emulator needed)
npm run emulators       # start the Firestore emulator (Java is needed)
npm run seed:emulator   # optional: write the demo players and config to the emulator
npm run test:rules      # Security Rules tests against the emulator
npm test                # both
```

The rules tests connect to `127.0.0.1:8080`. Set `FIRESTORE_EMULATOR_HOST` to use another host or port.

## Deploying rules, indexes and config

```bash
npx firebase deploy --only firestore:rules,firestore:indexes --project atlasearthcalculator
```

The `config/boostTiers` document must be created from the Firebase console (or an admin script), since clients cannot write to `config`. Its shape is in `tests/seed.ts` (`boostTiersConfigDoc()`).

## Sign-in methods

Turn on both in the Firebase console under **Authentication → Sign-in method**:

1. **Email/Password**
2. **Google** — pick a support email and add your site domain under Authentication → Settings → Authorized domains.

The tracker page offers both: the **Continue with Google** button and the email form. The service layer has the same helpers in `src/backend/auth.ts`.

## Dashboard analytics and new records (v2)

The `/tracker/` dashboard now has pages for Overview, Portfolio, Earnings, Boost, Passport, Atlas Bucks, Minigames, Goals & milestones, Insights, History & data, Daily sheet and Settings.
Pages live in `src/tracker/dash/` (`pages.tsx`, `pages-overview.tsx`, `pages-bucks.tsx`, `pages-settings.tsx`, `pages-earnings.tsx`, `pages-boost.tsx`, `pages-passport.tsx`, `pages-goals.tsx`, `pages-insights.tsx`). Pure analytics are in `src/domain/analytics.ts` (tested by `tests/analytics.test.ts`). `tests/render-smoke.tsx` renders every page with static data and with an empty account.

### Additional collections and events

| Path | Shape | Notes |
| --- | --- | --- |
| `users/{uid}/goals/{goalId}` | `{ metric, target, label, createdAt, updatedAt }` | Owner only. `metric` is one of `parcels`, `legendary`, `rent_balance`, `lifetime_rent`, `badges`, `atlas_bucks`. Fully editable. |
| `events` type `boost_session` | metadata `{ date: "YYYY-MM-DD", hours: 0–24, multiplier: 1–100, note? }` | One manually logged boost day. `abDelta`, `usdDelta`, `parcelDelta` must be 0. |
| `events` type `ab_transaction` | metadata `{ category, label?, count?, note? }` | Manual Atlas Bucks transaction. `category` is `parcel_purchase`, `badge_purchase`, `rent_to_ab`, `cashout`, `other_spend` or `other_income`. |
| `events` type `badge_purchase` | metadata `{ kind: "city" \| "state", name, region?, costAb?, count? }` | Written by `recordBadgePurchase` together with the badge count and Atlas Bucks balance update. |

### New repository functions

```ts
subscribeGoals(uid, goals => {...}); createGoal(uid, { metric, target, label }); updateGoal(uid, goalId, { target }); deleteGoal(uid, goalId);
await recordBoostSession(uid, { date, hours, multiplier, note });           // event only
await recordBadgePurchase(uid, { kind, name, region, costAb, count });      // profile + snapshot + event
await recordAbTransaction(uid, { category, abDelta, label, count });        // profile + event
await deleteAccountData(uid);                                               // profile → goals/events/snapshots/sheets → leaderboard
```

### Account deletion rule

The profile may be deleted by its owner (`allow delete: if isOwner(uid)`). Snapshots, events and the leaderboard entry stay append-only while the profile exists; they become deletable by their owner only after the profile document is gone (`!exists(users/{uid})`). `deleteAccountData` follows that order. Goals are owner-editable at all times.

### Data sources shown in the UI

Every statistic carries a `SourceTag`: **Account** / **Entered** (player-entered), **History** (saved snapshot or ledger row), **Calculated** (published rates applied to saved numbers), **Estimate** (projection). Atlas Earth has no public API, so the dashboard never claims live game data. Player preferences (theme, display currency, overview sections, notification categories, manual boost multiplier/timer, read insights) live in `localStorage` under `atlas-earth-dashboard-prefs-v1` (`src/tracker/prefs.ts`). CSV/JSON exports are built in `src/tracker/export.ts`.
