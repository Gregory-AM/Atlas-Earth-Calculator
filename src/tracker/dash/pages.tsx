/**
 * Portfolio, Minigames and History & data pages of the analytics workspace.
 *
 * Every figure is calculated from the player's saved data with the game's published rates, or
 * comes from a saved snapshot or event. Atlas Earth has no public API, so nothing here is live.
 */
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  Award,
  Clock,
  Coins,
  Download,
  Gamepad2,
  History,
  Layers,
  RefreshCw,
  ShieldCheck,
  TrendingUp,
  Wallet,
  Zap,
} from "lucide-react";
import { useMemo, useState } from "react";
import type { Profile, Snapshot } from "../../backend/types";
import { PARCELS } from "../../config/game";
import { MINIGAME_LABELS, type Rarity } from "../../domain/tracker";
import { formatCount, formatPercent } from "../../utilities/money";
import { accountBackup, downloadText, eventsCsv, goalsCsv, ledgerCsv, snapshotsCsv, stamp } from "../export";
import type { DashboardDerived } from "./derive";
import { CashoutForm, MinigameForm, ParcelForm } from "./forms";
import {
  Bar,
  Disclosure,
  EmptyState,
  EventList,
  LABEL,
  LinkButton,
  Metric,
  PageHeader,
  Panel,
  Segmented,
  SortHeader,
  Tag,
  TD_CLASS,
  TH_CLASS,
  TABLE_WRAP,
  useSort,
} from "./kit";
import type { PageProps } from "./props";
import {
  DataNote,
  INPUT,
  RARITY_COLORS,
  REASON_LABEL,
  REASON_TONE,
  SourceTag,
  dateTime,
  money,
  shortDate,
  shortMoney,
  signedAb,
  cx,
} from "./ui";

export type { PageProps };

const RATE_LINE =
  "Common $0.0000000011/s, Rare $0.0000000016/s, Epic $0.0000000022/s, Legendary $0.0000000044/s. These are the game's published base rates.";

/* ------------------------------------------------------------- portfolio */

