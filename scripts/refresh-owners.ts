/** Reads owners' public profiles again right now, so their parcel counts are current. `npm run map:owner -- <player id or name> [...]` then `npm run map:export` */
import { openBackend } from "../server/backend";
import { fetchOwners } from "../server/collector";

const wanted = process.argv.slice(2);
const { store, session } = openBackend();
const ids = new Set<string>();
for (const w of wanted) {
  const rows = store.db.prepare("SELECT id FROM players WHERE lower(id) = lower(?) OR lower(username) = lower(?)").all(w, w);
  for (const r of rows) ids.add(String(r.id));
}
if (!ids.size) console.log("No such owner among the ones collected.");
else if (!session.usable) await session.refresh();
const done = ids.size ? await fetchOwners(store, session, [...ids], (line) => console.log(line)) : 0;
for (const id of ids) {
  const p = store.getPlayer(id);
  if (p) console.log(`${p.name}: ${p.parcels} parcels ${JSON.stringify(p.rarities)}`);
}
console.log(`${done} refreshed.`);
store.close();
