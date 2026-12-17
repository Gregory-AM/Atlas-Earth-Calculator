/**
 * The map's settings. The parcel grid is plain arithmetic (see ./grid.ts), so it needs no server.
 * Where parcels are taken, their rarity and their owner are game data, read through the proxy
 * (server/map-proxy.ts), because Atlas Earth's tiles need its credentials.
 */
import { API_BASE } from "../leaderboard/client";

export const MIN_ZOOM = 2;
export const MAX_ZOOM = 20;

/** The grid is drawn from here in, where a parcel is wide enough on screen to tell apart. */
export const GRID_MIN_ZOOM = 17;

export interface View {
  lat: number;
  lng: number;
  zoom: number;
}

/** Where the map is while it waits to learn where the player is: the whole world, not any one town. */
export const WORLD: View = { lat: 25, lng: 10, zoom: 2 };

/** How close to fly in once the player's position is known: a few streets, parcels clearly visible. */
export const LOCATED_ZOOM = 17;

const parse = (lat: number, lng: number, zoom: number | null): View | null => {
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 85 || Math.abs(lng) > 180) return null;
  return { lat, lng, zoom: zoom !== null && Number.isFinite(zoom) ? Math.min(Math.max(zoom, MIN_ZOOM), MAX_ZOOM) : LOCATED_ZOOM };
};

/** The view in the address bar, so a place can be shared. Null when the address names no place. */
export function viewFromUrl(search: string): View | null {
  const params = new URLSearchParams(search);
  const latRaw = params.get("lat");
  const lngRaw = params.get("lng");
  if (latRaw === null || lngRaw === null) return null;
  const zoomRaw = params.get("z");
  return parse(Number(latRaw), Number(lngRaw), zoomRaw === null ? null : Number(zoomRaw));
}

const VIEW_KEY = "ae-map-view";

/** The last view the player left the map at, for when their position is not available. */
export function savedView(): View | null {
  try {
    const raw = JSON.parse(localStorage.getItem(VIEW_KEY) ?? "null") as Partial<View> | null;
    return raw ? parse(Number(raw.lat), Number(raw.lng), Number(raw.zoom)) : null;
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

/**
 * True when the map reads every parcel live through a proxy, anywhere. The parcels saved in `public/parcels` (see
 * scripts/collect-parcels.ts) are then the backup: they show while live parcels are paused, which on a shared-session site
 * happens whenever the owner's Atlas Earth session has expired. With no proxy the saved parcels are all there is.
 */
export const tilesAvailable = Boolean(API_BASE);

/** Atlas Earth publishes parcels at one zoom only: tiles are fetched at 14 and drawn from there in. */
export const TILE_ZOOM = 14;

/** How often an open map loads its live tiles again, so parcels bought since the last load appear. */
export const REFRESH_MS = 60_000;

/** The proxy's base address for browser and worker requests. Empty when no proxy is configured. */
function absoluteBase(): string {
  return (API_BASE?.startsWith("/") ? location.origin + API_BASE : API_BASE) ?? "";
}

/** The game's boundary tiles: countries at zoom 3, states at 6, cities at 11 (the same levels its own map uses). */
export const BOUNDARY_ZOOMS = { low: 3, medium: 6, high: 11 } as const;

/** The live tile template. A version adds a query string so a refresh is never served from an old cache entry. */
export function tileTemplate(version?: number | string): string {
  // MapLibre fetches tiles from a worker, which needs an absolute address.
  const url = `${absoluteBase()}/map/tiles/{z}/{x}/{y}.mvt`;
  return version === undefined ? url : `${url}?v=${encodeURIComponent(String(version))}`;
}

/** Atlas Earth's country/state/city boundary tiles, the same `/earth-places` tiles the game's map draws at low zooms. */
export function boundaryTileTemplate(version?: number | string): string {
  const url = `${absoluteBase()}/map/boundaries/{z}/{x}/{y}.mvt`;
  return version === undefined ? url : `${url}?v=${encodeURIComponent(String(version))}`;
}

/** The signed-in player's own id (from the proxy), so the map can outline the parcels they own. */
export function mapMeUrl(): string {
  return `${absoluteBase()}/map/me`;
}

/** The public name of one player, by id. Empty when no proxy is configured. `fresh` skips the proxy's cache. */
export function playerUrl(id: string, fresh = false): string {
  if (!API_BASE) return "";
  return `${absoluteBase()}/map/players/${encodeURIComponent(id)}${fresh ? "?fresh=1" : ""}`;
}
