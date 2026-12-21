/**
 * Grows the collected map across the United States, a little at a time. `npm run map:crawl`
 *
 *   npm run map:crawl -- --minutes 90            work for up to 90 minutes, then stop (default 60)
 *   npm run map:crawl -- --concurrency 4 --names 1500
 *
 * Seeds (big cities, plus a coarse grid across the lower 48) each grow outward one square ring of zoom-14 tiles at a time,
 * all seeds in step, so dense places are filled first. A seed stops growing after three rings in a row with no parcels. The
 * state is saved in the database, so every run carries on where the last stopped. It stops by itself if Atlas Earth starts
 * refusing requests, or when the session expires. It reads only what a signed-in player's own map reads, at a gentle pace.
 */
import { openBackend } from "../server/backend";
import { collect, TILE_ZOOM, tileAt, type Target } from "../server/collector";

const args = process.argv.slice(2);
const value = (flag: string, fallback: number) => (args.includes(flag) ? Number(args[args.indexOf(flag) + 1]) : fallback);
const MINUTES = value("--minutes", 60);
const CONCURRENCY = value("--concurrency", 4);
const NAMES = value("--names", 1500);
const QUIET_RINGS = 3;
const SEEDS_PER_BATCH = 60;

/** Big US cities and metro centres, biggest first: [lat, lng]. */
const CITIES: [number, number][] = [
  [40.7128, -74.006], [34.0522, -118.2437], [41.8781, -87.6298], [29.7604, -95.3698], [33.4484, -112.074], [39.9526, -75.1652], [29.4241, -98.4936], [32.7157, -117.1611],
  [32.7767, -96.797], [37.3382, -121.8863], [30.2672, -97.7431], [30.3322, -81.6557], [32.7555, -97.3308], [39.9612, -82.9988], [35.2271, -80.8431], [37.7749, -122.4194],
  [39.7684, -86.1581], [47.6062, -122.3321], [39.7392, -104.9903], [38.9072, -77.0369], [36.1627, -86.7816], [35.4676, -97.5164], [31.7619, -106.485], [42.3601, -71.0589],
  [36.1699, -115.1398], [35.1495, -90.049], [38.2527, -85.7585], [45.5152, -122.6784], [43.0389, -87.9065], [35.0844, -106.6504], [32.2226, -110.9747], [36.7378, -119.7871],
  [38.5816, -121.4944], [39.0997, -94.5786], [33.749, -84.388], [41.2565, -95.9345], [38.8339, -104.8214], [35.7796, -78.6382], [25.7617, -80.1918], [27.9506, -82.4572],
  [28.5383, -81.3792], [41.4993, -81.6944], [40.4406, -79.9959], [39.1031, -84.512], [44.9778, -93.265], [38.627, -90.1994], [29.9511, -90.0715], [30.4515, -91.1871],
  [36.8508, -76.2859], [37.5407, -77.436], [33.5207, -86.8025], [35.9606, -83.9207], [36.0726, -79.792], [34.8526, -82.394], [32.0809, -81.0912], [32.3668, -86.3],
  [30.6954, -88.0399], [34.7465, -92.2896], [41.5868, -93.625], [43.0481, -76.1474], [42.8864, -78.8784], [43.1566, -77.6088], [42.6526, -73.7562], [41.7658, -72.6734],
  [41.824, -71.4128], [40.7357, -74.1724], [39.2904, -76.6122], [39.7391, -75.5398], [40.0379, -76.3055], [40.6084, -75.4902], [42.3314, -83.0458], [42.9634, -85.6681],
  [43.6150, -116.2023], [40.7608, -111.891], [46.8772, -96.7898], [44.0805, -103.231], [43.5446, -96.7311], [41.1400, -104.8202], [45.7833, -108.5007], [46.8721, -113.994],
  [35.2220, -101.8313], [33.5779, -101.8552], [31.9973, -102.0779], [27.8006, -97.3964], [26.2034, -98.23], [25.9017, -97.4975], [32.5252, -93.7502], [30.2241, -92.0198],
  [33.9137, -98.4934], [36.1540, -95.9928], [37.6872, -97.3301], [39.0473, -95.6752], [34.2257, -77.9447], [33.6891, -78.8867], [32.8, -79.9], [28.0395, -81.9498],
  [26.7153, -80.0534], [26.1224, -80.1373], [27.3364, -82.5307], [30.4383, -84.2807], [29.6516, -82.3248], [28.0836, -80.6081], [35.6870, -105.9378], [33.4152, -111.8315],
  [33.4942, -111.9261], [34.0007, -81.0348], [37.0299, -76.3452], [38.0293, -78.4767], [37.2710, -79.9414], [39.6295, -79.9559], [38.3498, -81.6326], [37.9716, -87.5711],
  [38.0406, -84.5037], [35.0456, -85.3097], [34.7304, -86.5861], [33.2098, -87.5692], [32.4610, -84.9877], [33.4735, -82.0105], [30.8327, -83.2785], [31.5785, -84.1557],
  [44.8408, -93.2983], [44.9537, -93.09], [45.0408, -93.2636], [44.7319, -93.2184], [44.9211, -93.4687], [45.1608, -93.2341], [44.8547, -93.4708], [44.6469, -93.2427],
  [33.0198, -96.6989], [32.9126, -96.6389], [32.8140, -96.9489], [29.6911, -95.2091], [29.5844, -95.7611], [33.6846, -117.8265], [33.8366, -117.9143], [34.1478, -118.1445],
  [37.5485, -121.9886], [37.4419, -122.143], [47.6101, -122.2015], [33.7701, -118.1937], [26.0112, -80.1495], [28.6024, -81.2001], [41.9, -87.95], [42.0451, -87.6877],
  [40.7357, -73.9], [40.65, -73.95], [40.9, -73.8], [39.0458, -76.6413], [38.8816, -77.091], [33.9, -84.35], [33.7, -84.2], [35.6, -88.8], [35.50411, -89.81376], [30.5, -97.82], [61.2181, -149.9003], [64.8378, -147.7164], [21.3069, -157.8583], [19.7297, -155.09], [18.4655, -66.1057],
];

