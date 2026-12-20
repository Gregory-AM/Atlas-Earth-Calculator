/**
 * Reads the attributes of Atlas Earth's parcel vector tiles. Only attributes are read: the tile itself is stored and
 * served byte for byte, so its geometry is never touched.
 *
 * A parcel carries `x`, `y` (the parcel grid at zoom 22, so 256 parcels span one zoom-14 tile), `rarity` (0 common ..
 * 3 legendary), `owner` (a player id, or empty) and `model`.
 */
import type { ParcelRow } from "./store";

type Value = string | number | boolean;

export const PARCELS_PER_TILE = 256;

/** A minimal protobuf reader: just what a vector tile's layers, keys, values and feature tags need. */
class Reader {
  pos: number;
  constructor(
    private bytes: Uint8Array,
    start = 0,
    private end = bytes.length,
  ) {
    this.pos = start;
  }
  get done() {
    return this.pos >= this.end;
  }
  private need(count: number) {
    if (this.pos + count > this.end) throw new Error("Unreadable tile.");
  }
  varint(): number {
    let result = 0;
    let scale = 1;
    for (;;) {
      if (this.pos >= this.end) throw new Error("Unreadable tile.");
      const byte = this.bytes[this.pos++];
      result += (byte & 0x7f) * scale;
      if (byte < 0x80) return result;
      scale *= 128;
      if (scale > 2 ** 56) throw new Error("Unreadable tile.");
    }
  }
  fields(onField: (num: number, wire: number) => void) {
    while (!this.done) {
      const head = this.varint();
      onField(head >> 3, head & 7);
    }
  }
  sub(): Reader {
    const length = this.varint();
    this.need(length);
    const reader = new Reader(this.bytes, this.pos, this.pos + length);
    this.pos += length;
    return reader;
  }
  string(): string {
    const length = this.varint();
    this.need(length);
    const value = new TextDecoder().decode(this.bytes.subarray(this.pos, this.pos + length));
    this.pos += length;
    return value;
  }
  skip(wire: number) {
    if (wire === 0) this.varint();
    else if (wire === 1) this.advance(8);
    else if (wire === 2) this.advance(this.varint());
    else if (wire === 5) this.advance(4);
    else throw new Error("Unreadable tile.");
  }
  private advance(count: number) {
    this.need(count);
    this.pos += count;
  }
  private view(size: number) {
    this.need(size);
    const view = new DataView(this.bytes.buffer, this.bytes.byteOffset + this.pos, size);
    this.pos += size;
    return view;
  }
  float = () => this.view(4).getFloat32(0, true);
  double = () => this.view(8).getFloat64(0, true);
}

/** The feature property bags of every layer called `layer` in a vector tile. Throws if the bytes are not a readable tile. */
export function readLayer(bytes: Uint8Array, layerName: string): Record<string, Value>[] {
  const out: Record<string, Value>[] = [];
  const tile = new Reader(bytes);
  tile.fields((num, wire) => {
    if (num !== 3 || wire !== 2) return tile.skip(wire);
    const layer = tile.sub();
    let name = "";
    const keys: string[] = [];
    const values: Value[] = [];
    const tagLists: number[][] = [];
    layer.fields((field, kind) => {
      if (field === 1 && kind === 2) name = layer.string();
      else if (field === 3 && kind === 2) keys.push(layer.string());
      else if (field === 4 && kind === 2) {
        const box = layer.sub();
        let value: Value = "";
        box.fields((f, k) => {
          if (f === 1 && k === 2) value = box.string();
          else if (f === 2 && k === 5) value = box.float();
          else if (f === 3 && k === 1) value = box.double();
          else if ((f === 4 || f === 5 || f === 7) && k === 0) {
            const n = box.varint();
            value = f === 7 ? n !== 0 : n;
          } else if (f === 6 && k === 0) {
            const n = box.varint();
            value = n % 2 ? -(n + 1) / 2 : n / 2;
          } else box.skip(k);
        });
        values.push(value);
      } else if (field === 2 && kind === 2) {
        const feature = layer.sub();
        let tags: number[] = [];
        feature.fields((f, k) => {
          if (f === 2 && k === 2) {
            const packed = feature.sub();
            tags = [];
            while (!packed.done) tags.push(packed.varint());
          } else feature.skip(k);
        });
        tagLists.push(tags);
      } else layer.skip(kind);
    });
    if (name !== layerName) return;
    for (const tags of tagLists) {
      const props: Record<string, Value> = {};
      for (let i = 0; i + 1 < tags.length; i += 2) {
        const key = keys[tags[i]];
        if (key !== undefined && tags[i + 1] < values.length) props[key] = values[tags[i + 1]];
      }
      out.push(props);
    }
  });
  return out;
}

/**
 * The parcels that belong to zoom-14 tile (tx, ty). Atlas Earth's tiles carry a thin buffer of parcels that belong to the
 * neighbouring tile; those are left out (the neighbour holds them). Throws when a parcel lacks x, y or a valid rarity, so
 * a tile that is not what we expect is rejected instead of stored.
 */
export function parcelsOfTile(bytes: Uint8Array, tx: number, ty: number): ParcelRow[] {
  const parcels: ParcelRow[] = [];
  for (const props of readLayer(bytes, "parcels")) {
    const { x, y, rarity } = props;
    if (typeof x !== "number" || typeof y !== "number" || !Number.isInteger(x) || !Number.isInteger(y)) throw new Error("A parcel has no position.");
    if (typeof rarity !== "number" || !Number.isInteger(rarity) || rarity < 0 || rarity > 3) throw new Error("A parcel has an unknown rarity.");
    if (Math.floor(x / PARCELS_PER_TILE) !== tx || Math.floor(y / PARCELS_PER_TILE) !== ty) continue;
    const owner = typeof props.owner === "string" && props.owner ? props.owner : null;
    const model = props.model === undefined || props.model === "" ? null : String(props.model);
    parcels.push({ x, y, rarity, owner, model });
  }
  return parcels;
}
