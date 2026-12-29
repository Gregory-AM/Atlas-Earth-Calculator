# Atlas Earth Calculator: architecture

Four static pages (React, TypeScript, Vite, Tailwind), all built by `vite build`. The dashboard and the map are hidden for now: their code and pages stay in the repo, but they are not in the build, not in the site navigation, and old links redirect to the homepage (`public/_redirects`).

* `/` (`index.html` → `src/home-main.tsx`): the product homepage. It explains the calculator, shows
  a live preview from the player's saved numbers and an FAQ.
* `/calculator/` (`calculator/index.html` → `src/main.tsx` → `App.tsx`): the calculator. Inputs are
  three numbered steps; results are small tile groups, each with a one-line explanation.
* `/bucks/` (`bucks/index.html` → `src/bucks-main.tsx` → `components/bucks.tsx`): the Atlas Bucks calculator, separate from rent: ads plus the
  90-day daily login bonus (free or Explorer Club), and how many days a chosen amount takes (`engine/bucks.ts`).
* `/planner/` (`planner/index.html` → `src/planner-main.tsx` → `components/planner.tsx`): the goal planner: a parcels goal (100 AB each) over a
  chosen number of months, adding banked Atlas Bucks, rent converted at 25/33/40 AB per $1, the daily login bonus, ads, wheel spins, badge income,
  other free sources and the monthly challenge ladder, then the gap and what closes it (more ads, more rent, web packs, more free AB or more time)
  (`engine/planner.ts`, saved inputs in `storage/planner.ts`; balance, ad time, account and login day come from the shared saved state).
* `/rates/` (`rates/index.html` → `src/rates-main.tsx` → `components/rates.tsx`): base rates, ad
  boost tiers, passport bonuses and SRB rules, one topic per section, with the player's tier marked.

* `/map/` (hidden; `map/index.html` → `src/map-main.tsx` → `components/map.tsx`): the parcel map, a full-screen app. The map fills the
  window and everything floats over it: a top bar (page menu, place search, leaderboard switch, account), a layer dock,
  zoom/locate buttons, a parcel card and the **leaderboard** (the biggest landowners, global down to city, docked on
  the right). It opens on the player's own location (browser geolocation), else a shared link, else the last view, else
  the world. The parcels are Atlas Earth's own vector tiles, read through the proxy; the leaderboard needs it too
  (`VITE_LEADERBOARD_API`, see "Leaderboard data" below), and both fall back to dated snapshots. Place search asks
  OpenStreetMap's Nominatim, only on Enter.

It is also an installable PWA (`vite-plugin-pwa`, configured in `vite.config.ts`): the installed app
opens on `/calculator/`, and a service worker precaches every page so they work offline. App
icons are generated from `public/favicon.svg` with `npx pwa-assets-generator` (`pwa-assets.config.ts`).

All pages share the saved state through `storage/useAppState.ts`. On the calculator the player types parcels, badges, boosted hours a day
and whether to count Super Rent Boost events; the page shows rent per day, week, month and year. A player opened from the map
with Use in calculator is followed: the calculator reads their numbers again every 30 seconds and when the page comes back to
the front, so a parcel set down since the last read is added automatically.

```
src/
  config/game.ts    rates, US boost tiers, passport tiers, SRB rules, defaults
  models/types.ts   saved state and engine types
  engine/           every rent formula (pure functions, BigInt attodollars)
    rent.ts           base rent per second from the four rarities
    boost.ts          ad boost from the parcel tier, or the number the player typed
    passport.ts       passport bonus from badges
    schedule.ts       boosted hours, SRB events and the 150,000-parcel SRB cap → average multiplier
    segments.ts       exact arithmetic: base × boost × passport × duration
    index.ts          calculate(state) → everything the page shows
  storage/          defaults, reading saves (including v1 and v2 saves), localStorage
  storage/useAppState.ts  saved state + theme, shared by both pages
  components/ui.tsx form controls
  components/home.tsx  homepage sections, site nav and footer (shared by every page)
  components/rates.tsx the Rates & tiers page
  App.tsx           the calculator page
scripts/verify.ts   calculation tests (`npm run verify`)
```

