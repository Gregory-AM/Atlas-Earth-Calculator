# Deploying the proxy so every visitor can sign in

The proxy (`server/`) runs on the site itself, under `/api`. Atlas Earth has no OAuth for other sites, so a visitor signs in
on Atlas Earth's own page and gives this site their session. The proxy checks that session with Atlas Earth, then seals it
into a cookie on that visitor's browser only (`server/visitor.ts`). Each visitor then reads the map and the board with
their own account, so parcels show anywhere in the world and nothing is shared between visitors.

Read "Going live" in ARCHITECTURE.md alongside this.

## What the live site is set to

- `worker/wrangler.toml`: `LEADERBOARD_REQUIRES_LOGIN = "true"` and `VISITOR_SIGN_IN = "true"`, so each visitor signs in
  with their own Atlas Earth session and the map and boards read with that session only. A signed-out visitor gets 401 and
  sees the saved parcels.
- `.env.production`: `VITE_LEADERBOARD_API` and `VITE_SHARED_SESSION=false`, so every page shows **Sign in**.
- No `ATLAS_COOKIE` or `ATLAS_API_TOKEN` secret serves visitors. If one is still set on the Pages project, delete it:
  `npx wrangler pages secret delete ATLAS_COOKIE --project-name atlas-earth-calculator`.
- Each visitor's session is sealed into their own `ae_atlas` cookie (`server/visitor.ts`). The proxy merges the renewed
  cookies Atlas Earth sends back (`Set-Cookie`) into that visitor's sealed cookie on each call, so the session stays alive
  while they use the map. **Sign out** deletes it.

## For per-player OAuth (not available yet)

- [ ] Atlas Earth has sent you an OAuth client id and secret, the authorize and token URLs and the scope
      (see `ATLAS_EARTH_OAUTH_REQUEST.md`). Atlas Earth's current sign-in (Descope) refuses other sites with `E011016 Redirect URL does not match the approved domain list` and `E108202 Flow is running from a non-approved domain`, so the request asks for an approved client or callback address. When the settings are added, the Sign in dialog shows **Sign in with Atlas Earth**; until then it keeps the copied-session fallback.
- [ ] You know whether their access token works against `/api` (bearer) or not. If it does not, the OAuth path cannot
      work; the visitor sign-in above is the way in until they answer.
- [ ] The site is on Cloudflare Pages, so the proxy and the site share one address.

## Deploy the proxy Worker (files: `worker/index.ts`, `worker/wrangler.toml`)

The proxy runs as its own Cloudflare Worker on the same site as the pages. A Worker route sends only
`https://atlasearthcalc.gregoryam.com/api/*` to it, so the sign-in cookie always comes along and there is no CORS. The static
site stays on Cloudflare Pages. The Worker runs the same `handle()` as the local helper, minus the sign-in browser window
and cookie paste, which need your own computer (the Worker forces cookie paste off).

1. `npx wrangler login` (your Cloudflare account; `npx` fetches wrangler, nothing is added to the project).
2. Check that `gregoryam.com` is a zone in the same Cloudflare account. The route in `worker/wrangler.toml` is
   `atlasearthcalc.gregoryam.com/api/*`. If the site has another address, update that route, `ALLOWED_ORIGIN`,
   `PUBLIC_BASE`, and `VITE_LEADERBOARD_API` in `.env.production`.
3. Set the secrets on the Worker (each asks for the value; they are never in the repo):

   ```
   npx wrangler secret put SESSION_SECRET -c worker/wrangler.toml
   npx wrangler secret put OAUTH_CLIENT_ID -c worker/wrangler.toml
   npx wrangler secret put OAUTH_CLIENT_SECRET -c worker/wrangler.toml
   ```

   `SESSION_SECRET` is 32+ random characters; rotating it signs everyone out. Use the same value as on the old Pages
   project if you want existing visitor cookies to stay valid (not required).
4. `npm run worker:check` (does the Worker bundle?), then `npm run worker:deploy` (bundles and publishes the Worker).
5. Publish the static site with `npm run pages:deploy`. This removes the old Pages Function under `/api`; the Worker
   route now answers `/api/*`.
6. Give Atlas Earth the redirect URL `https://atlasearthcalc.gregoryam.com/api/auth/callback` (OAuth only).
7. Finish `toPlayerStats` in `server/auth.ts` (the one `TODO`) against the real "me" reply (OAuth only).

Do **not** set `ATLAS_COOKIE`, `ATLAS_API_TOKEN` or `ALLOW_COOKIE_PASTE` on the Worker. They make one shared login for every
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

