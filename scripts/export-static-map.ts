/**
 * Writes the collected map data as plain static files, so the site serves the map with no Worker, no database and no session.
 * `npm run map:export`
 *
 *   public/map-data/tiles/14/{x}/{y}.mvt          parcel tiles, exactly as Atlas Earth sent them
 *   public/map-data/boundaries/{z}/{x}/{y}.mvt    country / state / city outlines
 *   public/map-data/players/{id}.json             the public name and land of each parcel owner
 *   public/map-data/leaderboard/{scope}/{slugs}/{page}.json   saved leaderboard pages
 *   public/map-data/status.json                   when this was collected
 *
 * Reads the local database only (`.data/`, filled by `npm run parcels:collect` after `npm run session:login`). It never calls Atlas
 * Earth and writes no credential. Cloudflare Pages takes up to 20,000 files per deploy, so the export stops with an error before
 * it passes that.
 */
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { openBackend } from "../server/backend";

const OUT = join(process.cwd(), "public", "map-data");
const FILE_LIMIT = 20_000;
let files = 0;

function write(path: string, body: Uint8Array | string): void {
  const full = join(OUT, path);
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, body);
  files += 1;
}

const { store } = openBackend();
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

let parcelTiles = 0;
for (const t of store.allTiles("parcels")) if (t.body) (write(`tiles/${t.z}/${t.x}/${t.y}.mvt`, t.body), (parcelTiles += 1));
let boundaryTiles = 0;
for (const t of store.allTiles("boundaries")) if (t.body) (write(`boundaries/${t.z}/${t.x}/${t.y}.mvt`, t.body), (boundaryTiles += 1));

let players = 0;
for (const id of store.namedOwners()) {
  const p = store.getPlayer(id);
  if (!p) continue;
  write(`players/${id}.json`, JSON.stringify({ id: p.id, name: p.name, avatarUrl: p.avatarUrl, parcels: p.parcels, rarities: p.rarities, badges: p.badges, accrued: p.accrued, asOf: new Date(p.fetchedAt).toISOString() }));
  players += 1;
}

let boards = 0;
for (const b of store.allBoards()) {
  if (!/^[a-z0-9\-/]+$/.test(b.key)) continue; // keys are `scope/slug/.../page`
  write(`leaderboard/${b.key.split("/").filter(Boolean).join("/")}.json`, b.body);
  boards += 1;
}
if (!store.allBoards().some((b) => b.key === "global//1")) {
  // No live Global board saved: the biggest owners among the parcels collected stand in for it.
  for (let page = 1; page <= 20; page += 1) {
    const rows = store.topOwners(26, (page - 1) * 25);
    if (!rows.length) break;
    write(
      `leaderboard/global/${page}.json`,
      JSON.stringify({ scope: "global", place: {}, page, pageSize: 25, entries: rows.slice(0, 25).map((r, i) => ({ rank: (page - 1) * 25 + i + 1, playerId: r.playerId, name: r.name ?? "Unknown player", title: null, region: null, parcels: r.parcels, avatarUrl: r.avatarUrl })), hasMore: rows.length > 25 && page < 20, updatedAt: store.getMeta("last_partial_sync") ?? new Date().toISOString(), source: "snapshot" }),
    );
    boards += 1;
  }
}

const counts = store.counts();
write("status.json", JSON.stringify({ lastSync: store.getMeta("last_sync"), lastPartialSync: store.getMeta("last_partial_sync"), exportedAt: new Date().toISOString(), ...counts, files: files + 1 }));
store.close();

console.log(`Wrote ${files} files to public/map-data: ${parcelTiles} parcel tiles (${counts.parcels} parcels), ${boundaryTiles} boundary tiles, ${players} players, ${boards} leaderboard pages.`);
if (files > FILE_LIMIT) {
  console.error(`That is over Cloudflare Pages' ${FILE_LIMIT} files per deploy. Collect a smaller area.`);
  process.exit(1);
}
