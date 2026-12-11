/** The Challenge tickets page: tap a level once for planned (yellow), twice for completed (green), a third time to clear. */
import { RotateCcw } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { CHALLENGES, LEVEL_COUNT, REWARDS, TICKET_GOAL, type Challenge, type Mark } from "../config/challenges";
import { currentMonth, loadChallenges, markKey, saveChallenges, type ChallengeSave } from "../storage/challenges";
import { formatCount } from "../utilities/money";
import { SiteFooter, SiteNav } from "./home";
import { cx } from "./ui";

const th = "px-2 py-2.5 text-center text-[10.5px] font-medium uppercase tracking-[0.1em] text-subtle";

function Cell({ goal, tickets, mark, onTap, level }: { goal: number; tickets: number; mark: Mark; onTap: () => void; level?: number }) {
  const label = mark === 2 ? "completed" : mark === 1 ? "planned" : "not doing";
  return (
    <button
      type="button"
      onClick={onTap}
      aria-label={`${goal} for ${tickets} tickets, ${label}`}
      className={cx(
        "tabular w-full rounded-[6px] border px-2 py-2 text-center text-[13px] font-medium leading-tight transition-colors",
        mark === 2 && "border-transparent bg-accent text-[var(--c-on-tone)]",
        mark === 1 && "border-transparent bg-gold text-[var(--c-on-tone)]",
        mark === 0 && "border-line text-muted hover:bg-elevated",
      )}
    >
      {level ? <span className="mb-0.5 block text-[10px] font-semibold uppercase tracking-[0.1em] opacity-60">Level {level}</span> : null}
      {formatCount(goal)} <span className="opacity-60">/</span> {tickets}
    </button>
  );
}