## How a visitor signs in (the live site)

The live site sets `LEADERBOARD_REQUIRES_LOGIN = "true"` and `VISITOR_SIGN_IN = "true"`, and is built with `VITE_SHARED_SESSION=false`.

1. The visitor opens `app.atlasearth.com` and signs in there (phone PIN, Google, Facebook or Apple).
2. With the browser's Network tab open, they copy the whole `Cookie` value of an `/api` request.
3. They paste it into **Sign in** on this site. The proxy checks it with Atlas Earth before keeping it.
4. The proxy seals it into `ae_atlas` on that browser (HttpOnly, Secure, 30 days). The page's scripts cannot read it.
5. The map and the board read Atlas Earth with it. **Sign out** deletes it.

A popout cannot do this on its own: the browser keeps Atlas Earth's cookie on its own domain, so another site cannot read it.
Only Atlas Earth can change that, by offering OAuth (see `ATLAS_EARTH_OAUTH_REQUEST.md`).

## Keeping the owner's session alive

This applies to the local helper (used by `npm run parcels:collect`) and to the old shared-session setup; with per-visitor
sign-in, each visitor's sealed cookie is renewed in their own browser cookie instead.

Atlas Earth's web app (`app.atlasearth.com`) signs in through its own server (an ASP.NET BFF). The session cookie
`__AE-Web` lasts about an hour and slides forward while it is used; the app also gets a renewed `Set-Cookie` when the
session is refreshed. The proxy now keeps the whole cookie jar, merges every `Set-Cookie` Atlas Earth returns, and calls a
light read (`/api/places/globalleaderboard/1`) every ten minutes through `/auth/keepalive` so the cookie never runs out.

On your computer, `npm run proxy` runs that keep-alive every ten minutes and saves the renewed cookie to
`.env.proxy.local` (re-read on each request, so no restart is needed).

This applies to the local helper (used by `npm run parcels:collect`) and to the old shared-session setup; with per-visitor
sign-in, each visitor's sealed cookie is renewed in their own browser cookie instead.

For the old shared session on the hosted Worker to stay alive 24/7, bind the KV namespace for the rotating cookie in
`worker/wrangler.toml` (`binding = "ATLAS_KV"`, `id = "…"`) and run the scheduled Worker:

1. The KV namespace is already bound in `worker/wrangler.toml`.
2. Set the same keepalive secret on the proxy Worker and the scheduled Worker:

   ```
   npx wrangler secret put KEEPALIVE_KEY -c worker/wrangler.toml
   npx wrangler secret put KEEPALIVE_KEY -c keepalive-worker/wrangler.toml
   ```

3. Deploy the proxy Worker and the scheduled Worker:

   ```
   npm run worker:deploy
   npx wrangler deploy -c keepalive-worker/wrangler.toml
   ```

Without KV the proxy still uses renewed cookies in memory and every page request slides the session; the scheduled
Worker covers the gaps when nobody is visiting. If you set an `ATLAS_COOKIE` secret on the proxy Worker (old shared setup
only), it wins over the value stored in KV.

When Atlas Earth's refresh token finally ends (or the owner signs out), do a fresh sign-in once:

1. On your computer run `npm run proxy`, open the site on `http://localhost:…` and use **Sign in**: the helper opens Atlas Earth's
   own sign-in in a browser window, reads the session, and saves it.
2. Send that session to the proxy Worker as the `ATLAS_COOKIE` secret (old shared setup only), then redeploy the Worker:

   ```
   npx wrangler secret put ATLAS_COOKIE -c worker/wrangler.toml
   npm run worker:deploy
   ```

Switching to per-player OAuth later: the site already runs with `LEADERBOARD_REQUIRES_LOGIN = "true"` and
`VITE_SHARED_SESSION=false`; add the OAuth settings and finish `toPlayerStats` in `server/auth.ts`.

## Saved parcels (the backup for a signed-out visitor)

A visitor who is not signed in sees the static files in `public/parcels/` instead of live tiles, with a **Sign in** button.
Collect or refresh them on your computer, with the session saved by `npm run proxy` + Sign in:

    npm run parcels:collect                           refresh every tile already saved
    npm run parcels:collect -- --around 32.78,-96.8   add the area around a point (--radius N tiles, default 2)
    npm run parcels:collect -- --bbox west,south,east,north

Then `npm run pages:deploy`. A tile not collected shows "No parcel data for this area yet." These files hold no owner names.
