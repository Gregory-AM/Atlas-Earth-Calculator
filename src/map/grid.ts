import type { FeatureCollection, MultiLineString } from "geojson";

/**
 * Atlas Earth's parcels sit on a fixed global grid: a parcel's x and y are standard web-map tile
 * numbers at zoom 22 (checked against the corners of real parcel polygons). That makes the grid pure
 * arithmetic, so the map can draw it anywhere without asking Atlas Earth for anything.
 */
export const GRID_ZOOM = 22;
const CELLS = 2 ** GRID_ZOOM;

export interface Parcel {
  x: number;
  y: number;
}
export interface Bounds {
  west: number;
  south: number;
  east: number;
  north: number;
}

export const lngOfX = (x: number): number => (x / CELLS) * 360 - 180;
export const latOfY = (y: number): number => (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / CELLS))) * 180) / Math.PI;

/** The parcel that contains a point. */
export function parcelAt(lng: number, lat: number): Parcel {
  const sin = Math.sin((Math.min(Math.max(lat, -85.0511), 85.0511) * Math.PI) / 180);
  const x = Math.floor(((lng + 180) / 360) * CELLS);
  const y = Math.floor((0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * CELLS);
  return { x: Math.min(Math.max(x, 0), CELLS - 1), y: Math.min(Math.max(y, 0), CELLS - 1) };
}

/** A parcel's four corners as a closed GeoJSON ring (west to east along the top). */
export function parcelRing(p: Parcel): [number, number][] {
  const w = lngOfX(p.x);
  const e = lngOfX(p.x + 1);
  const n = latOfY(p.y);
  const s = latOfY(p.y + 1);
  return [[w, n], [e, n], [e, s], [w, s], [w, n]];
}

export function parcelCenter(p: Parcel): { lng: number; lat: number } {
  return { lng: (lngOfX(p.x) + lngOfX(p.x + 1)) / 2, lat: (latOfY(p.y) + latOfY(p.y + 1)) / 2 };
}

export interface OwnedParcel {
  x: number;
  y: number;
  /** The owner's player id, or null when nobody owns the parcel. */
  owner: string | null;
}

/**
 * Lines between neighbouring parcels that belong to different owners, so each owner's land reads as one group.
 * Parcels with no owner count as their own group, and an edge with no parcel on the other side is left out.
 */
export function ownerBoundaries(parcels: OwnedParcel[]): FeatureCollection<MultiLineString> {
  const cells = new Map<string, string | null>();
  for (const p of parcels) cells.set(`${p.x},${p.y}`, p.owner);
  const lines: [number, number][][] = [];
  for (const [key, owner] of cells) {
    const comma = key.indexOf(",");
    const x = Number(key.slice(0, comma));
    const y = Number(key.slice(comma + 1));
    // Only the east and south neighbours are checked: every shared edge is seen once, with its north or west cell.
    const east = cells.get(`${x + 1},${y}`);
    if (east !== undefined && east !== owner) lines.push([[lngOfX(x + 1), latOfY(y)], [lngOfX(x + 1), latOfY(y + 1)]]);
    const south = cells.get(`${x},${y + 1}`);
    if (south !== undefined && south !== owner) lines.push([[lngOfX(x), latOfY(y + 1)], [lngOfX(x + 1), latOfY(y + 1)]]);
  }
  return {
    type: "FeatureCollection",
    features: lines.length ? [{ type: "Feature", properties: {}, geometry: { type: "MultiLineString", coordinates: lines } }] : [],
  };
}

/** Grid lines for every parcel edge inside the view, or null when there would be too many to draw. */
export function gridLines(view: Bounds, maxLines = 400): FeatureCollection<MultiLineString> | null {
  const a = parcelAt(view.west, view.north);
  const b = parcelAt(view.east, view.south);
  const columns = b.x - a.x + 2;
  const rows = b.y - a.y + 2;
  if (columns + rows > maxLines) return null;
  const west = lngOfX(a.x);
  const east = lngOfX(b.x + 1);
  const north = latOfY(a.y);
  const south = latOfY(b.y + 1);
  const vertical: [number, number][][] = [];
  for (let x = a.x; x <= b.x + 1; x++) vertical.push([[lngOfX(x), north], [lngOfX(x), south]]);
  const horizontal: [number, number][][] = [];
  for (let y = a.y; y <= b.y + 1; y++) horizontal.push([[west, latOfY(y)], [east, latOfY(y)]]);
  return { type: "FeatureCollection", features: [{ type: "Feature", properties: {}, geometry: { type: "MultiLineString", coordinates: [...vertical, ...horizontal] } }] };
}
