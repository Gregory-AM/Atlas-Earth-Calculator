# Running the parcel map

Everyday commands for the map. Run them from the project folder in PowerShell.

## How it fits together

- **The site** (Cloudflare Pages, `atlasearthcalc.gregoryam.com`) shows the map. Visitors never sign in.
- **The tiles Worker** (`worker-tiles/`, served at `https://tiles.gregoryam.com`) serves tiles, owner profiles, leaderboards and data files from the R2 bucket `atlas-earth-tiles`. When a tile, owner or leaderboard page is missing, or a stored one is old, it reads Atlas Earth live with **its own session**, saves the result to R2 and returns it. Every state and city leaderboard works on demand; a stored board is renewed after 10 minutes.
- **Your PC** can also collect tiles ahead of time (crawl) and upload them. This is optional, because the Worker already loads places on demand.

There are two separate Atlas Earth sessions, and they are signed in separately:

| Session | Lives in | Sign in with | Used for |
| --- | --- | --- | --- |
| **Worker session** | the Worker (encrypted, in R2) | `npm run map:remote -- login` | live loading and refreshing on the site |
| **PC session** | `.data/` on your computer | `npm run session:login` | `map:crawl`, `parcels:collect`, `map:owner` |

You type your own Atlas Earth credentials in the browser window these open. Nothing logs you in for you, and no password is stored.

## The one you will use most: sign the Worker in

```powershell
npm run map:remote -- login
```

A browser window opens. Sign in to Atlas Earth there and the window closes. The Worker accepts the session and keeps it alive on its own (a light request every 10 minutes). Run it again only if the Worker's session ever expires.

Check on it:

```powershell
npm run map:remote -- status
```

- `"hasSession": true` and `"state": "active"`: healthy.
- `"state": "expired"`, or parcels stop refreshing and new areas show nothing: run `npm run map:remote -- login`.

This needs `ADMIN_TOKEN` in `.env.server` (already there). It is git-ignored; never paste it anywhere.

## Collecting ahead of time (optional, from your PC)

First sign the PC session in (only needed when it has expired):

```powershell
npm run session:login
```

Then:

```powershell
# Check the PC session and what is stored locally
npm run map:status

# Grow coverage across the US, a bit at a time (stops itself if Atlas Earth refuses requests)
npm run map:crawl -- --minutes 60 --concurrency 4

# Collect one area now: around a point (radius is in tiles, about 2.4 km each) or a box
npm run parcels:collect -- --around 44.84,-93.30 --radius 4
npm run parcels:collect -- --bbox west,south,east,north

# Look up owner names (default 150 a run)
npm run parcels:collect -- --names 2000 --no-boundaries
```

`map:crawl` remembers where it stopped, so each run carries on. Only one collection job can run at a time.

## Publishing what you collected

Collecting writes to a local database. This uploads what changed to R2, where the site reads it:

```powershell
npm run map:export
```

Add `-- --all` to upload everything again. Without an R2 API token the upload is limited to about 3 files a second. To make it much faster, create a token in the Cloudflare dashboard (R2, Manage R2 API Tokens, Object Read & Write on `atlas-earth-tiles`) and add these two lines to `.env.server` yourself:

```
R2_ACCESS_KEY_ID=...
R2_SECRET_ACCESS_KEY=...
```

## Fixing one player's numbers

An owner's totals (parcels by rarity) are saved for up to a day. To refresh one player now, then publish it:

```powershell
npm run map:owner -- GregoryAM
npm run map:export
```

It takes a username or a player id. This needs the PC session.

## Deploying

```powershell
# The website itself
npm run pages:deploy

# The tiles Worker (after changing anything in worker-tiles/)
npm run worker:tiles:deploy
```

The Worker's secrets (`SESSION_SECRET`, `ADMIN_TOKEN`) are already set. To change one:

```powershell
npx wrangler secret put ADMIN_TOKEN -c worker-tiles/wrangler.toml
```

## The daily task on your PC

A Windows scheduled task called **Atlas Earth map update** runs at 03:00 (or when the PC next starts). It crawls with the PC session and uploads what changed. If the PC session has expired it skips the crawl, which is fine because the Worker still updates the map on demand. Its log is `.data/daily-update.log`.

```powershell
# Install or reinstall it
npm run map:schedule

# Run it now
Start-ScheduledTask "Atlas Earth map update"

# Turn it off
Unregister-ScheduledTask "Atlas Earth map update" -Confirm:$false
```

## Troubleshooting

| What you see | What to do |
| --- | --- |
| Parcels stop updating, a leaderboard is empty, or a place you have never opened shows nothing | `npm run map:remote -- status`. If expired, `npm run map:remote -- login`. |
| `map:crawl` says "session unavailable" | `npm run session:login`, then run it again. |
| A player's total looks old | `npm run map:owner -- <name>` then `npm run map:export`. |
| `map:export` says R2 answered 429 | It is going too fast for Cloudflare's API. It retries by itself. Add the R2 token above to avoid it. |
| An owner shows "No public name" | Atlas Earth has no public username for that player. Nothing to fix. |
| A tile looks wrong | Browsers cache tiles for up to a minute and the edge for 5. Hard refresh (Ctrl+Shift+R). |

## Good to know

- Visitors only read from `tiles.gregoryam.com`. They send nothing to Atlas Earth.
- The Worker reads at most 240 live tiles a minute, so a visitor jumping to a huge unseen area may see tiles fill in over a few seconds.
- Parcels can lag the game by up to an hour, and owner totals by up to a day. The map says so in a dismissible note.
- Passport badges are not shown: Atlas Earth's public data does not include them.
- Never commit `.env.server` or `.data/`. Both are git-ignored.
