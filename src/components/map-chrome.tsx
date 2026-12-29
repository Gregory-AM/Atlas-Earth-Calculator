/** The map page's floating top bar: a place search and the leaderboard switch. The app shell supplies the navigation. */
import { Loader2, MapPin, Search, Trophy, X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { ThemeButton } from "./app-shell";
import { MAP_GUIDE } from "./guides";
import { PageInfo } from "./page-info";
import { cx } from "./ui";

/** Closes a popover on a click outside it or on Escape. */
function useDismiss(open: boolean, close: () => void) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => !box.current?.contains(e.target as Node) && close();
    const key = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("keydown", key);
    };
  }, [open, close]);
  return box;
}

interface Place {
  name: string;
  lat: number;
  lng: number;
  zoom: number;
}

/** "30.5, -97.8" typed straight in. */
function parseCoordinates(text: string): { lat: number; lng: number } | null {
  const m = /^\s*(-?\d{1,2}(?:\.\d+)?)\s*[,;\s]\s*(-?\d{1,3}(?:\.\d+)?)\s*$/.exec(text);
  if (!m) return null;
  const lat = Number(m[1]);
  const lng = Number(m[2]);
  return Math.abs(lat) <= 85 && Math.abs(lng) <= 180 ? { lat, lng } : null;
}

/** How close to fly for a kind of place (OpenStreetMap's place rank: small numbers are countries, large ones are buildings). */
const zoomFor = (rank: number) => (rank >= 26 ? 18 : rank >= 22 ? 17 : rank >= 18 ? 15 : rank >= 12 ? 12 : rank >= 8 ? 8 : 5);

interface Found {
  display_name: string;
  lat: string;
  lon: string;
  place_rank?: number;
}

/** OpenStreetMap's public place search. It is only asked when you press Enter, and only gets what you typed. */
async function lookUp(query: string): Promise<Found[]> {
  const response = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&addressdetails=0&dedupe=1&q=${encodeURIComponent(query)}`, { headers: { accept: "application/json" } });
  if (!response.ok) throw new Error("search");
  return (await response.json()) as Found[];
}

/** The same address without what often stops a match: a unit or suite, a floor, a "#12", or a trailing ZIP+4. */
const simpler = (query: string) =>
  query
    .replace(/[,\s]+(?:apt|apartment|unit|suite|st|fl|floor|bldg|building|rm|room)\.?\s*#?\s*[\w-]+/gi, "")
    .replace(/\s*#\s*[\w-]+/g, "")
    .replace(/(\d{5})-\d{4}\b/, "$1")
    .replace(/\s{2,}/g, " ")
    .trim();

function MapSearch({ onGo }: { onGo: (lat: number, lng: number, zoom: number) => void }) {
  const [text, setText] = useState("");
  const [places, setPlaces] = useState<Place[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const box = useDismiss(places !== null || error !== null, () => {
    setPlaces(null);
    setError(null);
  });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const query = text.trim();
    if (!query) return;
    const point = parseCoordinates(query);
    if (point) {
      onGo(point.lat, point.lng, 18);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      let found = await lookUp(query);
      // An address with a unit number often finds nothing as typed: try it without.
      const plain = simpler(query);
      if (!found.length && plain && plain !== query) found = await lookUp(plain);
      setPlaces(found.map((f) => ({ name: f.display_name, lat: Number(f.lat), lng: Number(f.lon), zoom: zoomFor(f.place_rank ?? 16) })));
      if (!found.length) setError("Nothing found. Try the street number and name with the city, or coordinates like 30.5, -97.8.");
    } catch {
      setPlaces(null);
      setError("Search is not available right now.");
    } finally {
      setBusy(false);
    }
  };

  const pick = (place: Place) => {
    onGo(place.lat, place.lng, place.zoom);
    setPlaces(null);
    setText(place.name.split(",").slice(0, 2).join(",").trim());
  };

  return (
    <div ref={box} className="relative min-w-0 flex-1 sm:max-w-[440px]">
      <form onSubmit={submit} role="search" className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-subtle" />
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          type="search"
          inputMode="search"
          aria-label="Search for an address, place or coordinates"
          title="Search for an address, place or coordinates. Type a place name, or a latitude and longitude."
          placeholder="Search a place or coordinates"
          autoComplete="off"
          className="h-9 w-full rounded-[6px] bg-inset pl-9 pr-9 text-[12.5px] text-fg shadow-[inset_0_0_0_1px_var(--c-line)] transition-shadow placeholder:text-subtle focus:shadow-[inset_0_0_0_1px_var(--c-accent)] focus:outline-none"
        />
        {busy ? (
          <Loader2 className="absolute right-3 top-1/2 size-3.5 -translate-y-1/2 animate-spin text-muted" />
        ) : text ? (
          <button
            type="button"
            aria-label="Clear the search"
            onClick={() => {
              setText("");
              setPlaces(null);
              setError(null);
            }}
            className="absolute right-1.5 top-1/2 grid size-6 -translate-y-1/2 place-items-center rounded-[6px] text-muted transition-colors hover:bg-elevated hover:text-fg"
          >
            <X className="size-3.5" />
          </button>
        ) : null}
      </form>
      {places?.length || error ? (
        <div className="map-glass absolute inset-x-0 top-full z-50 mt-2 max-h-[320px] overflow-y-auto p-1.5 animate-fade-in">
          {error ? <p className="px-2.5 py-2.5 text-[12px] leading-snug text-muted">{error}</p> : null}
          {places?.map((place) => (
            <button
              key={`${place.lat},${place.lng},${place.name}`}
              type="button"
              onClick={() => pick(place)}
              className="flex w-full items-start gap-2.5 rounded-[6px] px-2.5 py-2 text-left transition-colors hover:bg-elevated"
            >
              <MapPin className="mt-0.5 size-3.5 shrink-0 text-subtle" />
              <span className="text-[12.5px] leading-snug text-fg">{place.name}</span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function MapTopBar({
  onGo,
  leaderboardOpen,
  onToggleLeaderboard,
  dark,
  onToggleTheme,
}: {
  onGo: (lat: number, lng: number, zoom: number) => void;
  leaderboardOpen: boolean;
  onToggleLeaderboard: () => void;
  dark: boolean;
  onToggleTheme: () => void;
}) {
  return (
    <header className="map-glass absolute inset-x-3 top-[calc(0.75rem+env(safe-area-inset-top))] z-30 flex h-13 items-center gap-2 px-2.5 sm:h-14 sm:gap-2.5 sm:px-3">
      <MapSearch onGo={onGo} />
      <div className="ml-auto flex shrink-0 items-center gap-1.5">
        <PageInfo guide={MAP_GUIDE} />
        <ThemeButton dark={dark} onToggleTheme={onToggleTheme} className="lg:hidden" />
        <button
          type="button"
          onClick={onToggleLeaderboard}
          aria-label="Leaderboard"
          title="Open or close the leaderboard: top players by parcels and rent in a place"
          aria-pressed={leaderboardOpen}
          className={cx(
            "inline-flex h-9 items-center gap-1.5 rounded-[6px] px-2.5 text-[12.5px] font-medium transition-colors focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none",
            leaderboardOpen
              ? "bg-gold-soft text-gold shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--c-gold)_34%,transparent)]"
              : "text-muted shadow-[inset_0_0_0_1px_var(--c-line)] hover:text-fg",
          )}
        >
          <Trophy className="size-3.5" /> <span className="hidden lg:inline">Leaderboard</span>
        </button>
      </div>
    </header>
  );
}
