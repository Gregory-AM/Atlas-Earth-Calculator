import { Minus, Plus, ShoppingCart, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { TextField } from "../components/fields";
import { PageHeader } from "../components/layout";
import { Kind, MoneyPair, formatPrecise } from "../components/money";
import { Button, Card, CardHeader, Datum, Note, NumberField, Progress, Segmented, Stat, Toggle } from "../components/ui";
import { addCounts, affordableParcels, averageFactor, rentPerSecond, bucksNeeded, earnSeconds, emptyCounts, totalCount } from "../lib/calc";
import { DURATIONS, PARCELS } from "../lib/config";
import { formatCount } from "../lib/money";
import { makeId, useApp, type LedgerKind } from "../lib/store";
import { formatDateTime } from "../lib/time";

const KINDS: { value: LedgerKind; label: string }[] = [
  { value: "earned", label: "Earned" },
  { value: "spent", label: "Spent" },
  { value: "purchase", label: "Parcel purchase" },
];

export default function AtlasBucks() {
  const { state, summary, rates, boostModel, patchAtlasBucks, setCounts } = useApp();
  const ab = state.atlasBucks;
  const [kind, setKind] = useState<LedgerKind>("earned");
  const [amount, setAmount] = useState(0);
  const [parcels, setParcels] = useState(1);
  const [note, setNote] = useState("");
  const [applyToBalance, setApplyToBalance] = useState(true);
  const [sim, setSim] = useState(() => ({ ...emptyCounts(), common: 1 }));

  const totals = useMemo(() => {
    let earned = 0;
    let spent = 0;
    let bought = 0;
    for (const entry of ab.ledger) {
      if (entry.kind === "earned") earned += entry.amount;
      else spent += entry.amount;
      if (entry.kind === "purchase") bought += entry.parcels;
    }
    return { earned, spent, bought };
  }, [ab.ledger]);

  const price = ab.pricePerParcel;
  const owned = summary.totalParcels;
  const nextParcelNeed = bucksNeeded(ab.balance, price, 1);
  const targetMissing = Math.max(0, ab.targetParcels - owned);
  const targetNeed = bucksNeeded(ab.balance, price, targetMissing);
  const affordable = affordableParcels(ab.balance, price);

  const simCount = totalCount(sim);
  const simCost = simCount * price;
  const newCounts = addCounts(state.portfolio.counts, sim);
  const newBase = rentPerSecond(newCounts, rates, state.portfolio.bonus);
  const factor = averageFactor(boostModel);
  const day = BigInt(DURATIONS.day);
  const month = day * BigInt(state.settings.monthDays);

  const addEntry = () => {
    if (amount <= 0 && kind !== "purchase") return;
    const cost = kind === "purchase" && amount <= 0 ? parcels * price : amount;
    const entry = { id: makeId(), timestamp: Date.now(), kind, amount: cost, parcels: kind === "purchase" ? parcels : 0, note: note.trim() };
    patchAtlasBucks((p) => ({
      ...p,
      ledger: [...p.ledger, entry],
      balance: applyToBalance ? Math.max(0, p.balance + (kind === "earned" ? cost : -cost)) : p.balance,
    }));
    setAmount(0);
    setNote("");
  };

  const applySim = () => {
    if (simCount === 0) return;
    setCounts(newCounts);
    patchAtlasBucks((p) => ({
      ...p,
      balance: Math.max(0, p.balance - simCost),
      ledger: [
        ...p.ledger,
        {
          id: makeId(),
          timestamp: Date.now(),
          kind: "purchase",
          amount: simCost,
          parcels: simCount,
          note: PARCELS.filter((x) => sim[x.id] > 0).map((x) => `${sim[x.id]} ${x.label}`).join(", "),
        },
      ],
    }));
    setSim(emptyCounts());
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Atlas Bucks"
        title="Atlas Bucks & parcel purchasing"
        description="Track your AB, plan purchases and see how new parcels change your rent. Parcel pricing is configurable."
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="AB balance" value={formatCount(ab.balance)} secondary={`${affordable} parcel${affordable === 1 ? "" : "s"} affordable`} accent />
        <Stat label="AB earned (logged)" value={formatCount(totals.earned)} />
        <Stat label="AB spent (logged)" value={formatCount(totals.spent)} />
        <Stat label="Parcels purchased (logged)" value={formatCount(totals.bought)} />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card>
          <CardHeader title="Balance & pricing" />
          <div className="space-y-4 p-5">
            <NumberField label="Current AB balance" value={ab.balance} onChange={(balance) => patchAtlasBucks({ balance })} max={1_000_000_000} decimals={2} steppers step={10} />
            <NumberField
              label="AB per parcel"
              value={ab.pricePerParcel}
              onChange={(pricePerParcel) => patchAtlasBucks({ pricePerParcel })}
              max={1_000_000}
              decimals={2}
              hint="Set to the price the game currently shows."
            />
          </div>
        </Card>

        <Card>
          <CardHeader title="Next parcel" />
          <div className="space-y-3 p-5">
            <div className="flex items-baseline justify-between">
              <span className="font-mono text-[22px] tabular-nums text-fg">{formatCount(nextParcelNeed)}</span>
              <span className="text-[11px] text-muted">more AB needed</span>
            </div>
            <Progress value={price > 0 ? Math.min(1, ab.balance / price) : 0} />
            <Datum label="Balance toward next parcel" value={`${formatCount(Math.min(ab.balance, price))} / ${formatCount(price)}`} />
          </div>
        </Card>

        <Card>
          <CardHeader title="Target parcel count" />
          <div className="space-y-3 p-5">
            <NumberField label="Target total parcels" value={ab.targetParcels} onChange={(targetParcels) => patchAtlasBucks({ targetParcels })} max={10_000_000} steppers />
            <Datum label="You own" value={formatCount(owned)} />
            <Datum label="Parcels still to buy" value={formatCount(targetMissing)} />
            <Datum label="AB still needed" value={formatCount(targetNeed)} accent={targetNeed === 0 && targetMissing > 0} />
            <Progress value={ab.targetParcels > 0 ? Math.min(1, owned / ab.targetParcels) : 0} />
          </div>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader
            title="Purchase simulator"
            icon={<ShoppingCart className="size-3.5 text-subtle" />}
            subtitle="Rarity of a new parcel is decided by the game; pick the mix you want to test."
            actions={<Kind tone="warn">estimate</Kind>}
          />
          <div className="space-y-4 p-5">
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              {PARCELS.map((parcel) => (
                <NumberField key={parcel.id} label={parcel.label} value={sim[parcel.id]} onChange={(value) => setSim((s) => ({ ...s, [parcel.id]: value }))} max={100_000} steppers />
              ))}
            </div>
            <div>
              <Datum label="Parcels / AB cost" value={`${simCount} · ${formatCount(simCost)} AB`} />
              <Datum label="AB after purchase" value={formatCount(ab.balance - simCost)} accent={ab.balance - simCost >= 0} />
              <Datum label="Base rent / sec" value={`${formatPrecise(summary.basePerSecond)} → ${formatPrecise(newBase)}`} />
              <Datum label="Added base rent / sec" value={<MoneyPair value={newBase - summary.basePerSecond} size="sm" accent />} />
              <Datum label={boostModel.enabled ? "Added per day (boost model)" : "Added per day (base)"} value={<MoneyPair value={earnSeconds(newBase - summary.basePerSecond, day, factor)} size="sm" />} />
              <Datum label={`Added per ${state.settings.monthDays}-day month`} value={<MoneyPair value={earnSeconds(newBase - summary.basePerSecond, month, factor)} size="sm" />} />
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="primary" disabled={simCount === 0} onClick={applySim} icon={<ShoppingCart className="size-3.5" />}>
                Apply to portfolio
              </Button>
              <Button variant="ghost" onClick={() => setSim(emptyCounts())}>Reset</Button>
            </div>
            <p className="text-[10.5px] text-subtle">Applying adds these parcels to My Portfolio, deducts the AB cost and logs the purchase.</p>
          </div>
        </Card>

        <Card>
          <CardHeader title="AB ledger" subtitle="Log AB you earn and spend." />
          <div className="space-y-3 border-b border-line p-5">
            <Segmented options={KINDS} value={kind} onChange={setKind} size="sm" />
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <NumberField label={kind === "purchase" ? "AB cost (0 = use price)" : "Amount (AB)"} value={amount} onChange={setAmount} max={1_000_000_000} decimals={2} />
              {kind === "purchase" ? <NumberField label="Parcels" value={parcels} onChange={setParcels} min={1} max={100_000} /> : null}
              <TextField label="Note" value={note} onChange={setNote} placeholder="optional" />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="flex items-center gap-2 text-[11.5px] text-muted">
                <Toggle checked={applyToBalance} onChange={setApplyToBalance} label="Update balance" />
                Update AB balance
              </label>
              <Button variant="primary" icon={kind === "earned" ? <Plus className="size-3.5" /> : <Minus className="size-3.5" />} onClick={addEntry} disabled={amount <= 0 && kind !== "purchase"}>
                Log entry
              </Button>
            </div>
            {kind === "purchase" ? <Note>Logging a purchase here does not change your portfolio. Use the simulator’s Apply button, or edit counts in My Portfolio.</Note> : null}
          </div>
          <div className="max-h-[320px] overflow-auto">
            {ab.ledger.length ? (
              [...ab.ledger]
                .sort((a, b) => b.timestamp - a.timestamp)
                .map((entry) => (
                  <div key={entry.id} className="flex items-center justify-between gap-3 border-b border-line px-5 py-2.5 last:border-0">
                    <div className="min-w-0">
                      <p className="text-[12px] text-fg">
                        {entry.kind === "earned" ? "Earned" : entry.kind === "spent" ? "Spent" : `Bought ${entry.parcels} parcel${entry.parcels === 1 ? "" : "s"}`}
                        {entry.note ? <span className="text-muted"> · {entry.note}</span> : null}
                      </p>
                      <p className="font-mono text-[10px] text-subtle">{formatDateTime(entry.timestamp)}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={entry.kind === "earned" ? "font-mono text-[12px] text-accent" : "font-mono text-[12px] text-fg"}>
                        {entry.kind === "earned" ? "+" : "−"}
                        {formatCount(entry.amount)} AB
                      </span>
                      <Button size="icon" variant="ghost" aria-label="Delete entry" onClick={() => patchAtlasBucks((p) => ({ ...p, ledger: p.ledger.filter((e) => e.id !== entry.id) }))}>
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                  </div>
                ))
            ) : (
              <p className="px-5 py-8 text-center text-[12px] text-subtle">No entries yet.</p>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