function Grid({ rows, from, to, marks, onTap }: { rows: Challenge[]; from: number; to: number; marks: ChallengeSave["marks"]; onTap: (id: string, level: number) => void }) {
  const levels = Array.from({ length: to - from + 1 }, (_, i) => from + i);
  return (
    <>
      {/* Phones: one card per challenge, its levels in a two-column grid. */}
      <div className="space-y-3 sm:hidden">
        {rows.map((c) => (
          <div key={c.id} className="panel p-4">
            <p className="text-[14px] font-semibold text-fg">{c.name}</p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {levels.map((l) => {
                const level = c.levels[l - 1];
                return level ? <Cell key={l} level={l} goal={level[0]} tickets={level[1]} mark={marks[markKey(c.id, l)] ?? 0} onTap={() => onTap(c.id, l)} /> : null;
              })}
            </div>
          </div>
        ))}
      </div>
    <div className="panel hidden overflow-hidden p-0 sm:block">
      <div>
        <table className="w-full">
          <thead className="border-b border-line">
            <tr>
              <th className={cx(th, "px-4 text-left")}>Challenge</th>
              {levels.map((l) => (
                <th key={l} className={th}>L{l} / Tickets</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((c) => (
              <tr key={c.id}>
                <td className="whitespace-nowrap px-4 py-2 text-[13.5px] font-medium text-fg">{c.name}</td>
                {levels.map((l) => {
                  const level = c.levels[l - 1];
                  return (
                    <td key={l} className="p-1.5">
                      {level ? <Cell goal={level[0]} tickets={level[1]} mark={marks[markKey(c.id, l)] ?? 0} onTap={() => onTap(c.id, l)} /> : null}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
    </>
  );
}

function Swatch({ className, label, note }: { className: string; label: string; note: string }) {
  return (
    <div className="flex items-center gap-3">
      <span className={cx("size-5 shrink-0 rounded-[4px] border", className)} />
      <p className="text-[13px] leading-snug text-muted">
        <span className="font-semibold text-fg">{label}</span> · {note}
      </p>
    </div>
  );
}

export function ChallengesPage({ dark, onToggleTheme }: { dark: boolean; onToggleTheme: () => void }) {
  const [save, setSave] = useState<ChallengeSave>(loadChallenges);
  useEffect(() => saveChallenges(save), [save]);
  // A tab left open past midnight on the 1st must not keep last month's marks.
  useEffect(() => {
    const check = () => currentMonth() !== save.month && setSave(loadChallenges());
    const id = setInterval(check, 60_000);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", check);
    };
  }, [save.month]);

  const tap = (id: string, level: number) =>
    setSave((s) => {
      const key = markKey(id, level);
      const next = (((s.marks[key] ?? 0) + 1) % 3) as Mark;
      const marks = { ...s.marks };
      if (next === 0) delete marks[key];
      else marks[key] = next;
      return { ...s, marks };
    });
  const reset = () => {
    if (window.confirm("Clear every challenge mark for this month?")) setSave((s) => ({ ...s, marks: {} }));
  };

  const { completed, planned } = useMemo(() => {
    let completed = 0;
    let planned = 0;
    for (const c of CHALLENGES)
      c.levels.forEach(([, tickets], i) => {
        const mark = save.marks[markKey(c.id, i + 1)];
        if (mark === 2) completed += tickets;
        else if (mark === 1) planned += tickets;
      });
    return { completed, planned };
  }, [save.marks]);

  const potential = completed + planned;
  const nextReward = REWARDS.find((r) => r.tickets > completed);
  const pct = (n: number) => `${Math.min(100, (n / TICKET_GOAL) * 100)}%`;
  const claimable = REWARDS.filter((r) => r.tickets <= completed).length;
  const main = CHALLENGES.filter((c) => c.levels.slice(0, 4).length > 0);
  const extra = CHALLENGES.filter((c) => c.levels.length > 4);

  return (
    <div className="min-h-screen">
      <SiteNav page="challenges" dark={dark} onToggleTheme={onToggleTheme} />
      <main className="mx-auto w-full max-w-[1180px] px-4 pb-20 pt-10 sm:px-6 sm:pt-16">
        <div className="animate-fade-in">
          <p className="eyebrow">Monthly tracker</p>
          <h1 className="mt-3 text-[34px] font-semibold leading-[1.02] tracking-[-0.045em] text-fg sm:text-[52px]">
            Challenge tickets<span className="text-[var(--c-accent)]">.</span>
          </h1>
          <p className="mt-4 max-w-[600px] text-[15.5px] leading-relaxed text-muted">
            {formatCount(TICKET_GOAL)} tickets reach the Badge and the LPU. Tickets expire at the end of each month, so redeem them and claim your rewards in Atlas Earth before then. Marks are saved here and clear themselves on the 1st.
          </p>
        </div>

        <section className="panel mt-10 p-5 sm:p-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="eyebrow">Monthly progress</p>
              <p className="tabular mt-2 text-[32px] font-semibold leading-none tracking-[-0.04em] text-fg">
                {formatCount(completed)} <span className="text-[18px] text-subtle">/ {formatCount(TICKET_GOAL)}</span>
              </p>
            </div>
            <button type="button" onClick={reset} className="inline-flex h-9 items-center gap-2 rounded-[6px] border border-line-strong px-3 text-[13px] font-medium text-muted transition-colors hover:bg-elevated hover:text-fg">
              <RotateCcw className="size-4" /> Reset table
            </button>
          </div>
          <div className="relative mt-5 h-2.5 overflow-hidden rounded-full bg-elevated" role="progressbar" aria-valuemin={0} aria-valuemax={TICKET_GOAL} aria-valuenow={completed}>
            <div className="absolute inset-y-0 left-0 rounded-full bg-gold/60" style={{ width: pct(potential) }} />
            <div className="absolute inset-y-0 left-0 rounded-full bg-accent" style={{ width: pct(completed) }} />
          </div>
          <dl className="mt-5 grid gap-4 sm:grid-cols-4">
            <div>
              <dt className="eyebrow">Completed</dt>
              <dd className="tabular mt-1.5 text-[20px] font-semibold text-accent">{formatCount(completed)}</dd>
            </div>
            <div>
              <dt className="eyebrow">Planned</dt>
              <dd className="tabular mt-1.5 text-[20px] font-semibold text-gold">{formatCount(planned)}</dd>
            </div>
            <div>
              <dt className="eyebrow">Total potential</dt>
              <dd className="tabular mt-1.5 text-[20px] font-semibold text-fg">
                {formatCount(potential)} / {formatCount(TICKET_GOAL)}
              </dd>
            </div>
            <div>
              <dt className="eyebrow">Still needed</dt>
              <dd className="tabular mt-1.5 text-[20px] font-semibold text-fg">{formatCount(Math.max(0, TICKET_GOAL - completed))}</dd>
            </div>
          </dl>
          <p className="mt-5 text-[13.5px] leading-relaxed text-muted">
            {nextReward ? (
              <>
                <span className="tabular font-semibold text-fg">{formatCount(nextReward.tickets - completed)}</span> tickets to the next reward ({formatCount(nextReward.tickets)}): Free {nextReward.free} · Premium {nextReward.premium}.
              </>
            ) : (
              "Every reward unlocked: the Badge and the LPU are yours."
            )}{" "}
            {potential >= TICKET_GOAL ? "Your plan reaches the Badge and LPU." : `Your plan is ${formatCount(TICKET_GOAL - potential)} tickets short of the Badge and LPU.`}
          </p>
        </section>

        <div className="mt-8 grid gap-3 sm:grid-cols-3">
          <Swatch className="border-line" label="Blank" note="not doing it" />
          <Swatch className="border-transparent bg-gold" label="Tap once" note="planned to complete" />
          <Swatch className="border-transparent bg-accent" label="Tap twice" note="completed (tap again to clear)" />
        </div>

        <h2 className="mt-10 text-[20px] font-semibold tracking-[-0.03em] text-fg">Challenges</h2>
        <p className="mb-3 mt-1 text-[13px] text-subtle">Each cell shows the goal / tickets for that level.</p>
        <Grid rows={main} from={1} to={4} marks={save.marks} onTap={tap} />

        <h2 className="mt-10 text-[20px] font-semibold tracking-[-0.03em] text-fg">Extra levels</h2>
        <p className="mb-3 mt-1 text-[13px] text-subtle">Levels 5 to {LEVEL_COUNT}, for the challenges that go further.</p>
        <Grid rows={extra} from={5} to={LEVEL_COUNT} marks={save.marks} onTap={tap} />

        <h2 className="mt-10 text-[20px] font-semibold tracking-[-0.03em] text-fg">Rewards</h2>
        <p className="mb-3 mt-1 text-[13px] text-subtle">
          {claimable} of {REWARDS.length} reached with your completed tickets.
        </p>
        <div className="panel overflow-hidden p-0">
          <div>
            <table className="w-full">
              <thead className="border-b border-line">
                <tr>
                  <th className={cx(th, "px-4 text-left")}>Tickets required</th>
                  <th className={cx(th, "text-left")}>Free</th>
                  <th className={cx(th, "text-left")}>Premium</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {REWARDS.map((r) => {
                  const done = completed >= r.tickets;
                  const plan = !done && potential >= r.tickets;
                  return (
                    <tr key={r.tickets} className={cx(done && "bg-accent-soft", plan && "bg-gold-soft")}>
                      <td className={cx("tabular px-4 py-2.5 text-[13.5px] font-semibold", done ? "text-accent" : plan ? "text-gold" : "text-fg")}>{formatCount(r.tickets)}</td>
                      <td className="px-2 py-2.5 text-[13.5px] text-muted">{r.free}</td>
                      <td className="px-2 py-2.5 text-[13.5px] text-muted">{r.premium}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
