# Deploying the proxy so phones can sign in

Phones can't reach the helper on your computer, so mobile sign-in needs the proxy (`server/`) hosted online and Atlas Earth's
OAuth. Until then phones use the saved snapshots. Read "Going live" in ARCHITECTURE.md alongside this.

## Before you start

- [ ] Atlas Earth has sent you an OAuth client id and secret, the authorize and token URLs and the scope
      (see `ATLAS_EARTH_OAUTH_REQUEST.md`).
- [ ] You know whether their access token works against `/api` (bearer) or not. If it does not, per-player sign-in cannot
      work and the deploy below is pointless; ask them what the supported way is.
- [ ] The site and the proxy share a registrable domain, e.g. `yoursite.com` and `api.yoursite.com`. The session cookie is
      `SameSite=Lax`; a different site would not send it.

## Deploy (Cloudflare Workers shown; any host that runs fetch handlers works)

1. Wrap the handler: `export default { fetch: (request, env) => handle(request, env) };` using `handle` from `server/index.ts`.
2. Set these on the host (secrets for the first four):

   | Name | Value |
   |---|---|
   | `OAUTH_CLIENT_ID`, `OAUTH_CLIENT_SECRET` | from Atlas Earth |
   | `SESSION_SECRET` | 32+ random characters (rotating it signs everyone out) |
   | `OAUTH_AUTHORIZE_URL`, `OAUTH_TOKEN_URL`, `OAUTH_SCOPE` | from Atlas Earth |
   | `ATLAS_API_BASE` | `https://app.atlasearth.com/api` |
   | `ATLAS_ME_PATH` | the "who am I" path they give you |
   | `ALLOWED_ORIGIN` | `https://yoursite.com` (no trailing slash) |
   | `PUBLIC_BASE` | `https://api.yoursite.com` |
   | `LEADERBOARD_REQUIRES_LOGIN` | `true` |

3. Do **not** set `ATLAS_COOKIE`, `ATLAS_API_TOKEN` or `ALLOW_COOKIE_PASTE` on the hosted proxy. They make one shared login for
   every visitor.
4. Give Atlas Earth the redirect URL `https://api.yoursite.com/auth/callback`.
5. Finish `toPlayerStats` in `server/auth.ts` (the one `TODO`) against the real "me" reply, so the navbar can show the name.
6. Build the site with `VITE_LEADERBOARD_API=https://api.yoursite.com` and deploy it.

## Check it works (use a phone on mobile data, not your home Wi-Fi)

- [ ] The map opens and shows the **Sign in** button (it is hidden on phones when no hosted feed is set).
- [ ] Tapping it goes to Atlas Earth's page; signing in with the PIN and with Google/Facebook/Apple both return to `/map/`.
- [ ] The navbar shows your name; the leaderboard and parcels are live; Sign out returns to the snapshots.
- [ ] `GET https://api.yoursite.com/auth/status` says `"mode":"login"`.
- [ ] Opening the site in a private window shows a signed-out state (nothing shared between visitors).
- [ ] The tile and leaderboard calls from a signed-out visitor answer 401, not data.

## Not yet verified

The per-player map tiles and leaderboard have been tested only against a mock Atlas Earth. The sign-in redirect and token
exchange have never run against the real service.
