/**
 * Publishes the collected map data to the public R2 bucket (https://tiles.gregoryam.com), where the site reads it. `npm run map:export`
 *
 *   tiles/14/{x}/{y}.mvt        parcel tiles, exactly as Atlas Earth sent them
 *   boundaries/{z}/{x}/{y}.mvt  country / state / city outlines
 *   players/{xx}.json           the public name and land of each owner whose id starts with xx, bundled (256 files, not thousands)
 *   leaderboard/...             saved leaderboard pages
 *   status.json                 when the data was collected
 *
 * Only what changed since the last upload is sent (the marks are kept in .data/uploaded.json), so a daily run uploads the day's
 * new and refreshed tiles. It reads the local database only and never calls Atlas Earth. Uploads use the Cloudflare login that
 * wrangler holds (paced under the Cloudflare API's limit of about 4 requests a second), or, much faster, R2's S3 interface when
 * R2_ACCESS_KEY_ID and R2_SECRET_ACCESS_KEY are set in .env.server (an R2 API token made in the dashboard). Neither is printed or written anywhere.
 *
 *   npm run map:export -- --all     upload everything again
 */
import { execSync } from "node:child_process";
import { createHash, createHmac } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { openBackend } from "../server/backend";

const ACCOUNT = "c79bf638e45c4cd2d3114478fc1fbd65";
const BUCKET = "atlas-earth-tiles";
const API = `https://api.cloudflare.com/client/v4/accounts/${ACCOUNT}/r2/buckets/${BUCKET}/objects`;
const WIDTH = 16; // with the REST fallback the pacing above is what limits the rate
const STATE = join(process.cwd(), ".data", "uploaded.json");

interface Marks {
  tiles: number;
  boundaries: number;
  players: number;
  boards: Record<string, string>;
}
const marks: Marks = !process.argv.includes("--all") && existsSync(STATE) ? { tiles: 0, boundaries: 0, players: 0, boards: {}, ...JSON.parse(readFileSync(STATE, "utf8")) } : { tiles: 0, boundaries: 0, players: 0, boards: {} };

function wranglerToken(): string {
  const read = () => {
    const raw = readFileSync(join(process.env.APPDATA ?? "", "xdg.config", ".wrangler", "config", "default.toml"), "utf8");
    return { token: /oauth_token\s*=\s*"([^"]+)"/.exec(raw)?.[1] ?? "", expires: Date.parse(/expiration_time\s*=\s*"([^"]+)"/.exec(raw)?.[1] ?? "") };
  };
  let t = read();
  if (!t.token || !(t.expires > Date.now() + 10 * 60_000)) {
    // wrangler renews its own login whenever it runs.
    execSync("npx wrangler whoami", { stdio: "ignore", env: { ...process.env, WRANGLER_HIDE_BANNER: "true" } });
    t = read();
  }
  if (!t.token) throw new Error("No Cloudflare login found. Run `npx wrangler login` once.");
  return t.token;
}
let token = "";

