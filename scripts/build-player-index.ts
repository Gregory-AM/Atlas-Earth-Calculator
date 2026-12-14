/**
 * Builds public/player-index.json: the names the site can find by search.
 *
 * Atlas Earth finds a player by id only, so a name search needs a list of names. This script reads the boards
 * Atlas Earth publishes (global, every country, every state it knows) and asks for each player's public name.
 * `npm run index:build`
 *
 * The list is not every player: Atlas Earth has no route that lists its players, and the boards show only the top
 * of each place. Names are kept in node_modules/.cache so a second run picks up where the first stopped.
 */
// @ts-expect-error this project has no Node typings; the script runs in Node
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { COUNTRIES, REGIONS } from "../src/leaderboard/places";

const BASE = "https://app.atlasearth.com/api";
const OUT = "public/player-index.json";
const CACHE = "node_modules/.cache";
const IDS_FILE = `${CACHE}/player-ids.json`;
const NAMES_FILE = `${CACHE}/player-names.json`;
/** The upstream limit is a burst limit, not a daily one: a gentle pace keeps every call working. */
const WORKERS = 4;
const PAUSE_MS = 120;
const MAX_PLAYERS = 12000;

const readJson = <T>(path: string): T | null => {
  try {
    return JSON.parse(readFileSync(path, "utf8")) as T;
  } catch {
    return null;
  }
};
const saveJson = (path: string, value: unknown) => {
  try {
    mkdirSync(CACHE, { recursive: true });
    writeFileSync(path, JSON.stringify(value));
  } catch {
    // A missing cache only costs time on the next run.
  }
};

const cookie = (() => {
  try {
    return readFileSync(".env.proxy.local", "utf8").match(/^ATLAS_COOKIE=(.*)$/m)?.[1]?.trim();
  } catch {
    return undefined;
  }
})();
if (!cookie) throw new Error("No cookie. Run `npm run proxy:cookie` first.");

const headers = { "x-csrf": "1", accept: "application/json", cookie } as Record<string, string>;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** One call, retried on a burst limit or a network fault. Null means "no player here". */
async function ask<T>(path: string, tries = 5): Promise<T | null> {
  for (let attempt = 0; attempt < tries; attempt++) {
    try {
      const response = await fetch(`${BASE}${path}`, { headers });
      if (response.status === 204 || response.status === 404) return null;
      if (response.ok) return (await response.json()) as T;
      if (response.status !== 429 && response.status < 500) return null;
    } catch {
      // Network fault: wait and try again.
    }
    await sleep(400 * 2 ** attempt);
  }
  return null;
}

interface Row {
  playerId: string;
}

// ---- the ids on the boards

const cachedIds = readJson<{ at?: number; ids?: string[] }>(IDS_FILE);
const fresh = cachedIds?.at && Date.now() - cachedIds.at < 2 * 24 * 60 * 60 * 1000 && cachedIds.ids?.length;

const ids = new Map<string, true>();
if (fresh) {
  for (const id of cachedIds.ids ?? []) ids.set(id, true);
  console.log(`Using ${ids.size} players from the saved list.`);
} else {
  async function board(label: string, path: (page: number) => string, maxPages: number) {
    let found = 0;
    for (let pageNo = 1; pageNo <= maxPages; pageNo++) {
      const rows = await ask<Row[]>(path(pageNo));
      if (!rows?.length) break;
      for (const row of rows) if (row.playerId) ids.set(row.playerId.toLowerCase(), true);
      found += rows.length;
    }
    if (found) console.log(`${label}: ${found}`);
  }

  await board("global", (p) => `/places/globalleaderboard/${p}`, 60);
  for (const country of COUNTRIES) {
    if (ids.size >= MAX_PLAYERS) break;
    await board(country.value, (p) => `/places/countryleaderboard/${country.value}/${p}`, 12);
  }
  for (const [country, regions] of Object.entries(REGIONS)) {
    for (const region of regions) {
      if (ids.size >= MAX_PLAYERS) break;
      await board(`${country}/${region.value}`, (p) => `/places/stateleaderboard/${country}/${region.value}/${p}`, 12);
    }
  }
  saveJson(IDS_FILE, { at: Date.now(), ids: [...ids.keys()].slice(0, MAX_PLAYERS) });
  console.log(`${ids.size} players on the boards.`);
}

// ---- their names

const names = readJson<Record<string, string>>(NAMES_FILE) ?? {};
const wanted: string[] = [];
for (const id of ids.keys()) {
  if (!(id in names)) wanted.push(id);
  if (wanted.length >= MAX_PLAYERS) break;
}
console.log(`${wanted.length} names to read, ${Object.keys(names).length} already known.`);

let done = 0;
let saved = 0;
async function worker() {
  for (;;) {
    const id = wanted.shift();
    if (!id) return;
    const profile = await ask<{ username?: string | null }>(`/players/profile/${id}`);
    names[id] = profile?.username?.trim() || "";
    // unreadable profiles stay out of the cache, so a later run tries them again
    if (profile !== null) saved++;
    if (++done % 500 === 0) {
      saveJson(NAMES_FILE, names);
      console.log(`  ${done} read, ${saved} with a name`);
    }
    await sleep(PAUSE_MS);
  }
}
await Promise.all(Array.from({ length: WORKERS }, worker));
saveJson(NAMES_FILE, names);

const players: [string, string][] = Object.entries(names)
  .filter(([, name]) => name)
  .map(([id, name]) => [name, id] as [string, string])
  .sort(([a], [b]) => a.localeCompare(b));
writeFileSync(OUT, JSON.stringify({ v: 1, at: new Date().toISOString(), players }));
console.log(`Wrote ${players.length} players to ${OUT}`);
