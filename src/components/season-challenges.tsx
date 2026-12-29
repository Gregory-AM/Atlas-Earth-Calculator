/**
 * The challenge tracker inside the Season pass page. Every monthly challenge level pays Challenge Tickets, and the
 * tickets climb toward the 1,600-ticket goal. Tap a cell once to plan a challenge (gold), twice to mark it done
 * (green), a third time to clear it. Phones get one card per challenge with a grid of level tiles; wide screens get
 * the full table. Marks are kept per month in this browser.
 */
import { Check, RotateCcw, Ticket } from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  clearTicks,
  loadChallengeCatalog,
  readRegion,
  readTicks,
  saveRegion,
  saveTick,
  sumTickets,
  type Challenge,
  type ChallengeCatalog,
  type ChallengeState,
  type Region,
  type TickMap,
} from "../config/challenges";
import { AppShell, ProfileButton, SeasonToolsNav, ThemeButton } from "./app-shell";
import { SEASON_PASS_GUIDE } from "./guides";
import { PageInfo } from "./page-info";
import { Label } from "./season-shared";
import { cx } from "./ui";

const fmt = (n: number) => n.toLocaleString("en-US");

/** One tap plans a challenge, the next marks it done, the next clears it. */
function nextState(current: ChallengeState): ChallengeState {
  return current === "" ? "planned" : current === "planned" ? "done" : "";
}

const STATE_LABEL: Record<ChallengeState, string> = {
  "": "not selected",
  planned: "planned",
  done: "completed",
};

/** Wide-screen table cell: blank, planned (gold) or done (green). */
function cellClass(state: ChallengeState, unconfirmed: boolean) {
  return cx(
    "flex h-[48px] w-full min-w-[46px] flex-col items-center justify-center rounded-[6px] px-1 transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 active:scale-[0.96]",
    state === "done"
      ? "bg-accent-soft text-accent shadow-[inset_0_0_0_1.5px_var(--c-accent)]"
      : state === "planned"
        ? "bg-gold-soft text-gold shadow-[inset_0_0_0_1.5px_color-mix(in_oklab,var(--c-gold)_60%,transparent)]"
        : "bg-inset text-fg shadow-[inset_0_0_0_1px_var(--c-line)] hover:bg-elevated hover:shadow-[inset_0_0_0_1px_var(--c-line-strong)]",
    unconfirmed && "opacity-70",
  );
}

/** Phone card tile: same three states, sized for a thumb. */
function tileClass(state: ChallengeState, unconfirmed: boolean) {
  return cx(
    "flex min-h-[64px] flex-col items-stretch rounded-[8px] px-2 py-2 text-left transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 active:scale-[0.96]",
    state === "done"
      ? "bg-accent-soft text-accent shadow-[inset_0_0_0_1.5px_var(--c-accent)]"
      : state === "planned"
        ? "bg-gold-soft text-gold shadow-[inset_0_0_0_1.5px_color-mix(in_oklab,var(--c-gold)_60%,transparent)]"
        : "bg-[var(--c-surface-solid)] text-fg shadow-[inset_0_0_0_1px_var(--c-line)] active:bg-elevated",
    unconfirmed && "opacity-70",
  );
}

function stateHint(state: ChallengeState, unconfirmed: boolean) {
  if (state === "done") return "Completed — tap to clear";
  if (state === "planned") return "Planned — tap when completed";
  return unconfirmed ? "Not confirmed yet — tap to plan" : "Tap to plan";
}

