# Deploying the proxy so phones can sign in

Phones can't reach the helper on your computer, so mobile sign-in needs the proxy (`server/`) hosted online and Atlas Earth's
OAuth. Until then phones use the saved snapshots. Read "Going live" in ARCHITECTURE.md alongside this.

## Before you start

- [ ] Atlas Earth has sent you an OAuth client id and secret, the authorize and token URLs and the scope
      (see `ATLAS_EARTH_OAUTH_REQUEST.md`).
- [ ] You know whether their access token works against `/api` (bearer) or not. If it does not, per-player sign-in cannot
      work and the deploy below is pointless; ask them what the supported way is.
- [ ] The site is on Cloudflare Pages, so the proxy and the site share one address.

## Deploy on Cloudflare Pages (the files are ready: `functions/api/[[path]].ts`, `wrangler.toml`)

One Pages project serves both the site (`dist`) and the proxy (as a Pages Function under `/api`). Same site, so there is no CORS and
the sign-in cookie always comes along. The function runs the same `handle()` as the local helper, minus the sign-in browser window
and cookie paste, which need your own computer (the function forces cookie paste off).

1. `npx wrangler login` (your Cloudflare account; `npx` fetches wrangler, nothing is added to the project).
2. Create the project once: `npx wrangler pages project create atlas-earth-calculator --production-branch main`.
3. Edit `wrangler.toml`: `ALLOWED_ORIGIN` = your site (e.g. `https://atlas-earth-calculator.pages.dev` or your own domain, no trailing
   slash), `PUBLIC_BASE` = that plus `/api`, and `OAUTH_AUTHORIZE_URL`, `OAUTH_TOKEN_URL`, `OAUTH_SCOPE` from Atlas Earth.
4. Set the secrets (each asks for the value; they are never in the repo):

   ```
   npx wrangler pages secret put SESSION_SECRET --project-name atlas-earth-calculator
   npx wrangler pages secret put OAUTH_CLIENT_ID --project-name atlas-earth-calculator
   npx wrangler pages secret put OAUTH_CLIENT_SECRET --project-name atlas-earth-calculator
   ```

   `SESSION_SECRET` is 32+ random characters; rotating it signs everyone out.
5. Tell the site where its proxy is: create `.env.production` with `VITE_LEADERBOARD_API=https://yoursite.com/api` (the same address as `PUBLIC_BASE`).
6. `npm run pages:check` (does the function bundle?), then `npm run pages:deploy` (builds, then publishes the site and the function).
7. Give Atlas Earth the redirect URL `https://yoursite.com/api/auth/callback`.
8. Finish `toPlayerStats` in `server/auth.ts` (the one `TODO`) against the real "me" reply.

Do **not** set `ATLAS_COOKIE`, `ATLAS_API_TOKEN` or `ALLOW_COOKIE_PASTE` on the project. They make one shared login for every
visitor, which expires and shows one account's data to everyone.

## Check it works (use a phone on mobile data, not your home Wi-Fi)

- [ ] The map opens and shows the **Sign in** button (it is hidden on phones when no hosted feed is set).
- [ ] Tapping it goes to Atlas Earth's page; signing in with the PIN and with Google/Facebook/Apple both return to `/map/`.
- [ ] The navbar shows your name; the leaderboard and parcels are live; Sign out returns to the snapshots.
- [ ] `GET https://yoursite.com/api/auth/status` says `"mode":"login"`.
- [ ] Opening the site in a private window shows a signed-out state (nothing shared between visitors).
- [ ] The tile and leaderboard calls from a signed-out visitor answer 401, not data.

## Not yet verified

The per-player map tiles and leaderboard have been tested only against a mock Atlas Earth. The sign-in redirect and token
exchange have never run against the real service.

## Shared session (what the live site uses until Atlas Earth issues OAuth)

The live site reads Atlas Earth with the site owner's session, so visitors do not sign in. `wrangler.toml` has
`LEADERBOARD_REQUIRES_LOGIN = "false"`, `.env.production` sets `VITE_LEADERBOARD_API` and `VITE_SHARED_SESSION=true`, and the
session is the `ATLAS_COOKIE` secret on the Pages project.

The session expires every few days. To refresh it:

1. On your computer run `npm run proxy`, open the site on `http://localhost:…` and use **Sign in**: the helper opens Atlas Earth's
   own sign-in in a browser window (password, phone PIN, Google, Facebook or Apple), reads the session, and saves it.
2. `npm run pages:refresh` sends that session to Cloudflare as the secret (never printed) and redeploys.

When the session runs out, the live site shows the saved leaderboard and a "live parcels are paused" note until it is refreshed.
Switching to per-player OAuth later: set `LEADERBOARD_REQUIRES_LOGIN = "true"`, remove `VITE_SHARED_SESSION`, and remove the `ATLAS_COOKIE` secret.

## Saved parcels (what the live map shows)

A shared-session site (`VITE_SHARED_SESSION=true`) draws parcels from static files in `public/parcels/`, not from live tiles, so
the map works for everyone even when the owner's session has expired. Collect or refresh them on your computer, with the session
saved by `npm run proxy` + Sign in:

    npm run parcels:collect                           refresh every tile already saved
    npm run parcels:collect -- --around 32.78,-96.8   add the area around a point (--radius N tiles, default 2)
    npm run parcels:collect -- --bbox west,south,east,north

Then `npm run pages:deploy`. A tile not collected shows "No parcel data for this area yet." These files hold no owner names.
