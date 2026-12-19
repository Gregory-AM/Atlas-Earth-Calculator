/**
 * Derives every dashboard figure from the profile, snapshots, events and boost-tier config.
 *
 * Nothing here is live game data: Atlas Earth has no public API, so these are calculated from the
 * player's saved numbers with the game's published rates (see src/config/game.ts).
 */
import type { PlayerEvent, Profile, Snapshot } from "../../backend/types";
import { BUCKS_PER_AD } from "../../config/game";
import {
  abLedgerFromEvents,
  boostLogsFromEvents,
  boostOverview,
  buildInsights,
  buildProgressContext,
  earningsBreakdown,
  historyFromSnapshots,
  nextMilestones,
  passportOverview,
  rarityIncome,
  summarizeAbLedger,
} from "../../domain/analytics";
import {
  abSourceBreakdown,
  analyzeMinigames,
  annualRentProjection,
  boostMultiplier,
  boostTierFor,
  diffSnapshots,
  effectiveRatePerSec,
  nextPassportTier,
  nextTierJump,
  rarityDistribution,
  srbWindowEstimate,
  streakCycle,
  totalParcels,
  type BoostTiersConfig,
  type MinigameSession,
} from "../../domain/tracker";
import { asGame } from "./ui";

const DAY = 86_400;

function metaNumber(meta: Record<string, unknown>, key: string): number | undefined {
  return typeof meta[key] === "number" && Number.isFinite(meta[key]) ? (meta[key] as number) : undefined;
}

export interface DeriveOptions {
  /** Manual boost multiplier override. Null or missing = use the country tier table. */
  boostOverride?: number | null;
  lastSyncAt?: Date | null;
  syncError?: string | null;
}

export function deriveDashboard(profile: Profile, snapshots: Snapshot[], events: PlayerEvent[], config: BoostTiersConfig | null, opts: DeriveOptions = {}) {
  const counts = profile.parcels;
  const total = totalParcels(counts);
  const latestSnapshot = snapshots[0] ?? null;
  const uptime = latestSnapshot?.estimatedBoostUptimePct ?? 100;
  const tierBoost = boostMultiplier(total, profile.countryCode, config);
  const usingManualBoost = typeof opts.boostOverride === "number" && opts.boostOverride >= 1;
  const boost = usingManualBoost ? (opts.boostOverride as number) : tierBoost;
  const tier = boostTierFor(total, profile.countryCode, config);
  const nextTier = nextTierJump(counts, profile.passportBonusPct, profile.countryCode, config);
  // effectiveRatePerSec uses the tier boost; scale it to the manual multiplier when one is set.
  const baseRatePerSec = effectiveRatePerSec(counts, profile.passportBonusPct, profile.countryCode, uptime, config);
  const ratePerSec = usingManualBoost && tierBoost > 0 ? baseRatePerSec * (boost / tierBoost) : baseRatePerSec;
  const perDay = ratePerSec * DAY;
  const projection = annualRentProjection(counts, profile.passportBonusPct, profile.countryCode, {
    boostUptimePct: uptime,
    srbEventsPerMonth: 2,
    config,
  });
  if (usingManualBoost && tierBoost > 0) {
    projection.yearlyTotalUsd *= boost / tierBoost;
    projection.yearlyBaseUsd *= boost / tierBoost;
    projection.yearlySrbUpliftUsd *= boost / tierBoost;
    projection.dailyAverageUsd *= boost / tierBoost;
    projection.monthlyAverageUsd *= boost / tierBoost;
  }
  const srb = srbWindowEstimate(counts, profile.passportBonusPct, profile.countryCode, undefined, config);
  const distribution = rarityDistribution(counts);
  const passport = nextPassportTier(profile.passportBadges);
  const streak = streakCycle(profile.streakDay, profile.explorerClub);

  const sessions: MinigameSession[] = events
    .filter((e) => e.type === "minigame_session")
    .map((e) => ({
      game: asGame(e.metadata.game),
      abSpent: metaNumber(e.metadata, "abSpent") ?? 0,
      abWon: metaNumber(e.metadata, "abWon") ?? 0,
      wins: metaNumber(e.metadata, "wins"),
      rank: metaNumber(e.metadata, "rank"),
      region: e.metadata.region === "state" || e.metadata.region === "country" ? e.metadata.region : undefined,
    }));
  const minigames = analyzeMinigames(sessions);

  const royalties = events
    .filter((e) => e.type === "ab_rollup" && e.metadata.source === "mayor_royalties")
    .reduce((sum, e) => sum + e.abDelta, 0);
  const sources = abSourceBreakdown({
    ads: profile.totals.adCyclesLogged * BUCKS_PER_AD,
    minigames: profile.totals.minigameNetAb,
    arcade: profile.totals.arcadeAb,
    surveys: profile.totals.surveyAb,
    wheel_spin: profile.totals.wheelAb,
    merchant: profile.totals.merchantAb,
    mayor_royalties: royalties,
  });

  // snapshots arrive newest first; compare the oldest one we have with the newest.
  const oldest = snapshots.length > 1 ? snapshots[snapshots.length - 1] : null;
  const newest = snapshots.length > 1 ? snapshots[0] : null;
  const diff = oldest && newest ? diffSnapshots(oldest, newest, { outOfPocketSpendUsd: profile.totals.outOfPocketSpendUsd }) : null;

  /* analytics from src/domain/analytics.ts */
  const earnings = earningsBreakdown(ratePerSec);
  const rarity = rarityIncome(counts, boost, 1 + profile.passportBonusPct / 100, uptime);
  const passportFactor = 1 + profile.passportBonusPct / 100;
  const boostInfo = boostOverview({
    counts,
    passportPct: profile.passportBonusPct,
    countryCode: profile.countryCode,
    multiplier: boost,
    uptimePct: uptime,
    logs: boostLogsFromEvents(events),
    config,
    startedAt: profile.startedAt,
  });
  const passportInfo = passportOverview({
    badges: profile.passportBadges,
    counts,
    countryCode: profile.countryCode,
    uptimePct: uptime,
    config,
    events,
  });
  const history = historyFromSnapshots(snapshots);
  const ledger = abLedgerFromEvents(events);
  const ledgerSummary = summarizeAbLedger(ledger);
  const progressCtx = buildProgressContext(profile, snapshots, events, perDay);
  const milestones = nextMilestones(progressCtx);
  const insights = buildInsights({
    profile,
    snapshots,
    events,
    config,
    lastSyncAt: opts.lastSyncAt ?? null,
    syncError: opts.syncError ?? null,
  });
  const yearlyWithSrb = projection.yearlyTotalUsd;
  const srbUpliftThisYear = srb.upliftUsd * 2 * 12 * (usingManualBoost && tierBoost > 0 ? boost / tierBoost : 1);
  void passportFactor;

  return {
    total,
    latestSnapshot,
    uptime,
    boost,
    tierBoost,
    usingManualBoost,
    tier,
    nextTier,
    ratePerSec,
    perDay,
    projection,
    srb,
    distribution,
    passport,
    streak,
    minigames,
    sources,
    royalties,
    diff,
    earnings,
    rarity,
    boostInfo,
    passportInfo,
    history,
    ledger,
    ledgerSummary,
    progressCtx,
    milestones,
    insights,
    yearlyWithSrb,
    srbUpliftThisYear,
  };
}

export type DashboardDerived = ReturnType<typeof deriveDashboard>;
