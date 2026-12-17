/**
 * The Map page, built as a full-screen app: the map fills the window, and everything else floats over it as
 * glass panels (top bar, layer dock, parcel inspector, leaderboard). It opens where the player is.
 */
import { Map as MapLibreMap, Marker, type FilterSpecification, type GeoJSONSource, type LayerSpecification, type MapSourceDataEvent, type StyleSpecification, type VectorTileSource } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import type { Feature, FeatureCollection, Polygon } from "geojson";
import { Calculator, Check, Copy, ExternalLink, Grid3x3, Layers, LocateFixed, MapPin, Minus, Plus, X, ZoomIn } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { PARCELS } from "../config/game";
import { sharedSession } from "../leaderboard/client";
import { BOUNDARY_ZOOMS, GRID_MIN_ZOOM, LOCATED_ZOOM, MAX_ZOOM, MIN_ZOOM, REFRESH_MS, boundaryTileTemplate, mapMeUrl, playerUrl, TILE_ZOOM, WORLD, saveView, savedView, tilesAvailable, tileTemplate, viewFromUrl } from "../map/client";
import { DATA_ZOOM, EMPTY_PARCELS, loadCoverage, loadPlayers, loadTile, tilesInView, type Coverage, type SavedPlayer } from "../map/parcels";
import { gridLines, parcelAt, parcelCenter, parcelRing } from "../map/grid";
import { savePlayerLoad } from "../storage/player";
import { MapTopBar } from "./map-chrome";
import { MapLeaderboard } from "./map-leaderboard";
import { SignInButton, SignInNote } from "./sign-in";
import { cx } from "./ui";

const EMPTY: FeatureCollection = { type: "FeatureCollection", features: [] };

/** Common first, so a parcel's colour matches the calculator's rarity colours. */
const rarities = PARCELS.map((p) => p.color);

/** How the street map and the overlays look in each theme. The street tiles are the same; their colours are remapped on the GPU. */
function look(dark: boolean) {
  return {
    street: dark
      ? { "raster-brightness-min": 0.9, "raster-brightness-max": 0.07, "raster-saturation": -0.72, "raster-contrast": 0.1, "raster-hue-rotate": 180 }
      : { "raster-brightness-min": 0.03, "raster-brightness-max": 0.98, "raster-saturation": -0.3, "raster-contrast": 0.04, "raster-hue-rotate": 0 },
    grid: dark ? { "line-color": "#9ad8c4", "line-opacity": 0.2, "line-width": 0.6 } : { "line-color": "#0b4f3a", "line-opacity": 0.26, "line-width": 0.6 },
    edge: dark ? "rgba(255,255,255,0.28)" : "rgba(10,20,15,0.28)",
    fill: dark ? 0.74 : 0.7,
  };
}

