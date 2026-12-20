/**
 * A parcel tile drawn from stored parcel rows, for areas whose original tile was never collected (data imported from an
 * older save, which kept attributes only). Atlas Earth's parcels are an exact grid (zoom 22, so 256 across one zoom-14 tile),
 * so each parcel is a square on that grid; nothing is estimated. A tile collected from Atlas Earth replaces this and is
 * served unchanged.
 */
import type { ParcelRow } from "./store";

const EXTENT = 4096;
const CELL = EXTENT / 256; // 16 units per parcel

const varint = (n: number, out: number[]) => {
  while (n > 127) {
    out.push((n & 127) | 128);
    n = Math.floor(n / 128);
  }
  out.push(n);
};
const zigzag = (n: number) => (n << 1) ^ (n >> 31);
const bytes = (num: number, payload: number[]) => {
  const out: number[] = [num * 8 + 2];
  varint(payload.length, out);
  return out.concat(payload);
};
const utf8 = (s: string) => [...new TextEncoder().encode(s)];

/** The vector tile for zoom-14 tile (tx, ty) holding these parcels (those that belong to it). */
export function drawParcelTile(tx: number, ty: number, parcels: ParcelRow[]): Uint8Array {
  const keys = ["x", "y", "rarity", "owner", "model"];
  const values: number[][] = [];
  const seen = new Map<string, number>();
  const index = (value: number | string) => {
    const id = `${typeof value}:${value}`;
    const known = seen.get(id);
    if (known !== undefined) return known;
    const payload: number[] = [];
    if (typeof value === "number") {
      payload.push(40); // uint_value
      varint(value, payload);
    } else payload.push(...bytes(1, utf8(value))); // string_value
    values.push(bytes(4, payload));
    seen.set(id, values.length - 1);
    return values.length - 1;
  };

  const features: number[] = [];
  for (const p of parcels) {
    const col = p.x - tx * 256;
    const row = p.y - ty * 256;
    if (col < 0 || col > 255 || row < 0 || row > 255) continue;
    const x0 = col * CELL;
    const y0 = row * CELL;
    const geometry: number[] = [9];
    varint(zigzag(x0), geometry);
    varint(zigzag(y0), geometry);
    geometry.push(26); // LineTo x3
    for (const [dx, dy] of [[CELL, 0], [0, CELL], [-CELL, 0]]) {
      varint(zigzag(dx), geometry);
      varint(zigzag(dy), geometry);
    }
    geometry.push(15); // ClosePath
    const tags: number[] = [];
    const add = (key: number, value: number | string) => tags.push(key, index(value));
    add(0, p.x);
    add(1, p.y);
    add(2, p.rarity);
    add(3, p.owner ?? "");
    add(4, p.model ?? "");
    const tagBytes: number[] = [];
    for (const t of tags) varint(t, tagBytes);
    features.push(...bytes(2, [...bytes(2, tagBytes), 24, 3, ...bytes(4, geometry)]));
  }

  const layer = [...bytes(1, utf8("parcels")), ...features, ...keys.flatMap((k) => bytes(3, utf8(k))), ...values.flat(), 40, ...[EXTENT & 127 | 128, EXTENT >> 7], 120, 2];
  return Uint8Array.from(bytes(3, layer));
}
