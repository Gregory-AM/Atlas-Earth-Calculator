/**
 * Passport page: badge count, rent bonus tiers, state and city badges, the badge collection,
 * acquisition history and the form to log a new badge. Badges are player-entered; the rent bonus
 * is calculated from the published passport tiers.
 */
import { Award, Building2, History, Landmark, LoaderCircle, MapPin, Plus, ShieldCheck } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { recordBadgePurchase } from "../../backend/repository";
import { PASSPORT_TIERS } from "../../config/game";
import { badgesFromEvents, type BadgeRecord } from "../../domain/analytics";
import { formatCount } from "../../utilities/money";
import {
  Bar,
  EmptyState,
  LABEL,
  Metric,
  PageHeader,
  Panel,
  Segmented,
  SortHeader,
  TABLE_WRAP,
  TD_CLASS,
  Tag,
  useSort,
} from "./kit";
import type { PageProps } from "./props";
import {
  DataNote,
  FormField,
  FormNote,
  INPUT,
  PRIMARY_BUTTON,
  SourceTag,
  actionError,
  cx,
  money,
  shortDate,
} from "./ui";

const kindLabel = (kind: BadgeRecord["kind"]): string => (kind === "state" ? "State badge" : kind === "city" ? "City badge" : "Badge");

function tierRange(index: number): string {
  const tier = PASSPORT_TIERS[index];
  if (!tier) return "";
  if (tier.percent === 0) return "No badges";
  const next = PASSPORT_TIERS[index + 1];
  return next ? `${tier.minBadges}–${next.minBadges - 1} badges` : `${tier.minBadges}+ badges`;
}

/* ------------------------------------------------------------- badge tile */

function BadgeTile({ badge }: { badge: BadgeRecord }) {
  const Icon = badge.kind === "state" ? Landmark : badge.kind === "city" ? Building2 : Award;
  const letter = (badge.name.trim().charAt(0) || "?").toUpperCase();
  return (
    <li className="flex min-w-0 items-center gap-3 rounded-[8px] border border-[var(--d-line)] bg-[var(--d-raised)] p-3">
      <span aria-hidden className="relative grid size-10 shrink-0 place-items-center rounded-[7px] bg-[var(--d-gold-soft)] text-[var(--d-gold)]">
        <Icon className="size-[17px]" strokeWidth={1.8} />
        <span className="absolute -bottom-1 -right-1 grid size-4 place-items-center rounded-full border border-[var(--d-line-2)] bg-[var(--d-panel)] font-mono text-[8px] font-semibold leading-none text-[var(--d-gold)]">
          {letter}
        </span>
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[12.5px] font-semibold leading-tight text-[var(--d-text)]">{badge.name}</p>
        <p className="mt-1 truncate text-[10.5px] text-[var(--d-subtle)]">
          {kindLabel(badge.kind)} · {shortDate(badge.date)}
        </p>
        {badge.region ? (
          <p className="mt-0.5 flex items-center gap-1 truncate text-[10.5px] text-[var(--d-muted)]">
            <MapPin className="size-2.5 shrink-0" /> {badge.region}
          </p>
        ) : null}
      </div>
      <span className="tabular shrink-0 text-[10.5px] text-[var(--d-subtle)]">{formatCount(badge.costAb)} AB</span>
    </li>
  );
}

/* ------------------------------------------------------------- badge form */

