# Map backend: one managed Atlas Earth session, a public map that never touches Atlas Earth

```
owner signs in once on Atlas Earth's own page   (npm run session:login)
  -> SessionManager (server/session-manager.ts)  encrypted at rest, kept alive, single-flight refresh, throttled, retried
  -> collector (server/collector.ts)             tiles -> validate -> store raw tile + parcels, resumable   (npm run parcels:collect)
  -> SQLite (.data/map.db)                       tiles (as received), parcels, players, session, tasks
  -> public API (server/public-api.ts)           read-only, rate limited, no Atlas Earth credential
  -> /map                                        visitors, no account, no session
```

## How a session is established (investigated, not assumed)

Atlas Earth signs players in on its own identity server (OpenID Connect). Its web app then holds a short `__AE-Web` cookie that
slides forward on every call. **There is no supported way to create that cookie without a real sign-in**, and Atlas Earth has not
approved OAuth for third parties yet (`docs/ATLAS_EARTH_OAUTH_REQUEST.md`). So the supported route to a central session is one
authorised sign-in by the site owner, on Atlas Earth's own page: `npm run session:login`. The backend stores the result
encrypted, then keeps it alive by the renewals Atlas Earth sends. When Atlas Earth finally issues OAuth credentials, replace
`establish()` with that flow; nothing else changes.

If the session lapses (it is marked `expired`), collection pauses, queued tiles stay queued, and the public map keeps serving what
was collected. Run `npm run session:login` again, then `npm run parcels:collect` resumes the job.

## Commands

| Command | What it does |
| --- | --- |
| `npm run session:login` | Owner signs in on Atlas Earth's page; the session is stored encrypted. |
| `npm run parcels:collect` | Refresh every tile already collected and finish any interrupted job. `-- --around 30.52,-97.82 --radius 3`, `-- --bbox w,s,e,n`, `-- --names 300`, `-- --no-boundaries`. |
| `npm run map:serve` | The public API on port 8788, plus the session keep-alive. `COLLECT_EVERY_MIN=60` also re-collects on a schedule. |
| `npm run map:status` | Session and collection health. Never prints a token or cookie. |
| `npm run parcels:import-legacy` | One-time: copy parcels and owner names from the older `.data/parcels.db` as fallback data. |
| `npm run verify:map` | End-to-end checks against a pretend Atlas Earth. |

Settings (environment or `.env.server`, git-ignored): `SESSION_SECRET` (16+ characters; without it a key file is generated at
`.data/session.key`), `ADMIN_TOKEN`, `PORT`, `MAP_DB`, `COLLECT_EVERY_MIN`, `TRUST_PROXY=true` behind a proxy.
Keep `.data/` out of version control and off public storage.

## Public API (no Atlas Earth account, session, cookie or header needed)

- `GET /api/public/map/tiles/{z}/{x}/{y}.mvt` parcel tiles (zoom 14), byte for byte as collected. Parcels kept without their original tile are drawn on the exact parcel grid (`x-tile-source: drawn-from-stored-parcels`) until a real tile is collected.
- `GET /api/public/map/boundaries/{z}/{x}/{y}.mvt` outlines (zooms 3, 6, 11).
- `GET /api/public/parcels/{x}_{y}`, `GET /api/public/players/{id}`, `GET /api/public/leaderboard?page=1`, `GET /api/public/map/status`.
- `GET /api/admin/status` with `Authorization: Bearer $ADMIN_TOKEN`: session state, creation time, last successful request, expiry (when Atlas Earth sends one), last refresh attempt, authentication failures, collection status, last synchronisation. Never a credential.

## Running it on the site

The site is static (Cloudflare Pages). Run `npm run map:serve` on a machine you control, put it behind HTTPS, and either route
`/api/public/*` to it on the same domain or build the site with `VITE_MAP_API=https://your-backend.example/api/public`.
In development `npm run dev` proxies `/api/public` to `localhost:8788`.

## Running it on Cloudflare (the website's backend)

`worker-map/` is the same backend as a Cloudflare Worker: one SQLite-backed Durable Object holds the database, the encrypted
session, the collector and the public API. It is routed at `/api/public/*` and `/api/admin/*` of the site (the proxy Worker keeps the
rest of `/api/*`). Visitors never sign in and never reach Atlas Earth.

- **Cron, every 5 minutes:** renews the one session (so it slides on) and reads up to 35 queued tiles. When the queue is empty and the
  data is older than `REFRESH_HOURS` (6), the stored area is queued again.
- **Tiles nobody has collected yet** are queued the first time a visitor's map asks for them (capped at 3000 waiting). The visitor gets an
  empty tile now; the real one appears within a few minutes. Atlas Earth is only ever called by the cron.
- **Edge cache:** public reads are cached for 60 seconds.

One-time setup (run from this folder; each command asks Cloudflare for your login the first time):

```
npx wrangler secret put SESSION_SECRET -c worker-map/wrangler.toml    # 16+ random characters
npx wrangler secret put ADMIN_TOKEN -c worker-map/wrangler.toml       # a long random key, only you know it
npm run worker:map:deploy
```

Put the same `ADMIN_TOKEN` in `.env.server` (git-ignored) so this computer can drive the Worker, then:

```
npm run map:remote -- login                                  # you sign in to Atlas Earth in a real window; the session goes to the Worker
npm run map:remote -- collect --around 35.50411,-89.81376    # queue an area (add --radius 3 for more)
npm run map:remote -- status                                 # session health and collection progress
```

Run `login` again whenever `status` shows the session `expired`. Try it all locally first with `npm run mock:atlas` (a pretend Atlas Earth) and
`npm run worker:map:dev -- --var ATLAS_API_BASE:http://127.0.0.1:8790/api`, with `SESSION_SECRET` and `ADMIN_TOKEN` in `worker-map/.dev.vars`.

