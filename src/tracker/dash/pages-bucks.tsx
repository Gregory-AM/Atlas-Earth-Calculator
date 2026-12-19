/**
 * Atlas Bucks: balance, earned vs spent, the categorized transaction ledger with filters and
 * sortable columns, purchase milestones, sources and the manual entry forms.
 */
import { ArrowDownRight, ArrowUpRight, Coins, History, ReceiptText, ShieldCheck, Target } from "lucide-react";
import { useMemo, useState } from "react";
import { AB_TX_LABEL, metricProgress, type AbTxCategory, type AbTransaction } from "../../domain/analytics";
import { formatCount } from "../../utilities/money";
import { AbTransactionForm, RollupForm } from "./forms";
import {
  Bar,
  EmptyState,
  EventList,
  LinkButton,
  Metric,
  PageHeader,
  Panel,
  Segmented,
  SortHeader,
  SourcesBody,
  TABLE_WRAP,
  TD_CLASS,
  Tag,
  useSort,
} from "./kit";
import type { PageProps } from "./props";
import { DataNote, INPUT, SourceTag, cx, dateTime, money, signedAb } from "./ui";

type Direction = "all" | "earned" | "spent";

const AB_MILESTONES = [100, 200, 250, 500, 1000, 2500, 5000, 10000, 25000, 50000, 100000];

const DIRECTION_OPTIONS: { value: Direction; label: string }[] = [
  { value: "all", label: "All" },
  { value: "earned", label: "Earned" },
  { value: "spent", label: "Spent" },
];

const LEDGER_SORT: Record<string, (row: AbTransaction) => number | string> = {
  date: (row) => row.date.getTime(),
  action: (row) => actionLabel(row).toLowerCase(),
  category: (row) => AB_TX_LABEL[row.category] ?? row.category,
  amount: (row) => row.amount,
};

function actionLabel(row: AbTransaction): string {
  if (row.source === "ab_transaction" && row.label) return row.label;
  if (row.source === "badge_purchase" && row.label) return `${AB_TX_LABEL.badge_purchase} · ${row.label}`;
  if (row.source === "minigame_session") return `${AB_TX_LABEL.minigames} · ${row.label}`;
  if (row.source === "parcels_delta") return `${AB_TX_LABEL.parcel_purchase}${row.label ? ` · ${row.label}` : ""}`;
  return AB_TX_LABEL[row.category];
}

