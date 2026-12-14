/**
 * The parcels Atlas Earth lists, as static files in `public/parcels/`: for each zoom-14 tile, 3 bytes per
 * parcel (x and y inside the tile, then rarity 0–3). These files hold no owners, so owner names need the live
 * map. `index.json` says which tiles were collected and when; a tile not in it is simply not covered yet.
 */
import type { Feature, FeatureCollection, Polygon } from "geojson";
import { parcelRing } from "./grid";

export const DATA_ZOOM = 14;
const BASE = `${import.meta.env.BASE_URL}parcels/`;

export interface Coverage {
  fetchedAt: string;
  tiles: Record<string, number>;
}

export async function loadCoverage(): Promise<Coverage | null> {
  try {
    const response = await fetch(`${BASE}index.json`);
    if (!response.ok) return null;
    const data = (await response.json()) as Coverage;
    return data && typeof data.tiles === "object" ? data : null;
  } catch {
    return null;
  }
}

/** The zoom-14 tiles a view touches. */
export function tilesInView(west: number, south: number, east: number, north: number): { tx: number; ty: number }[] {
  const n = 2 ** DATA_ZOOM;
  const tx = (lng: number) => Math.min(n - 1, Math.max(0, Math.floor(((lng + 180) / 360) * n)));
  const ty = (lat: number) => {
    const s = Math.sin((Math.min(Math.max(lat, -85.0511), 85.0511) * Math.PI) / 180);
    return Math.min(n - 1, Math.max(0, Math.floor((0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n)));
  };
  const out: { tx: number; ty: number }[] = [];
  for (let x = tx(west); x <= tx(east); x++) for (let y = ty(north); y <= ty(south); y++) out.push({ tx: x, ty: y });
  return out;
}

/** One owner as the collector saved them: the proxy's player answer. */
export interface SavedPlayer {
  name: string | null;
  avatarUrl: string | null;
  parcels: number | null;
  rarities: { common: number; rare: number; epic: number; legendary: number } | null;
  badges: number | null;
  accrued: string | null;
  at: number | null;
}

let players: Promise<Record<string, SavedPlayer>> | undefined;

/** The saved owners, read once. Empty when none were collected. */
export function loadPlayers(): Promise<Record<string, SavedPlayer>> {
  players ??= fetch(`${BASE}players.json`)
    .then((response) => (response.ok ? (response.json() as Promise<Record<string, SavedPlayer>>) : {}))
    .catch(() => ({}));
  return players;
}

/** Which player owns each parcel of a tile, in file order, or null when the owners were not collected. */
async function loadOwners(tx: number, ty: number): Promise<{ p: string[]; o: number[] } | null> {
  try {
    const response = await fetch(`${BASE}${tx}_${ty}.json`);
    return response.ok ? ((await response.json()) as { p: string[]; o: number[] }) : null;
  } catch {
    return null;
  }
}

/** One tile's parcels as polygons, each carrying its rarity and, when collected, its owner's id. */
export async function loadTile(tx: number, ty: number): Promise<Feature<Polygon>[]> {
  const [response, owners] = await Promise.all([fetch(`${BASE}${tx}_${ty}.bin`), loadOwners(tx, ty)]);
  if (!response.ok) return [];
  const bytes = new Uint8Array(await response.arrayBuffer());
  const features: Feature<Polygon>[] = [];
  for (let i = 0; i + 2 < bytes.length; i += 3) {
    const x = tx * 256 + bytes[i];
    const y = ty * 256 + bytes[i + 1];
    const owner = owners && owners.o.length === bytes.length / 3 ? (owners.p[owners.o[i / 3]] ?? "") : "";
    features.push({ type: "Feature", properties: { rarity: bytes[i + 2], x, y, owner }, geometry: { type: "Polygon", coordinates: [parcelRing({ x, y })] } });
  }
  return features;
}

export const EMPTY_PARCELS: FeatureCollection<Polygon> = { type: "FeatureCollection", features: [] };
