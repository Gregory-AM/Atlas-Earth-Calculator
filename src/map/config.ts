/**
 * The map's settings. Everything the map shows comes from the site's own public map API (server/public-api.ts), which serves
 * data the backend collected earlier. A visitor needs no Atlas Earth account, session or cookie, and the page never talks to
 * Atlas Earth.
 */

/** Where the map's data files live: public R2 bucket by default (https://tiles.gregoryam.com, filled by `npm run map:export`), or a full address in VITE_MAP_API. */
const BASE = ((import.meta.env.VITE_MAP_API as string | undefined) || "https://tiles.gregoryam.com").replace(/\/+$/, "");

export const MIN_ZOOM = 1;
export const MAX_ZOOM = 20;

/** Atlas Earth publishes parcels at one zoom only: tiles are fetched at 14 and drawn from there in. */
export const TILE_ZOOM = 14;

/** The game's boundary tiles: countries at zoom 3, states at 6, cities at 11 (the levels its own map uses). */
export const BOUNDARY_ZOOMS = { low: 3, medium: 6, high: 11 } as const;

/** How often an open map loads its tiles again, so data the backend collected since the last load appears. */
export const REFRESH_MS = 60_000;

/** The parcel grid is drawn from here in, where a parcel is wide enough on screen to tell apart. */
export const GRID_MIN_ZOOM = 17;

/** How close to fly in when the visitor asks for their position: a few streets, parcels clearly visible. */
export const LOCATED_ZOOM = 17;

export interface View {
  lat: number;
  lng: number;
  zoom: number;
}

/** Where the map starts when no link or saved view says otherwise: the whole world. */
export const WORLD: View = { lat: 25, lng: 10, zoom: 2 };

/** MapLibre fetches tiles from a worker thread, which needs an absolute address. */
export const apiBase = () => (BASE.startsWith("/") ? location.origin + BASE : BASE);

/** `version` goes in the query string so a refresh is never answered from an old cache entry. */
const withVersion = (url: string, version?: number | string) => (version === undefined ? url : `${url}?v=${encodeURIComponent(String(version))}`);

export const parcelTiles = (version?: number | string) => withVersion(`${apiBase()}/tiles/{z}/{x}/{y}.mvt`, version);
export const boundaryTiles = (version?: number | string) => withVersion(`${apiBase()}/boundaries/{z}/{x}/{y}.mvt`, version);

/** One parcel by its grid position: rarity, model and owner (with the owner's name). */
export const parcelUrl = (x: number, y: number) => `${apiBase()}/parcels/${x}_${y}.json`;
export const leaderboardUrl = (page: number) => `${apiBase()}/leaderboard/global/${page}.json`;
export const statusUrl = () => `${apiBase()}/status.json`;

const clamp = (n: number, lo: number, hi: number) => Math.min(Math.max(n, lo), hi);

/** The view named in the address bar (?lat=&lng=&z=), so a place can be shared. Null when it names none. */
export function viewFromUrl(search: string): View | null {
  const params = new URLSearchParams(search);
  const lat = Number(params.get("lat"));
  const lng = Number(params.get("lng"));
  if (params.get("lat") === null || params.get("lng") === null || !Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 85 || Math.abs(lng) > 180) return null;
  const zoom = Number(params.get("z"));
  return { lat, lng, zoom: Number.isFinite(zoom) && params.get("z") !== null ? clamp(zoom, MIN_ZOOM, MAX_ZOOM) : LOCATED_ZOOM };
}

const VIEW_KEY = "ae-map-view";

/** The view the visitor left the map at last time. */
export function savedView(): View | null {
  try {
    const raw = JSON.parse(localStorage.getItem(VIEW_KEY) ?? "null") as Partial<View> | null;
    if (!raw) return null;
    const { lat, lng, zoom } = raw;
    return [lat, lng, zoom].every((n) => typeof n === "number" && Number.isFinite(n)) ? { lat: lat!, lng: lng!, zoom: clamp(zoom!, MIN_ZOOM, MAX_ZOOM) } : null;
  } catch {
    return null;
  }
}

export function saveView(view: View): void {
  try {
    localStorage.setItem(VIEW_KEY, JSON.stringify(view));
  } catch {
    // Storage blocked: the map just starts from the world next time.
  }
}

/** One owner's public name and land, read live when it is not stored (or is over a day old). */
export const ownerUrl = (id: string) => `${apiBase()}/owner/${encodeURIComponent(id.toLowerCase())}.json`;
/** One player's public name and land, from the bundle of players whose ids start the same way (the fallback). */
export const playerUrl = (id: string) => `${apiBase()}/players/${encodeURIComponent(id.slice(0, 2).toLowerCase())}.json`;
