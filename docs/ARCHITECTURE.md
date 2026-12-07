# Atlas Earth Calculator: architecture

One page (React, TypeScript, Vite, Tailwind). The player types parcels, badges, boosted hours a day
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
  components/ui.tsx form controls
  App.tsx           the page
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
* The rent table is plain math with the ad boost: a second, an hour, a day, a week, a 30-day month
  and a 365-day year, shown with every digit (never rounded to cents). SRB events are shown
  separately, with a "year with SRB events" total.

Money is held as BigInt attodollars (10⁻¹⁸ USD) and multipliers as exact ratios, so nothing is
rounded until it is shown.