export function BuckPage(props: PageProps) {
  const { uid, profile, snapshots, events, derived, prefs, go } = props;
  const [direction, setDirection] = useState<Direction>("all");
  const [category, setCategory] = useState<"all" | AbTxCategory>("all");
  const summary = derived.ledgerSummary;
  const ledger = derived.ledger;
  const nextMilestone = AB_MILESTONES.find((m) => m > profile.currentAbBalance) ?? null;
  const milestoneProgress = nextMilestone ? metricProgress("atlas_bucks", nextMilestone, derived.progressCtx) : null;
  const canBuyParcels = Math.floor(profile.currentAbBalance / 100);
  const canBuyBadges = Math.floor(profile.currentAbBalance / 200);

  const categories = useMemo(() => {
    const set = new Set<AbTxCategory>();
    for (const row of ledger) set.add(row.category);
    return [...set];
  }, [ledger]);

  const filtered = useMemo(
    () =>
      ledger.filter((row) => {
        if (direction === "earned" && row.amount < 0) return false;
        if (direction === "spent" && row.amount > 0) return false;
        if (category !== "all" && row.category !== category) return false;
        return true;
      }),
    [ledger, direction, category],
  );

  const { sorted, sortKey, dir, toggle } = useSort(filtered, LEDGER_SORT, "date", "desc");
  const rollups = events.filter((event) => event.type === "ab_rollup").slice(0, 6);
  const volume = summary.byCategory.reduce((sum, row) => sum + row.earned + row.spent, 0);
  const hasFilters = direction !== "all" || category !== "all";

  return (
    <div className="space-y-4 sm:space-y-5">
      <PageHeader
        page="bucks"
        actions={
          <>
            <SourceTag source="entered" />
            <LinkButton label="Atlas Bucks goals" onClick={() => go("goals")} />
          </>
        }
      />

      {/* Balance band */}
      <Panel
        icon={Coins}
        kicker="Balance"
        title="Atlas Bucks position"
        aside={<Tag tone="gold">{formatCount(profile.currentAbBalance)} AB now</Tag>}
        bodyClassName="p-0"
        className="overflow-hidden"
      >
        <div className="grid grid-cols-2 gap-px bg-[var(--d-line)] lg:grid-cols-4">
          <div className="min-w-0 bg-[var(--d-panel)] p-4 sm:p-5">
            <Metric
              label="Current balance"
              value={formatCount(profile.currentAbBalance)}
              tone="gold"
              source="account"
              sub={`≈ ${formatCount(canBuyParcels)} parcels or ${formatCount(canBuyBadges)} badges`}
            />
          </div>
          <div className="min-w-0 bg-[var(--d-panel)] p-4 sm:p-5">
            <Metric
              label="Earned (logged)"
              value={formatCount(Math.round(summary.earned))}
              tone="accent"
              source="history"
              sub={`${summary.byCategory.filter((c) => c.earned > 0).length} sources`}
            />
          </div>
          <div className="min-w-0 bg-[var(--d-panel)] p-4 sm:p-5">
            <Metric
              label="Spent (logged)"
              value={formatCount(Math.round(summary.spent))}
              source="history"
              sub={`${summary.byCategory.filter((c) => c.spent > 0).length} categories`}
            />
          </div>
          <div className="min-w-0 bg-[var(--d-panel)] p-4 sm:p-5">
            <Metric
              label="Net flow"
              value={summary.averageNetPerDay === null ? "—" : `${summary.averageNetPerDay >= 0 ? "+" : ""}${Math.round(summary.averageNetPerDay).toLocaleString("en-US")}/day`}
              tone={summary.net >= 0 ? "accent" : "danger"}
              source="calculated"
              sub={`${signedAb(summary.net)} logged net`}
            />
          </div>
        </div>

        <div className="border-t border-[var(--d-line)] px-4 py-4 sm:px-5">
          {nextMilestone && milestoneProgress ? (
            <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,300px)] lg:items-center">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[12px] font-medium text-[var(--d-text)]">Next balance milestone: {formatCount(nextMilestone)} AB</span>
                  <Tag tone="gold">
                    {milestoneProgress.etaDays === null ? "No ETA yet" : milestoneProgress.etaDays === 0 ? "Reached" : `≈ ${Math.ceil(milestoneProgress.etaDays)} days`}
                  </Tag>
                </div>
                <Bar className="mt-2.5" value={milestoneProgress.pct} color="var(--d-gold)" />
                <p className="tabular mt-2 text-[11px] leading-snug text-[var(--d-muted)]">
                  {formatCount(profile.currentAbBalance)} of {formatCount(nextMilestone)} AB
                  {milestoneProgress.etaDays === null
                    ? " · log rollups and transactions to get an ETA"
                    : milestoneProgress.etaDate
                      ? ` · estimated ${milestoneProgress.etaDate.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })} at your recent net flow`
                      : ""}
                </p>
              </div>
              <p className="text-[10.5px] leading-snug text-[var(--d-subtle)] lg:border-l lg:border-[var(--d-line)] lg:pl-4">
                A parcel costs 100 AB and a passport badge costs 200 AB. ETAs use the net Atlas Bucks flow from your logged events over the last 30 days. They are estimates.
              </p>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-[11.5px] leading-snug text-[var(--d-muted)]">You have passed every tracked balance milestone. Keep saving for the next parcel tier.</p>
              <p className="text-[10.5px] leading-snug text-[var(--d-subtle)]">A parcel costs 100 AB and a passport badge costs 200 AB. ETAs are estimates.</p>
            </div>
          )}
        </div>
      </Panel>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,400px)] xl:items-start">
        <div className="min-w-0 space-y-4">
          {/* Ledger */}
          <Panel
            icon={ReceiptText}
            kicker="Ledger"
            title="Transaction history"
            aside={
              <>
                <SourceTag source="history" />
                <Tag tone="muted">{formatCount(filtered.length)} shown</Tag>
              </>
            }
          >
            <div className="flex flex-wrap items-center gap-2.5">
              <Segmented options={DIRECTION_OPTIONS} value={direction} onChange={setDirection} label="Filter by direction" />
              <label className="min-w-[170px] flex-1 sm:max-w-[240px]">
                <span className="sr-only">Filter by category</span>
                <select value={category} onChange={(e) => setCategory(e.target.value as "all" | AbTxCategory)} className={INPUT} aria-label="Filter by category">
                  <option value="all">All categories</option>
                  {categories.map((key) => (
                    <option key={key} value={key}>
                      {AB_TX_LABEL[key]}
                    </option>
                  ))}
                </select>
              </label>
              {hasFilters ? (
                <button
                  type="button"
                  onClick={() => {
                    setDirection("all");
                    setCategory("all");
                  }}
                  className="inline-flex h-9 items-center rounded-[7px] px-2 text-[11.5px] font-medium text-[var(--d-muted)] transition-colors hover:text-[var(--d-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--d-accent)]/40"
                >
                  Clear filters
                </button>
              ) : null}
            </div>

            {sorted.length === 0 ? (
              <div className="mt-4">
                <EmptyState icon={ReceiptText} title={ledger.length === 0 ? "No transactions yet" : "No matching transactions"}>
                  {ledger.length === 0
                    ? "Log a rollup or add a manual transaction on the right. Parcel updates and badge purchases also appear here."
                    : "No transactions match these filters. Clear the filters to see the full ledger."}
                </EmptyState>
              </div>
            ) : (
              <div className={cx(TABLE_WRAP, "dl-scroll mt-4 max-h-[440px] overflow-y-auto")}>
                <table className="w-full min-w-[560px] border-separate border-spacing-0 text-left">
                  <thead className="sticky top-0 z-10 bg-[var(--d-raised)]">
                    <tr>
                      <SortHeader label="Date" active={sortKey === "date"} dir={dir} onClick={() => toggle("date")} align="left" className="border-b border-[var(--d-line)]" />
                      <SortHeader label="Transaction" active={sortKey === "action"} dir={dir} onClick={() => toggle("action")} align="left" className="border-b border-[var(--d-line)]" />
                      <SortHeader label="Category" active={sortKey === "category"} dir={dir} onClick={() => toggle("category")} align="left" className="border-b border-[var(--d-line)]" />
                      <SortHeader label="Atlas Bucks" active={sortKey === "amount"} dir={dir} onClick={() => toggle("amount")} align="right" className="border-b border-[var(--d-line)]" />
                    </tr>
                  </thead>
                  <tbody>
                    {sorted.slice(0, 120).map((row) => (
                      <tr key={row.id} className="align-middle transition-colors hover:bg-[var(--d-raised)]">
                        <td className={cx(TD_CLASS, "tabular whitespace-nowrap text-[11px] text-[var(--d-subtle)]")}>{dateTime(row.date)}</td>
                        <td className={cx(TD_CLASS, "font-medium")}>{actionLabel(row)}</td>
                        <td className={TD_CLASS}>
                          <Tag tone="muted">{AB_TX_LABEL[row.category]}</Tag>
                        </td>
                        <td className={cx(TD_CLASS, "tabular whitespace-nowrap text-right font-semibold", row.amount >= 0 ? "text-[var(--d-accent)]" : "text-[var(--d-danger)]")}>
                          {signedAb(row.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {sorted.length > 120 ? (
              <p className="mt-2 text-[10.5px] text-[var(--d-subtle)]">Showing the newest 120 transactions after sorting. Export the ledger on the History &amp; data page for the full list.</p>
            ) : (
              <p className="mt-2 text-[10.5px] text-[var(--d-subtle)]">Select a column heading to sort. Rows come from saved events only.</p>
            )}
          </Panel>

          {/* Sources + rollups */}
          <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
            <Panel icon={Coins} kicker="Sources" title="Where Atlas Bucks come from" aside={<Tag tone="gold">{formatCount(profile.currentAbBalance)} AB now</Tag>}>
              <SourcesBody profile={profile} derived={derived} events={events} />
            </Panel>
            <Panel icon={History} kicker="Rollups" title="Recent rollups" aside={<Tag tone="muted">{formatCount(rollups.length)} shown</Tag>}>
              <EventList events={rollups} limit={6} />
            </Panel>
          </div>

          {/* Category totals */}
          <Panel icon={ReceiptText} kicker="Breakdown" title="Category totals" aside={<SourceTag source="history" />}>
            {summary.byCategory.length === 0 ? (
              <EmptyState icon={ReceiptText} title="No categorized transactions yet">
                Add a manual transaction or log a rollup to build category totals.
              </EmptyState>
            ) : (
              <ul className="-my-1 divide-y divide-[var(--d-line)]">
                {summary.byCategory.map((row) => {
                  const share = volume > 0 ? (row.earned + row.spent) / volume : 0;
                  return (
                    <li key={row.category} className="py-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                        <span className="min-w-0 truncate text-[12px] font-medium text-[var(--d-text)]">
                          {row.label}
                          <span className="ml-2 text-[10.5px] font-normal text-[var(--d-subtle)]">{formatCount(row.count)} entries</span>
                        </span>
                        <span className="tabular flex shrink-0 items-center gap-3 text-[11.5px]">
                          {row.earned > 0 ? (
                            <span className="flex items-center gap-1 text-[var(--d-accent)]">
                              <ArrowUpRight className="size-3" />
                              {formatCount(Math.round(row.earned))}
                            </span>
                          ) : null}
                          {row.spent > 0 ? (
                            <span className="flex items-center gap-1 text-[var(--d-danger)]">
                              <ArrowDownRight className="size-3" />
                              {formatCount(Math.round(row.spent))}
                            </span>
                          ) : null}
                          <span className="w-[42px] text-right text-[10.5px] text-[var(--d-subtle)]">{(share * 100).toFixed(1)}%</span>
                        </span>
                      </div>
                      <Bar className="mt-2" value={share} color={row.earned >= row.spent ? "var(--d-accent)" : "var(--d-gold)"} height={4} />
                    </li>
                  );
                })}
              </ul>
            )}
            <p className="mt-3 text-[10.5px] leading-snug text-[var(--d-subtle)]">
              Bars show each category&apos;s share of the total logged volume (earned plus spent). Green marks a net-positive category, gold a net-cost category.
            </p>
          </Panel>
        </div>

        {/* Entry column */}
        <div className="min-w-0 space-y-4 xl:sticky xl:top-[72px]">
          <Panel icon={ReceiptText} kicker="Ledger" title="Add manual transaction" aside={<Tag tone="muted">Saved to account</Tag>}>
            <AbTransactionForm key={profile.uid} uid={uid} />
          </Panel>
          <Panel icon={Coins} kicker="Rollup" title="Log Atlas Bucks rollup">
            <RollupForm key={`rollup-${profile.uid}`} uid={uid} />
          </Panel>
          <p className="flex items-start gap-2 px-1 text-[11px] leading-snug text-[var(--d-subtle)]">
            <ShieldCheck className="mt-px size-3.5 shrink-0" />
            Transactions update your balance and the ledger. Record one total a day or week, never single ad clicks. {prefs.currency !== "USD" ? `Display currency: ${prefs.currency}.` : ""}
          </p>
          <button
            type="button"
            onClick={() => go("goals")}
            className="group block w-full rounded-[8px] border border-[var(--d-line)] bg-[var(--d-raised)] px-3.5 py-3 text-left transition-colors hover:border-[var(--d-line-2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--d-accent)]/40"
          >
            <span className="flex items-center justify-between gap-2 text-[12px] font-semibold text-[var(--d-text)]">
              <span className="flex items-center gap-2">
                <Target className="size-3.5 text-[var(--d-gold)]" /> Atlas Bucks goals
              </span>
              <ArrowUpRight className="size-3.5 text-[var(--d-accent)] transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
            </span>
            <span className="mt-1.5 block text-[11px] leading-snug text-[var(--d-muted)]">
              Set a balance target and see the date you are on track to reach it. {snapshots.length > 0 ? `Current rent estimate: ${money(derived.perDay)}/day.` : ""}
            </span>
          </button>
        </div>
      </div>

      <DataNote>
        Earned and spent totals cover only the events saved to your account. Atlas Earth does not share live transaction data, so every row here is player-entered or created by your portfolio updates.
      </DataNote>
    </div>
  );
}
