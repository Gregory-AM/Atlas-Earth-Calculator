/**
 * Seeds the Firestore emulator with demo tracker data.
 * Start the emulator first (`npm run emulators`), then run `npm run seed:emulator`.
 */
import { readFileSync } from "node:fs";
import { initializeTestEnvironment } from "@firebase/rules-unit-testing";
import { PROJECT_ID, seedEmulator } from "../tests/seed";

const host = process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8080";
const [hostname, portText] = host.split(":");

const env = await initializeTestEnvironment({
  projectId: PROJECT_ID,
  firestore: {
    host: hostname,
    port: Number(portText || 8080),
    rules: readFileSync("firestore.rules", "utf8"),
  },
});

await seedEmulator(env);
await env.cleanup();
console.log(`Seeded project ${PROJECT_ID} at ${host}: 3 users (alice, bob, carol), snapshots, events and leaderboard docs, and config/boostTiers.`);
