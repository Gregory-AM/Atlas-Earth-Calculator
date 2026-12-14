/**
 * Saves Atlas Earth's parcels as static files, so the site shows them to everyone with no sign-in.
 *
 *   npm run parcels:collect                          refresh every tile already in public/parcels/index.json
 *   npm run parcels:collect -- --around 32.78,-96.8  add the area around a point (default radius 2 tiles, about 9 km)
 *   npm run parcels:collect -- --around 32.78,-96.8 --radius 4
 *   npm run parcels:collect -- --bbox west,south,east,north
 *
 * It uses the session saved by the local helper (.env.proxy.local, from `npm run proxy` and Sign in), read here on
 * your own computer; the session never goes into the files. Each zoom-14 tile becomes `{tx}_{ty}.bin`: 3 bytes per parcel
 * (x and y inside the tile, then rarity 0–3), with no owners. Run `npm run build` and deploy afterwards.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { handleMapPlayer } from "../server/map-proxy";
import type { Env } from "../server/http";
import { DATA_ZOOM, tilesInView } from "../src/map/parcels";

const API = "https://app.atlasearth.com/api";
const OUT = "public/parcels";
const TILE_PARCELS = 256; // parcels across one zoom-14 tile (the parcel grid is zoom 22)

type Value = string | number | boolean;

/** A minimal protobuf reader: just what a vector tile's layer, keys, values and feature tags need. */
class Reader {
  pos: number;
  constructor(private bytes: Uint8Array, start = 0, private end = bytes.length) {
    this.pos = start;
  }
  get done() {
    return this.pos >= this.end;
  }
  varint(): number {
    let result = 0;
    let scale = 1;
    for (;;) {
      const byte = this.bytes[this.pos++];
      if (byte === undefined) throw new Error("Unreadable tile.");
      result += (byte & 0x7f) * scale;
      if (byte < 0x80) return result;
      scale *= 128;
    }
  }
  /** Calls `onField` for each field with its number and wire type; the callback reads or skips the value. */
  fields(onField: (num: number, wire: number) => void) {
    while (!this.done) {
      const head = this.varint();
      onField(head >> 3, head & 7);
    }
  }
  /** A length-delimited value as a reader of its own. */
  sub(): Reader {
    const length = this.varint();
    const reader = new Reader(this.bytes, this.pos, this.pos + length);
    this.pos += length;
    return reader;
  }
  string(): string {
    const length = this.varint();
    const text = new TextDecoder().decode(this.bytes.subarray(this.pos, this.pos + length));
    this.pos += length;
    return text;
  }
  skip(wire: number) {
    if (wire === 0) this.varint();
    else if (wire === 1) this.pos += 8;
    else if (wire === 2) {
      const length = this.varint();
      this.pos += length;
    }
    else if (wire === 5) this.pos += 4;
    else throw new Error("Unreadable tile.");
  }
  private view(size: number) {
    const view = new DataView(this.bytes.buffer, this.bytes.byteOffset + this.pos, size);
    this.pos += size;
    return view;
  }
  float = () => this.view(4).getFloat32(0, true);
  double = () => this.view(8).getFloat64(0, true);
}

/** The parcels of one vector tile as plain property bags (geometry is not needed: x and y travel as properties). */
export function readParcels(bytes: Uint8Array): Record<string, Value>[] {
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
    if (name !== "parcels") return;
    for (const tags of tagLists) {
      const props: Record<string, Value> = {};
      for (let i = 0; i + 1 < tags.length; i += 2) props[keys[tags[i]]] = values[tags[i + 1]];
      out.push(props);
    }
  });
  return out;
}

/**
 * A tile as the 3-byte-per-parcel file. Atlas Earth's tiles carry a thin buffer of parcels that belong to the neighbouring
 * tile; those are left out here (the neighbour holds them). Null when a parcel lacks x, y or rarity, so nothing odd is written.
 */
export function encodeTile(tx: number, ty: number, parcels: Record<string, Value>[]): Uint8Array | null {
  const bytes: number[] = [];
  for (const p of parcels) {
    const gx = Number(p.x);
    const gy = Number(p.y);
    const rarity = Number(p.rarity);
    if (![gx, gy, rarity].every(Number.isInteger) || rarity < 0 || rarity > 3) return null;
    const x = gx - tx * TILE_PARCELS;
    const y = gy - ty * TILE_PARCELS;
    if (x < 0 || y < 0 || x >= TILE_PARCELS || y >= TILE_PARCELS) continue;
    bytes.push(x, y, rarity);
  }
  return Uint8Array.from(bytes);
}

/** The parcel's owner, in the same order as encodeTile's parcels: `p` lists the player ids, `o` gives each parcel's index into it (-1: no owner). */
export function encodeOwners(tx: number, ty: number, parcels: Record<string, Value>[]): { p: string[]; o: number[] } {
  const ids: string[] = [];
  const o: number[] = [];
  for (const q of parcels) {
    const x = Number(q.x) - tx * TILE_PARCELS;
    const y = Number(q.y) - ty * TILE_PARCELS;
    if (x < 0 || y < 0 || x >= TILE_PARCELS || y >= TILE_PARCELS) continue;
    const id = typeof q.owner === "string" ? q.owner.trim().toLowerCase() : "";
    if (!id) {
      o.push(-1);
      continue;
    }
    let at = ids.indexOf(id);
    if (at < 0) at = ids.push(id) - 1;
    o.push(at);
  }
  return { p: ids, o };
}

function savedCookie(): string {
  try {
    const line = readFileSync(".env.proxy.local", "utf8").split(/\r?\n/).find((l) => l.startsWith("ATLAS_COOKIE="));
    return line?.slice("ATLAS_COOKIE=".length).trim() ?? "";
  } catch {
    return "";
  }
}

