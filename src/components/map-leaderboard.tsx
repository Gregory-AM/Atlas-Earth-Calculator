/** The leaderboard panel on the map page: the biggest landowners, worldwide down to one city, refreshed while it is open. */
import { ChevronLeft, ChevronRight, LocateFixed, Trophy, User, X } from "lucide-react";
import { useEffect, useState } from "react";
import { REFRESH_MS, loadBoard } from "../map/board";
import { COUNTRIES, REGIONS, countryName, placeAt, regionName, rememberPlace, savedPlace, slugify, titleOf } from "../leaderboard/places";
import { DEFAULT_PLACE, SCOPES, type LeaderboardEntry, type LeaderboardPage, type LeaderboardPlace, type LeaderboardScope } from "../leaderboard/types";
import { formatCount } from "../utilities/money";
import { Segmented, cx } from "./ui";

type Problem = { text: string };

type Place = Required<LeaderboardPlace>;

const field = "h-9 w-full min-w-0 rounded-[10px] bg-inset px-3 text-[13px] text-fg shadow-[inset_0_0_0_1px_var(--c-line)] placeholder:text-subtle focus:outline-none focus:shadow-[inset_0_0_0_1px_var(--c-accent)]";

/** A text box that picks its value when Enter is pressed or the box is left, so a half-typed name is never asked for. */
function SlugField({ label, placeholder, value, onPick }: { label: string; placeholder: string; value: string; onPick: (slug: string) => void }) {
  const [text, setText] = useState(value ? titleOf(value) : "");
  useEffect(() => setText(value ? titleOf(value) : ""), [value]);
  const commit = () => {
    const slug = slugify(text);
    if (slug && slug !== value) onPick(slug);
  };
  return (
    <input
      aria-label={label}
      value={text}
      placeholder={placeholder}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => e.key === "Enter" && commit()}
      autoComplete="off"
      className={field}
    />
  );
}

function Avatar({ url }: { url: string | null }) {
  return url ? (
    <img src={url} alt="" width={32} height={32} loading="lazy" className="size-8 shrink-0 rounded-full object-cover" />
  ) : (
    <span className="grid size-8 shrink-0 place-items-center rounded-full bg-inset text-subtle shadow-[inset_0_0_0_1px_var(--c-line)]">
      <User className="size-3.5" />
    </span>
  );
}

const medal = ["text-[#f6c453]", "text-[#c9d1d9]", "text-[#d08a52]"];

/** One player on the board: their total parcels, with the count for the chosen place under it when it is smaller. */
function PlayerRow({ row, inPlace }: { row: LeaderboardEntry; inPlace: string | null }) {
  const total = typeof row.totalParcels === "number" && row.totalParcels > 0 ? row.totalParcels : row.parcels;
  const here = inPlace && total !== row.parcels ? row.parcels : null;
  return (
    <li className="flex items-center gap-2.5 py-2.5">
      <span className={cx("w-5 shrink-0 text-right font-mono text-[11.5px] tabular", row.rank <= 3 ? medal[row.rank - 1] : "text-subtle")}>{row.rank}</span>
      <Avatar url={row.avatarUrl} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[12.5px] font-medium leading-tight text-fg">{row.name}</span>
        {row.title ? <span className="mt-0.5 block truncate text-[10.5px] leading-tight text-subtle">{row.region ? `${row.title} · ${row.region}` : row.title}</span> : null}
      </span>
      <span className="shrink-0 text-right">
        <span className="block text-[12.5px] font-semibold leading-none text-fg tabular">{formatCount(total)}</span>
        <span className="mt-1 block font-mono text-[8.5px] uppercase leading-none tracking-[0.14em] text-subtle">Parcels</span>
        {here !== null ? <span className="mt-1 block font-mono text-[8.5px] leading-none text-subtle tabular">{formatCount(here)} {inPlace}</span> : null}
      </span>
    </li>
  );
}

