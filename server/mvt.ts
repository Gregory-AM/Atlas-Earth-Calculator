/**
 * Removes properties from a Mapbox Vector Tile without decoding the geometry.
 *
 * Atlas Earth's parcel tiles carry an `owner` player id on every parcel. The public map only needs where
 * parcels are and their rarity, so the proxy drops `owner` before a tile leaves the server. The tile is
 * rewritten at the protobuf level: for each layer the dropped keys are removed, and so are any values
 * that only they used (otherwise the ids would still sit in the tile's value table). Everything else
 * (geometry, ids, other properties, unknown fields) is copied byte for byte.
 *
 * Anything this can't parse throws, so the caller must fail closed and never send the original tile.
 */

type Field = { num: number; wire: number; value: number; bytes: Uint8Array };

function readVarint(buf: Uint8Array, at: { p: number }): number {
  let result = 0;
  let scale = 1;
  for (let i = 0; i < 10; i++) {
    if (at.p >= buf.length) throw new Error("mvt: truncated varint");
    const byte = buf[at.p++];
    result += (byte & 0x7f) * scale;
    if (!(byte & 0x80)) return result;
    scale *= 128;
  }
  throw new Error("mvt: varint too long");
}

function writeVarint(out: number[], value: number): void {
  let v = value;
  while (v >= 128) {
    out.push((v % 128) | 0x80);
    v = Math.floor(v / 128);
  }
  out.push(v);
}

function parse(buf: Uint8Array): Field[] {
  const at = { p: 0 };
  const fields: Field[] = [];
  while (at.p < buf.length) {
    const tag = readVarint(buf, at);
    const num = Math.floor(tag / 8);
    const wire = tag % 8;
    if (num === 0) throw new Error("mvt: bad field number");
    if (wire === 0) {
      fields.push({ num, wire, value: readVarint(buf, at), bytes: buf });
    } else if (wire === 2) {
      const len = readVarint(buf, at);
      if (at.p + len > buf.length) throw new Error("mvt: truncated field");
      fields.push({ num, wire, value: 0, bytes: buf.subarray(at.p, at.p + len) });
      at.p += len;
    } else if (wire === 1 || wire === 5) {
      const len = wire === 1 ? 8 : 4;
      if (at.p + len > buf.length) throw new Error("mvt: truncated field");
      fields.push({ num, wire, value: 0, bytes: buf.subarray(at.p, at.p + len) });
      at.p += len;
    } else {
      throw new Error(`mvt: unsupported wire type ${wire}`);
    }
  }
  return fields;
}

function emit(out: number[], f: Field, bytes = f.bytes): void {
  writeVarint(out, f.num * 8 + f.wire);
  if (f.wire === 0) writeVarint(out, f.value);
  else {
    if (f.wire === 2) writeVarint(out, bytes.length);
    for (const b of bytes) out.push(b);
  }
}

function packedVarints(bytes: Uint8Array): number[] {
  const at = { p: 0 };
  const list: number[] = [];
  while (at.p < bytes.length) list.push(readVarint(bytes, at));
  return list;
}

// Tile: layers = 3. Layer: name = 1, features = 2, keys = 3, values = 4. Feature: tags = 2.
function stripLayer(layer: Uint8Array, drop: Set<string>): Uint8Array {
  const fields = parse(layer);
  const decoder = new TextDecoder();
  const keys = fields.filter((f) => f.num === 3 && f.wire === 2).map((f) => decoder.decode(f.bytes));
  if (!keys.some((k) => drop.has(k))) return layer;

  const keyMap = new Map<number, number>();
  keys.forEach((k, i) => {
    if (!drop.has(k)) keyMap.set(i, keyMap.size);
  });

  // Pass 1: which values do the kept keys still use?
  const usedValues = new Set<number>();
  const featureTags = new Map<Field, number[]>();
  for (const f of fields) {
    if (f.num !== 2 || f.wire !== 2) continue;
    const tags: number[] = [];
    for (const g of parse(f.bytes)) if (g.num === 2 && g.wire === 2) tags.push(...packedVarints(g.bytes));
    if (tags.length % 2) throw new Error("mvt: odd tag count");
    for (let i = 0; i < tags.length; i += 2) if (keyMap.has(tags[i])) usedValues.add(tags[i + 1]);
    featureTags.set(f, tags);
  }
  const valueMap = new Map<number, number>();
  [...usedValues].sort((a, b) => a - b).forEach((v, i) => valueMap.set(v, i));

  // Pass 2: write the layer back out in its original order.
  const out: number[] = [];
  let keyIndex = 0;
  let valueIndex = 0;
  for (const f of fields) {
    if (f.num === 3 && f.wire === 2) {
      if (keyMap.has(keyIndex++)) emit(out, f);
    } else if (f.num === 4 && f.wire === 2) {
      if (valueMap.has(valueIndex++)) emit(out, f);
    } else if (f.num === 2 && f.wire === 2) {
      const tags = featureTags.get(f) ?? [];
      const kept: number[] = [];
      for (let i = 0; i < tags.length; i += 2) {
        const k = keyMap.get(tags[i]);
        if (k !== undefined) kept.push(k, valueMap.get(tags[i + 1]) as number);
      }
      const feature: number[] = [];
      for (const g of parse(f.bytes)) {
        if (g.num !== 2 || g.wire !== 2) emit(feature, g);
        else if (kept.length) {
          const packed: number[] = [];
          for (const n of kept) writeVarint(packed, n);
          emit(feature, g, Uint8Array.from(packed));
        }
      }
      emit(out, f, Uint8Array.from(feature));
    } else emit(out, f);
  }
  return Uint8Array.from(out);
}

/** Returns the tile without the given property names. Throws if the tile is not a well-formed vector tile. */
export function stripProperties(tile: Uint8Array, names: string[]): Uint8Array {
  const drop = new Set(names);
  const out: number[] = [];
  for (const f of parse(tile)) {
    if (f.num === 3 && f.wire === 2) emit(out, f, stripLayer(f.bytes, drop));
    else emit(out, f);
  }
  return Uint8Array.from(out);
}