function argument(name: string): string | undefined {
  const at = process.argv.indexOf(`--${name}`);
  return at >= 0 ? process.argv[at + 1] : undefined;
}

async function main() {
  const cookie = savedCookie();
  if (!cookie) throw new Error("No saved Atlas Earth session. Run `npm run proxy`, open the site on localhost and Sign in first.");

  mkdirSync(OUT, { recursive: true });
  let index: { fetchedAt: string; zoom: number; tiles: Record<string, number> };
  try {
    index = JSON.parse(readFileSync(`${OUT}/index.json`, "utf8"));
  } catch {
    index = { fetchedAt: "", zoom: DATA_ZOOM, tiles: {} };
  }

  let wanted: { tx: number; ty: number }[];
  const around = argument("around");
  const bbox = argument("bbox");
  if (around) {
    const [lat, lng] = around.split(",").map(Number);
    const radius = Number(argument("radius") ?? 2);
    if (![lat, lng, radius].every(Number.isFinite)) throw new Error("--around needs lat,lng");
    // A tile is about 2.4 km across at mid latitudes, so a degree of 0.0220 is one tile near the equator; take a generous box.
    const d = 0.022 * radius;
    wanted = tilesInView(lng - d, lat - d, lng + d, lat + d);
  } else if (bbox) {
    const [w, s, e, n] = bbox.split(",").map(Number);
    if (![w, s, e, n].every(Number.isFinite)) throw new Error("--bbox needs west,south,east,north");
    wanted = tilesInView(w, s, e, n);
  } else {
    wanted = Object.keys(index.tiles).map((key) => {
      const [tx, ty] = key.split("_").map(Number);
      return { tx, ty };
    });
  }
  if (!wanted.length) throw new Error("Nothing to collect: give --around or --bbox (there are no saved tiles yet).");
  console.log(`Collecting ${wanted.length} tile(s)…`);

  let saved = 0;
  let empty = 0;
  const owners = new Set<string>();
  for (const { tx, ty } of wanted) {
    const response = await fetch(`${API}/places/tiles/${DATA_ZOOM}/${tx}/${ty}.mvt`, {
      headers: { "x-csrf": "1", accept: "application/vnd.mapbox-vector-tile", cookie },
      redirect: "manual",
    });
    if (response.status === 401 || response.status === 403 || (response.status >= 300 && response.status < 400)) {
      throw new Error("Atlas Earth refused the saved session (it has expired). Sign in again with `npm run proxy`, then rerun. Tiles collected so far were kept.");
    }
    if (response.status === 204 || response.status === 404) {
      empty++;
      continue;
    }
    if (!response.ok) throw new Error(`Atlas Earth answered ${response.status} for tile ${tx}/${ty}.`);
    const parcels = readParcels(new Uint8Array(await response.arrayBuffer()));
    const file = encodeTile(tx, ty, parcels);
    if (!file) throw new Error(`Tile ${tx}/${ty} has parcels in a shape this script does not read (no x, y and rarity). Nothing was written for it.`);
    if (!file.length) {
      empty++;
      continue;
    }
    writeFileSync(`${OUT}/${tx}_${ty}.bin`, file);
    const who = encodeOwners(tx, ty, parcels);
    who.p.forEach((id) => owners.add(id));
    writeFileSync(`${OUT}/${tx}_${ty}.json`, JSON.stringify(who));
    index.tiles[`${tx}_${ty}`] = file.length / 3;
    saved++;
    // Light on Atlas Earth's servers: one tile at a time with a short pause.
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  await savePlayers(owners, cookie);
  index.fetchedAt = new Date().toISOString();
  index.zoom = DATA_ZOOM;
  writeFileSync(`${OUT}/index.json`, JSON.stringify(index));
  console.log(`Saved ${saved} tile(s), ${empty} had no parcels. ${Object.keys(index.tiles).length} covered in all.`);
}

/** Each owner's public name and land, from the same lookup the live map uses, merged into players.json. */
async function savePlayers(ids: Set<string>, cookie: string) {
  let players: Record<string, unknown> = {};
  try {
    players = JSON.parse(readFileSync(`${OUT}/players.json`, "utf8"));
  } catch {
    // The first run: nothing saved yet.
  }
  const env = { ALLOWED_ORIGIN: "http://localhost", PUBLIC_BASE: "http://localhost", ATLAS_API_BASE: API, ATLAS_ME_PATH: "/players/me", ATLAS_COOKIE: cookie, LEADERBOARD_REQUIRES_LOGIN: "false" } as Env;
  // Owners already saved are kept (names rarely change), so an interrupted run resumes where it stopped.
  const todo = [...ids].filter((id) => !(id in players));
  console.log(`Looking up ${todo.length} new owner(s) (${ids.size - todo.length} already saved)…`);
  let done = 0;
  const save = () => writeFileSync(`${OUT}/players.json`, JSON.stringify(players));
  const worker = async () => {
    for (let id = todo.pop(); id; id = todo.pop()) {
      const reply = await handleMapPlayer(new Request(`http://localhost/map/players/${id}`), env);
      if (reply.ok) players[id] = await reply.json();
      done++;
      if (done % 50 === 0) {
        console.log(`  ${done} looked up`);
        save();
      }
    }
  };
  // Four at a time: quick, but still gentle on Atlas Earth.
  await Promise.all([worker(), worker(), worker(), worker()]);
  save();
}

// Only run when started directly, so the checks can import the readers.
if (process.argv[1] && /collect-parcels/.test(process.argv[1])) {
  main().catch((error: Error) => {
    console.error(error.message);
    process.exit(1);
  });
}
