# Deploying the proxy so every visitor can sign in

The proxy (`server/`) runs on the site itself, under `/api`. Atlas Earth has no OAuth for other sites, so a visitor signs in
on Atlas Earth's own page and gives this site their session. The proxy checks that session with Atlas Earth, then seals it
into a cookie on that visitor's browser only (`server/visitor.ts`). Each visitor then reads the map and the board with
their own account, so parcels show anywhere in the world and nothing is shared between visitors.

Read "Going live" in ARCHITECTURE.md alongside this.

## What the live site is set to

- `wrangler.toml`: `LEADERBOARD_REQUIRES_LOGIN = "false"`, so the owner's Atlas Earth session serves every visitor and
  nobody signs in. `VISITOR_SIGN_IN = "true"` is kept, but the site never shows a sign-in button.
- `.env.production`: `VITE_LEADERBOARD_API` and `VITE_SHARED_SESSION=true`.
- The `ATLAS_COOKIE` secret holds the owner's session. Without it, the map shows only the saved parcels.
- The session stays alive by itself once a fresh session is in place: the proxy keeps the renewed cookies Atlas Earth sends back
  (`Set-Cookie`) and a light keep-alive call slides the session forward. See "Keeping the owner's session alive" below.

## For per-player OAuth (not available yet)

- [ ] Atlas Earth has sent you an OAuth client id and secret, the authorize and token URLs and the scope
      (see `ATLAS_EARTH_OAUTH_REQUEST.md`).
- [ ] You know whether their access token works against `/api` (bearer) or not. If it does not, the OAuth path cannot
      work; the visitor sign-in above is the way in until they answer.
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

- [ ] The map opens and shows the **Sign in** button.
- [ ] It opens the sign-in dialog. After a session is connected, the navbar says **Signed in** and the map shows live parcels.
- [ ] Sign out removes the session and the Sign in button returns.
- [ ] `GET https://yoursite.com/api/auth/status` says `"mode":"login"` and `"visitor":false` in a private window.
- [ ] The tile and leaderboard calls from a signed-out visitor answer 401, not data.
- [ ] Two visitors signed in at the same time do not see each other's session: look at `/api/auth/status` in each.

A phone has no browser developer tools, so the dialog's steps do not work there. Phones still get the saved parcels.

## Not yet verified

The visitor sign-in and the per-player tiles and leaderboard have been tested only against a mock Atlas Earth. The real
Atlas Earth session has not been pasted into the deployed site from this project.

## How a visitor could sign in (not used by the live site)

The code is there for later, but the live site is shared, so it shows no sign-in button. If you switch to per-visitor
sign-in (`LEADERBOARD_REQUIRES_LOGIN = "true"` and build with `VITE_SHARED_SESSION=false`):

1. The visitor opens `app.atlasearth.com` and signs in there (phone PIN, Google, Facebook or Apple).
2. With the browser's Network tab open, they copy the whole `Cookie` value of an `/api` request.
3. They paste it into **Sign in** on this site. The proxy checks it with Atlas Earth before keeping it.
4. The proxy seals it into `ae_atlas` on that browser (HttpOnly, Secure, 30 days). The page's scripts cannot read it.
5. The map and the board read Atlas Earth with it. **Sign out** deletes it.

A popout cannot do this on its own: the browser keeps Atlas Earth's cookie on its own domain, so another site cannot read it.
Only Atlas Earth can change that, by offering OAuth (see `ATLAS_EARTH_OAUTH_REQUEST.md`).

## Keeping the owner's session alive

Atlas Earth's web app (`app.atlasearth.com`) signs in through its own server (an ASP.NET BFF). The session cookie
`__AE-Web` lasts about an hour and slides forward while it is used; the app also gets a renewed `Set-Cookie` when the
session is refreshed. The proxy now keeps the whole cookie jar, merges every `Set-Cookie` Atlas Earth returns, and calls a
light read (`/api/places/globalleaderboard/1`) every ten minutes through `/auth/keepalive` so the cookie never runs out.

On your computer, `npm run proxy` runs that keep-alive every ten minutes and saves the renewed cookie to
`.env.proxy.local` (re-read on each request, so no restart is needed).

For the hosted site to stay alive 24/7, give the Pages Function a KV namespace for the rotating cookie and run the
scheduled Worker:

1. Create the KV namespace and copy its id:

   ```
   npx wrangler kv namespace create ATLAS_KV
   ```

2. Uncomment and fill the `[[kv_namespaces]]` block in `wrangler.toml` (`binding = "ATLAS_KV"`, `id = "…"`).
3. Set the same secret on the Pages project and the Worker:

   ```
   npx wrangler pages secret put KEEPALIVE_KEY --project-name atlas-earth-calculator
   npx wrangler secret put KEEPALIVE_KEY -c keepalive-worker/wrangler.toml
   ```

4. Deploy the site once with a fresh cookie (steps 1–2 below) and deploy the Worker:

   ```
   npm run pages:refresh
   npx wrangler deploy -c keepalive-worker/wrangler.toml
   ```

Without KV the proxy still uses renewed cookies in memory and every page request slides the session; the Worker covers
the gaps when nobody is visiting. If a deploy carries a new `ATLAS_COOKIE` secret, it wins over the value stored in KV.

When Atlas Earth's refresh token finally ends (or the owner signs out), do a fresh sign-in once:

1. On your computer run `npm run proxy`, open the site on `http://localhost:…` and use **Sign in**: the helper opens Atlas Earth's
   own sign-in in a browser window, reads the session, and saves it.
2. `npm run pages:refresh` sends that session to Cloudflare as the secret (never printed) and redeploys.

Switching to per-player OAuth later: set `LEADERBOARD_REQUIRES_LOGIN = "true"`, build with `VITE_SHARED_SESSION=false`, and
remove the `ATLAS_COOKIE` secret.

## Saved parcels (the backup for a signed-out visitor)

A visitor who is not signed in sees the static files in `public/parcels/` instead of live tiles, with a **Sign in** button.
Collect or refresh them on your computer, with the session saved by `npm run proxy` + Sign in:

    npm run parcels:collect                           refresh every tile already saved
    npm run parcels:collect -- --around 32.78,-96.8   add the area around a point (--radius N tiles, default 2)
    npm run parcels:collect -- --bbox west,south,east,north

Then `npm run pages:deploy`. A tile not collected shows "No parcel data for this area yet." These files hold no owner names.
