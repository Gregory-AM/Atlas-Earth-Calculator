/**
 * Collects Atlas Earth's map data into the backend database, with the backend's one session. `npm run parcels:collect`
 *
 *   npm run parcels:collect                             refresh every tile already collected, and finish any interrupted job
 *   npm run parcels:collect -- --around 30.52,-97.82    add the area around a point (radius 2 tiles, about 9 km)
 *   npm run parcels:collect -- --around 30.52,-97.82 --radius 4
 *   npm run parcels:collect -- --bbox west,south,east,north
 *   npm run parcels:collect -- --names 300 --no-boundaries
 *
 * Needs a session first: `npm run session:login`. If the session has expired the job pauses (what is queued stays queued, the
 * public map keeps serving what was collected) and the next run resumes it.
 */
import { openBackend } from "../server/backend";
import { collect, tilesAround, tilesInBox, type Target } from "../server/collector";

const args = process.argv.slice(2);
const value = (flag: string) => (args.includes(flag) ? args[args.indexOf(flag) + 1] : undefined);
const numbers = (text: string | undefined, count: number) => {
  const parts = (text ?? "").split(",").map(Number);
  return parts.length === count && parts.every(Number.isFinite) ? parts : null;
};

let tiles: Target[] | undefined;
const around = value("--around");
const box = value("--bbox");
if (around) {
  const point = numbers(around, 2);
  if (!point) throw new Error("--around needs lat,lng");
  tiles = tilesAround(point[0], point[1], Number(value("--radius") ?? 2));
} else if (box) {
  const b = numbers(box, 4);
  if (!b) throw new Error("--bbox needs west,south,east,north");
  tiles = tilesInBox(b[0], b[1], b[2], b[3]);
}

const { store, session } = openBackend();
const summary = await collect(store, session, { tiles, boundaries: !args.includes("--no-boundaries"), names: Number(value("--names") ?? 150), log: (line) => console.log(line) });
console.log(JSON.stringify(summary));
store.close();
process.exit(summary.state === "complete" ? 0 : 1);