export function PortfolioPage(props: PageProps) {
  const { uid, profile, derived } = props;
  const { total, boost, tier, nextTier, distribution, passport, srb, projection, uptime, latestSnapshot, rarity } = derived;
  const tierProgress = nextTier ? (total - (tier?.minParcels ?? 1)) / Math.max(1, nextTier.atParcels - (tier?.minParcels ?? 1)) : 1;
  const incomeOf = (id: string) => rarity.rows.find((row) => row.rarity === id);
  const passportProgress = passport ? profile.passportBadges / Math.max(1, passport.minBadges) : 1;

  return (
    <div className="space-y-4 sm:space-y-5">
      <PageHeader
        page="portfolio"
        actions={
          <>
            <span className="hidden items-center gap-2 sm:inline-flex">
              <SourceTag source="calculated" />
              <span className="text-[11px] text-[var(--d-subtle)]">100 AB per parcel · published rates</span>
            </span>
            <Tag tone="accent">{formatCount(total)} parcels</Tag>
          </>
        }
      />

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,400px)] xl:items-start">
        <div className="space-y-4">
          <Panel
            icon={Layers}
            kicker="Inventory"
            title="Parcels and rarity"
            aside={<SourceTag source="calculated" />}
            bodyClassName="p-4 sm:p-5"
          >
            <div className={TABLE_WRAP}>
              <table className="w-full min-w-[600px] border-separate border-spacing-0 text-left">
                <thead>
                  <tr>
                    <th scope="col" className={TH_CLASS}>Rarity</th>
                    <th scope="col" className={cx(TH_CLASS, "text-right")}>Parcels</th>
                    <th scope="col" className={cx(TH_CLASS, "text-right")}>Share</th>
                    <th scope="col" className={cx(TH_CLASS, "text-right")}>Drop odds</th>
                    <th scope="col" className={cx(TH_CLASS, "text-right")}>Drift</th>
                    <th scope="col" className={cx(TH_CLASS, "text-right")}>Rent / day</th>
                    <th scope="col" className={cx(TH_CLASS, "text-right")}>Cost</th>
                  </tr>
                </thead>
                <tbody>
                  {distribution.rows.map((row) => {
                    const income = incomeOf(row.rarity);
                    return (
                      <tr key={row.rarity}>
                        <td className={cx(TD_CLASS, "font-medium")}>
                          <span className="flex items-center gap-2">
                            <span className="size-2 shrink-0 rounded-[2px]" style={{ background: RARITY_COLORS[row.rarity] }} />
                            {row.label}
                          </span>
                        </td>
                        <td className={cx(TD_CLASS, "tabular text-right font-semibold")}>{formatCount(row.count)}</td>
                        <td className={cx(TD_CLASS, "tabular text-right text-[var(--d-muted)]")}>{row.actualPct.toFixed(1)}%</td>
                        <td className={cx(TD_CLASS, "tabular text-right text-[var(--d-muted)]")}>{row.expectedPct}%</td>
                        <td className={cx(TD_CLASS, "text-right")}>
                          <Tag tone={row.driftPct > 0.5 ? "accent" : row.driftPct < -0.5 ? "danger" : "muted"}>
                            {row.driftPct > 0 ? "+" : ""}
                            {row.driftPct.toFixed(1)} pp
                          </Tag>
                        </td>
                        <td className={cx(TD_CLASS, "tabular text-right font-semibold text-[var(--d-accent)]")}>{money(income?.perDayUsd ?? 0)}</td>
                        <td className={cx(TD_CLASS, "tabular text-right text-[var(--d-muted)]")}>{formatCount(row.count * 100)} AB</td>
                      </tr>
                    );
                  })}
                  <tr className="bg-[var(--d-raised)]">
                    <td className={cx(TD_CLASS, "font-semibold")}>Total</td>
                    <td className={cx(TD_CLASS, "tabular text-right font-semibold")}>{formatCount(total)}</td>
                    <td className={cx(TD_CLASS, "tabular text-right text-[var(--d-muted)]")}>{total > 0 ? "100.0%" : "—"}</td>
                    <td className={TD_CLASS} />
                    <td className={TD_CLASS} />
                    <td className={cx(TD_CLASS, "tabular text-right font-semibold text-[var(--d-accent)]")}>{money(rarity.totalPerDayUsd)}</td>
                    <td className={cx(TD_CLASS, "tabular text-right font-semibold")}>{formatCount(total * 100)} AB</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-x-5 gap-y-4 sm:grid-cols-4">
              <Metric label="Rent by rarity" value={`${money(rarity.totalPerDayUsd)}/day`} size="sm" tone="accent" sub={`${money(rarity.totalPerDayUsd * 30.4375)} per month`} />
              <Metric label="Land value" value={`${formatCount(total * 100)} AB`} size="sm" tone="gold" sub="At 100 AB per parcel" />
              <Metric
                label="Average per parcel"
                value={total > 0 ? `${money(rarity.totalPerDayUsd / total, 5)}/day` : "—"}
                size="sm"
                sub={total > 0 ? `${money((rarity.totalPerDayUsd / total) * 365)} per year` : "Add parcels to see this"}
              />
              <Metric label="Share of rent" value={total > 0 ? `${rarity.rows[0].sharePct.toFixed(0)}% common` : "—"} size="sm" sub="Legendary carries the most per parcel" />
            </div>

            <div className="mt-4">
              <Disclosure title="How rarity, drift and rent are worked out" hint="Odds and rates">
                <div className="space-y-2 rounded-[8px] border border-[var(--d-line)] bg-[var(--d-raised)] p-3.5 text-[11.5px] leading-relaxed text-[var(--d-muted)]">
                  <p>
                    Share is your count for each rarity divided by your total parcels. Drop odds are the standard Atlas Earth odds: Common 50%, Rare 30%, Epic 15%, Legendary 5%. Drift is the gap between your share and the odds, in percentage points (pp).
                  </p>
                  <p>
                    Rent per rarity is count × base rate × {boost}× boost × {1 + profile.passportBonusPct / 100} passport at {Math.round(uptime)}% boost uptime. Base rates: {RATE_LINE}
                  </p>
                  <p>Parcel rarity is random in Atlas Earth, so you enter the counts you own. Purchase cost uses 100 AB per parcel, the same for every rarity.</p>
                </div>
              </Disclosure>
            </div>
          </Panel>

          <Panel
            icon={Award}
            kicker="Rent bonus"
            title="Passport progression"
            aside={<Tag tone={profile.passportBonusPct > 0 ? "gold" : "neutral"}>+{profile.passportBonusPct}% rent</Tag>}
          >
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="tabular text-[22px] font-semibold leading-none tracking-[-0.03em] text-[var(--d-text)]">{formatCount(profile.passportBadges)} badges</p>
                <p className="mt-1.5 text-[11.5px] text-[var(--d-muted)]">
                  {passport
                    ? `Next tier: +${passport.percent}% at ${passport.minBadges} badges · ${formatCount(passport.badgesNeeded)} to go · 200 AB per badge.`
                    : "Top passport tier reached. Every badge now adds the full +25% rent bonus."}
                </p>
              </div>
              <LinkButton label="Passport details" onClick={() => props.go("passport")} />
            </div>
            <Bar className="mt-3" value={passportProgress} color="var(--d-gold)" />
            <p className="mt-2 text-[10.5px] leading-snug text-[var(--d-subtle)]">
              The passport bonus multiplies every parcel's rent. Current estimate with your bonus: {money(rarity.totalPerDayUsd)} per day.
            </p>
          </Panel>

          <Panel
            icon={Zap}
            kicker="Boost"
            title="Boost tier and projections"
            aside={
              <div className="flex items-center gap-1.5">
                <Tag tone="accent">{boost}× boost</Tag>
                <LinkButton label="Boost" onClick={() => props.go("boost")} />
              </div>
            }
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-[8px] border border-[var(--d-line)] bg-[var(--d-raised)] p-3.5">
                <Metric label="Current tier" value={`${boost}×`} size="sm" tone="accent" sub={tier ? `${formatCount(tier.minParcels)}${nextTier ? `–${formatCount(nextTier.atParcels - 1)}` : "+"} parcels` : "No tier row"} />
              </div>
              <div className="rounded-[8px] border border-[var(--d-line)] bg-[var(--d-raised)] p-3.5">
                <Metric label="Next tier" value={nextTier ? `${nextTier.nextMultiplier}×` : "Top tier"} size="sm" sub={nextTier ? `${formatCount(nextTier.parcelsToNext)} parcels away` : "No more tiers"} />
              </div>
            </div>

            {nextTier ? (
              <div className="mt-3.5 rounded-[8px] border border-[var(--d-line)] p-3.5">
                <div className="flex items-center justify-between gap-3 text-[12px]">
                  <span className="font-medium text-[var(--d-text)]">Progress to {formatCount(nextTier.atParcels)} parcels</span>
                  <span className="tabular text-[var(--d-muted)]">{Math.round(Math.max(0, Math.min(1, tierProgress)) * 100)}%</span>
                </div>
                <Bar className="mt-2" value={tierProgress} />
                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  <Tag tone={nextTier.changePct < 0 ? "danger" : "accent"}>
                    {nextTier.changePct < 0 ? <ArrowDownRight className="size-3" /> : <ArrowUpRight className="size-3" />}
                    Rent {nextTier.changePct > 0 ? "+" : ""}
                    {nextTier.changePct.toFixed(1)}% at the jump
                  </Tag>
                  <Tag>
                    <Coins className="size-3" /> {formatCount(nextTier.abCostBase)} AB at 25 AB per parcel
                  </Tag>
                  <Tag>
                    <Clock className="size-3" /> {formatCount(nextTier.abCostMonthEnd)} AB at 33 AB per parcel
                  </Tag>
                </div>
                <p className="mt-2.5 text-[11px] leading-snug text-[var(--d-muted)]">
                  {nextTier.changePct < 0
                    ? `Crossing ${formatCount(nextTier.atParcels)} parcels lowers the ad boost from ${nextTier.currentMultiplier}× to ${nextTier.nextMultiplier}×. Buy in bulk to reach the tier after it.`
                    : `Crossing ${formatCount(nextTier.atParcels)} parcels raises the ad boost from ${nextTier.currentMultiplier}× to ${nextTier.nextMultiplier}×.`}
                </p>
              </div>
            ) : (
              <p className="mt-3.5 rounded-[8px] border border-[var(--d-line)] bg-[var(--d-raised)] p-3.5 text-[11.5px] leading-snug text-[var(--d-muted)]">
                You are in the top boost tier for {profile.countryCode}. Every new parcel adds its base rate at {boost}×.
              </p>
            )}

            <div className="mt-4 grid grid-cols-2 gap-x-5 gap-y-4 sm:grid-cols-3">
              <Metric label="SRB 50× window" value={money(srb.upliftUsd)} size="sm" tone="gold" sub={`Extra per ${srb.hours} h event · ${formatCount(srb.cappedParcels)} parcels boosted`} />
              <Metric label="Year projection" value={shortMoney(projection.yearlyTotalUsd)} size="sm" sub={`${shortMoney(projection.yearlyBaseUsd)} base + ${shortMoney(projection.yearlySrbUpliftUsd)} from 2 SRB a month`} />
              <Metric label="Monthly average" value={money(projection.monthlyAverageUsd)} size="sm" sub={latestSnapshot ? `At ${Math.round(uptime)}% boost uptime` : "100% boost uptime assumed"} />
            </div>
            <p className="mt-3 flex flex-wrap items-center gap-2 text-[10.5px] leading-snug text-[var(--d-subtle)]">
              <SourceTag source="estimated" />
              Projections assume no new parcels and no badge tier change. SRB uses 50× for {srb.hours} hours on the first {formatCount(srb.cappedParcels)} parcels. <SourceTag source="calculated" />
            </p>
          </Panel>
        </div>

        <div className="space-y-4 xl:sticky xl:top-[72px]">
          <Panel icon={Layers} kicker="Update" title="Log portfolio update" aside={<Tag tone="muted">Profile + snapshot + event</Tag>}>
            <ParcelForm key={profile.uid} uid={uid} profile={profile} />
          </Panel>
          <p className="flex items-start gap-2 px-1 text-[11px] leading-snug text-[var(--d-subtle)]">
            <ShieldCheck className="mt-px size-3.5 shrink-0" />
            Each save writes your profile, a growth snapshot and a ledger event in one atomic transaction, and syncs your public leaderboard entry.
          </p>
          <p className="flex items-start gap-2 px-1 text-[11px] leading-snug text-[var(--d-subtle)]">
            <Award className="mt-px size-3.5 shrink-0" />
            Badges have their own log on the Passport page. Parcel rarity is random in Atlas Earth, so you enter the counts you own.
          </p>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------- minigames */