// Atlas Earth sends rarity as 0 common … 3 legendary; anything else gets the common colour. A parcel also
// carries its owner's player id, which becomes a name when the parcel is opened.
function makeStyle(dark: boolean): StyleSpecification {
  const l = look(dark);
  const sourceLayer = tilesAvailable ? { "source-layer": "parcels" } : {};
  const parcelLayers: LayerSpecification[] = [
    {
      id: "parcels-fill",
      type: "fill",
      source: "parcels",
      ...sourceLayer,
      minzoom: DATA_ZOOM,
      paint: { "fill-color": ["match", ["get", "rarity"], 0, rarities[0], 1, rarities[1], 2, rarities[2], 3, rarities[3], rarities[0]], "fill-opacity": l.fill },
    },
    { id: "parcels-line", type: "line", source: "parcels", ...sourceLayer, minzoom: DATA_ZOOM, paint: { "line-color": l.edge, "line-width": 0.5 } },
  ];
  // Live, the saved parcels are the backup: drawn only while live parcels are paused.
  if (tilesAvailable) {
    parcelLayers.push(
      { id: "saved-fill", type: "fill", source: "saved", minzoom: DATA_ZOOM, layout: { visibility: "none" }, paint: { "fill-color": ["match", ["get", "rarity"], 0, rarities[0], 1, rarities[1], 2, rarities[2], 3, rarities[3], rarities[0]], "fill-opacity": l.fill } },
      { id: "saved-line", type: "line", source: "saved", minzoom: DATA_ZOOM, layout: { visibility: "none" }, paint: { "line-color": l.edge, "line-width": 0.5 } },
    );
  }
  // The game's low-zoom boundary tiles: countries at zoom 3, states at 6, cities at 11, from `/api/earth-places/tiles`.
  const boundaryLayers: LayerSpecification[] = tilesAvailable
    ? [
        { id: "countries-outline-high", type: "line", source: "boundariesHigh", "source-layer": "countries-boundary", minzoom: BOUNDARY_ZOOMS.high, layout: { "line-join": "round", "line-cap": "round" }, paint: { "line-color": "rgba(64, 32, 32, 0.8)", "line-width": 3 } },
        { id: "states-outline-high", type: "line", source: "boundariesHigh", "source-layer": "states-boundary", minzoom: BOUNDARY_ZOOMS.high, layout: { "line-join": "round", "line-cap": "round" }, paint: { "line-color": "rgba(32, 64, 32, 0.7)", "line-width": 2 } },
        { id: "cities-outline-high", type: "line", source: "boundariesHigh", "source-layer": "cities-boundary", minzoom: BOUNDARY_ZOOMS.high, layout: { "line-join": "round", "line-cap": "round" }, paint: { "line-color": "rgba(32, 32, 64, 0.5)", "line-width": 1.5 } },
        { id: "countries-outline-medium", type: "line", source: "boundariesMedium", "source-layer": "countries-boundary", minzoom: BOUNDARY_ZOOMS.medium, maxzoom: BOUNDARY_ZOOMS.high, layout: { "line-join": "round", "line-cap": "round" }, paint: { "line-color": "rgba(64, 32, 32, 0.8)", "line-width": 2 } },
        { id: "states-outline-medium", type: "line", source: "boundariesMedium", "source-layer": "states-boundary", minzoom: BOUNDARY_ZOOMS.medium, maxzoom: BOUNDARY_ZOOMS.high, layout: { "line-join": "round", "line-cap": "round" }, paint: { "line-color": "rgba(32, 64, 32, 0.7)", "line-width": 1.5 } },
        { id: "countries-outline-low", type: "line", source: "boundariesLow", "source-layer": "countries-boundary", maxzoom: BOUNDARY_ZOOMS.medium, layout: { "line-join": "round", "line-cap": "round" }, paint: { "line-color": "rgba(64, 32, 32, 0.8)", "line-width": 1 } },
      ]
    : [];
  return {
    version: 8,
    sources: {
      streets: {
        type: "raster",
        tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
        tileSize: 256,
        maxzoom: 19,
        attribution: "© OpenStreetMap contributors",
      },
      // Live: Atlas Earth's own tiles through the proxy, anywhere in the world.
      // Otherwise: the static snapshot, loaded below as the view reaches it.
      parcels: tilesAvailable ? { type: "vector", tiles: [tileTemplate()], minzoom: TILE_ZOOM, maxzoom: TILE_ZOOM } : { type: "geojson", data: EMPTY_PARCELS },
      ...(tilesAvailable
        ? {
            saved: { type: "geojson", data: EMPTY_PARCELS } as const,
            boundariesHigh: { type: "vector", tiles: [boundaryTileTemplate()], minzoom: BOUNDARY_ZOOMS.high, maxzoom: BOUNDARY_ZOOMS.high } as const,
            boundariesMedium: { type: "vector", tiles: [boundaryTileTemplate()], minzoom: BOUNDARY_ZOOMS.medium, maxzoom: BOUNDARY_ZOOMS.medium } as const,
            boundariesLow: { type: "vector", tiles: [boundaryTileTemplate()], minzoom: BOUNDARY_ZOOMS.low, maxzoom: BOUNDARY_ZOOMS.low } as const,
          }
        : {}),
      grid: { type: "geojson", data: EMPTY },
      hover: { type: "geojson", data: EMPTY },
      picked: { type: "geojson", data: EMPTY },
    },
    layers: [
      { id: "streets", type: "raster", source: "streets", paint: l.street },
      ...parcelLayers,
      ...boundaryLayers,
      { id: "grid-lines", type: "line", source: "grid", paint: l.grid },
      { id: "hover-line", type: "line", source: "hover", paint: { "line-color": "#3ee0a1", "line-width": 1.6 } },
      { id: "picked-fill", type: "fill", source: "picked", paint: { "fill-color": "#f6c453", "fill-opacity": 0.4 } },
      { id: "picked-line", type: "line", source: "picked", paint: { "line-color": "#f6c453", "line-width": 2 } },
    ],
  };
}

/** Says why live parcels failed, from the HTTP status the proxy (or the network) gave. */
function failureReason(status: number | undefined): string {
  if (sharedSession) return "Live parcels are paused for a moment. Please try again soon.";
  if (status === undefined || status === 0) return "The proxy can't be reached. Is `npm run proxy` running?";
  if (status === 503) return "The proxy has no Atlas Earth session yet.";
  if (status === 401) return "You are not signed in to Atlas Earth, or the session has expired.";
  if (status === 403) return "Atlas Earth refused the request.";
  return `The proxy could not get the parcels (error ${status}).`;
}

/** Whether signing in again would fix a failure. */
const needsSignIn = (status: number | undefined) => !sharedSession && (status === 503 || status === 401 || status === 403);

/** The rarities left switched on, as a layer filter (null shows everything). */
function rarityFilter(active: number[]): FilterSpecification | null {
  if (active.length === PARCELS.length) return null;
  if (!active.length) return ["==", 1, 0];
  return ["match", ["get", "rarity"], active, true, false];
}

const edit = (fn: () => void) => {
  try {
    fn();
  } catch {
    // The style is still loading; the next change (or the load event) applies it.
  }
};

type Locating = "locating" | "denied" | "unavailable" | null;

/** A parcel the player clicked. `rarity` is null when the game has no record of it at this spot. */
interface Picked {
  x: number;
  y: number;
  lat: number;
  lng: number;
  rarity: number | null;
  /** The owner's player id, when the live tile has one. */
  owner: string | null;
}

/** One rarity id and how many parcels of it the owner has. */
type Rarities = Record<"common" | "rare" | "epic" | "legendary", number>;

