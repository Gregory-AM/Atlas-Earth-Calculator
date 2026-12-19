/**
 * Save forms for the player dashboard. Each form writes through the repository so the profile,
 * snapshot and ledger event stay in one Firestore transaction.
 */
import { Coins, Gamepad2, Layers, LoaderCircle, Settings2, Wallet } from "lucide-react";
import { useState, type FormEvent } from "react";
import { AB_ROLLUP_SOURCES, AB_TRANSACTION_CATEGORIES, type AbRollupSource, type AbTransactionCategory, type Profile, type ProfileTotals } from "../../backend/types";
import { recordAbRollup, recordAbTransaction, recordCashout, recordMinigameSession, recordParcelUpdate, updateProfile } from "../../backend/repository";
import { PARCELS } from "../../config/game";
import { AB_SOURCE_LABELS, MINIGAME_GAMES, MINIGAME_LABELS, type AbSourceKey, type MinigameGame, type Rarity } from "../../domain/tracker";
import { cx } from "../../components/ui";
import { Eyebrow, FormField, FormNote, GHOST_BUTTON, INPUT, PRIMARY_BUTTON, REASON_LABEL, actionError, signedAb } from "./ui";

const toInt = (text: string): number => Math.max(0, Math.floor(Number(String(text).replace(/[^\d]/g, "")) || 0));
const toNum = (text: string, fallback = 0): number => {
  const n = Number(String(text).replace(/,/g, ""));
  return Number.isFinite(n) ? n : fallback;
};

/* ------------------------------------------------------------- portfolio update */

