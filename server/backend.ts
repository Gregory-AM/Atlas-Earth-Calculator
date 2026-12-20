/** Opens the map backend from the environment: the database and the one session manager that goes with it. */
import { existsSync, readFileSync } from "node:fs";
import { openNodeDb } from "./db-node";
import { SessionManager } from "./session-manager";
import { DEFAULT_DB_PATH, Store } from "./store";

/** Reads KEY=value lines from `.env.server` (git-ignored) into process.env without overriding what is already set. */
export function loadEnvFile(path = ".env.server"): void {
  if (!existsSync(path)) return;
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^(["'])(.*)\1$/, "$2");
  }
}

export function openBackend() {
  loadEnvFile();
  const store = new Store(openNodeDb(process.env.MAP_DB ?? DEFAULT_DB_PATH));
  const session = new SessionManager(store, { apiBase: process.env.ATLAS_API_BASE, secret: process.env.SESSION_SECRET });
  return { store, session };
}