interface Seed {
  x: number;
  y: number;
  /** Rings done so far (-1: none yet). */
  r: number;
  /** Rings in a row with no parcels. */
  quiet: number;
  city: boolean;
}

function newSeeds(): Seed[] {
  const seeds: Seed[] = CITIES.map(([lat, lng]) => ({ ...tileAt(lat, lng), r: -1, quiet: 0, city: true }));
  for (let lat = 25; lat <= 49.5; lat += 0.9) for (let lng = -125; lng <= -66.9; lng += 1.1) seeds.push({ ...tileAt(lat, lng), r: -1, quiet: 0, city: false });
  const seen = new Set<string>();
  return seeds.filter((s) => (seen.has(`${s.x}/${s.y}`) ? false : (seen.add(`${s.x}/${s.y}`), true)));
}

/** The square ring of tiles at Chebyshev distance r around a seed (r = 0: the seed's own tile). */
function ring(seed: Seed, r: number): Target[] {
  const out: Target[] = [];
  if (r === 0) return [{ x: seed.x, y: seed.y }];
  for (let d = -r; d <= r; d++) {
    out.push({ x: seed.x + d, y: seed.y - r }, { x: seed.x + d, y: seed.y + r });
    if (d > -r && d < r) out.push({ x: seed.x - r, y: seed.y + d }, { x: seed.x + r, y: seed.y + d });
  }
  return out.filter((t) => t.x >= 0 && t.y >= 0 && t.x < 2 ** TILE_ZOOM && t.y < 2 ** TILE_ZOOM);
}

