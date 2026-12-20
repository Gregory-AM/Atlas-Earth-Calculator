/**
 * Copies the parcels and owner names of an older database (default .data/parcels.db) into the backend database as
 * fallback data, so the map has something to show before the first live collection. `npm run parcels:import-legacy`
 * Reads only; the old file is not changed. Real collected tiles replace this data as they arrive.
 */
import { existsSync } from "node:fs";
import { openBackend } from "../server/backend";

const path = process.argv[2] ?? ".data/parcels.db";
if (!existsSync(path)) throw new Error(`No database at ${path}.`);
const { store } = openBackend();
const result = store.importLegacy(path);
console.log(`Imported ${result.parcels} parcels and ${result.players} owners from ${path}.`);
store.close();