## Leaderboard data

```
src/leaderboard/types.ts   LeaderboardPage / LeaderboardEntry: the only shape the page reads
src/leaderboard/snapshot.ts  four real boards read from the API on 2026-12-14 (Global, United States, Texas,
                             Cedar Park, 25 rows each); any other place is empty
src/leaderboard/client.ts  loadLeaderboard(): the snapshot, or GET {VITE_LEADERBOARD_API}/leaderboard/{scope}/…?page=n
src/map/client.ts          tile template, zoom limits and the shared view in the address bar
server/atlas.ts            the Atlas Earth base URL, the X-CSRF header and which credential to use
server/leaderboard-proxy.ts  Request → Response handler (not deployed): /places/{scope}leaderboard/… then one
                             public profile per row, maps it to LeaderboardPage, caches it for 60 s
server/map-proxy.ts        /map/tiles/{z}/{x}/{y}.mvt → /places/tiles/{z}/{x}/{y}.mvt (parcels, zoom 14), cached for 30 s;
                             /map/boundaries/{z}/{x}/{y}.mvt → /earth-places/tiles/{z}/{x}/{y}.mvt (country/state/city outlines at
                             zooms 3, 6, 11 — the same paths and zooms the game's own map uses);
                             /map/players/{id} (name, parcels, badges, rent), cached for 5 min, `?fresh=1` for the calculator;
                             /map/me (the signed-in player's own id, for the gold outline on their parcels)
server/atlas.ts            keeps the rotating Atlas Earth Cookie header (merges every Set-Cookie it sends back),
                             stores the latest in KV when bound and runs the light keep-alive read
server/keepalive.ts        /auth/keepalive: a light signed-in read that slides Atlas Earth's BFF session cookie
worker/                    the proxy as a Cloudflare Worker, routed at /api/* on the site
keepalive-worker/          scheduled Cloudflare Worker calling /auth/keepalive every 10 minutes
scripts/api-check.ts       `npm run verify:api`: both routes against a pretend Atlas Earth (24 checks)
```

The game's endpoints need a login, so the browser never calls Atlas Earth: the proxy holds the credential and
the site only talks to the proxy. Atlas Earth's web app signs in through an ASP.NET BFF (`/bff/user`, `/bff/login`) with a
short sliding `__AE-Web` cookie and refresh tokens; its map loads `/api/places/tiles/{z}/{x}/{y}.mvt` with `X-CSRF: 1`
and the session cookie, plus boundary tiles at lower zooms. The proxy merges the `Set-Cookie` renewals it receives and
keeps the session alive with `/auth/keepalive`, so the live map no longer pauses after the copied cookie ages out. An
open map also reloads its live tiles every 60 s (and when the tab returns), using a fresh URL to bypass caches.

What the game answers, read from its own web client (`app.atlasearth.com`) on 2026-12-14:

```
GET /api/places/globalleaderboard/{page}                [{ rank, playerId, parcelCount, lastPurchaseAt }]
GET /api/places/countryleaderboard/{country}/{page}     same rows; country "usa"
GET /api/places/stateleaderboard/{country}/{state}/{page}
GET /api/places/cityleaderboard/{country}/{state}/{city}/{page}
GET /api/players/profile/{playerId}                     { id, username, profileImageUrl, parcelCount, highestTitle }
GET /api/places/tiles/{z}/{x}/{y}.mvt                   vector tile, layer "parcels": x, y, rarity (0-3), owner, model
```