function BadgeForm({ uid, run }: { uid: string; run: PageProps["run"] }) {
  const [kind, setKind] = useState<"city" | "state">("city");
  const [name, setName] = useState("");
  const [region, setRegion] = useState("");
  const [cost, setCost] = useState("200");
  const [count, setCount] = useState("1");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  const perBadge = Math.max(0, Number(cost.replace(/,/g, "")) || 0);
  const countNum = Math.max(1, Math.min(1000, Math.floor(Number(count.replace(/[^\d]/g, "")) || 1)));
  const totalCost = perBadge * countNum;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim()) {
      setError("Type the badge name, for example Texas or Cedar Park.");
      setOk(null);
      return;
    }
    setBusy(true);
    setError(null);
    setOk(null);
    try {
      const saved = await run(
        "badge",
        () =>
          recordBadgePurchase(uid, {
            kind,
            name: name.trim(),
            region: region.trim() || undefined,
            costAb: perBadge,
            count: countNum,
            note: note.trim() || undefined,
          }),
        "Badge saved",
      );
      if (saved) {
        setName("");
        setRegion("");
        setNote("");
        setOk(countNum > 1 ? `${countNum} badges saved · ${formatCount(totalCost)} AB spent` : "Badge saved · passport bonus updated");
      }
    } catch (err) {
      setError(actionError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <FormField label="Badge type">
          <select value={kind} onChange={(e) => setKind(e.target.value === "state" ? "state" : "city")} className={INPUT} aria-label="Badge type">
            <option value="city">City badge</option>
            <option value="state">State badge</option>
          </select>
        </FormField>
        <FormField label="Badge name" hint="City or state, as in the game">
          <input type="text" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="e.g. Cedar Park" className={INPUT} />
        </FormField>
        <FormField label="State / region" hint="Optional">
          <input type="text" value={region} maxLength={60} onChange={(e) => setRegion(e.target.value)} placeholder="e.g. TX" className={INPUT} />
        </FormField>
        <FormField label="AB cost per badge">
          <input type="text" inputMode="numeric" value={cost} onChange={(e) => setCost(e.target.value)} placeholder="200" className={INPUT} />
        </FormField>
        <FormField label="Badges bought" hint="1–1000">
          <input type="text" inputMode="numeric" value={count} onChange={(e) => setCount(e.target.value)} placeholder="1" className={INPUT} />
        </FormField>
        <FormField label="Note" hint="Optional">
          <input type="text" value={note} maxLength={280} onChange={(e) => setNote(e.target.value)} placeholder="Add context" className={INPUT} />
        </FormField>
      </div>
      <FormNote error={error} ok={ok} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button type="submit" disabled={busy} className={PRIMARY_BUTTON}>
          {busy ? <LoaderCircle className="size-3.5 animate-spin" /> : <Plus className="size-3.5" />}
          Save badge
        </button>
        <span className="tabular text-[11px] text-[var(--d-subtle)]">Total cost: {formatCount(totalCost)} AB</span>
      </div>
    </form>
  );
}

/* ------------------------------------------------------------- page */

type BadgeFilter = "all" | "state" | "city";

