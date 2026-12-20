/** Prints the backend's session and collection health. Never a token or cookie. `npm run map:status` */
import { openBackend } from "../server/backend";

const { store, session } = openBackend();
let collection: unknown = null;
try {
  collection = JSON.parse(store.getMeta("collect_status") ?? "null");
} catch {
  collection = null;
}
console.log(JSON.stringify({ session: session.status(), collection, tasks: store.taskCounts(), data: { lastSync: store.getMeta("last_sync"), lastPartialSync: store.getMeta("last_partial_sync"), ...store.counts() } }, null, 2));
store.close();
