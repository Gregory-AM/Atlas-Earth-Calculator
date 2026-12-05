import { ArrowRight, Coins, History as HistoryIcon, Map, Sparkles, Zap } from "lucide-react";
import { useMemo } from "react";
import { AreaSeriesChart, ChartLegend, DonutChart } from "../components/charts";
import { PageHeader } from "../components/layout";
import { Kind, MoneyPair, formatPrecise } from "../components/money";
import { Button, Card, CardHeader, EmptyState, Pill, Progress, Stat } from "../components/ui";
import { bucketSeries, cumulativeSeries, milestoneProgress, periods } from "../lib/calc";
import { PARCELS } from "../lib/config";
import { useLive } from "../lib/live";
import { attoToNumber, formatCount, formatMultiplier, formatReadable } from "../lib/money";
import { hrefFor } from "../lib/routes";
import { EXAMPLE_COUNTS, useApp } from "../lib/store";
import { DAY_MS, formatDuration, formatRelative, startOfDay } from "../lib/time";

export default function Dashboard() {
  const { state, summary, earnings, lifetime, setCounts } = useApp();
  const live = useLive();
  const prefs = { monthDays: state.settings.monthDays, yearDays: state.settings.yearDays };
  const boostOn = state.boost.enabled;

  const recent = useMemo(() => {
    const to = Date.now();
    const from = startOfDay(to - 29 * DAY_MS);
    return cumulativeSeries(bucketSeries(state.collections, "day", from, to));
  }, [state.collections]);

  const milestone = live.estimatedBalance !== null ? milestoneProgress(live.estimatedBalance) : null;
  const donut = summary.rows
    .filter((row) => row.perSecond > 0n)
    .map((row) => ({
      name: row.label,
      value: attoToNumber(row.perDay),
      atto: row.perDay,
      color: PARCELS.find((parcel) => parcel.id === row.id)!.color,
    }));

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Overview"
        title="Portfolio dashboard"
        description="Live estimates from your saved parcels, rates and boost settings. Base rent, boosted estimates and recorded collections are always labelled separately."
        actions={
          <>
            <a href={hrefFor("portfolio")}>
              <Button icon={<Map className="size-3.5" />}>Edit parcels</Button>
            </a>
            <a href={hrefFor("history")}>
              <Button variant="primary" icon={<HistoryIcon className="size-3.5" />}>
                Record collection
              </Button>
            </a>
          </>
        }
      />

      {summary.totalParcels === 0 ? (
        <Card>
          <EmptyState
            icon={<Map className="size-4" />}
            title="No parcels yet"
            description="Enter how many parcels you own of each rarity to see your rent. You can also load an example portfolio to explore the dashboard and replace it later."
            action={
              <div className="flex gap-2">
                <a href={hrefFor("portfolio")}>
                  <Button variant="primary">Enter my parcels</Button>
                </a>
                <Button onClick={() => setCounts(EXAMPLE_COUNTS)} icon={<Sparkles className="size-3.5" />}>
                  Load example
                </Button>
              </div>
            }
          />
        </Card>
      ) : null}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        <Stat label="Total parcels" value={formatCount(summary.totalParcels)} secondary={PARCELS.map((p) => `${p.short} ${summary.counts[p.id]}`).join(" · ")} />
        <Stat label="Base rent / sec" value={formatPrecise(summary.basePerSecond)} secondary={`no ad boost · badges +${summary.bonusPercent}%`} />
        <Stat
          label="Rent boost"
          value={boostOn ? formatMultiplier(earnings.multiplier) : "Off · 1×"}
          accent={boostOn}
          secondary={
            boostOn
              ? `${formatCount(state.boost.hoursPerDay)} h/day modelled · avg ${formatMultiplier(earnings.averageMultiplier)}`
              : "Turn on in Boost Manager"
          }
        />
        <Stat
          label="Est. rent balance"
          value={live.estimatedBalance !== null ? formatPrecise(live.estimatedBalance) : "—"}
          secondary={live.estimatedBalance !== null ? `≈ ${formatReadable(live.estimatedBalance)} · estimate` : "Set balance in Rent Tracker"}
        />
        <Stat label="Lifetime collected" value={formatReadable(lifetime)} secondary={`${state.collections.length} recorded collections`} className="col-span-2 md:col-span-1" />
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {summary.rows.map((row) => {
          const meta = PARCELS.find((parcel) => parcel.id === row.id)!;
          return (
            <div key={row.id} className="rounded-xl border border-line bg-surface p-4 transition-colors hover:border-line-strong">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-[12px] text-muted">
                  <span className="size-2 rounded-full" style={{ background: meta.color }} />
                  {row.label}
                </span>
                <span className="font-mono text-[10px] text-subtle">{(row.shareOfRent * 100).toFixed(1)}% of rent</span>
              </div>
              <p className="mt-2 font-mono text-[24px] tabular-nums leading-none text-fg">{formatCount(row.count)}</p>
              <p className="mt-2 font-mono text-[10px] tabular-nums text-subtle">{formatPrecise(row.perSecond)} / sec base</p>
            </div>
          );
        })}
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader
            title="Estimated rent by period"
            subtitle={
              boostOn
                ? `Base rent beside your modelled boost (${formatMultiplier(earnings.multiplier)} for ${formatCount(state.boost.hoursPerDay)} h/day).`
                : "Boost is off, so estimates equal base rent. Turn a boost on in the Boost Manager to model it."
            }
            actions={<Kind tone={boostOn ? "accent" : "neutral"}>{boostOn ? "boost modelled" : "base only"}</Kind>}
          />
          <div className="overflow-x-auto">
            <table className="w-full min-w-[460px]">
              <thead>
                <tr className="border-b border-line">
                  <th className="table-head px-5 py-2.5 text-left font-normal">Period</th>
                  <th className="table-head px-5 py-2.5 text-right font-normal">Base rent</th>
                  <th className="table-head px-5 py-2.5 text-right font-normal">Estimated (with boost model)</th>
                </tr>
              </thead>
              <tbody>
                {periods(prefs).map((period) => (
                  <tr key={period.id} className="border-b border-line last:border-0">
                    <td className="px-5 py-2.5 text-[12px] text-muted">{period.label}</td>
                    <td className="px-5 py-2.5 text-right">
                      <MoneyPair value={earnings.base[period.id]} size="sm" />
                    </td>
                    <td className="px-5 py-2.5 text-right">
                      <MoneyPair value={earnings.modelled[period.id]} size="sm" accent={boostOn} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <div className="grid gap-4">
          <Card>
            <CardHeader title="Rent share by rarity" subtitle="Base rent per day contributed by each rarity." />
            <div className="p-5">
              {donut.length ? (
                <>
                  <DonutChart data={donut} height={180} />
                  <div className="mt-3">
                    <ChartLegend items={donut.map((d) => ({ label: d.name, color: d.color, value: formatReadable(d.atto) }))} />
                  </div>
                </>
              ) : (
                <p className="py-10 text-center text-[12px] text-subtle">Add parcels to see the split.</p>
              )}
            </div>
          </Card>

          <Card>
            <CardHeader
              title="Next $1 milestone"
              icon={<Coins className="size-3.5 text-subtle" />}
              actions={<Kind tone="warn">estimate</Kind>}
            />
            <div className="space-y-3 p-5">
              {milestone ? (
                <>
                  <div className="flex items-baseline justify-between">
                    <span className="font-mono text-[18px] tabular-nums text-fg">{formatPrecise(milestone.current)}</span>
                    <span className="font-mono text-[11px] text-subtle">{(milestone.progress * 100).toFixed(4)}%</span>
                  </div>
                  <Progress value={milestone.progress} />
                  <p className="text-[11px] text-muted">
                    {formatReadable(milestone.next)} to go.{" "}
                    {live.lastCollectedAt ? `Last collected ${formatRelative(live.lastCollectedAt, live.now)}.` : null}
                  </p>
                </>
              ) : (
                <p className="text-[12px] text-muted">
                  Enter your in-game balance or last collection time in the{" "}
                  <a className="text-accent hover:underline" href={hrefFor("tracker")}>Rent Tracker</a>.
                </p>
              )}
            </div>
          </Card>
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader
            title="Collected rent · last 30 days"
            subtitle="Actual amounts you recorded, not estimates."
            actions={<Kind>actual</Kind>}
          />
          <div className="p-4">
            {state.collections.length ? (
              <AreaSeriesChart data={recent} series={[{ key: "cumulative", label: "Cumulative collected", color: "var(--c-accent)" }]} height={220} />
            ) : (
              <EmptyState
                icon={<HistoryIcon className="size-4" />}
                title="No collections recorded"
                description="Record each in-game rent collection in Earnings History to chart your real earnings."
                action={
                  <a href={hrefFor("history")}>
                    <Button size="sm" icon={<ArrowRight className="size-3.5" />}>Open history</Button>
                  </a>
                }
              />
            )}
          </div>
        </Card>

        <Card>
          <CardHeader title="Boost status" icon={<Zap className="size-3.5 text-subtle" />} actions={<a href={hrefFor("boost")}><Button size="sm" variant="ghost">Manage</Button></a>} />
          <div className="space-y-3 p-5">
            {!boostOn ? (
              <p className="text-[12px] text-muted">No boost is being modelled. All estimates use base rent.</p>
            ) : !live.schedule.hasStart ? (
              <p className="text-[12px] text-muted">Boost modelled at {formatMultiplier(earnings.multiplier)}, but no timer is running. Start it in the Boost Manager when you activate it in game.</p>
            ) : (
              <>
                <div className="flex items-center justify-between">
                  <Pill tone={live.schedule.active ? "accent" : "danger"}>{live.schedule.active ? "active" : "expired"}</Pill>
                  <span className="font-mono text-[18px] tabular-nums text-fg">{formatDuration(live.schedule.remainingMs)}</span>
                </div>
                <Progress value={live.schedule.fill} tone={live.schedule.refreshDue ? "warn" : "accent"} />
                <p className="text-[11px] text-muted">
                  {live.schedule.refreshDue
                    ? "Refresh recommended now."
                    : `Next refresh ${formatRelative(live.schedule.refreshAt ?? live.now, live.now)}.`}
                </p>
              </>
            )}
          </div>
        </Card>
      </div>

      <p className="text-[10.5px] leading-relaxed text-subtle">
        Estimates use your configured base rates ({PARCELS.map((p) => `${p.label} ${formatPrecise(summary.rows.find((r) => r.id === p.id)!.ratePerSecond)}/s`).join(" · ")}). Actual in-game balances may differ. Not affiliated with Atlas Reality.
      </p>
    </div>
  );
}