/** The page frame shared by the loading, error and loaded states: the header, the Season pass tools switch and the body. */
function ChallengesFrame({ dark, onToggleTheme, children }: { dark: boolean; onToggleTheme: () => void; children: ReactNode }) {
  return (
    <AppShell page="season" dark={dark} onToggleTheme={onToggleTheme}>
      <main className="w-full pb-20 lg:pb-12">
        <div className="calc-shell calc-shell-full tone-srb">
          <div className="calc-body">
            <div className="mx-auto w-full max-w-[1280px] px-4 pb-4 pt-4 sm:px-6 sm:pb-6 sm:pt-6 lg:px-8">
              <header className="flex items-end justify-between gap-4">
                <div className="min-w-0">
                  <Label className="hidden sm:block">Atlas Earth</Label>
                  <h1 className="truncate text-[22px] font-semibold leading-none tracking-[-0.04em] text-fg sm:mt-1.5 sm:text-[32px]">Challenges</h1>
                  <p className="mt-2 hidden text-[12.5px] text-muted sm:block">Plan your monthly challenges and count the tickets they pay.</p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <PageInfo guide={SEASON_PASS_GUIDE} />
                  <ProfileButton />
                  <ThemeButton dark={dark} onToggleTheme={onToggleTheme} className="lg:hidden" />
                </div>
              </header>
            </div>

            <div className="mx-auto -mt-1 w-full max-w-[1280px] px-4 pb-4 sm:px-6 lg:px-8">
              <SeasonToolsNav current="challenges" />
            </div>

            <div className="mx-auto w-full max-w-[1280px] px-4 pb-8 pt-4 sm:px-6 sm:pt-6 lg:px-8 lg:pb-12">{children}</div>
          </div>
        </div>
      </main>
    </AppShell>
  );
}

