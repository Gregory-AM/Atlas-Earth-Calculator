/**
 * The small slice of a SQLite database the map backend uses. Node's `node:sqlite` (db-node.ts) and a Cloudflare Durable
 * Object's SQLite storage (worker-map/index.ts) both fit it, so one Store runs in both places.
 */
export type SqlValue = string | number | bigint | Uint8Array | null;
export type SqlRow = Record<string, unknown>;

export interface Statement {
  run(...params: SqlValue[]): unknown;
  get(...params: SqlValue[]): SqlRow | undefined;
  all(...params: SqlValue[]): SqlRow[];
}

export interface Db {
  exec(sql: string): void;
  prepare(sql: string): Statement;
  close(): void;
  /** When set, the host runs `work` as one atomic unit (a Durable Object cannot BEGIN/COMMIT by hand). */
  transactionSync?<T>(work: () => T): T;
}