export function ParcelForm({ uid, profile }: { uid: string; profile: Profile }) {
  const [counts, setCounts] = useState({
    common: String(profile.parcels.common),
    rare: String(profile.parcels.rare),
    epic: String(profile.parcels.epic),
    legendary: String(profile.parcels.legendary),
  });
  const [badges, setBadges] = useState(String(profile.passportBadges));
  const [abDelta, setAbDelta] = useState("");
  const [uptime, setUptime] = useState("100");
  const [rent, setRent] = useState(String(profile.totals.currentRentBalanceUsd));
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setOk(null);
    try {
      const result = await recordParcelUpdate(uid, {
        parcels: { common: toInt(counts.common), rare: toInt(counts.rare), epic: toInt(counts.epic), legendary: toInt(counts.legendary) },
        passportBadges: toInt(badges),
        abDelta: toNum(abDelta, 0),
        estimatedBoostUptimePct: Math.min(100, Math.max(0, toNum(uptime, 100))),
        rentBalanceUsd: rent.trim() === "" ? undefined : Math.max(0, toNum(rent, 0)),
        note: note.trim() || undefined,
      });
      setCounts({
        common: String(result.profile.parcels.common),
        rare: String(result.profile.parcels.rare),
        epic: String(result.profile.parcels.epic),
        legendary: String(result.profile.parcels.legendary),
      });
      setBadges(String(result.profile.passportBadges));
      setAbDelta("");
      setRent(String(result.profile.totals.currentRentBalanceUsd));
      setNote("");
      setOk(`Saved · ${REASON_LABEL[result.snapshot.reason]}`);
    } catch (err) {
      setError(actionError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {(["common", "rare", "epic", "legendary"] as Rarity[]).map((rarity) => {
          const meta = PARCELS.find((p) => p.id === rarity);
          return (
            <FormField key={rarity} label={meta?.label ?? rarity}>
              <input
                type="text"
                inputMode="numeric"
                value={counts[rarity]}
                onChange={(e) => setCounts((prev) => ({ ...prev, [rarity]: e.target.value }))}
                className={INPUT}
                aria-label={`${meta?.label ?? rarity} parcels`}
              />
            </FormField>
          );
        })}
        <FormField label="Passport badges">
          <input type="text" inputMode="numeric" value={badges} onChange={(e) => setBadges(e.target.value)} className={INPUT} />
        </FormField>
        <FormField label="Boost uptime %" hint="0–100 for the day">
          <input type="text" inputMode="decimal" value={uptime} onChange={(e) => setUptime(e.target.value)} className={INPUT} />
        </FormField>
        <FormField label="Rent balance (USD)">
          <input type="text" inputMode="decimal" value={rent} onChange={(e) => setRent(e.target.value)} className={INPUT} />
        </FormField>
        <FormField label="Atlas Bucks change" hint="Negative when you spend">
          <input type="text" inputMode="numeric" value={abDelta} onChange={(e) => setAbDelta(e.target.value)} placeholder="0" className={INPUT} />
        </FormField>
      </div>
      <FormField label="Note" hint="For example: hit 150 parcels, 50x SRB weekend.">
        <input type="text" value={note} maxLength={280} onChange={(e) => setNote(e.target.value)} placeholder="Add context to this snapshot" className={INPUT} />
      </FormField>
      <FormNote error={error} ok={ok} />
      <button type="submit" disabled={busy} className={PRIMARY_BUTTON}>
        {busy ? <LoaderCircle className="size-3.5 animate-spin" /> : <Layers className="size-3.5" />}
        Save portfolio update
      </button>
    </form>
  );
}

/* ------------------------------------------------------------- cashout */

export function CashoutForm({ uid, profile }: { uid: string; profile: Profile }) {
  const [amount, setAmount] = useState("");
  const [abDelta, setAbDelta] = useState("");
  const [converted, setConverted] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setOk(null);
    try {
      await recordCashout(uid, {
        usdAmount: toNum(amount, 0),
        abDelta: toNum(abDelta, 0),
        rentConvertedToAbUsd: Math.max(0, toNum(converted, 0)),
        note: note.trim() || undefined,
      });
      setAmount("");
      setAbDelta("");
      setConverted("");
      setNote("");
      setOk("Cashout saved");
    } catch (err) {
      setError(actionError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <div className="grid gap-3 sm:grid-cols-3">
        <FormField label="Cash out (USD)">
          <input type="text" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="5.00" className={INPUT} />
        </FormField>
        <FormField label="Atlas Bucks received" hint="If you took rent as Atlas Bucks">
          <input type="text" inputMode="numeric" value={abDelta} onChange={(e) => setAbDelta(e.target.value)} placeholder="0" className={INPUT} />
        </FormField>
        <FormField label="Rent converted (USD)" hint="Rent turned into Atlas Bucks">
          <input type="text" inputMode="decimal" value={converted} onChange={(e) => setConverted(e.target.value)} placeholder="0" className={INPUT} />
        </FormField>
      </div>
      <FormField label="Note">
        <input type="text" value={note} maxLength={280} onChange={(e) => setNote(e.target.value)} placeholder="Optional note" className={INPUT} />
      </FormField>
      <FormNote error={error} ok={ok} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button type="submit" disabled={busy} className={PRIMARY_BUTTON}>
          {busy ? <LoaderCircle className="size-3.5 animate-spin" /> : <Wallet className="size-3.5" />}
          Save cashout
        </button>
        <span className="tabular text-[11px] text-subtle">Withdrawn so far: {profile.totals.withdrawnUsd.toFixed(2)} USD</span>
      </div>
    </form>
  );
}

/* ------------------------------------------------------------- Atlas Bucks rollup */

export function RollupForm({ uid }: { uid: string }) {
  const [source, setSource] = useState<AbRollupSource>("ads");
  const [abDelta, setAbDelta] = useState("");
  const [count, setCount] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setOk(null);
    try {
      await recordAbRollup(uid, {
        source,
        abDelta: toNum(abDelta, 0),
        count: count.trim() === "" ? undefined : toInt(count),
      });
      setAbDelta("");
      setCount("");
      setOk("Rollup saved");
    } catch (err) {
      setError(actionError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <div className="grid gap-3 sm:grid-cols-3">
        <FormField label="Source">
          <select value={source} onChange={(e) => setSource(e.target.value as AbRollupSource)} className={INPUT}>
            {AB_ROLLUP_SOURCES.map((key) => (
              <option key={key} value={key}>
                {AB_SOURCE_LABELS[key as AbSourceKey]}
              </option>
            ))}
          </select>
        </FormField>
        <FormField label="Atlas Bucks" hint="Net total for the day or week">
          <input type="text" inputMode="numeric" value={abDelta} onChange={(e) => setAbDelta(e.target.value)} placeholder="e.g. 144" className={INPUT} />
        </FormField>
        <FormField label="Count" hint="Ad cycles, spins, offers">
          <input type="text" inputMode="numeric" value={count} onChange={(e) => setCount(e.target.value)} placeholder="Optional" className={INPUT} />
        </FormField>
      </div>
      <FormNote error={error} ok={ok} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button type="submit" disabled={busy} className={PRIMARY_BUTTON}>
          {busy ? <LoaderCircle className="size-3.5 animate-spin" /> : <Coins className="size-3.5" />}
          Save Atlas Bucks rollup
        </button>
        <span className="text-[11px] text-subtle">Log a daily or weekly total. Never single ad clicks.</span>
      </div>
    </form>
  );
}

/* ------------------------------------------------------------- Atlas Bucks manual transaction */

const TX_CATEGORY_LABEL: Record<AbTransactionCategory, string> = {
  parcel_purchase: "Parcel purchase",
  badge_purchase: "Badge purchase",
  rent_to_ab: "Rent converted to Atlas Bucks",
  cashout: "Cashout",
  other_spend: "Other spend",
  other_income: "Other income",
};

export function AbTransactionForm({ uid }: { uid: string }) {
  const [category, setCategory] = useState<AbTransactionCategory>("parcel_purchase");
  const [amount, setAmount] = useState("");
  const [label, setLabel] = useState("");
  const [count, setCount] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const spending = category === "parcel_purchase" || category === "badge_purchase" || category === "cashout" || category === "other_spend";

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setOk(null);
    try {
      const magnitude = Math.abs(toNum(amount, 0));
      await recordAbTransaction(uid, {
        category,
        abDelta: spending ? -magnitude : magnitude,
        label: label.trim() || undefined,
        count: count.trim() === "" ? undefined : toInt(count),
      });
      setAmount("");
      setLabel("");
      setCount("");
      setOk("Transaction saved");
    } catch (err) {
      setError(actionError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label="Category">
          <select value={category} onChange={(e) => setCategory(e.target.value as AbTransactionCategory)} className={INPUT}>
            {AB_TRANSACTION_CATEGORIES.map((key) => (
              <option key={key} value={key}>
                {TX_CATEGORY_LABEL[key]}
              </option>
            ))}
          </select>
        </FormField>
        <FormField label="Amount (Atlas Bucks)" hint={spending ? "Taken from your balance" : "Added to your balance"}>
          <input type="text" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder={spending ? "e.g. 1000" : "e.g. 250"} className={INPUT} />
        </FormField>
        <FormField label="Label" hint="What was bought or where it came from">
          <input type="text" value={label} maxLength={60} onChange={(e) => setLabel(e.target.value)} placeholder="Optional" className={INPUT} />
        </FormField>
        <FormField label="Count" hint="Parcels, badges or offers">
          <input type="text" inputMode="numeric" value={count} onChange={(e) => setCount(e.target.value)} placeholder="Optional" className={INPUT} />
        </FormField>
      </div>
      <FormNote error={error} ok={ok} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button type="submit" disabled={busy} className={PRIMARY_BUTTON}>
          {busy ? <LoaderCircle className="size-3.5 animate-spin" /> : <Coins className="size-3.5" />}
          Save transaction
        </button>
        <span className="text-[11px] text-subtle">Spending lowers your balance. This adds one row to your ledger.</span>
      </div>
    </form>
  );
}

/* ------------------------------------------------------------- minigame session */

export function MinigameForm({ uid }: { uid: string }) {
  const [game, setGame] = useState<MinigameGame>("racer");
  const [spent, setSpent] = useState("");
  const [won, setWon] = useState("");
  const [wins, setWins] = useState("");
  const [rank, setRank] = useState("");
  const [region, setRegion] = useState<"" | "state" | "country">("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const net = toNum(won, 0) - toNum(spent, 0);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setOk(null);
    try {
      await recordMinigameSession(uid, {
        game,
        abSpent: toInt(spent),
        abWon: toInt(won),
        wins: wins.trim() === "" ? undefined : toInt(wins),
        rank: rank.trim() === "" ? undefined : Math.max(1, toInt(rank)),
        region: region === "" ? undefined : region,
      });
      setSpent("");
      setWon("");
      setWins("");
      setRank("");
      setOk("Session saved");
    } catch (err) {
      setError(actionError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <FormField label="Game">
          <select value={game} onChange={(e) => setGame(e.target.value as MinigameGame)} className={INPUT}>
            {MINIGAME_GAMES.map((key) => (
              <option key={key} value={key}>
                {MINIGAME_LABELS[key]}
              </option>
            ))}
          </select>
        </FormField>
        <FormField label="Atlas Bucks spent">
          <input type="text" inputMode="numeric" value={spent} onChange={(e) => setSpent(e.target.value)} placeholder="60" className={INPUT} />
        </FormField>
        <FormField label="Atlas Bucks won">
          <input type="text" inputMode="numeric" value={won} onChange={(e) => setWon(e.target.value)} placeholder="180" className={INPUT} />
        </FormField>
        <FormField label="Wins">
          <input type="text" inputMode="numeric" value={wins} onChange={(e) => setWins(e.target.value)} placeholder="Optional" className={INPUT} />
        </FormField>
        <FormField label="Rank">
          <input type="text" inputMode="numeric" value={rank} onChange={(e) => setRank(e.target.value)} placeholder="Optional" className={INPUT} />
        </FormField>
        <FormField label="Region">
          <select value={region} onChange={(e) => setRegion(e.target.value as "" | "state" | "country")} className={INPUT}>
            <option value="">—</option>
            <option value="state">State</option>
            <option value="country">Country</option>
          </select>
        </FormField>
      </div>
      <FormNote error={error} ok={ok} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button type="submit" disabled={busy} className={PRIMARY_BUTTON}>
          {busy ? <LoaderCircle className="size-3.5 animate-spin" /> : <Gamepad2 className="size-3.5" />}
          Save session
        </button>
        <span className={cx("tabular text-[11px]", net > 0 ? "text-accent" : net < 0 ? "text-warn" : "text-subtle")}>
          Net for this session: {signedAb(net)}
        </span>
      </div>
    </form>
  );
}

/* ------------------------------------------------------------- profile and totals */

export function ProfileForm({ uid, profile }: { uid: string; profile: Profile }) {
  const [handle, setHandle] = useState(profile.handle ?? "");
  const [country, setCountry] = useState(profile.countryCode);
  const [club, setClub] = useState(profile.explorerClub);
  const titles = profile.activeTitles ?? { mayor: 0, governor: 0, president: 0 };
  const [mayor, setMayor] = useState(String(titles.mayor));
  const [governor, setGovernor] = useState(String(titles.governor));
  const [president, setPresident] = useState(String(titles.president));
  const [ab, setAb] = useState(String(profile.currentAbBalance));
  const [streak, setStreak] = useState(String(profile.streakDay));
  const [totals, setTotals] = useState<Record<keyof ProfileTotals, string>>(() => {
    const keys = Object.keys(profile.totals) as (keyof ProfileTotals)[];
    return Object.fromEntries(keys.map((key) => [key, String(profile.totals[key])])) as Record<keyof ProfileTotals, string>;
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  const setTotal = (key: keyof ProfileTotals, value: string) => setTotals((prev) => ({ ...prev, [key]: value }));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setOk(null);
    try {
      const nextTotals = Object.fromEntries(
        (Object.keys(profile.totals) as (keyof ProfileTotals)[]).map((key) => [key, toNum(totals[key], profile.totals[key])]),
      ) as unknown as ProfileTotals;
      await updateProfile(uid, {
        handle: handle.trim(),
        countryCode: country.trim().toUpperCase(),
        explorerClub: club,
        activeTitles: { mayor: toInt(mayor), governor: toInt(governor), president: toInt(president) },
        currentAbBalance: Math.max(0, toNum(ab, profile.currentAbBalance)),
        streakDay: Math.min(90, Math.max(1, toInt(streak) || 1)),
        totals: nextTotals,
      });
      setOk("Profile saved");
    } catch (err) {
      setError(actionError(err));
    } finally {
      setBusy(false);
    }
  };

  const totalFields: { key: keyof ProfileTotals; label: string }[] = [
    { key: "lifetimeRentUsd", label: "Lifetime rent (USD)" },
    { key: "currentRentBalanceUsd", label: "Rent balance (USD)" },
    { key: "withdrawnUsd", label: "Withdrawn (USD)" },
    { key: "rentConvertedToAbUsd", label: "Rent → AB (USD)" },
    { key: "outOfPocketSpendUsd", label: "Out of pocket (USD)" },
    { key: "adCyclesLogged", label: "Ad cycles logged" },
    { key: "minigameNetAb", label: "Minigame net (AB)" },
    { key: "arcadeAb", label: "Arcade (AB)" },
    { key: "surveyAb", label: "Surveys (AB)" },
    { key: "wheelAb", label: "Wheel (AB)" },
    { key: "merchantAb", label: "Merchant (AB)" },
  ];

  return (
    <form onSubmit={submit} className="space-y-5" noValidate>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        <FormField label="Handle" hint="Shown on the public leaderboard">
          <input type="text" value={handle} maxLength={24} onChange={(e) => setHandle(e.target.value)} placeholder="Your name" className={INPUT} />
        </FormField>
        <FormField label="Country code" hint="Two letters, e.g. US">
          <input type="text" value={country} maxLength={2} onChange={(e) => setCountry(e.target.value.toUpperCase())} className={INPUT} />
        </FormField>
        <FormField label="Atlas Bucks balance">
          <input type="text" inputMode="numeric" value={ab} onChange={(e) => setAb(e.target.value)} className={INPUT} />
        </FormField>
        <FormField label="Streak day" hint="1–90">
          <input type="text" inputMode="numeric" value={streak} onChange={(e) => setStreak(e.target.value)} className={INPUT} />
        </FormField>
        <FormField label="Mayor titles">
          <input type="text" inputMode="numeric" value={mayor} onChange={(e) => setMayor(e.target.value)} className={INPUT} />
        </FormField>
        <FormField label="Governor titles">
          <input type="text" inputMode="numeric" value={governor} onChange={(e) => setGovernor(e.target.value)} className={INPUT} />
        </FormField>
        <FormField label="President titles">
          <input type="text" inputMode="numeric" value={president} onChange={(e) => setPresident(e.target.value)} className={INPUT} />
        </FormField>
        <div className="flex items-end">
          <button
            type="button"
            role="switch"
            aria-checked={club}
            onClick={() => setClub((v) => !v)}
            className={cx(
              "inline-flex h-10 w-full items-center justify-between gap-3 rounded-[9px] px-3 text-[12px] font-medium shadow-[inset_0_0_0_1px_var(--c-line)] transition-colors",
              club ? "bg-accent-soft text-accent" : "bg-inset text-muted hover:text-fg",
            )}
          >
            Explorer Club
            <span className={cx("relative inline-flex h-[18px] w-[32px] shrink-0 items-center rounded-full transition-colors", club ? "bg-accent" : "bg-elevated")}>
              <span className={cx("block size-[14px] rounded-full bg-white shadow transition-transform", club ? "translate-x-[16px]" : "translate-x-[2px]")} />
            </span>
          </button>
        </div>
      </div>

      <div>
        <Eyebrow className="mb-2.5">Financial & activity totals</Eyebrow>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {totalFields.map((field) => (
            <FormField key={field.key} label={field.label}>
              <input type="text" inputMode="decimal" value={totals[field.key]} onChange={(e) => setTotal(field.key, e.target.value)} className={INPUT} />
            </FormField>
          ))}
        </div>
      </div>

      <FormNote error={error} ok={ok} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button type="submit" disabled={busy} className={PRIMARY_BUTTON}>
          {busy ? <LoaderCircle className="size-3.5 animate-spin" /> : <Settings2 className="size-3.5" />}
          Save profile and totals
        </button>
        <button
          type="button"
          className={GHOST_BUTTON}
          onClick={() => {
            setHandle(profile.handle ?? "");
            setCountry(profile.countryCode);
            setClub(profile.explorerClub);
            const t = profile.activeTitles ?? { mayor: 0, governor: 0, president: 0 };
            setMayor(String(t.mayor));
            setGovernor(String(t.governor));
            setPresident(String(t.president));
            setAb(String(profile.currentAbBalance));
            setStreak(String(profile.streakDay));
            setTotals(Object.fromEntries((Object.keys(profile.totals) as (keyof ProfileTotals)[]).map((k) => [k, String(profile.totals[k])])) as Record<keyof ProfileTotals, string>);
            setOk(null);
            setError(null);
          }}
        >
          Reset to saved values
        </button>
      </div>
    </form>
  );
}