const { store, session } = openBackend();
const log = (line: string) => console.log(`${new Date().toISOString().slice(11, 19)}  ${line}`);

let seeds: Seed[];
try {
  seeds = JSON.parse(store.getMeta("crawl_seeds") ?? "null") ?? newSeeds();
} catch {
  seeds = newSeeds();
}
const save = () => store.setMeta("crawl_seeds", JSON.stringify(seeds));
const have = (t: Target) => store.db.prepare("SELECT parcel_count AS n FROM tiles WHERE kind = 'parcels' AND z = ? AND x = ? AND y = ?").get(TILE_ZOOM, t.x, t.y);

const deadline = Date.now() + MINUTES * 60_000;
let reads = 0;
let stop = "";
while (!stop) {
  if (Date.now() > deadline) stop = "time budget used";
  const active = seeds.filter((s) => s.quiet < QUIET_RINGS && ring(s, s.r + 1).length > 0).sort((a, b) => a.r - b.r || Number(b.city) - Number(a.city));
  if (!active.length) stop = stop || "every seed has finished growing";
  if (stop) break;
  const batch = active.slice(0, SEEDS_PER_BATCH);
  const wanted = new Map<string, Target>();
  for (const s of batch) for (const t of ring(s, s.r + 1)) if (!have(t)) wanted.set(`${t.x}/${t.y}`, t);
  if (wanted.size) {
    const summary = await collect(store, session, { tiles: [...wanted.values()], boundaries: false, names: 0, concurrency: CONCURRENCY });
    reads += summary.requested;
    log(`batch: ${summary.requested} tiles (${summary.stored} with parcels, ${summary.empty} empty, ${summary.retried} retried); ring ${batch[0].r + 1}, ${active.length} seeds growing`);
    if (summary.state === "paused") stop = `session unavailable (${summary.reason})`;
    else if (summary.state === "busy") stop = "another collection job is running";
    else if (summary.retried > Math.max(5, summary.requested * 0.2)) stop = "Atlas Earth is refusing too many requests, backing off";
  }
  // A seed grows only if its whole next ring is now stored; otherwise it is retried on the next run.
  for (const s of batch) {
    const tiles = ring(s, s.r + 1);
    const rows = tiles.map(have);
    if (rows.some((r) => !r)) continue;
    const parcels = rows.reduce((n, r) => n + Number(r!.n ?? 0), 0);
    s.r += 1;
    s.quiet = parcels > 0 ? 0 : s.quiet + 1;
  }
  save();
}
save();

// Outlines for the places now covered, then names for new owners.
const wanted: { kind: "boundaries"; z: number; x: number; y: number }[] = [];
const queued = new Set<string>();
const add = (z: number, x: number, y: number) => {
  const key = `${z}/${x}/${y}`;
  if (queued.has(key) || store.getTile("boundaries", z, x, y)) return;
  queued.add(key);
  wanted.push({ kind: "boundaries", z, x, y });
};
for (let x = 0; x < 8; x++) for (let y = 0; y < 8; y++) add(3, x, y);
for (const r of store.db.prepare("SELECT x, y FROM tiles WHERE kind = 'parcels' AND z = ? AND parcel_count > 0").all(TILE_ZOOM)) {
  add(6, Number(r.x) >> 8, Number(r.y) >> 8);
  add(11, Number(r.x) >> 3, Number(r.y) >> 3);
}
if (wanted.length && !stop.startsWith("session")) store.enqueue(wanted, false);
const done = await collect(store, session, { resume: true, names: NAMES, concurrency: CONCURRENCY, log });
const c = store.counts();
log(`Stopped: ${stop}. ${reads} tiles read this run. Now ${c.tiles} parcel tiles, ${c.parcels} parcels, ${c.owners} owners. ${seeds.filter((s) => s.quiet >= QUIET_RINGS).length}/${seeds.length} seeds finished. Final step: ${done.state}.`);
store.close();