export function PassportPage(props: PageProps) {
  const { uid, profile, derived } = props;
  const info = derived.passportInfo;
  const badges = useMemo(() => [...badgesFromEvents(props.events)].reverse(), [props.events]);
  const [filter, setFilter] = useState<BadgeFilter>("all");
  const { sorted: sortedHistory, sortKey, dir, toggle } = useSort(
    badges,
    { date: (badge) => badge.date.getTime(), name: (badge) => badge.name, kind: (badge) => badge.kind, cost: (badge) => badge.costAb },
    "date",
    "desc",
  );
  const filteredBadges = filter === "all" ? badges : badges.filter((badge) => badge.kind === filter);

  const currentTierMin = PASSPORT_TIERS.reduce((min, tier) => (info.badges >= tier.minBadges ? tier.minBadges : min), 0);
  const progress = info.next ? (info.badges - currentTierMin) / Math.max(1, info.next.minBadges - currentTierMin) : 1;

  const heroCells: { key: string; label: string; value: string; sub: string; tone: "default" | "accent" | "gold" }[] = [
    { key: "bonus", label: "Bonus rent", value: money(info.bonusRentPerDay, 2), sub: "Per day added by badges", tone: "gold" },
    { key: "with", label: "With passport", value: money(info.boostedRentPerDay, 2), sub: "Estimated per day", tone: "accent" },
    { key: "without", label: "Without passport", value: money(info.baseRentPerDay, 2), sub: "Per day at your boost", tone: "default" },
    {
      key: "needed",
      label: "Badges to next tier",
      value: info.next ? formatCount(info.next.badgesNeeded) : "Top tier",
      sub: info.next ? `for +${info.next.percent}% at ${formatCount(info.next.minBadges)} badges` : "No higher tier",
      tone: "default",
    },
  ];

  return (
    <div className="space-y-4 sm:space-y-5">
      <PageHeader
        page="passport"
        actions={
          <>
            <Tag tone="gold">
              <Award className="size-2.5" /> {formatCount(profile.passportBadges)} badges
            </Tag>
            <Tag tone={info.bonusPct > 0 ? "gold" : "neutral"}>+{info.bonusPct}% rent</Tag>
            <SourceTag source="entered" />
          </>
        }
      />

      {/* Passport position */}
      <section className="dl-panel overflow-hidden" aria-label="Passport bonus">
        <div className="grid lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
          <div className="border-b border-[var(--d-line)] p-5 sm:p-6 lg:border-b-0 lg:border-r">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-2">
                <span className={LABEL}>Passport rent bonus</span>
                <SourceTag source="calculated" />
              </span>
              <span className="text-[10.5px] text-[var(--d-subtle)]">Uptime {Math.round(derived.uptime)}%</span>
            </div>
            <p className="tabular mt-3 text-[38px] font-semibold leading-[0.95] tracking-[-0.045em] text-[var(--d-text)] sm:text-[46px]">
              +{info.bonusPct}%<span className="ml-2 align-middle text-[13px] font-medium tracking-normal text-[var(--d-muted)]">on all rent</span>
            </p>
            <p className="mt-3 max-w-[58ch] text-[11.5px] leading-snug text-[var(--d-muted)]">
              {info.next
                ? `Next tier: +${info.next.percent}% at ${info.next.minBadges} badges · ${formatCount(info.next.badgesNeeded)} ${info.next.badgesNeeded === 1 ? "badge" : "badges"} to go.`
                : "Top passport tier reached. Your badges now add the full +25% to all rent."}
            </p>
            <div className="mt-4 max-w-[460px]">
              <div className="flex items-center justify-between gap-3 text-[11px]">
                <span className="text-[var(--d-muted)]">{info.next ? `${formatCount(info.badges)} of ${formatCount(info.next.minBadges)} badges` : `${formatCount(info.badges)} badges`}</span>
                <span className="tabular font-medium text-[var(--d-text)]">{Math.round(Math.max(0, Math.min(1, progress)) * 100)}% to next tier</span>
              </div>
              <Bar className="mt-2" value={progress} color="var(--d-gold)" height={6} />
              <div className="mt-1.5 flex justify-between text-[10.5px] text-[var(--d-subtle)]">
                <span>{currentTierMin} badges</span>
                <span>{info.next ? `${info.next.minBadges} badges` : "Top"}</span>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-1.5">
              <Tag tone="gold">+{info.bonusPct}% passport</Tag>
              <Tag tone="accent">{derived.boost}× ad boost</Tag>
              <Tag tone="muted">{money(info.bonusRentPerDay * 30.4375, 2)} bonus per month, estimated</Tag>
            </div>
          </div>
          <div className="grid grid-cols-2">
            {heroCells.map((cell, index) => (
              <div
                key={cell.key}
                className={cx(
                  "min-w-0 p-4 sm:p-5",
                  index % 2 === 0 && "border-r border-[var(--d-line)]",
                  index < 2 && "border-b border-[var(--d-line)]",
                )}
              >
                <Metric label={cell.label} value={cell.value} sub={cell.sub} tone={cell.tone} />
              </div>
            ))}
          </div>
        </div>
      </section>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,380px)] xl:items-start">
        <div className="space-y-4">
          {/* Tier ladder */}
          <Panel icon={Award} kicker="Tiers" title="Passport bonus tiers" aside={<SourceTag source="calculated" />}>
            <div className="grid gap-px overflow-hidden rounded-[8px] border border-[var(--d-line)] bg-[var(--d-line)] sm:grid-cols-2 lg:grid-cols-3">
              {info.tiers.map((tier, index) => (
                <div key={tier.minBadges} className={cx("min-w-0 bg-[var(--d-panel)] p-3.5", tier.current && "bg-[var(--d-gold-soft)]", !tier.reached && "opacity-60")}>
                  <div className="flex items-center justify-between gap-2">
                    <span className={cx("tabular text-[19px] font-semibold leading-none tracking-[-0.03em]", tier.current ? "text-[var(--d-gold)]" : tier.reached ? "text-[var(--d-text)]" : "text-[var(--d-muted)]")}>
                      {tier.percent === 0 ? "0%" : `+${tier.percent}%`}
                    </span>
                    {tier.current ? <Tag tone="gold">Current</Tag> : tier.reached ? <Tag tone="accent">Reached</Tag> : <Tag tone="muted">Locked</Tag>}
                  </div>
                  <p className="mt-2 text-[11px] text-[var(--d-muted)]">{tierRange(index)}</p>
                  <p className="mt-0.5 text-[10.5px] text-[var(--d-subtle)]">
                    {tier.percent === 0 ? "Base rent" : `${tier.percent}% on all rent`}
                  </p>
                </div>
              ))}
            </div>
            <div className="mt-3.5">
              <DataNote>
                The bonus multiplies all rent once: a 30× ad boost with +10% pays 33×. Badge counts are entered by you; the bonus per tier comes from the game&apos;s published passport tiers. This
                page uses {Math.round(derived.uptime)}% boost uptime from your latest snapshot.
              </DataNote>
            </div>
          </Panel>

          {/* Collection */}
          <Panel
            icon={Landmark}
            kicker="Collection"
            title="Badge collection"
            aside={
              <>
                <Tag tone="gold">{formatCount(badges.length)} logged</Tag>
                {badges.length > 0 ? (
                  <Segmented
                    options={[
                      { value: "all", label: "All" },
                      { value: "state", label: "State" },
                      { value: "city", label: "City" },
                    ]}
                    value={filter}
                    onChange={setFilter}
                    label="Filter badge collection"
                    size="sm"
                  />
                ) : null}
              </>
            }
          >
            <div className="grid grid-cols-2 gap-x-5 gap-y-4 sm:grid-cols-4">
              <Metric label="State badges" value={formatCount(info.stateBadges)} size="sm" sub="From logged badges" />
              <Metric label="City badges" value={formatCount(info.cityBadges)} size="sm" sub="From logged badges" />
              <Metric label="AB spent on badges" value={formatCount(info.loggedCostAb)} size="sm" sub={`${formatCount(badges.length)} logged purchases`} tone="gold" />
              <Metric
                label="Next tier estimate"
                value={info.projectedNextTierDate ? info.projectedNextTierDate.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "—"}
                size="sm"
                sub={info.averageDaysPerBadge === null ? "Log 2+ badges to estimate" : `About ${info.averageDaysPerBadge.toFixed(1)} days per badge`}
              />
            </div>

            <div className="mt-5 border-t border-[var(--d-line)] pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className={LABEL}>Logged badges</p>
                <span className="text-[10.5px] text-[var(--d-subtle)]">
                  {filter === "all" ? "Newest first" : `${formatCount(filteredBadges.length)} of ${formatCount(badges.length)} shown`}
                </span>
              </div>
              {filteredBadges.length === 0 ? (
                <div className="mt-2">
                  {badges.length === 0 ? (
                    <EmptyState icon={Award} title="No badges logged yet">
                      Add each city or state badge you buy. Your collection, state and city counts, and the next tier date are then worked out from your history.{" "}
                      {profile.passportBadges > 0 ? `Your profile has ${formatCount(profile.passportBadges)} badges, so the bonus above already uses them.` : ""}
                    </EmptyState>
                  ) : (
                    <EmptyState>No {filter} badges are logged. Choose All to see every badge.</EmptyState>
                  )}
                </div>
              ) : (
                <ul className="mt-2.5 grid gap-2.5 sm:grid-cols-2">
                  {filteredBadges.map((badge) => (
                    <BadgeTile key={badge.id} badge={badge} />
                  ))}
                </ul>
              )}
              <p className="mt-2.5 text-[10.5px] leading-snug text-[var(--d-subtle)]">
                The game has no badge artwork or list to import here, so each tile shows a generated emblem, the badge name, its region and the date you logged it.
              </p>
            </div>
          </Panel>

          {/* History */}
          <Panel icon={History} kicker="History" title="Badge acquisition history" aside={<Tag tone="muted">{formatCount(badges.length)} saved</Tag>}>
            {badges.length === 0 ? (
              <EmptyState>Your badge history appears here after you log your first badge.</EmptyState>
            ) : (
              <>
                <div className={TABLE_WRAP}>
                  <table className="w-full min-w-[440px] border-separate border-spacing-0 text-left">
                    <thead className="bg-[var(--d-raised)]">
                      <tr>
                        <SortHeader label="Badge" active={sortKey === "name"} dir={dir} onClick={() => toggle("name")} align="left" />
                        <SortHeader label="Type" active={sortKey === "kind"} dir={dir} onClick={() => toggle("kind")} align="left" />
                        <SortHeader label="Date" active={sortKey === "date"} dir={dir} onClick={() => toggle("date")} align="left" />
                        <SortHeader label="Cost" active={sortKey === "cost"} dir={dir} onClick={() => toggle("cost")} />
                      </tr>
                    </thead>
                    <tbody>
                      {sortedHistory.slice(0, 20).map((badge) => {
                        const Icon = badge.kind === "state" ? Landmark : badge.kind === "city" ? Building2 : Award;
                        return (
                          <tr key={badge.id}>
                            <td className={`${TD_CLASS} font-medium`}>
                              <span className="flex min-w-0 items-center gap-2">
                                <span className="grid size-5 shrink-0 place-items-center rounded-[5px] bg-[var(--d-gold-soft)] text-[var(--d-gold)]">
                                  <Icon className="size-3" strokeWidth={1.9} />
                                </span>
                                <span className="truncate">{badge.name}</span>
                                {badge.region ? <span className="hidden shrink-0 text-[10.5px] font-normal text-[var(--d-subtle)] sm:inline">{badge.region}</span> : null}
                              </span>
                            </td>
                            <td className={`${TD_CLASS} whitespace-nowrap text-[var(--d-muted)]`}>{kindLabel(badge.kind)}</td>
                            <td className={`${TD_CLASS} tabular whitespace-nowrap text-[var(--d-muted)]`}>{shortDate(badge.date)}</td>
                            <td className={`${TD_CLASS} tabular text-right font-medium text-[var(--d-muted)]`}>−{formatCount(badge.costAb)} AB</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <p className="mt-2 text-[10.5px] text-[var(--d-subtle)]">
                  {sortedHistory.length > 20
                    ? `Showing the first 20 of ${formatCount(sortedHistory.length)} logged badges. Change the sort to see others.`
                    : "Select a column to sort."}
                </p>
              </>
            )}
          </Panel>
        </div>

        {/* Form */}
        <div className="space-y-4 xl:sticky xl:top-[72px]">
          <Panel icon={Award} kicker="Log data" title="Log badge purchase" aside={<SourceTag source="entered" />}>
            <BadgeForm key={uid} uid={uid} run={props.run} />
          </Panel>
          <p className="flex items-start gap-2 px-1 text-[11px] leading-snug text-[var(--d-subtle)]">
            <ShieldCheck className="mt-px size-3.5 shrink-0" />
            <span>Saving a badge raises your passport badge count, recalculates the bonus tier, takes cost × badges from your Atlas Bucks balance, and adds a ledger event. A tier jump also saves a snapshot.</span>
          </p>
        </div>
      </div>
    </div>
  );
}
