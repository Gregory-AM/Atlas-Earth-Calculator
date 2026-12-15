/**
 * The player the map sent to the calculator: their name, parcels, badges and rent.
 * The map is the way in, so there is no search here.
 */
import { ArrowRight, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type { PlayerLoad } from "../storage/player";
import { formatAmount, formatCount, parseAtto, type Atto } from "../utilities/money";

const MAP_URL = "/map/";

/** The rent the game recorded, going up at the calculator's rate while the page is open. */
function LiveRent({ accrued, readAt, rate }: { accrued: string; readAt: number; rate: Atto }) {
  const start = useMemo(() => parseAtto(accrued) ?? 0n, [accrued, readAt]);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  const seconds = Math.max(0, Math.floor((now - readAt) / 1000));
  return <>{formatAmount(start + rate * BigInt(seconds))}</>;
}

export function LoadedPlayer({
  loaded,
  perSecond,
  rate,
  onClear,
}: {
  loaded: PlayerLoad | null;
  perSecond: string;
  /** The same rate as a number, so the live counter can add it every second. */
  rate: Atto;
  onClear: () => void;
}) {
  if (!loaded) {
    return (
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-[10px] px-3.5 py-2.5 shadow-[inset_0_0_0_1px_var(--c-line)]">
        <p className="min-w-0 text-[11.5px] leading-snug text-muted">
          Own parcels? Open the map, tap your parcel, then choose <span className="font-medium text-fg">Use in calculator</span>.
        </p>
        <a
          href={MAP_URL}
          className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-[6px] px-3 text-[11.5px] font-medium text-muted shadow-[inset_0_0_0_1px_var(--c-line)] transition-colors hover:text-fg hover:shadow-[inset_0_0_0_1px_var(--c-line-strong)]"
        >
          Open the map <ArrowRight className="size-3.5" />
        </a>
      </div>
    );
  }

  return (
    <div className="mt-6 flex flex-wrap items-center gap-3 rounded-[10px] px-3.5 py-2.5 shadow-[inset_0_0_0_1px_var(--c-line)]">
      {loaded.avatar ? <img src={loaded.avatar} alt="" width={32} height={32} loading="lazy" className="size-8 shrink-0 rounded-full object-cover" /> : null}
      <div className="min-w-0">
        <p className="truncate text-[13px] font-semibold text-fg">{loaded.name ?? "Player"}</p>
        <p className="mt-0.5 font-mono text-[9.5px] uppercase tracking-[0.12em] text-subtle">
          {formatCount(loaded.parcels)} parcels
          {loaded.badges !== null ? ` · ${formatCount(loaded.badges)} ${loaded.badges === 1 ? "badge" : "badges"}` : ""}
        </p>
      </div>
      <div className="ml-auto flex items-center gap-3">
        {loaded.accrued ? (
          <div className="text-right">
            <p className="font-mono text-[8.5px] uppercase tracking-[0.14em] text-subtle">Rent accrued</p>
            <p className="mt-0.5 font-mono text-[13px] font-semibold text-fg tabular">
              <LiveRent accrued={loaded.accrued} readAt={loaded.readAt} rate={rate} />
            </p>
            <p className="mt-0.5 font-mono text-[9.5px] text-accent tabular">+{perSecond}/s</p>
          </div>
        ) : (
          <span className="font-mono text-[11.5px] text-fg tabular">
            {perSecond}
            <span className="text-subtle">/s</span>
          </span>
        )}
        <button
          type="button"
          onClick={onClear}
          aria-label="Clear the loaded player"
          className="grid size-7 place-items-center rounded-[6px] text-subtle transition-colors hover:bg-elevated hover:text-fg"
        >
          <X className="size-3.5" />
        </button>
      </div>
    </div>
  );
}
