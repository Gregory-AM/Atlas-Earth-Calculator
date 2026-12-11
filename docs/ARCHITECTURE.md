# Atlas Earth Calculator: architecture

Four static pages (React, TypeScript, Vite, Tailwind), all built by `vite build`:

* `/` (`index.html` → `src/home-main.tsx`): the product homepage. It explains the calculator, shows
  a live preview from the player's saved numbers and an FAQ.
* `/calculator/` (`calculator/index.html` → `src/main.tsx` → `App.tsx`): the calculator. Inputs are
  three numbered steps; results are small tile groups, each with a one-line explanation.
* `/rates/` (`rates/index.html` → `src/rates-main.tsx` → `components/rates.tsx`): base rates, ad
  boost tiers, passport bonuses and SRB rules, one topic per section, with the player's tier marked.
* `/challenges/` (`challenges/index.html` → `src/challenges-main.tsx` → `components/challenges.tsx`): the monthly
  challenge-ticket tracker. Tap a level once for planned, twice for completed. Marks live in their own
  localStorage key (`storage/challenges.ts`) and clear when the month changes; data is in `config/challenges.ts`.

It is also an installable PWA (`vite-plugin-pwa`, configured in `vite.config.ts`): the installed app
opens on `/calculator/`, and a service worker precaches all the pages so they work offline. App
icons are generated from `public/favicon.svg` with `npx pwa-assets-generator` (`pwa-assets.config.ts`).

All pages share the saved state through `storage/useAppState.ts`. On the calculator the player types parcels, badges, boosted hours a day
and whether to count Super Rent Boost events; the page shows rent per day, week, month and year.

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