25 rows a page, so the Global board is page 1 to 20 (top 500); a later page answers 204 with no body. Every
call needs `X-CSRF: 1` plus `Authorization: Bearer <token>` (the web client's own way), or the browser's
session Cookie header instead of the token.

### Connecting an account (OAuth, needs Atlas Earth to enable it)

```
server/index.ts              router: /auth/login, /auth/callback, /auth/me, /auth/logout, /leaderboard/…
server/auth.ts               OAuth 2.0 authorization code + PKCE; tokens kept server-side, renewed with the refresh token
server/session.ts            AES-GCM sealed cookies (HttpOnly, Secure, SameSite=Lax), PKCE helpers
server/http.ts               Env settings, CORS for the one allowed origin, safe return paths
src/leaderboard/auth.ts      the page's three calls: connectUrl(), loadMe(), disconnect()
scripts/auth-check.ts        `npm run verify:auth`: the whole flow against a pretend Atlas Earth (29 checks)
```

Players sign in on Atlas Earth's own page, so the site never sees a password. The access and refresh tokens live
only in a sealed cookie the page's scripts cannot read. The page polls every 60 s while visible, and again when
the tab regains focus or the network returns, so a connected player's stats and the board stay current.

**Going live** (the data half and per-visitor cookie sign-in work today; password-less OAuth waits on Atlas Earth enabling it):
1. Deploy `server/` **on the same site as the page**: the session cookie is `SameSite=Lax`, so a different site would not send it.
   The static site is on Cloudflare Pages and the proxy is a Cloudflare Worker routed at `/api/*` on the same address (`worker/index.ts`, `worker/wrangler.toml`), see `docs/DEPLOY_PROXY.md`.
2. Set the secrets on the host: every field of `Env` in `server/http.ts` (`SESSION_SECRET` = 32+ random characters,
   `ATLAS_API_BASE=https://app.atlasearth.com/api`), and one credential:
   * `ATLAS_API_TOKEN`: a bearer token, if Atlas Earth ever issues one. Atlas Earth's own site authenticates with a session cookie, not a bearer header, so this has not been shown to work.
     (DevTools → Network → request headers). It stops working when that session ends.
   * `ATLAS_COOKIE`: the whole `Cookie` header of a signed-in `/api/` request (DevTools → Network). This is what the site itself uses, and it works with `X-CSRF: 1`. It expires and is your own login.
   * Locally: `npm run proxy` runs the proxy on port 8787, reading `ATLAS_COOKIE` from the git-ignored `.env.proxy.local`. Start the site with `VITE_LEADERBOARD_API=http://localhost:8787`.
   * **Sign-in popout** (`src/components/sign-in.tsx`, `server/cookie.ts`): "Sign in for live data" on the map and leaderboard. A page cannot read
     Atlas Earth's cookies, so the player signs in on Atlas Earth's own page, pastes the `Cookie` header, and the page POSTs it to
     `/auth/cookie` on the proxy, which checks it against Atlas Earth before keeping it (and writes it to `.env.proxy.local` when run
     with `npm run proxy`). With no proxy configured, the popout switches the page to `http://localhost:8787` (stored in `localStorage`).
     The endpoint is off unless `ALLOW_COOKIE_PASTE=true` (only `scripts/dev-proxy.ts` sets it, because there the cookie is one shared login for your
     own computer) or `VISITOR_SIGN_IN=true` (a hosted site, where the session is sealed into that visitor's own browser cookie by
     `server/visitor.ts`, so each visitor reads with their own account and nothing is shared). The live site uses the hosted
     visitor sign-in: the site is built with `VITE_SHARED_SESSION=false`, so every page shows **Sign in**.
     Whenever Atlas Earth sends a renewed session cookie (`Set-Cookie`), the proxy merges it and seals a fresh `ae_atlas`
     cookie back to that visitor, so their own session stays alive while they use the map.
3. Build the site with `VITE_LEADERBOARD_API=https://yoursite.com/api` (on Pages, put it in `.env.production`).
4. For "Connect your Atlas Earth account", get the OAuth settings from Atlas Earth (client ID and secret, the
   authorize and token URLs, the scope, the "me" path), set them, and give them the redirect URL
   `${PUBLIC_BASE}/auth/callback`. Then fill in the one remaining `TODO` (`toPlayerStats` in auth.ts).

`LEADERBOARD_REQUIRES_LOGIN=true` (set on the live proxy Worker in `worker/wrangler.toml`) makes the leaderboard and the map read with the signed-in player's own session (nothing cached or shared between visitors), and a signed-out visitor gets a 401 and sees the saved parcels. A visitor's session comes first, whether it is a per-visitor sealed cookie (`server/visitor.ts`) or an OAuth token (not available from Atlas Earth yet). Without the flag the proxy uses the server credential above and shares a 60-second cache. Do not set `ATLAS_COOKIE` or `ATLAS_API_TOKEN` on the per-visitor site. Be considerate: the boards and tiles are Atlas Earth's data.

## Rent model

* Base rent per second = Σ parcels × rate for each rarity.
* Passport factor = 1 + bonus% / 100. It multiplies everything once: 2× with +25% is 2.5×.
* A day = boosted hours × ad boost + the other hours × 1. A full-day multiplier is never assumed.
* During an SRB event a running ad boost pays 50× instead of the ad boost (never both). Only the
  first 150,000 parcels earn 50×; parcels past that keep the ad boost. Parcels are taken as an even
  mix of the portfolio.
* SRB events: 2 a month by default, 32 hours each (64 hours a month), boosted the whole time.
  A year = regular days, with those SRB hours at 50× replacing the same hours.
* The Normal boost / Super Rent Boost switch shows what a running SRB event earns: an hour, a day
  and the whole event, against the same hours on the normal routine.
* The rent table is plain math with the ad boost: a second, an hour, a day, a week, a month (the current calendar month)
  and a 365-day year, shown with every digit (never rounded to cents). SRB events are shown
  separately, with a "year with SRB events" total.

Money is held as BigInt attodollars (10⁻¹⁸ USD) and multipliers as exact ratios, so nothing is
rounded until it is shown.

## Player dashboard pages (`/tracker/`, hidden)

The dashboard is hidden from the application: `/tracker/` is not a build input, not in the navigation, tools grid, footer or PWA shortcuts, and old links redirect to the homepage. To show it again, add `tracker: "tracker/index.html"` to the build inputs in `vite.config.ts`, add the tracker entry to `PAGES`, `TOOLS` and `FOOTER_TOOLS` in `src/components/home.tsx`, restore the PWA shortcut and remove the `/tracker` redirects in `public/_redirects`.

The signed-in dashboard (`src/tracker/dashboard.tsx`) is a full-width workspace (`.dl` design tokens in `src/index.css`) with a grouped sidebar, a context top bar and a slide-over navigation drawer on small screens. It has twelve pages in four sidebar groups:

* **Account**: Overview (rent rate, account position, rent by period from snapshots or estimates, account history chart with metric and range selectors, rarity composition, four progression tracks, insights, goals, activity, minigames, growth), Portfolio (rarity table with odds and drift, income, passport, boost tiers, projections, parcel form), Earnings (rent at every scale, history chart with metric and range switches, period changes, projection horizon, rent milestones, sortable rarity income, what-if calculator).
* **Income**: Boost (multiplier, manual override and timer, with/without boost, missed rent, boost-day log and chart, US tier table), Passport (badges, tiers, state vs city, bonus rent, badge collection and log), Atlas Bucks (balance, earned/spent, filterable and sortable transaction ledger, purchase milestones, manual transaction and rollup forms), Minigames.
* **Plan**: Goals & milestones (CRUD goals in `users/{uid}/goals`, progress, filters and ETAs from history), Insights (derived alerts with read state, read filter and category preferences, next milestones).
* **Manage**: History & data (ROI, break-even, snapshots with filter, CSV/JSON exports, sync status, event ledger), Daily sheet, Settings (profile, theme, display currency, overview layout, connection status, exports, account deletion).

All pages read `PageProps` from `src/tracker/dash/props.ts` and build on the shared kit in `src/tracker/dash/kit.tsx` (`PageHeader`, `Panel`, `Metric`, `Tag`, `Segmented`, `Bar`, `EmptyState`, `ErrorState`, `Skeleton`, `Disclosure`, `useSort`/`SortHeader`, `EventList`, `SourcesBody`). Flat surfaces, hairline borders and the `var(--d-*)` tokens replace the old gradients and glow cards. Figures come from `deriveDashboard` (`src/tracker/dash/derive.ts`) which combines `src/domain/tracker.ts` with `src/domain/analytics.ts`. Charts (`src/tracker/dash/charts.tsx`) are plain SVG (line/area with axes and hover inspector, signed bars, donut, stacked bar, sparkline) with no chart dependency. `PlayerDashboard` also takes a `preview` prop with static data; in that mode it does not open Firestore listeners.