export function ChallengesPage({ dark, onToggleTheme }: { dark: boolean; onToggleTheme: () => void }) {
  const [catalog, setCatalog] = useState<ChallengeCatalog | null>(null);
  const [failed, setFailed] = useState(false);
  const [region, setRegion] = useState<Region>(() => readRegion());
  const [ticks, setTicks] = useState<TickMap>({});

  // Tints the page background gold while this page is open (see index.css).
  useEffect(() => {
    document.body.classList.add("season-page");
    return () => document.body.classList.remove("season-page");
  }, []);

  useEffect(() => {
    let alive = true;
    loadChallengeCatalog()
      .then((data) => {
        if (!alive) return;
        setCatalog(data);
        setTicks(readTicks(data.month, data.challenges));
      })
      .catch(() => {
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
    };
  }, []);

  const cycle = (item: Challenge) => {
    if (!catalog) return;
    const month = catalog.month;
    // Read the latest marks from the previous state, so quick taps in a row still step blank -> planned -> done -> blank.
    setTicks((prev) => {
      const next = nextState(prev[item.id] ?? "");
      saveTick(month, item.id, next || undefined);
      const copy = { ...prev };
      if (next) copy[item.id] = next;
      else delete copy[item.id];
      return copy;
    });
  };

  const reset = () => {
    if (!catalog) return;
    if (!window.confirm("Clear all ticks for this month's challenges?")) return;
    clearTicks(catalog.month, catalog.challenges);
    setTicks({});
  };

  const pickRegion = (next: Region) => {
    setRegion(next);
    saveRegion(next);
  };

  // Challenge rows, in catalog order. Global hides the challenges that only run in the USA.
  const groups = useMemo(() => {
    if (!catalog) return [];
    const byName = new Map<string, Challenge[]>();
    for (const c of catalog.challenges) {
      if (region === "INT" && c.usaOnly) continue;
      const list = byName.get(c.name);
      if (list) list.push(c);
      else byName.set(c.name, [c]);
    }
    return [...byName.entries()].map(([name, items]) => ({ name, items: [...items].sort((a, b) => a.level - b.level) }));
  }, [catalog, region]);

  const levels = useMemo(() => {
    const max = catalog ? Math.max(4, ...catalog.challenges.map((c) => c.level)) : 4;
    return Array.from({ length: max }, (_, i) => i + 1);
  }, [catalog]);

  // Ticket totals follow the visible challenges: completed (green) and planned (gold).
  const totals = useMemo(() => sumTickets(catalog?.challenges ?? [], ticks, region), [catalog, region, ticks]);

  if (failed) {
    return (
      <ChallengesFrame dark={dark} onToggleTheme={onToggleTheme}>
        <div className="sp-panel px-5 py-8 text-center">
          <p className="text-[13px] text-muted">Unable to load challenges. Please refresh the page.</p>
        </div>
      </ChallengesFrame>
    );
  }

  if (!catalog) {
    return (
      <ChallengesFrame dark={dark} onToggleTheme={onToggleTheme}>
        <div className="sp-panel px-5 py-10 text-center">
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-subtle">Loading challenges…</p>
        </div>
      </ChallengesFrame>
    );
  }

  const goal = catalog.goal;
  const { completed, planned, potential } = totals;
  const pct = Math.round((Math.min(completed, goal) / goal) * 100);
  const completedWidth = (Math.min(completed, goal) / goal) * 100;
  const plannedWidth = (Math.min(planned, Math.max(0, goal - completed)) / goal) * 100;
  const nextReward = catalog.rewards.find((r) => r.tickets > potential);

  // The month comes from the catalog ("2026-12"), not the clock, so the page matches its data.
  const monthEnd = new Date(Number(catalog.month.slice(0, 4)), Number(catalog.month.slice(5, 7)), 0);
  const monthLabel = monthEnd.toLocaleString("en-US", { month: "long", year: "numeric" });
  const endsOn = monthEnd.toLocaleString("en-US", { month: "long", day: "numeric" });

  return (
    <ChallengesFrame dark={dark} onToggleTheme={onToggleTheme}>
      <div className="space-y-5 sm:space-y-6">
      {/* Ticket progress toward the Badge / LPU milestone. */}
      <section aria-label="Monthly challenge progress" className="sp-panel p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between sm:gap-8">
          <div className="min-w-0">
            <p className="hp-kicker flex items-center gap-2 text-gold">
              <Ticket className="size-3.5" strokeWidth={1.9} /> Challenge tickets
            </p>
            <p className="mt-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <span aria-live="polite" className="text-[40px] font-semibold leading-[0.9] tracking-[-0.05em] text-fg tabular sm:text-[52px]">
                {pct}
                <span className="text-[0.5em] font-medium">%</span>
              </span>
              <span className="text-[12.5px] text-muted">of {fmt(goal)} tickets</span>
            </p>
          </div>
          <dl className="grid shrink-0 grid-cols-3 gap-4 sm:gap-7 sm:text-right">
            <div>
              <dt className="font-mono text-[8.5px] uppercase tracking-[0.14em] text-subtle sm:text-[9px]">Completed</dt>
              <dd className="mt-1.5 text-[19px] font-semibold tracking-[-0.02em] text-accent tabular sm:text-[24px]">{fmt(completed)}</dd>
            </div>
            <div>
              <dt className="font-mono text-[8.5px] uppercase tracking-[0.14em] text-subtle sm:text-[9px]">Planned</dt>
              <dd className="mt-1.5 text-[19px] font-semibold tracking-[-0.02em] text-gold tabular sm:text-[24px]">{fmt(planned)}</dd>
            </div>
            <div>
              <dt className="font-mono text-[8.5px] uppercase tracking-[0.14em] text-subtle sm:text-[9px]">Total potential</dt>
              <dd className="mt-1.5 text-[19px] font-semibold tracking-[-0.02em] text-fg tabular sm:text-[24px]">
                {fmt(potential)}
                <span className="font-medium text-subtle"> / {fmt(goal)}</span>
              </dd>
            </div>
          </dl>
        </div>

        <div
          role="progressbar"
          aria-label="Completed and planned challenge tickets"
          aria-valuemin={0}
          aria-valuemax={goal}
          aria-valuenow={Math.min(completed, goal)}
          className="mt-5 flex h-3.5 w-full overflow-hidden rounded-full bg-[var(--c-line-strong)]"
        >
          <div className="h-full bg-accent transition-[width] duration-300" style={{ width: `${completedWidth}%` }} />
          <div className="h-full bg-gold transition-[width] duration-300" style={{ width: `${plannedWidth}%` }} />
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[11.5px] text-subtle">
          <span className="inline-flex items-center gap-2">
            <span aria-hidden className="size-2.5 rounded-[3px] bg-accent" /> Completed
          </span>
          <span className="inline-flex items-center gap-2">
            <span aria-hidden className="size-2.5 rounded-[3px] bg-gold" /> Planned
          </span>
        </div>

        <div className="mt-3.5 space-y-1.5">
          <p className="text-[13px] font-medium leading-snug text-fg">
            {potential >= goal
              ? `Your completed and planned challenges reach the ${fmt(goal)}-ticket goal!`
              : `${fmt(goal - potential)} tickets remaining to reach the Badge / LPU milestone`}
          </p>
          <p className="text-[12px] leading-snug text-muted">
            {nextReward
              ? `${fmt(nextReward.tickets - potential)} tickets to next reward (${fmt(nextReward.tickets)}) — Free: ${nextReward.free} | Premium: ${nextReward.premium}`
              : "All reward milestones reached with completed + planned tickets!"}
          </p>
        </div>
      </section>

      {/* The challenge list: cards on phones and tablets, the full table on wide screens. */}
      <section aria-label="Challenge table" className="sp-panel overflow-hidden">
        <header className="flex flex-col gap-3 border-b border-line px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-6">
          <div className="min-w-0">
            <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-fg">Challenges</h2>
            <p className="mt-1 max-w-[58ch] text-[12px] leading-snug text-muted">
              Tap a challenge to plan it (gold), tap again when it is done (green), tap a third time to clear it. Every reward on the ladder unlocks at a
              ticket count, from 20 to {fmt(goal)} tickets.
            </p>
          </div>
          <div
            role="radiogroup"
            aria-label="Location"
            className="inline-flex shrink-0 self-start rounded-[6px] bg-inset p-1 shadow-[inset_0_0_0_1px_var(--c-line)] sm:self-auto"
          >
            {(
              [
                ["USA", "USA"],
                ["INT", "Global"],
              ] as const
            ).map(([value, label]) => {
              const on = region === value;
              return (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => pickRegion(value)}
                  className={cx(
                    "h-9 rounded-[4px] px-3.5 text-[12px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 sm:h-8",
                    on
                      ? "bg-gold-soft text-gold shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--c-gold)_40%,transparent)]"
                      : "text-muted hover:text-fg",
                  )}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </header>

        {/* Phones and tablets: one card per challenge, level tiles in a grid. */}
        <div className="grid grid-cols-1 gap-2.5 p-3 sm:grid-cols-2 sm:gap-3 sm:p-4 lg:hidden">
          {groups.map((group) => {
            const done = group.items.filter((item) => ticks[item.id] === "done").length;
            return (
              <article key={group.name} className="rounded-[10px] bg-inset p-2.5 shadow-[inset_0_0_0_1px_var(--c-line)]">
                <header className="flex items-center justify-between gap-2 px-1 pb-2 pt-0.5">
                  <h3 className="text-[13px] font-semibold leading-tight tracking-[-0.01em] text-fg">{group.name}</h3>
                  <span className="shrink-0 font-mono text-[9.5px] tabular text-subtle">
                    {done}/{group.items.length} done
                  </span>
                </header>
                <div className="grid grid-cols-3 gap-1.5">
                  {group.items.map((item) => {
                    const state: ChallengeState = ticks[item.id] ?? "";
                    const unconfirmed = item.confirmed === false;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => cycle(item)}
                        aria-label={`${item.name} level ${item.level}: ${STATE_LABEL[state]}. ${item.requirement} for ${item.tickets} tickets.${
                          unconfirmed ? " Not confirmed yet." : ""
                        }`}
                        title={stateHint(state, unconfirmed)}
                        className={tileClass(state, unconfirmed)}
                      >
                        <span className="flex items-center justify-between gap-1">
                          <span className="font-mono text-[8.5px] uppercase tracking-[0.1em] opacity-70">L{item.level}</span>
                          {state === "done" ? (
                            <Check className="size-3.5" strokeWidth={3.2} />
                          ) : state === "planned" ? (
                            <span aria-hidden className="size-1.5 rounded-full bg-gold" />
                          ) : null}
                        </span>
                        <span className="mt-1.5 block text-[20px] font-semibold leading-none tracking-[-0.03em] tabular">{item.requirement}</span>
                        <span className="mt-1.5 block font-mono text-[9px] leading-none tabular opacity-70">{item.tickets} tickets</span>
                      </button>
                    );
                  })}
                </div>
              </article>
            );
          })}
        </div>

        {/* Wide screens: one row per challenge, one column per level. */}
        <div className="hidden overflow-x-auto lg:block">
          <table className="w-full min-w-[600px] border-collapse text-left">
            <thead>
              <tr className="border-b border-line">
                <th scope="col" className="px-6 py-2.5 font-mono text-[9.5px] font-medium uppercase tracking-[0.14em] text-subtle">
                  Challenge
                </th>
                {levels.map((level) => (
                  <th key={level} scope="col" className="px-1.5 py-2.5 text-center font-mono text-[9.5px] font-medium uppercase tracking-[0.1em] text-subtle">
                    L{level} / Tickets
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {groups.map((group) => (
                <tr key={group.name}>
                  <th scope="row" className="px-6 py-2.5 text-[12px] font-semibold leading-tight text-fg">
                    {group.name}
                  </th>
                  {levels.map((level) => {
                    const item = group.items.find((x) => x.level === level);
                    if (!item) {
                      return (
                        <td key={level} className="px-1.5 py-2 text-center text-[12px] text-subtle">
                          —
                        </td>
                      );
                    }
                    const state: ChallengeState = ticks[item.id] ?? "";
                    const unconfirmed = item.confirmed === false;
                    return (
                      <td key={level} className="px-1.5 py-1.5">
                        <button
                          type="button"
                          onClick={() => cycle(item)}
                          aria-label={`${item.name} level ${item.level}: ${STATE_LABEL[state]}. ${item.requirement} for ${item.tickets} tickets.${
                            unconfirmed ? " Not confirmed yet." : ""
                          }`}
                          title={stateHint(state, unconfirmed)}
                          className={cellClass(state, unconfirmed)}
                        >
                          <span className="block text-[13px] font-semibold leading-none tabular">{item.requirement}</span>
                          <span className="mt-1 block font-mono text-[9.5px] leading-none tabular opacity-70">{item.tickets}</span>
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <footer className="flex flex-wrap items-center gap-x-5 gap-y-3 border-t border-line px-4 py-3.5 text-[11.5px] text-muted sm:px-6">
          <span className="inline-flex items-center gap-2">
            <span aria-hidden className="size-2.5 rounded-[3px] bg-gold" /> Planned
          </span>
          <span className="inline-flex items-center gap-2">
            <span aria-hidden className="size-2.5 rounded-[3px] bg-accent" /> Completed
          </span>
          <span className="inline-flex items-center gap-2">
            <span aria-hidden className="size-2.5 rounded-[3px] bg-inset shadow-[inset_0_0_0_1px_var(--c-line-strong)]" /> Not complete
          </span>
          <button
            type="button"
            onClick={reset}
            className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-[6px] bg-inset px-3 text-[12px] font-medium text-muted shadow-[inset_0_0_0_1px_var(--c-line)] transition-colors hover:bg-elevated hover:text-fg hover:shadow-[inset_0_0_0_1px_var(--c-line-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 sm:ml-auto sm:h-9 sm:w-auto"
          >
            <RotateCcw className="size-3.5" /> Reset table
          </button>
        </footer>
      </section>

      <p className="px-1 text-[11.5px] leading-relaxed text-subtle">
        <span className="font-medium text-gold">Challenge Tickets expire at the end of each month.</span> Redeem your tickets and claim your rewards in Atlas
        Earth before {endsOn}. The table is derived from player inputs and can contain errors. If one Mini Game reaches a level, all Mini Games are assumed to
        have the same level. Faded cells are not confirmed yet. Challenge requirements come from the current monthly catalog ({monthLabel}). Your ticks are
        saved only in this browser and start fresh each month.
      </p>
      </div>
    </ChallengesFrame>
  );
}