/** An owner's public name and their land: the total and the count for each rarity. */
interface Owner {
  name: string | null;
  avatar: string | null;
  parcels: number | null;
  rarities: Rarities | null;
  /** Titles held, which is the passport badge count. */
  badges: number | null;
  /** Rent the game has recorded, as the exact decimal text. */
  accrued: string | null;
  /** When the game held that rent figure (ms since epoch). */
  readAt: number | null;
}

/** A parcel owner's public name and land, looked up once. The proxy keeps the answer for five minutes, so a repeat click is quick. */
function useOwner(id: string | null) {
  const [found, setFound] = useState<Owner | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setFound(null);
    setFailed(false);
    if (!id) return;
    const controller = new AbortController();
    // Live: ask the proxy. Otherwise read the owners saved with the parcels (see scripts/collect-parcels.ts).
    const saved = () => loadPlayers().then((all) => all[id.toLowerCase()] ?? Promise.reject(new Error("unknown")));
    (tilesAvailable
      ? fetch(playerUrl(id), { signal: controller.signal, credentials: "include" })
          .then((response) => (response.ok ? (response.json() as Promise<SavedPlayer>) : Promise.reject(new Error(String(response.status)))))
          // A paused session still answers 200, with nothing in it: that is no answer.
          .then((data) => (data.name || data.parcels ? data : Promise.reject(new Error("empty"))))
          .catch((error) => (controller.signal.aborted ? Promise.reject(error) : saved())) // live is paused: the owners saved with the parcels
      : saved()
    )
      .then((data) => {
        setFound({
          name: data.name,
          avatar: data.avatarUrl,
          parcels: data.parcels,
          rarities: data.rarities,
          badges: data.badges,
          accrued: typeof data.accrued === "string" ? data.accrued : null,
          readAt: typeof data.at === "number" ? data.at : null,
        });
        // The name search on this device learns every owner the map shows.
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [id]);
  return { ...(found ?? { name: null, avatar: null, parcels: null, rarities: null, badges: null, accrued: null, readAt: null }), loading: Boolean(id) && !found && !failed, failed };
}

/** The owner rows of the parcel card: the public name, then how many parcels they own and of which rarity. */
function OwnerRows({ id, owner: { name, avatar, parcels, rarities, loading, failed } }: { id: string | null; owner: Owner & { loading: boolean; failed: boolean } }) {
  return (
    <>
      <div className="flex items-center justify-between gap-3 py-2.5">
        <dt className="font-mono text-[9px] uppercase tracking-[0.14em] text-subtle">Owner</dt>
        <dd className="flex min-w-0 items-center gap-2">
          {avatar ? <img src={avatar} alt="" width={20} height={20} loading="lazy" className="size-5 shrink-0 rounded-full object-cover" /> : null}
          <span className={cx("truncate text-[12px] font-medium", name ? "text-fg" : "text-subtle")}>
            {loading ? "Looking up…" : (name ?? (failed ? "Name not available" : id ? "Unknown player" : "Not shown"))}
          </span>
        </dd>
      </div>
      {parcels ? (
        <div className="py-2.5">
          <div className="flex items-baseline justify-between gap-3">
            <dt className="font-mono text-[9px] uppercase tracking-[0.14em] text-subtle">Parcels</dt>
            <dd className="font-mono text-[11.5px] text-fg tabular">{parcels.toLocaleString("en-US")}</dd>
          </div>
          {rarities ? (
            <div className="mt-2 grid grid-cols-4 gap-1">
              {PARCELS.map((parcel) => (
                <div key={parcel.id} className="min-w-0">
                  <span className="flex items-center gap-1 font-mono text-[8.5px] uppercase tracking-[0.1em] text-subtle">
                    <span className="size-1.5 shrink-0 rounded-[1px]" style={{ backgroundColor: parcel.color }} />
                    <span className="truncate">{parcel.label}</span>
                  </span>
                  <p className="mt-0.5 font-mono text-[11.5px] text-fg tabular">{rarities[parcel.id as keyof Rarities].toLocaleString("en-US")}</p>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
    </>
  );
}

function DockToggle({ on, onClick, icon, children }: { on: boolean; onClick: () => void; icon: ReactNode; children: string }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cx(
        "flex h-10 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-[6px] px-1.5 text-[11.5px] font-medium transition-colors focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none sm:h-8 sm:flex-none sm:px-2.5",
        on ? "bg-elevated text-fg shadow-[inset_0_0_0_1px_var(--c-line)]" : "text-subtle hover:text-muted",
      )}
    >
      {icon}
      {children}
    </button>
  );
}

function RarityChip({ on, color, label, onClick }: { on: boolean; color: string; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cx(
        "flex h-10 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-[6px] px-1.5 text-[11.5px] font-medium transition-colors focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none sm:h-8 sm:flex-none sm:px-2.5",
        on ? "text-fg hover:bg-elevated" : "text-subtle hover:text-muted",
      )}
    >
      <span className={cx("size-2 shrink-0 rounded-[1px] transition-opacity", !on && "opacity-30")} style={{ backgroundColor: color }} />
      <span className="truncate">{label}</span>
    </button>
  );
}

const roundButton = "grid size-9 place-items-center text-muted transition-colors hover:bg-elevated hover:text-fg disabled:opacity-40";

export function MapPage({ dark, onToggleTheme }: { dark: boolean; onToggleTheme: () => void }) {
  const holder = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const locateRef = useRef<() => void>(() => undefined);
  const readout = useRef<HTMLSpanElement>(null);
  const [zoomedOut, setZoomedOut] = useState(true);
  const [coverage, setCoverage] = useState<Coverage | null>(null);
  const [uncovered, setUncovered] = useState(false);
  const [failed, setFailed] = useState<{ text: string; signIn: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [locating, setLocating] = useState<Locating>(null);
  const [picked, setPicked] = useState<Picked | null>(null);
  // Looked up once here, so the card rows and the calculator button share one answer.
  const owner = useOwner(picked?.owner ?? null);
  const [copied, setCopied] = useState(false);
  const [lbOpen, setLbOpen] = useState(() => (typeof window === "undefined" ? true : window.matchMedia("(min-width: 1024px)").matches));
  const [showParcels, setShowParcels] = useState(true);
  const [showGrid, setShowGrid] = useState(true);
  const [active, setActive] = useState<number[]>(() => PARCELS.map((_, i) => i));
  /** The signed-in player's own id, so their parcels get the game's gold outline. */
  const [ownOwner, setOwnOwner] = useState<string | null>(null);
  const darkNow = useRef(dark);
  darkNow.current = dark;
  /** Live parcels are failing, so the saved ones stand in. */
  const paused = failed !== null;

  useEffect(() => {
    if (!holder.current) return;
    // Where to start: a shared link, else wherever the player left off (until their position arrives), else the world.
    const fromLink = viewFromUrl(location.search);
    const start = fromLink ?? savedView() ?? WORLD;
    const map = new MapLibreMap({
      container: holder.current,
      style: makeStyle(darkNow.current),
      center: [start.lng, start.lat],
      zoom: start.zoom,
      minZoom: MIN_ZOOM,
      maxZoom: MAX_ZOOM,
      attributionControl: { compact: true },
      dragRotate: false,
    });
    mapRef.current = map;

    // The player's own position, marked on the map.
    const dot = document.createElement("div");
    dot.className = "ae-me";
    const me = new Marker({ element: dot });
    locateRef.current = () => {
      if (!("geolocation" in navigator)) return setLocating("unavailable");
      setLocating("locating");
      navigator.geolocation.getCurrentPosition(
        ({ coords }) => {
          me.setLngLat([coords.longitude, coords.latitude]).addTo(map);
          map.flyTo({ center: [coords.longitude, coords.latitude], zoom: Math.max(map.getZoom(), LOCATED_ZOOM), duration: 1800, essential: true });
          setLocating(null);
        },
        (error) => setLocating(error.code === error.PERMISSION_DENIED ? "denied" : "unavailable"),
        { enableHighAccuracy: false, timeout: 12_000, maximumAge: 300_000 },
      );
    };
    // Open on the player's own surroundings, unless they followed a link to somewhere in particular.
    if (!fromLink) locateRef.current();

    const drawGrid = () => {
      const source = map.getSource("grid") as GeoJSONSource | undefined;
      if (!source) return;
      const bounds = map.getBounds();
      const lines = map.getZoom() >= GRID_MIN_ZOOM ? gridLines({ west: bounds.getWest(), east: bounds.getEast(), north: bounds.getNorth(), south: bounds.getSouth() }) : null;
      source.setData(lines ?? EMPTY);
      setZoomedOut(!lines);
    };
    // Parcels come from static files, one per zoom-14 tile, loaded as the view reaches them.
    const loaded = new Set<string>();
    const features: Feature<Polygon>[] = [];
    let covered: Coverage | null = null;
    const loadParcels = async () => {
      if (!covered || map.getZoom() < DATA_ZOOM) return setUncovered(false);
      const b = map.getBounds();
      const wanted = tilesInView(b.getWest(), b.getSouth(), b.getEast(), b.getNorth()).filter(({ tx, ty }) => `${tx}_${ty}` in covered!.tiles);
      setUncovered(wanted.length === 0);
      const fresh = wanted.filter(({ tx, ty }) => !loaded.has(`${tx}_${ty}`));
      if (!fresh.length) return;
      fresh.forEach(({ tx, ty }) => loaded.add(`${tx}_${ty}`));
      for (const tile of await Promise.all(fresh.map(({ tx, ty }) => loadTile(tx, ty)))) features.push(...tile);
      (map.getSource(tilesAvailable ? "saved" : "parcels") as GeoJSONSource | undefined)?.setData({ type: "FeatureCollection", features });
    };
    // Live tiles are loaded again every minute (and when the tab comes back), with a new URL so neither the
    // browser nor MapLibre serves the old tile. A paused map waits for the retry probe instead.
    const refreshLive = (force = false) => {
      if (!tilesAvailable) return;
      if (!force && (document.visibilityState === "hidden" || switches.current.paused || !switches.current.showParcels)) return;
      const source = map.getSource("parcels") as VectorTileSource | undefined;
      if (!source) return;
      source.setTiles([tileTemplate(Date.now())]);
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") refreshLive();
    };
    const onOnline = () => refreshLive();
    // Live mode: a tile the proxy cannot serve (no credential, expired session, an outage) must say so.
    // A failure that signing in cannot fix is retried on its own, backing off from 3s to 30s.
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    let refreshTimer: ReturnType<typeof setInterval> | undefined;
    let attempts = 0;
    let cancelled = false;
    // While paused the live layers are hidden, so MapLibre asks for no live tiles at all. A probe of the tile under
    // the map's centre is therefore what notices the session is back; then the live layers return and load for real.
    const scheduleRetry = () => {
      retryTimer = setTimeout(async () => {
        retryTimer = undefined;
        attempts += 1;
        const { lat, lng } = map.getCenter();
        const n = 2 ** TILE_ZOOM;
        const x = Math.min(n - 1, Math.max(0, Math.floor(((lng + 180) / 360) * n)));
        const rad = (lat * Math.PI) / 180;
        const y = Math.min(n - 1, Math.max(0, Math.floor(((1 - Math.asinh(Math.tan(rad)) / Math.PI) / 2) * n)));
        const url = tileTemplate(Date.now()).replace("{z}", String(TILE_ZOOM)).replace("{x}", String(x)).replace("{y}", String(y));
        let ok = false;
        try {
          ok = (await fetch(url, { cache: "no-store" })).ok;
        } catch {
          ok = false;
        }
        if (cancelled) return;
        if (ok) {
          attempts = 0;
          setFailed(null);
          refreshLive(true);
        } else scheduleRetry();
      }, Math.min(3000 * 2 ** attempts, 30_000));
    };
    if (tilesAvailable) {
      map.on("error", (event) => {
        if ((event as { sourceId?: string }).sourceId !== "parcels") return;
        const status = (event.error as { status?: number } | undefined)?.status;
        const signIn = needsSignIn(status);
        setFailed({ text: failureReason(status), signIn });
        if (signIn || retryTimer) return;
        scheduleRetry();
      });
      // Only a tile that really arrived clears the failure: a source with every tile errored also counts as "loaded".
      map.on("sourcedata", (event: MapSourceDataEvent) => {
        if (event.sourceId === "parcels" && (event as { tile?: unknown }).tile) {
          attempts = 0;
          setFailed(null);
        }
      });
      refreshTimer = setInterval(() => refreshLive(), REFRESH_MS);
      document.addEventListener("visibilitychange", onVisible);
      window.addEventListener("focus", onVisible);
      window.addEventListener("online", onOnline);
    }
    // The saved parcels: the whole map with no proxy, the backup with one.
    void loadCoverage().then((c) => {
      covered = c;
      setCoverage(c);
      if (map.loaded()) void loadParcels();
    });
    map.on("load", () => void loadParcels());
    map.on("moveend", () => void loadParcels());
    map.on("load", drawGrid);
    map.on("move", drawGrid);

    // A thin progress line while tiles are on their way.
    map.on("dataloading", () => setBusy(true));
    map.on("idle", () => setBusy(false));

    let applied = "";
    const sync = () => {
      const { showParcels: parcelsOn, showGrid: gridOn, active: kinds, paused: livePaused } = switches.current;
      const key = JSON.stringify([parcelsOn, gridOn, kinds, livePaused]);
      if (key === applied) return;
      try {
        const vis = (on: boolean) => (on ? "visible" : "none");
        // Live, the saved parcels stand in only while live parcels are paused.
        const liveOn = parcelsOn && (!tilesAvailable || !livePaused);
        map.setLayoutProperty("parcels-fill", "visibility", vis(liveOn));
        map.setLayoutProperty("parcels-line", "visibility", vis(liveOn));
        if (tilesAvailable) {
          map.setLayoutProperty("saved-fill", "visibility", vis(parcelsOn && livePaused));
          map.setLayoutProperty("saved-line", "visibility", vis(parcelsOn && livePaused));
        }
        map.setLayoutProperty("grid-lines", "visibility", vis(gridOn));
        const filter = rarityFilter(kinds);
        for (const id of ["parcels", "saved"]) {
          if (!map.getLayer(`${id}-fill`)) continue;
          map.setFilter(`${id}-fill`, filter);
          map.setFilter(`${id}-line`, filter);
        }
        applied = key;
      } catch {
        // The style is still loading; the next load or idle event tries again.
      }
    };
    syncLayers.current = sync;
    map.on("load", sync);
    map.on("idle", sync);

    // The parcel under the pointer: outlined on the map, named in the corner readout.
    let hovered = "";
    let frame = 0;
    map.on("mousemove", (event) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const close = map.getZoom() >= GRID_MIN_ZOOM;
        map.getCanvas().style.cursor = close ? "crosshair" : "";
        const { lat, lng } = event.lngLat;
        const parcel = close ? parcelAt(lng, lat) : null;
        if (readout.current) readout.current.textContent = `${lat.toFixed(5)}, ${lng.toFixed(5)}  ·  z${map.getZoom().toFixed(1)}${parcel ? `  ·  parcel ${parcel.x} · ${parcel.y}` : ""}`;
        const id = parcel ? `${parcel.x}_${parcel.y}` : "";
        if (id === hovered) return;
        hovered = id;
        (map.getSource("hover") as GeoJSONSource | undefined)?.setData(parcel ? { type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [parcelRing(parcel)] } } : EMPTY);
      });
    });
    map.on("mouseout", () => {
      hovered = "";
      (map.getSource("hover") as GeoJSONSource | undefined)?.setData(EMPTY);
    });

    map.on("click", (event) => {
      if (!map.getSource("grid") || map.getZoom() < GRID_MIN_ZOOM) return;
      const parcel = parcelAt(event.lngLat.lng, event.lngLat.lat);
      const centre = parcelCenter(parcel);
      // The game's own record of this parcel, when the tile has it: parcels the game lists are taken.
      const taken = map.queryRenderedFeatures(event.point, { layers: ["parcels-fill", "saved-fill"].filter((id) => map.getLayer(id)) }).find((f) => Number(f.properties?.x) === parcel.x && Number(f.properties?.y) === parcel.y);
      const owner = taken ? String(taken.properties?.owner ?? "").trim() || null : null;
      setCopied(false);
      setPicked({ x: parcel.x, y: parcel.y, lat: centre.lat, lng: centre.lng, rarity: taken ? Math.min(Math.max(Number(taken.properties?.rarity) || 0, 0), PARCELS.length - 1) : null, owner });
    });

    // Keep the address bar in step, so the current view can be shared, and remember it for next time.
    map.on("moveend", () => {
      const { lat, lng } = map.getCenter();
      const zoom = Math.round(map.getZoom() * 100) / 100;
      history.replaceState(null, "", `?lat=${lat.toFixed(4)}&lng=${lng.toFixed(4)}&z=${zoom}`);
      saveView({ lat, lng, zoom });
    });

    return () => {
      cancelAnimationFrame(frame);
      cancelled = true;
      clearTimeout(retryTimer);
      clearInterval(refreshTimer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
      window.removeEventListener("online", onOnline);
      me.remove();
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Which player this browser is signed in as, for the gold outline on their own parcels (as the game's map does).
  useEffect(() => {
    if (!tilesAvailable) return;
    const controller = new AbortController();
    fetch(mapMeUrl(), { credentials: "include", cache: "no-store", headers: { accept: "application/json" }, signal: controller.signal })
      .then((response) => (response.ok ? (response.json() as Promise<{ playerId?: string | null }>) : null))
      .then((data) => {
        if (data?.playerId) setOwnOwner(data.playerId.toUpperCase());
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, []);

  // The theme: street colours, grid and outline colours follow it; the player's own parcels get a gold outline.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const l = look(dark);
    const apply = () =>
      edit(() => {
        for (const [k, v] of Object.entries(l.street)) map.setPaintProperty("streets", k as "raster-opacity", v);
        map.setPaintProperty("grid-lines", "line-color", l.grid["line-color"]);
        map.setPaintProperty("grid-lines", "line-opacity", l.grid["line-opacity"]);
        for (const id of ["parcels", "saved"]) {
          if (!map.getLayer(`${id}-line`)) continue;
          const mine = id === "parcels" && ownOwner ? ownOwner : null;
          map.setPaintProperty(`${id}-line`, "line-color", mine ? ["case", ["==", ["get", "owner"], mine], "#ffd700", l.edge] : l.edge);
          map.setPaintProperty(`${id}-line`, "line-width", mine ? ["case", ["==", ["get", "owner"], mine], 2, 0.5] : 0.5);
          map.setPaintProperty(`${id}-fill`, "fill-opacity", l.fill);
        }
        map.triggerRepaint();
      });
    if (map.getLayer("streets")) apply();
    else map.once("load", apply);
  }, [dark, ownOwner]);

  // The layer switches: parcels on or off, the grid on or off, which rarities show, and (live) whether the saved parcels stand in.
  // Applied now and again whenever the map settles, because the style may not be ready the moment a switch changes.
  const switches = useRef({ showParcels, showGrid, active, paused });
  switches.current = { showParcels, showGrid, active, paused };
  const syncLayers = useRef<() => void>(() => undefined);
  useEffect(() => {
    syncLayers.current();
  }, [showParcels, showGrid, active, paused]);

  // The clicked parcel is outlined on the map for as long as its card is open.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const apply = () => (map.getSource("picked") as GeoJSONSource | undefined)?.setData(picked ? { type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [parcelRing({ x: picked.x, y: picked.y })] } } : EMPTY);
    if (map.getSource("picked")) apply();
    else map.once("load", apply);
  }, [picked]);

  // Escape closes the parcel card; a note about the player's position fades after a few seconds.
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && setPicked(null);
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, []);
  useEffect(() => {
    if (locating !== "denied" && locating !== "unavailable") return;
    const id = window.setTimeout(() => setLocating(null), 8000);
    return () => window.clearTimeout(id);
  }, [locating]);

  const go = (lat: number, lng: number, zoom: number) => mapRef.current?.flyTo({ center: [lng, lat], zoom, duration: 1600, essential: true });
  const toggleRarity = (i: number) => setActive((now) => (now.includes(i) ? now.filter((n) => n !== i) : [...now, i].sort()));
  const zoomBy = (delta: number) => mapRef.current?.easeTo({ zoom: mapRef.current.getZoom() + delta, duration: 250 });
  const zoomToGrid = () => mapRef.current?.easeTo({ zoom: GRID_MIN_ZOOM + 0.5, duration: 700 });

  const copy = async () => {
    if (!picked) return;
    try {
      await navigator.clipboard.writeText(`${picked.lat.toFixed(6)}, ${picked.lng.toFixed(6)}`);
      setCopied(true);
    } catch {
      // Clipboard blocked: nothing to copy to.
    }
  };

  // One short message at a time, most important first.
  const notice: { text: string; warn: boolean; action: ReactNode } | null = failed
    ? {
        // The site's own session ran out: say what is shown meanwhile, and that it keeps trying.
        text: sharedSession
          ? uncovered
            ? "Live parcels are paused right now and none are saved for this area. This page keeps trying by itself."
            : "Live parcels are paused, so saved parcels are shown. This page keeps trying by itself."
          : failed.text,
        warn: true,
        action: failed.signIn ? <SignInButton label="Sign in" /> : null,
      }
    : uncovered && !tilesAvailable
      ? { text: "No parcel data for this area yet.", warn: true, action: !tilesAvailable ? <SignInButton label="Sign in for live data" /> : null }
      : locating === "locating"
        ? { text: "Finding your location…", warn: false, action: null }
        : locating === "denied"
          ? { text: "Location is blocked for this site. Search for a place, or allow location in your browser.", warn: true, action: null }
          : locating === "unavailable"
            ? { text: "Couldn't find your location. Search for a place instead.", warn: true, action: null }
            : zoomedOut && !picked
              ? {
                  text: "Zoom in to see the parcel grid.",
                  warn: false,
                  action: (
                    <button
                      type="button"
                      onClick={zoomToGrid}
                      className="inline-flex h-7 items-center gap-1.5 rounded-[6px] bg-fg px-2.5 text-[11.5px] font-semibold text-[var(--c-canvas)] transition-opacity hover:opacity-88"
                    >
                      <ZoomIn className="size-3.5" /> Zoom in
                    </button>
                  ),
                }
              : null;

  const rarity = picked && picked.rarity !== null ? PARCELS[picked.rarity] : null;

  return (
    <div className="map-app fixed inset-0 overflow-hidden bg-canvas">
      <h1 className="sr-only">Atlas Earth parcel map</h1>
      <div className="absolute inset-0">
        <div ref={holder} className="h-full w-full" role="application" aria-label="Atlas Earth parcel map" />
      </div>
      {busy ? <div className="map-progress" aria-hidden /> : null}

      <SignInNote />
      <MapTopBar dark={dark} onToggleTheme={onToggleTheme} onGo={go} leaderboardOpen={lbOpen} onToggleLeaderboard={() => setLbOpen(!lbOpen)} />

      {/* What needs saying, under the top bar. */}
      {notice ? (
        <div className={cx("pointer-events-none absolute inset-x-3 top-[4.75rem] z-20 flex justify-center", lbOpen && "lg:right-[22.25rem]")}>
          <div role={notice.warn ? "alert" : "status"} className="map-glass pointer-events-auto flex max-w-[600px] flex-wrap items-center justify-center gap-x-3 gap-y-2 px-3.5 py-2 text-[12px] text-fg animate-fade-in">
            <span className="inline-flex items-center gap-2">
              <MapPin className={cx("size-3.5 shrink-0", notice.warn ? "text-gold" : "text-subtle")} /> {notice.text}
            </span>
            {notice.action}
          </div>
        </div>
      ) : null}

      {/* Right: the leaderboard (a sheet over the map on phones). */}
      {lbOpen ? (
        <aside aria-label="Leaderboard" className="map-glass absolute inset-x-3 bottom-[7.5rem] z-20 flex h-[46%] flex-col overflow-hidden animate-fade-in sm:bottom-[4.25rem] lg:inset-x-auto lg:bottom-[3.25rem] lg:right-3 lg:top-[4.75rem] lg:h-auto lg:w-[340px]">
          <MapLeaderboard onClose={() => setLbOpen(false)} mapCentre={() => mapRef.current?.getCenter() ?? null} />
        </aside>
      ) : null}

      {/* Left: zoom and locate. */}
      <div className="map-glass absolute bottom-[7.5rem] left-3 z-10 flex flex-col overflow-hidden sm:bottom-[4.25rem]">
        <button type="button" onClick={() => zoomBy(1)} aria-label="Zoom in" className={cx(roundButton, "hidden sm:grid")}>
          <Plus className="size-4" />
        </button>
        <button type="button" onClick={() => zoomBy(-1)} aria-label="Zoom out" className={cx(roundButton, "hidden border-t border-line sm:grid")}>
          <Minus className="size-4" />
        </button>
        <button type="button" onClick={() => locateRef.current()} aria-label="Show my location" className={cx(roundButton, "border-t border-line")}>
          <LocateFixed className={cx("size-4", locating === "locating" && "animate-pulse text-[var(--c-accent)]")} />
        </button>
      </div>

      {/* The parcel that was clicked. */}
      {picked ? (
        <section aria-label="Parcel details" className="map-glass absolute bottom-[7.5rem] left-[3.75rem] right-3 z-20 animate-fade-in overflow-hidden sm:bottom-[4.25rem] sm:right-auto sm:w-[306px]">
          <div className="flex items-start justify-between gap-3 px-3.5 pb-3 pt-3.5">
            <div className="min-w-0">
              <p className="font-mono text-[9px] uppercase tracking-[0.16em] text-subtle">Parcel</p>
              <h2 className="mt-1.5 flex items-center gap-2 text-[14px] font-semibold tracking-[-0.02em] text-fg">
                <span className="size-2.5 shrink-0 rounded-[2px]" style={{ backgroundColor: rarity?.color ?? "var(--c-subtle)" }} />
                {rarity ? rarity.label : "Open parcel"}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setPicked(null)}
              aria-label="Close parcel details"
              className="-mr-1 -mt-1 grid size-8 shrink-0 place-items-center rounded-[6px] text-muted transition-colors hover:bg-elevated hover:text-fg"
            >
              <X className="size-4" />
            </button>
          </div>
          <dl className="divide-y divide-line border-t border-line px-3.5">
            {(tilesAvailable || picked.owner) && rarity ? <OwnerRows id={picked.owner} owner={owner} /> : null}
            <div className="flex items-baseline justify-between gap-3 py-2.5">
              <dt className="font-mono text-[9px] uppercase tracking-[0.14em] text-subtle">Grid</dt>
              <dd className="font-mono text-[11.5px] text-fg tabular">
                {picked.x} · {picked.y}
              </dd>
            </div>
            <div className="flex items-baseline justify-between gap-3 py-2.5">
              <dt className="font-mono text-[9px] uppercase tracking-[0.14em] text-subtle">Location</dt>
              <dd className="font-mono text-[11.5px] text-fg tabular">
                {picked.lat.toFixed(6)}, {picked.lng.toFixed(6)}
              </dd>
            </div>
          </dl>
          {!rarity && (tilesAvailable || coverage) ? <p className="border-t border-line px-3.5 py-2.5 text-[11px] text-subtle">No parcel placed here.</p> : null}
          {owner.parcels && owner.rarities ? (
            <div className="border-t border-line p-1.5">
              <button
                type="button"
                onClick={() => {
                  if (!owner.parcels || !owner.rarities) return;
                  savePlayerLoad({
                    id: picked.owner,
                    name: owner.name,
                    avatar: owner.avatar,
                    parcels: owner.parcels,
                    counts: owner.rarities,
                    badges: owner.badges,
                    accrued: owner.accrued,
                    readAt: owner.readAt ?? Date.now(),
                  });
                  window.location.href = "/calculator/";
                }}
                className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-[6px] bg-fg text-[11.5px] font-semibold text-[var(--c-canvas)] transition-opacity hover:opacity-88"
              >
                <Calculator className="size-3.5" /> Use in calculator
              </button>
            </div>
          ) : null}
          <div className="grid grid-cols-2 gap-1.5 border-t border-line p-1.5">
            <button
              type="button"
              onClick={copy}
              className="inline-flex h-8 items-center justify-center gap-1.5 rounded-[6px] text-[11.5px] font-medium text-muted shadow-[inset_0_0_0_1px_var(--c-line)] transition-colors hover:text-fg hover:shadow-[inset_0_0_0_1px_var(--c-line-strong)]"
            >
              {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />} {copied ? "Copied" : "Copy"}
            </button>
            <a
              href={`https://www.google.com/maps?q=${picked.lat.toFixed(6)},${picked.lng.toFixed(6)}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-8 items-center justify-center gap-1.5 rounded-[6px] text-[11.5px] font-medium text-muted shadow-[inset_0_0_0_1px_var(--c-line)] transition-colors hover:text-fg hover:shadow-[inset_0_0_0_1px_var(--c-line-strong)]"
            >
              <ExternalLink className="size-3.5" /> Open in Maps
            </a>
          </div>
        </section>
      ) : null}

      {/* Bottom: what is drawn on the map. */}
      <div className="map-glass absolute bottom-3 left-3 right-3 z-10 flex flex-wrap items-center gap-1 p-1 sm:right-auto sm:max-w-[calc(100%-1.5rem)] sm:flex-nowrap sm:overflow-x-auto">
        <div className="flex min-w-0 flex-1 items-center gap-1 sm:contents">
          <DockToggle on={showParcels} onClick={() => setShowParcels(!showParcels)} icon={<Layers className="size-3.5" />}>
            Parcels
          </DockToggle>
          <DockToggle on={showGrid} onClick={() => setShowGrid(!showGrid)} icon={<Grid3x3 className="size-3.5" />}>
            Grid
          </DockToggle>
          <span aria-hidden className="mx-1 hidden h-6 w-px shrink-0 bg-line sm:block" />
        </div>
        <div className="flex w-full min-w-0 items-center gap-1 border-t border-line pt-1 sm:contents">
          {PARCELS.map((parcel, i) => (
            <RarityChip key={parcel.id} on={active.includes(i)} color={parcel.color} label={parcel.label} onClick={() => toggleRarity(i)} />
          ))}
        </div>
      </div>

      {/* Bottom right: where the pointer is. */}
      <div className="map-glass pointer-events-none absolute bottom-3 right-12 z-10 hidden px-2.5 py-1.5 font-mono text-[10.5px] text-muted lg:block">
        <span ref={readout}>Move over the map</span>
      </div>
    </div>
  );
}