export function MapLeaderboard({ onClose, mapCentre }: { onClose: () => void; mapCentre: () => { lat: number; lng: number } | null }) {
  const [scope, setScope] = useState<LeaderboardScope>("global");
  const [place, setPlaceNow] = useState<Place>(() => savedPlace(DEFAULT_PLACE));
  const [finding, setFinding] = useState<"busy" | "none" | null>(null);
  const setPlace = (next: Place) => {
    setPlaceNow(next);
    rememberPlace(next);
    setPage(1);
  };
  const regions = REGIONS[place.country];
  // What the chosen scope still needs before there is a board to ask for.
  const needs = scope === "global" ? null : !place.country ? "country" : scope !== "country" && !place.state ? "state" : scope === "city" && !place.city ? "city" : null;
  const useMap = async () => {
    const centre = mapCentre();
    if (!centre) return;
    setFinding("busy");
    try {
      const found = await placeAt(centre.lat, centre.lng);
      if (!found) return setFinding("none");
      setPlace({ country: found.country, state: found.state || place.state, city: found.city || place.city });
      if (scope === "global" || scope === "country") setScope(found.city ? "city" : found.state ? "state" : "country");
      setFinding(null);
    } catch {
      setFinding("none");
    }
  };
  const [page, setPage] = useState(1);
  const [board, setBoard] = useState<LeaderboardPage | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);

  // Fresh numbers every minute while this tab is in front, and again when it comes back.
  useEffect(() => {
    const bump = () => document.visibilityState === "visible" && setTick((n) => n + 1);
    const id = window.setInterval(bump, REFRESH_MS);
    document.addEventListener("visibilitychange", bump);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", bump);
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    if (needs) {
      setBoard(null);
      setProblem(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    loadBoard(scope, place, page, controller.signal)
      .then((next) => {
        setBoard(next);
        setProblem(null);
      })
      .catch((e: unknown) => {
        if (controller.signal.aborted) return;
        setBoard(null);
        setProblem({ text: e instanceof Error ? e.message : "The leaderboard could not be loaded." });
      })
      .finally(() => !controller.signal.aborted && setLoading(false));
    return () => controller.abort();
  }, [scope, page, tick, place, needs]);

  const where = scope === "global" ? "Worldwide" : [scope === "city" ? titleOf(place.city) : null, scope === "city" || scope === "state" ? regionName(place.country, place.state) : null, countryName(place.country)].filter(Boolean).join(", ");

  return (
    <>
      <div className="flex items-start justify-between gap-3 px-5 pb-3.5 pt-5">
        <div>
          <p className="inline-flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.16em] text-subtle">
            <Trophy className="size-3 text-gold" /> Leaderboard
          </p>
          <h2 className="mt-1.5 text-[15px] font-semibold tracking-[-0.025em] text-fg">Biggest landowners</h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Hide the leaderboard"
          className="-mr-1 -mt-1 grid size-8 place-items-center rounded-[8px] text-muted transition-colors hover:bg-elevated hover:text-fg"
        >
          <X className="size-4" />
        </button>
      </div>

      <div className="px-5">
        <Segmented
          label="Leaderboard area"
          size="sm"
          options={SCOPES}
          value={scope}
          onChange={(next) => {
            setScope(next);
            setPage(1);
          }}
        />
        {scope !== "global" ? (
          <div className="mt-3 flex flex-col gap-2">
            <select aria-label="Country" value={place.country} onChange={(e) => setPlace({ country: e.target.value, state: REGIONS[e.target.value]?.[0]?.value ?? "", city: "" })} className={field}>
              {!COUNTRIES.some((c) => c.value === place.country) ? <option value={place.country}>{countryName(place.country)}</option> : null}
              {COUNTRIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
            {scope !== "country" ? (
              <div className={cx("grid gap-2", scope === "city" && "grid-cols-2")}>
                {regions ? (
                  <select aria-label="State or province" value={place.state} onChange={(e) => setPlace({ ...place, state: e.target.value, city: "" })} className={field}>
                    {!regions.some((r) => r.value === place.state) ? <option value={place.state}>{place.state ? titleOf(place.state) : "Choose…"}</option> : null}
                    {regions.map((r) => (
                      <option key={r.value} value={r.value}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                ) : (
                  <SlugField label="State, province or region code" placeholder="Region code, e.g. eng" value={place.state} onPick={(state) => setPlace({ ...place, state, city: "" })} />
                )}
                {scope === "city" ? <SlugField label="City" placeholder="City, e.g. Cedar Park" value={place.city} onPick={(city) => setPlace({ ...place, city })} /> : null}
              </div>
            ) : null}
            <button type="button" onClick={() => void useMap()} disabled={finding === "busy"} className="inline-flex h-9 items-center justify-center gap-2 self-start rounded-[10px] px-3 text-[12px] font-medium text-muted shadow-[inset_0_0_0_1px_var(--c-line)] transition-colors hover:bg-elevated hover:text-fg disabled:opacity-50">
              <LocateFixed className="size-3.5" /> {finding === "busy" ? "Looking…" : "Use where the map is"}
            </button>
            {finding === "none" ? <p className="text-[11.5px] text-subtle">Couldn&apos;t tell which place that is. Pick it from the lists instead.</p> : null}
          </div>
        ) : null}
        <p className="mt-2.5 flex items-center justify-between text-[11.5px] text-subtle">
          <span>{where}</span>
          {board?.source === "live" && !board.stale ? (
            <span className="inline-flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.16em]">
              <span className="size-1.5 rounded-full bg-gold" /> Live
            </span>
          ) : board?.source === "snapshot" ? (
            <span>Saved {new Date(board.updatedAt).toLocaleDateString()}</span>
          ) : null}
        </p>
      </div>

      {board?.stale ? <p className="mx-5 mt-2 rounded-[10px] bg-gold-soft px-3 py-2 text-[11.5px] leading-snug text-gold">{board.staleReason === "expired" ? "Live boards are paused: showing the last board we had." : "Atlas Earth did not answer: showing the last board we had."}</p> : null}

      <div className="mt-3 min-h-0 flex-1 overflow-y-auto px-5 pb-1">
        {needs ? (
          <p className="px-2 py-6 text-[13px] text-muted">{needs === "city" ? "Type a city above and press Enter." : needs === "state" ? "Choose a state or province above." : "Choose a country above."}</p>
        ) : problem ? (
          <p role="alert" className="px-2 py-6 text-[13px] leading-relaxed text-muted">
            {problem.text}
          </p>
        ) : !board ? (
          <ul aria-busy className="flex flex-col gap-1 py-1">
            {Array.from({ length: 9 }, (_, i) => (
              <li key={i} className="h-10 animate-pulse rounded-[10px] bg-inset" />
            ))}
          </ul>
        ) : board.entries.length ? (
          <ol className={cx("divide-y divide-line transition-opacity", loading && "opacity-60")}>
            {board.entries.map((row) => (
              <PlayerRow key={`${row.rank}-${row.playerId}`} row={row} inPlace={scope === "city" ? "in city" : scope === "state" ? "in state" : scope === "country" ? "in country" : null} />
            ))}
          </ol>
        ) : (
          <p className="px-2 py-6 text-[13px] text-muted">{scope === "global" ? "No players on this board yet." : `No players found for ${where}. Check the spelling of the place, or try the wider board.`}</p>
        )}
      </div>

      {(
      <div className="flex items-center justify-between gap-2 border-t border-line px-4 py-2.5 sm:px-5">
        <div className="flex items-center gap-0.5">
          <button type="button" onClick={() => setPage(page - 1)} disabled={page <= 1 || loading} aria-label="Previous page" className="grid size-7 place-items-center rounded-[8px] text-muted transition-colors hover:bg-elevated hover:text-fg disabled:opacity-30">
            <ChevronLeft className="size-3.5" />
          </button>
          <span className="min-w-[3.25rem] text-center font-mono text-[10.5px] text-subtle tabular">Page {page}</span>
          <button type="button" onClick={() => setPage(page + 1)} disabled={!board?.hasMore || loading} aria-label="Next page" className="grid size-7 place-items-center rounded-[8px] text-muted transition-colors hover:bg-elevated hover:text-fg disabled:opacity-30">
            <ChevronRight className="size-3.5" />
          </button>
        </div>
        <span className="text-[10.5px] text-subtle">{board?.source === "live" ? "Updates every minute" : "25 players a page"}</span>
      </div>
      )}
    </>
  );
}