/** R2 S3 credentials from the environment or .env.server (git-ignored), when the owner has made an R2 API token. */
function s3Credentials(): { id: string; secret: string } | null {
  let id = process.env.R2_ACCESS_KEY_ID ?? "";
  let secret = process.env.R2_SECRET_ACCESS_KEY ?? "";
  const file = join(process.cwd(), ".env.server");
  if ((!id || !secret) && existsSync(file)) {
    const text = readFileSync(file, "utf8");
    id = id || (/^\s*R2_ACCESS_KEY_ID\s*=\s*(.+?)\s*$/m.exec(text)?.[1] ?? "");
    secret = secret || (/^\s*R2_SECRET_ACCESS_KEY\s*=\s*(.+?)\s*$/m.exec(text)?.[1] ?? "");
  }
  return id && secret ? { id: id.replace(/^["']|["']$/g, ""), secret: secret.replace(/^["']|["']$/g, "") } : null;
}
const s3 = s3Credentials();
const hmac = (key: Buffer | string, data: string) => createHmac("sha256", key).update(data).digest();

/** One AWS Signature V4 request to R2's S3 interface (payload unsigned, over https). */
function s3Fetch(method: "PUT" | "DELETE", key: string, body: Uint8Array | string | undefined, type: string | undefined): Promise<Response> {
  const host = `${ACCOUNT}.r2.cloudflarestorage.com`;
  const path = `/${BUCKET}/${key.split("/").map(encodeURIComponent).join("/")}`;
  const now = new Date();
  const amz = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const day = amz.slice(0, 8);
  const headers: Record<string, string> = { host, "x-amz-content-sha256": "UNSIGNED-PAYLOAD", "x-amz-date": amz };
  if (body !== undefined) {
    headers["content-type"] = type ?? "application/octet-stream";
    headers["cache-control"] = "public, max-age=300";
  }
  const names = Object.keys(headers).sort();
  const canonical = [method, path, "", ...names.map((n) => `${n}:${headers[n]}\n`), names.join(";"), "UNSIGNED-PAYLOAD"].join("\n");
  const scope = `${day}/auto/s3/aws4_request`;
  const toSign = ["AWS4-HMAC-SHA256", amz, scope, createHash("sha256").update(canonical).digest("hex")].join("\n");
  const signingKey = hmac(hmac(hmac(hmac(`AWS4${s3!.secret}`, day), "auto"), "s3"), "aws4_request");
  const signature = createHmac("sha256", signingKey).update(toSign).digest("hex");
  headers.authorization = `AWS4-HMAC-SHA256 Credential=${s3!.id}/${scope}, SignedHeaders=${names.join(";")}, Signature=${signature}`;
  delete headers.host;
  return fetch(`https://${host}${path}`, { method, headers, body: body as BodyInit | undefined });
}

/** The REST API allows about 4 calls a second for the whole account: keep under it. */
let slot = 0;
async function paced(): Promise<void> {
  if (s3) return;
  const at = Math.max(Date.now(), slot);
  slot = at + 300;
  if (at > Date.now()) await new Promise((r) => setTimeout(r, at - Date.now()));
}

async function request(method: "PUT" | "DELETE", key: string, body?: Uint8Array | string, type?: string): Promise<void> {
  for (let attempt = 0; ; attempt++) {
    try {
      await paced();
      const response = s3
        ? await s3Fetch(method, key, body, type)
        : await fetch(`${API}/${key.split("/").map(encodeURIComponent).join("/")}`, {
            method,
            headers: { authorization: `Bearer ${token}`, ...(body !== undefined ? { "content-type": type ?? "application/octet-stream", "cache-control": "public, max-age=300" } : {}) },
            body: body as BodyInit | undefined,
          });
      await response.arrayBuffer();
      if (response.ok || (method === "DELETE" && response.status === 404)) return;
      if (response.status === 401 && !s3 && attempt < 2) token = wranglerToken();
      else if (response.status === 429) await new Promise((r) => setTimeout(r, 5000));
      else if (attempt >= 4) throw new Error(`R2 answered ${response.status} for ${key}`);
    } catch (error) {
      if (attempt >= 4) throw error;
    }
    if (attempt >= 8) throw new Error(`R2 kept refusing ${key}`);
    await new Promise((r) => setTimeout(r, 500 * 2 ** Math.min(attempt, 4)));
  }
}

async function pool<T>(items: T[], work: (item: T) => Promise<void>): Promise<number> {
  let next = 0;
  let failed = 0;
  await Promise.all(
    Array.from({ length: WIDTH }, async () => {
      while (next < items.length) {
        const item = items[next++];
        try {
          await work(item);
        } catch (error) {
          failed++;
          if (failed <= 3) console.error(error instanceof Error ? error.message : error);
        }
      }
    }),
  );
  return failed;
}

token = s3 ? "" : wranglerToken();
const { store } = openBackend();
const summary: string[] = [];

async function tiles(kind: "parcels" | "boundaries", prefix: string, mark: "tiles" | "boundaries") {
  const rows = store.db.prepare("SELECT z, x, y, fetched_at AS at, body IS NULL AS empty FROM tiles WHERE kind = ? AND fetched_at > ?").all(kind, marks[mark]);
  const failed = await pool(rows, async (r) => {
    const key = `${prefix}/${r.z}/${r.x}/${r.y}.mvt`;
    if (r.empty) return request("DELETE", key); // the tile has no parcels now: nothing to show
    const t = store.getTile(kind, Number(r.z), Number(r.x), Number(r.y));
    if (t?.body) await request("PUT", key, t.body, "application/vnd.mapbox-vector-tile");
  });
  if (!failed && rows.length) marks[mark] = Math.max(...rows.map((r) => Number(r.at)));
  summary.push(`${prefix}: ${rows.length - failed}/${rows.length}`);
}

await tiles("parcels", "tiles", "tiles");
await tiles("boundaries", "boundaries", "boundaries");

{
  // Owners' public names and land, bundled by the first two characters of the id: a changed owner re-sends only its bundle.
  const changed = store.db
    .prepare("SELECT DISTINCT lower(substr(pl.id, 1, 2)) AS xx, MAX(pl.fetched_at) AS at FROM players pl WHERE pl.fetched_at > ? AND EXISTS (SELECT 1 FROM parcels p WHERE p.owner_id = pl.id) GROUP BY lower(substr(pl.id, 1, 2))")
    .all(marks.players);
  const failed = await pool(changed, async (r) => {
    const bundle: Record<string, unknown> = {};
    const ids = store.db.prepare("SELECT pl.id AS id FROM players pl WHERE lower(substr(pl.id, 1, 2)) = ? AND EXISTS (SELECT 1 FROM parcels p WHERE p.owner_id = pl.id) ORDER BY pl.fetched_at").all(String(r.xx));
    for (const row of ids) {
      const p = store.getPlayer(String(row.id));
      if (!p) continue;
      // The same player can be saved under two spellings of the id: the newest copy's land, with a name from either.
      const key = p.id.toLowerCase();
      const before = bundle[key] as { name: string | null; avatarUrl: string | null } | undefined;
      bundle[key] = { id: p.id, name: p.name ?? before?.name ?? null, avatarUrl: p.avatarUrl ?? before?.avatarUrl ?? null, parcels: p.parcels, rarities: p.rarities, badges: p.badges, accrued: p.accrued, asOf: new Date(p.fetchedAt).toISOString() };
    }
    await request("PUT", `players/${String(r.xx)}.json`, JSON.stringify(bundle), "application/json");
  });
  if (!failed && changed.length) marks.players = Math.max(...changed.map((r) => Number(r.at)));
  summary.push(`player bundles: ${changed.length - failed}/${changed.length}`);
}

{
  const boards = store.allBoards().filter((b) => /^[a-z0-9\-/]+$/.test(b.key) && marks.boards[b.key] !== createHash("sha1").update(b.body).digest("hex"));
  const failed = await pool(boards, async (b) => {
    await request("PUT", `leaderboard/${b.key.split("/").filter(Boolean).join("/")}.json`, b.body, "application/json");
    marks.boards[b.key] = createHash("sha1").update(b.body).digest("hex");
  });
  summary.push(`leaderboards: ${boards.length - failed}/${boards.length}`);
}

const counts = store.counts();
await request("PUT", "status.json", JSON.stringify({ lastSync: store.getMeta("last_sync"), lastPartialSync: store.getMeta("last_partial_sync"), exportedAt: new Date().toISOString(), ...counts }), "application/json");
store.close();
writeFileSync(STATE, JSON.stringify(marks));
console.log(`Uploaded to R2 - ${summary.join(", ")}. Data now: ${counts.tiles} parcel tiles, ${counts.parcels} parcels, ${counts.owners} owners.`);