type MinigameRow = DashboardDerived["minigames"]["byGame"][number];

export function MinigamesPage(props: PageProps) {
  const { uid, profile, events, derived, pending } = props;
  const { minigames } = derived;
  const allSessions = useMemo(() => events.filter((event) => event.type === "minigame_session"), [events]);
  const [limit, setLimit] = useState(8);

  const accessors = useMemo<Record<string, (row: MinigameRow) => number | string>>(
    () => ({
      game: (row) => row.label,
      sessions: (row) => row.sessions,
      net: (row) => row.netAb,
      roi: (row) => row.roiPct ?? Number.NEGATIVE_INFINITY,
      win: (row) => row.winRatePct ?? -1,
    }),
    [],
  );
  const { sorted, sortKey, dir, toggle } = useSort<MinigameRow>(minigames.byGame, accessors, "net", "desc");

  return (
    <div className="space-y-4 sm:space-y-5">
      <PageHeader
        page="minigames"
        actions={
          <>
            <SourceTag source="history" />
            {minigames.sessions > 0 ? <Tag tone={minigames.netAb >= 0 ? "accent" : "danger"}>{signedAb(minigames.netAb)} net</Tag> : <Tag tone="muted">No sessions yet</Tag>}
          </>
        }
      />

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,400px)] xl:items-start">
        <div className="space-y-4">
          <Panel icon={Gamepad2} kicker="Performance" title="Minigame results by game" aside={<SourceTag source="history" />}>
            {minigames.sessions === 0 ? (
              <EmptyState icon={Gamepad2} title="No minigame sessions yet">
                Log one summary after each event to see which games earn Atlas Bucks and which cost.
              </EmptyState>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-x-5 gap-y-4 sm:grid-cols-4">
                  <Metric label="Net profit" value={signedAb(minigames.netAb)} tone={minigames.netAb >= 0 ? "accent" : "danger"} sub="Atlas Bucks won minus spent" />
                  <Metric label="ROI" value={minigames.roiPct === null ? "—" : `${minigames.roiPct > 0 ? "+" : ""}${minigames.roiPct.toFixed(1)}%`} sub="Net over Atlas Bucks spent" />
                  <Metric label="Average per session" value={signedAb(minigames.avgProfitPerEvent)} sub={`${formatCount(minigames.sessions)} sessions logged`} />
                  <Metric
                    label="Best game"
                    value={minigames.mostProfitable ? MINIGAME_LABELS[minigames.mostProfitable] : "—"}
                    tone="gold"
                    sub={minigames.leastProfitable && minigames.leastProfitable !== minigames.mostProfitable ? `Weakest: ${MINIGAME_LABELS[minigames.leastProfitable]}` : "Single game so far"}
                  />
                </div>

                <div className={cx(TABLE_WRAP, "mt-4")}>
                  <table className="w-full min-w-[520px] border-separate border-spacing-0 text-left">
                    <thead>
                      <tr>
                        <SortHeader label="Game" active={sortKey === "game"} dir={dir} onClick={() => toggle("game")} align="left" />
                        <SortHeader label="Sessions" active={sortKey === "sessions"} dir={dir} onClick={() => toggle("sessions")} />
                        <SortHeader label="Net AB" active={sortKey === "net"} dir={dir} onClick={() => toggle("net")} />
                        <SortHeader label="ROI" active={sortKey === "roi"} dir={dir} onClick={() => toggle("roi")} />
                        <SortHeader label="Win rate" active={sortKey === "win"} dir={dir} onClick={() => toggle("win")} />
                      </tr>
                    </thead>
                    <tbody>
                      {sorted.map((game) => (
                        <tr key={game.game}>
                          <td className={cx(TD_CLASS, "font-medium")}>
                            <span className="flex items-center gap-2">
                              {game.label}
                              {minigames.mostProfitable === game.game && game.netAb > 0 ? <Tag tone="accent">Best</Tag> : null}
                              {minigames.leastProfitable === game.game && game.netAb < 0 && minigames.byGame.length > 1 ? <Tag tone="danger">Weakest</Tag> : null}
                            </span>
                          </td>
                          <td className={cx(TD_CLASS, "tabular text-right text-[var(--d-muted)]")}>{formatCount(game.sessions)}</td>
                          <td className={cx(TD_CLASS, "tabular text-right font-semibold", game.netAb >= 0 ? "text-[var(--d-accent)]" : "text-[var(--d-danger)]")}>{signedAb(game.netAb)}</td>
                          <td className={cx(TD_CLASS, "tabular text-right text-[var(--d-muted)]")}>{game.roiPct === null ? "—" : `${game.roiPct > 0 ? "+" : ""}${game.roiPct.toFixed(1)}%`}</td>
                          <td className={cx(TD_CLASS, "tabular text-right text-[var(--d-muted)]")}>{game.winRatePct === null ? "—" : formatPercent(game.winRatePct, 0)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="mt-2 text-[10.5px] leading-snug text-[var(--d-subtle)]">
                  Select a column heading to sort. {minigames.mostProfitable ? `${MINIGAME_LABELS[minigames.mostProfitable]} is your best earner.` : "No minigame is net positive yet. Check which games cost more Atlas Bucks than they win."}
                  {minigames.leastProfitable && minigames.leastProfitable !== minigames.mostProfitable ? ` ${MINIGAME_LABELS[minigames.leastProfitable]} is the weakest.` : ""} Win rate uses the wins you logged.
                </p>
              </>
            )}
          </Panel>

          <Panel
            icon={History}
            kicker="Activity"
            title="Recent minigame sessions"
            aside={
              <>
                <Tag tone="muted">{formatCount(allSessions.length)} saved</Tag>
                {allSessions.length > 8 ? <LinkButton label={limit >= allSessions.length ? "Show less" : `Show all ${formatCount(allSessions.length)}`} onClick={() => setLimit(limit >= allSessions.length ? 8 : allSessions.length)} /> : null}
              </>
            }
          >
            <EventList events={allSessions} limit={limit} empty="No minigame sessions yet. Log one summary after each event to build a record." />
          </Panel>
        </div>

        <div className="space-y-4 xl:sticky xl:top-[72px]">
          <Panel icon={Gamepad2} kicker="Log" title="Log minigame session" aside={<Tag tone="muted">Summary, not one match</Tag>}>
            <MinigameForm key={profile.uid} uid={uid} />
          </Panel>
          <p className="flex items-start gap-2 px-1 text-[11px] leading-snug text-[var(--d-subtle)]">
            <ShieldCheck className="mt-px size-3.5 shrink-0" />
            Each session updates your Atlas Bucks balance, minigame net total and the ledger. {pending ? "Saving…" : "Log one summary after each event."}
          </p>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------- history & data */

function SnapshotList({ snapshots, reason, expanded }: { snapshots: Snapshot[]; reason: "all" | Snapshot["reason"]; expanded: boolean }) {
  const filtered = snapshots.filter((snapshot) => reason === "all" || snapshot.reason === reason);
  if (snapshots.length === 0) {
    return <EmptyState icon={History} title="No snapshots yet">A snapshot is saved on each portfolio update, cashout or streak check-in.</EmptyState>;
  }
  if (filtered.length === 0) {
    return <EmptyState icon={History} title="No snapshots with this reason">Pick another reason or show all snapshots.</EmptyState>;
  }
  const shown = expanded ? filtered : filtered.slice(0, 6);
  return (
    <>
      <ul className="-my-1 divide-y divide-[var(--d-line)]">
        {shown.map((snapshot) => (
          <li key={snapshot.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 py-2.5">
            <div className="min-w-0">
              <p className="flex flex-wrap items-center gap-2 text-[12px] font-medium text-[var(--d-text)]">
                {formatCount(snapshot.totalParcels)} parcels
                <Tag tone={REASON_TONE[snapshot.reason]}>{REASON_LABEL[snapshot.reason]}</Tag>
              </p>
              <p className="mt-0.5 truncate text-[10.5px] text-[var(--d-subtle)]">
                {dateTime(snapshot.recordedAt)}
                {snapshot.note ? ` · ${snapshot.note}` : ""}
              </p>
            </div>
            <div className="shrink-0 text-right">
              <p className="tabular text-[12px] font-semibold text-[var(--d-text)]">{money(snapshot.effectiveRatePerSecUsd * 86_400)}/day</p>
              <p className="tabular text-[10.5px] text-[var(--d-subtle)]">
                {snapshot.boostTierMultiplier}× · +{snapshot.passportBonusPct}% · {Math.round(snapshot.estimatedBoostUptimePct)}% uptime
              </p>
            </div>
          </li>
        ))}
      </ul>
      <p className="mt-2.5 text-[10.5px] text-[var(--d-subtle)]">
        Showing {formatCount(shown.length)} of {formatCount(filtered.length)} snapshots{reason !== "all" ? ` with reason ${REASON_LABEL[reason]}` : ""}. Snapshots are append-only.
      </p>
    </>
  );
}

export function GrowthPage(props: PageProps) {
  const { uid, profile, snapshots, events, goals, derived, lastSyncAt, syncError } = props;
  const { diff } = derived;
  const [snapshotReason, setSnapshotReason] = useState<"all" | Snapshot["reason"]>("all");
  const [snapshotsExpanded, setSnapshotsExpanded] = useState(false);
  const [eventType, setEventType] = useState<string>("all");
  const [eventLimit, setEventLimit] = useState(25);

  const snapshotReasons = useMemo(() => {
    const set = new Set<Snapshot["reason"]>();
    for (const snapshot of snapshots) set.add(snapshot.reason);
    return [...set];
  }, [snapshots]);

  const eventTypes = useMemo(() => {
    const seen = new Map<string, string>();
    for (const event of events) {
      if (seen.has(event.type)) continue;
      seen.set(event.type, event.type.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase()));
    }
    return [...seen.entries()].map(([value, label]) => ({ value, label }));
  }, [events]);

  const filteredEvents = useMemo(() => (eventType === "all" ? events : events.filter((event) => event.type === eventType)), [events, eventType]);

  const day = stamp();
  const exportsList: { label: string; hint: string; run: () => void }[] = [
    { label: "Snapshots CSV", hint: `${formatCount(snapshots.length)} rows`, run: () => downloadText(`atlas-earth-snapshots-${day}.csv`, snapshotsCsv(snapshots), "text/csv") },
    { label: "Events CSV", hint: `${formatCount(events.length)} rows`, run: () => downloadText(`atlas-earth-events-${day}.csv`, eventsCsv(events), "text/csv") },
    { label: "Atlas Bucks ledger CSV", hint: `${formatCount(derived.ledger.length)} rows`, run: () => downloadText(`atlas-earth-ab-ledger-${day}.csv`, ledgerCsv(derived.ledger), "text/csv") },
    { label: "Goals CSV", hint: `${formatCount(goals.length)} rows`, run: () => downloadText(`atlas-earth-goals-${day}.csv`, goalsCsv(goals), "text/csv") },
    { label: "Full JSON backup", hint: "Everything", run: () => downloadText(`atlas-earth-backup-${day}.json`, accountBackup(profile, snapshots, events, goals), "application/json") },
  ];

  return (
    <div className="space-y-4 sm:space-y-5">
      <PageHeader
        page="growth"
        actions={
          <>
            <SourceTag source="history" />
            {diff ? <Tag tone={diff.netCashRoi !== null && diff.netCashRoi >= 1 ? "accent" : "neutral"}>{formatCount(Math.round(diff.days))} days tracked</Tag> : <Tag tone="muted">Needs 2 snapshots</Tag>}
          </>
        }
      />

      <Panel
        icon={TrendingUp}
        kicker="Growth and return"
        title={diff ? `Since ${shortDate(diff.from)}` : "Growth since your first snapshot"}
        aside={<SourceTag source="history" />}
      >
        {!diff ? (
          <EmptyState icon={TrendingUp} title="Save two portfolio updates to compare">
            Growth needs at least two snapshots. Parcels gained, rarity drift, net ROI and your break-even date appear here after the second one.
          </EmptyState>
        ) : (
          <GrowthBody profile={profile} derived={derived} />
        )}
      </Panel>

      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <Panel icon={Download} kicker="Export" title="Download your data" aside={<Tag tone="muted">CSV · JSON</Tag>}>
          <div className="grid gap-2 sm:grid-cols-2">
            {exportsList.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={item.run}
                className="flex items-center justify-between gap-3 rounded-[8px] border border-[var(--d-line)] bg-[var(--d-raised)] px-3.5 py-2.5 text-left transition-colors hover:border-[var(--d-line-2)] hover:bg-[var(--d-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--d-accent)]/40"
              >
                <span className="min-w-0">
                  <span className="block text-[12px] font-medium text-[var(--d-text)]">{item.label}</span>
                  <span className="mt-0.5 block text-[10.5px] text-[var(--d-subtle)]">{item.hint}</span>
                </span>
                <Download className="size-3.5 shrink-0 text-[var(--d-accent)]" />
              </button>
            ))}
          </div>
          <p className="mt-2.5 text-[10.5px] leading-snug text-[var(--d-subtle)]">
            Exports are built in your browser from your saved account data. History is append-only, so new updates never overwrite earlier snapshots or events.
          </p>
        </Panel>

        <Panel
          icon={RefreshCw}
          kicker="Sync"
          title="Account sync status"
          aside={<Tag tone={syncError ? "danger" : "accent"}>{syncError ? "Interrupted" : "Live"}</Tag>}
        >
          <dl className="divide-y divide-[var(--d-line)]">
            {[
              { label: "Last successful sync", value: lastSyncAt ? dateTime(lastSyncAt) : "—" },
              { label: "Latest snapshot", value: snapshots[0] ? dateTime(snapshots[0].recordedAt) : "—" },
              { label: "Snapshots saved", value: formatCount(snapshots.length) },
              { label: "Ledger events saved", value: formatCount(events.length) },
              { label: "Atlas Earth live data", value: "Not available" },
            ].map((row) => (
              <div key={row.label} className="flex items-center justify-between gap-3 py-2 text-[11.5px]">
                <dt className="text-[var(--d-muted)]">{row.label}</dt>
                <dd className="tabular font-medium text-[var(--d-text)]">{row.value}</dd>
              </div>
            ))}
          </dl>
          {syncError ? (
            <p role="alert" className="mt-3 rounded-[8px] border border-[var(--d-line-2)] bg-[var(--d-danger-soft)] px-3 py-2 text-[11.5px] leading-snug text-[var(--d-danger)]">
              {syncError}
            </p>
          ) : null}
          <p className="mt-2.5 text-[10.5px] leading-snug text-[var(--d-subtle)]">
            Account data syncs live with Firestore while you are signed in. The game itself has no public API, so there is no live Atlas Earth feed to show here.
          </p>
        </Panel>
      </div>

      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <Panel icon={Wallet} kicker="Cashout" title="Record a cashout" aside={<Tag tone="muted">Profile + snapshot + event</Tag>}>
          <CashoutForm key={profile.uid} uid={uid} profile={profile} />
        </Panel>

        <Panel
          icon={History}
          kicker="Snapshots"
          title="Growth snapshots"
          aside={
            <>
              <Tag tone="muted">{formatCount(snapshots.length)} saved</Tag>
              {snapshots.length > 6 ? <LinkButton label={snapshotsExpanded ? "Show less" : "Show all"} onClick={() => setSnapshotsExpanded((value) => !value)} /> : null}
            </>
          }
        >
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <span className="sr-only" id="snapshot-reason-label">Filter snapshots by reason</span>
            <Segmented
              label="Filter snapshots by reason"
              size="sm"
              value={snapshotReason}
              onChange={(next) => {
                setSnapshotReason(next);
                setSnapshotsExpanded(false);
              }}
              options={[{ value: "all" as const, label: "All" }, ...snapshotReasons.map((reason) => ({ value: reason, label: REASON_LABEL[reason] }))]}
            />
          </div>
          <SnapshotList snapshots={snapshots} reason={snapshotReason} expanded={snapshotsExpanded} />
        </Panel>
      </div>

      <Panel
        icon={Activity}
        kicker="Ledger"
        title="Event history"
        aside={
          <>
            <Tag tone="muted">
              {formatCount(filteredEvents.length)} of {formatCount(events.length)}
            </Tag>
            {filteredEvents.length > 25 ? <LinkButton label={eventLimit >= filteredEvents.length ? "Show fewer" : `Show all ${formatCount(filteredEvents.length)}`} onClick={() => setEventLimit(eventLimit >= filteredEvents.length ? 25 : filteredEvents.length)} /> : null}
          </>
        }
      >
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <label className="sm:hidden" htmlFor="event-type-filter">
            <span className="sr-only">Filter events by type</span>
            <select
              id="event-type-filter"
              value={eventType}
              onChange={(e) => {
                setEventType(e.target.value);
                setEventLimit(25);
              }}
              className={cx(INPUT, "w-[190px]")}
            >
              <option value="all">All event types</option>
              {eventTypes.map((type) => (
                <option key={type.value} value={type.value}>
                  {type.label}
                </option>
              ))}
            </select>
          </label>
          <div className="hidden sm:block">
            <Segmented
              label="Filter events by type"
              size="sm"
              value={eventType}
              onChange={(next) => {
                setEventType(next);
                setEventLimit(25);
              }}
              options={[{ value: "all", label: "All events" }, ...eventTypes.slice(0, 5)]}
            />
          </div>
          {eventType !== "all" ? (
            <button
              type="button"
              onClick={() => {
                setEventType("all");
                setEventLimit(25);
              }}
              className="text-[11px] font-medium text-[var(--d-muted)] underline-offset-2 hover:text-[var(--d-text)] hover:underline"
            >
              Clear filter
            </button>
          ) : null}
        </div>
        <EventList events={filteredEvents} limit={eventLimit} empty="No events match this filter. Pick another event type or show all events." />
      </Panel>

      <DataNote>
        Growth figures compare your oldest and newest saved snapshots. ROI and break-even use the out-of-pocket spend saved in your profile. Every event and snapshot is entered by you or created by
        your portfolio updates; nothing is read from Atlas Earth.
      </DataNote>
    </div>
  );
}

function GrowthBody({ profile, derived }: { profile: Profile; derived: DashboardDerived }) {
  const { diff } = derived;
  const totals = profile.totals;
  if (!diff) return null;
  return (
    <>
      <div className="grid grid-cols-2 gap-x-5 gap-y-4 lg:grid-cols-4">
        <Metric
          label="Parcels gained"
          value={`${diff.parcelsGained > 0 ? "+" : ""}${formatCount(diff.parcelsGained)}`}
          tone={diff.parcelsGained > 0 ? "accent" : "default"}
          sub={diff.parcelsGained !== 0 ? `${((diff.rarityDeltas.legendary / Math.max(1, Math.abs(diff.parcelsGained))) * 100).toFixed(0)}% of them legendary` : "No change in parcel count"}
        />
        <Metric label="Rent earned" value={money(diff.rentEarnedUsd)} tone="accent" sub={`${money(diff.rentEarnedUsd / Math.max(1, diff.days))}/day average over ${formatCount(Math.round(diff.days))} days`} />
        <Metric
          label="Net ROI"
          value={diff.netCashRoi === null ? "—" : `${(diff.netCashRoi * 100).toFixed(0)}%`}
          sub={diff.netCashRoi === null ? "Add your spend in Settings" : `${money(totals.currentRentBalanceUsd + totals.withdrawnUsd)} back of ${money(totals.outOfPocketSpendUsd)}`}
        />
        <Metric
          label="Break-even"
          value={diff.breakEvenDays === null ? "—" : diff.breakEvenDays === 0 ? "Paid off" : `${Math.ceil(diff.breakEvenDays)} days`}
          tone={diff.breakEvenDays === 0 ? "accent" : "default"}
          sub={diff.breakEvenUsdRemaining === null ? "Add your spend in Settings" : diff.breakEvenUsdRemaining === 0 ? "Spend fully recovered" : `${money(diff.breakEvenUsdRemaining)} left to recover`}
        />
      </div>

      <div className="mt-4 grid gap-px overflow-hidden rounded-[8px] border border-[var(--d-line)] bg-[var(--d-line)] sm:grid-cols-2">
        <div className="bg-[var(--d-panel)] px-3.5 py-3">
          <div className="flex items-center justify-between gap-2">
            <p className={LABEL}>Rate change</p>
            <Tag tone={diff.rateChangePct >= 0 ? "accent" : "danger"}>
              {diff.rateChangePct > 0 ? "+" : ""}
              {diff.rateChangePct.toFixed(1)}%
            </Tag>
          </div>
          <p className="tabular mt-1.5 text-[15px] font-semibold text-[var(--d-text)]">
            {money(diff.rateBefore * 86_400, 2)}/day <span className="text-[var(--d-subtle)]">→</span> {money(diff.rateAfter * 86_400, 2)}/day
          </p>
          <p className="mt-1 text-[10.5px] text-[var(--d-subtle)]">Estimated rent rate at the first and latest snapshot.</p>
        </div>
        <div className="bg-[var(--d-panel)] px-3.5 py-3">
          <div className="flex items-center justify-between gap-2">
            <p className={LABEL}>Cashout speed</p>
            <Tag tone={diff.withdrawnDeltaUsd > 0 ? "accent" : "muted"}>{diff.withdrawnDeltaUsd > 0 ? `+${money(diff.withdrawnDeltaUsd)}` : "No new cashout"}</Tag>
          </div>
          <p className="tabular mt-1.5 text-[15px] font-semibold text-[var(--d-text)]">{money(diff.cashoutVelocityUsdPerDay)}/day</p>
          <p className="tabular mt-1 text-[10.5px] text-[var(--d-subtle)]">
            {money(diff.withdrawnDeltaUsd)} withdrawn since {shortDate(diff.from)}
          </p>
        </div>
      </div>

      <div className="mt-4">
        <p className={LABEL}>New parcel mix vs standard odds</p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {(["common", "rare", "epic", "legendary"] as Rarity[]).map((rarity) => (
            <Tag key={rarity} tone={diff.rarityDrift[rarity] > 0.02 ? "accent" : diff.rarityDrift[rarity] < -0.02 ? "danger" : "neutral"}>
              {PARCELS.find((parcel) => parcel.id === rarity)?.label ?? rarity} {diff.actualParcels[rarity] >= 0 ? "+" : ""}
              {formatCount(diff.actualParcels[rarity])} ({diff.rarityDrift[rarity] >= 0 ? "+" : ""}
              {(diff.rarityDrift[rarity] * 100).toFixed(1)} pp)
            </Tag>
          ))}
        </div>
        <p className="mt-1.5 text-[10.5px] leading-snug text-[var(--d-subtle)]">pp = percentage points above or below the standard drop odds. Actual parcels added come from the two snapshots compared.</p>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-x-5 gap-y-4 border-t border-[var(--d-line)] pt-4 sm:grid-cols-4">
        <Metric label="Withdrawn" value={money(totals.withdrawnUsd)} size="sm" sub="Cash taken out in total" />
        <Metric label="Rent held" value={money(totals.currentRentBalanceUsd)} size="sm" sub="Balance now" />
        <Metric label="Rent → Atlas Bucks" value={money(totals.rentConvertedToAbUsd)} size="sm" sub={`≈ ${formatCount(Math.round(totals.rentConvertedToAbUsd * 25))} AB at 25 AB per parcel`} />
        <Metric label="Ad cycles" value={formatCount(totals.adCyclesLogged)} size="sm" sub={`≈ ${formatCount(totals.adCyclesLogged * 20)} min of ads logged`} />
      </div>

      <div className="mt-4">
        <Disclosure title="How growth, ROI and break-even are worked out" hint="Method">
          <div className="space-y-2 rounded-[8px] border border-[var(--d-line)] bg-[var(--d-raised)] p-3.5 text-[11.5px] leading-relaxed text-[var(--d-muted)]">
            <p>Growth compares your oldest and newest saved snapshots over {formatCount(Math.round(diff.days))} days. Rent earned is the change in rent held plus withdrawn between them.</p>
            <p>Net ROI is (rent held + withdrawn) ÷ out-of-pocket spend. Break-even is the remaining spend divided by the rent rate growth you have recorded so far. Both are estimates and depend on the spend figure saved in Settings.</p>
          </div>
        </Disclosure>
      </div>
    </>
  );
}
