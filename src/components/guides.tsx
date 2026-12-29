/**
 * The written guide for every page. Each one explains the page from top to bottom in plain words, so a new player
 * can understand what to type in and what the numbers mean. Shown by the PageInfo button in the page header.
 */
import type { ReactNode } from "react";
import {
  AD_INTERVAL_MINUTES,
  BUCKS_PER_AD,
  BUCKS_RATE,
  LOGIN_BASE,
  LOGIN_CYCLE_DAYS,
  LOGIN_MILESTONES,
  PARCEL_PRICE_AB,
  SRB_EVENT_HOURS,
  SRB_MULTIPLIER,
  SRB_PARCEL_CAP,
  WHEEL_SPIN_AB_AVG,
} from "../config/game";
import { LADDER_FREE_AB, LADDER_PASS_AB } from "../engine/planner";
import { formatCount, formatMultiplier } from "../utilities/money";
import type { PageGuide } from "./page-info";

/** A short bulleted list inside a guide section. */
function List({ items }: { items: ReactNode[] }) {
  return (
    <ul className="list-disc space-y-1.5 pl-4 marker:text-subtle">
      {items.map((item, i) => (
        <li key={i}>{item}</li>
      ))}
    </ul>
  );
}

/* ------------------------------------------------------------- rent calculator */

export const CALCULATOR_GUIDE: PageGuide = {
  title: "Rent calculator",
  intro: "How this page turns your parcels into rent, and where every number comes from.",
  sections: [
    {
      heading: "What this page shows",
      body: (
        <p>
          Atlas Earth pays you rent every second for the parcels you own. This page works out that rent per second, hour, day, week, month and year, using
          your parcels, your passport badges, your ad boost and Super Rent Boost events. Every digit is exact and nothing is rounded to cents.
        </p>
      ),
    },
    {
      heading: "Your parcels",
      body: (
        <>
          <p>Type how many parcels you own of each rarity. Rarer parcels pay more each second.</p>
          <List
            items={[
              "Common: $0.0000000011 a second",
              "Rare: $0.0000000016 a second",
              "Epic: $0.0000000022 a second",
              "Legendary: $0.0000000044 a second",
            ]}
          />
          <p>You can also open a player on the parcel map and send their parcel counts here with Use in calculator.</p>
        </>
      ),
    },
    {
      heading: "Passport badges",
      body: (
        <p>
          Location badges raise your passport tier, and each tier adds a rent bonus. It starts at +5% with 1 badge and reaches +25% at 101 badges. The
          bonus multiplies your rent once: a 2× boost with +25% passport pays 2.5×.
        </p>
      ),
    },
    {
      heading: "Ad boost",
      body: (
        <>
          <p>
            Watching an ad adds one hour of rent boost. The boost comes from how many parcels you own and where you are, so pick your location first. Fewer
            parcels means a bigger boost: in the United States it is {formatMultiplier(30)} up to 150 parcels and steps down to {formatMultiplier(2)} from
            1,501 parcels. Other countries have their own tables.
          </p>
          <p>
            Set the hours a day you keep the boost running. A day counts those hours at your boost and the rest at 1×. If you turn the boost off, the page
            counts your rent at 1× all day.
          </p>
        </>
      ),
    },
    {
      heading: "Super Rent Boost events",
      body: (
        <>
          <p>
            During an SRB event, a running ad boost pays {formatMultiplier(SRB_MULTIPLIER)} instead of your normal boost, for {SRB_EVENT_HOURS} hours. Two
            events a month is normal.
          </p>
          <p>
            Only your first {formatCount(SRB_PARCEL_CAP)} parcels earn {formatMultiplier(SRB_MULTIPLIER)}. Parcels beyond that keep your normal boost, and
            the page shows your average for the event.
          </p>
          <p>The gold SRB panel shows what one event, an average month and a year pay, and the year total includes the events.</p>
        </>
      ),
    },
    {
      heading: "Normal boost or SRB now",
      body: (
        <p>
          The switch at the top of the result lets you look at an SRB event while it is running. Choose SRB to see the event rent for an hour, a day or the
          whole event, next to the rent you would earn in the same time on your normal boost.
        </p>
      ),
    },
    {
      heading: "The rest of the page",
      body: (
        <List
          items={[
            "Time to a goal: pick any dollar amount and see how long your daily rent takes to reach it. Long goals count your SRB events.",
            "Where your rent comes from: each rarity's share of your daily rent.",
            "How it's worked out: the same numbers as above, shown step by step with your inputs.",
          ]}
        />
      ),
    },
    {
      heading: "What is saved",
      body: (
        <p>
          Your parcels, badges and boost settings are saved in this browser on this device. The Atlas Bucks and Goal planner pages read the same saved
          numbers. Reset clears the calculator back to its defaults.
        </p>
      ),
    },
  ],
};

/* ------------------------------------------------------------- atlas bucks */

export const BUCKS_GUIDE: PageGuide = {
  title: "Atlas Bucks planner",
  intro: "How this page turns your ads and daily login bonus into a date for your Atlas Bucks goal.",
  sections: [
    {
      heading: "What this page shows",
      body: (
        <p>
          Atlas Bucks (AB) are the game's currency: {PARCEL_PRICE_AB} AB buys one parcel. This page adds what you have to what you will collect each day and
          tells you how long it takes to reach your goal.
        </p>
      ),
    },
    {
      heading: "Reach a goal or earn over time",
      body: (
        <p>
          Both modes count the days until your balance reaches the number you set, adding each day's login bonus and the ads you watch, then taking off
          the Atlas Bucks you already have. Reach a goal gives you quick picks like 100, 500 or 10,000 AB. Earn over time lets you type any amount.
        </p>
      ),
    },
    {
      heading: "Your plan",
      body: (
        <List
          items={[
            <>
              Balance: the Atlas Bucks you have now. The +{BUCKS_PER_AD} button adds one ad you watched, the daily button adds your next login bonus, and
              Undo steps back.
            </>,
            "Account: Free or Explorer Club. Explorer Club pays a bigger daily login bonus on every day of the cycle.",
            "Goal: the amount of Atlas Bucks you want to have.",
            `Ad time: the hours a day you keep watching ads. An ad is ready every ${AD_INTERVAL_MINUTES} minutes and pays ${BUCKS_PER_AD} AB, so 24 hours is 72 ads.`,
            `Login day: which day of the ${LOGIN_CYCLE_DAYS}-day login cycle you collected today. The bonus grows over the cycle and pays much more on days ${LOGIN_MILESTONES.map((m) => m.day).join(", ")}.`,
          ]}
        />
      ),
    },
    {
      heading: "Reading the answer",
      body: (
        <List
          items={[
            "The big number is the days left to your goal, with the date it lands on. The bar shows how far your balance is toward it.",
            "The chart draws your balance day by day up to the goal. Big login days are marked, and the bars under it show what each day pays.",
            "Plan details adds it up: what you still need, how many ads to watch, and what the goal leaves over.",
            "What would get you there sooner shows how many days you save by watching every ad or two more hours a day.",
            "The patience card shows the web pack your goal would cost, so you can see what waiting earns for free.",
            "Day 1 of the cycle shows the big login days still to come.",
          ]}
        />
      ),
    },
    {
      heading: "What is saved",
      body: (
        <p>
          Your balance, ad time, account, login day and goal are saved in this browser and shared with the other pages. The daily login bonus is one of
          those numbers, so Explorer Club and the login day also change the Goal planner.
        </p>
      ),
    },
  ],
};

/* ------------------------------------------------------------- goal planner */

export const PLANNER_GUIDE: PageGuide = {
  title: "Goal planner",
  intro: "How this page adds up every Atlas Bucks source over a chosen time and compares the total with a parcels goal.",
  sections: [
    {
      heading: "What this page does",
      body: (
        <>
          <p>
            Pick how many parcels you want to end with and how many months you give yourself. The planner only charges you for the extra parcels you do
            not own yet ({PARCEL_PRICE_AB} AB each). It adds your banked Atlas Bucks, any rent you convert, and everything you collect each day, then
            compares the total with the cost of those extra parcels.
          </p>
          <p>If the total covers the goal, the page says when you reach it. If not, it shows how much you are short and what would close the gap.</p>
        </>
      ),
    },
    {
      heading: "Goal and time",
      body: (
        <>
          <p>
            Parcels you own is read from your rent calculator, because the site keeps one set of numbers. It is not charged again. Tap the number to open
            the calculator and change your parcels.
          </p>
          <p>
            Target parcels is the total number of parcels you want to end with. The line under it shows how many more you need to buy and what they cost.
            Time available is your deadline in months; a month counts as about 30 days. The quick picks fill in common parcel counts and lengths of time.
          </p>
        </>
      ),
    },
    {
      heading: "Starting Atlas Bucks",
      body: (
        <>
          <p>Banked now is the Atlas Bucks you already have, counted before anything else.</p>
          <p>
            Rent to convert takes rent money you already earned in the game and turns it into Atlas Bucks. Converting gives up money you could withdraw,
            so it is your choice. The rate depends on when you convert: {BUCKS_RATE.base} AB per $1 normally, {BUCKS_RATE.monthEnd} after the last
            Thursday of the month, and {BUCKS_RATE.december} in December.
          </p>
        </>
      ),
    },
    {
      heading: "Free sources",
      body: (
        <List
          items={[
            `Ad time: the hours a day you watch ads (one every ${AD_INTERVAL_MINUTES} minutes). Pick US for ${BUCKS_PER_AD} AB an ad or International for 1 AB an ad.`,
            `Wheel spins: spins you make a day. Prizes are random; community data averages about ${WHEEL_SPIN_AB_AVG} AB a spin, so the page treats it as an average.`,
            "Badge income: Atlas Bucks a day from the titles you hold. It varies a lot by title, so enter your own average.",
            "Other free Atlas Bucks: Atlas Bucks a day from the arcade, mini-games and surveys. Enter what you really get.",
            `Free challenge ladder: the free track of the monthly season pass ladder pays ${formatCount(LADDER_FREE_AB)} AB a month. Leave it off if you do not finish the ladder.`,
            `Premium challenge pass: the paid pass track adds ${formatCount(LADDER_PASS_AB)} AB a month in pass rewards. Turn it on only if you own the pass and finish the ladder.`,
          ]}
        />
      ),
    },
    {
      heading: "Account and login",
      body: (
        <p>
          Free or Explorer Club sets your daily login bonus: {LOGIN_BASE.free} AB a day on the free plan and {LOGIN_BASE.explorer} AB a day on Explorer
          Club on normal days, with bigger milestone days. Login day is the day of the {LOGIN_CYCLE_DAYS}-day cycle you collected today; the planner
          counts the bonuses from tomorrow on.
        </p>
      ),
    },
    {
      heading: "Reading the result",
      body: (
        <List
          items={[
            "The top panel says Goal reached or how many Atlas Bucks you are short at the end of your plan, with your target, your daily rate and your end balance.",
            "Balance over time draws your balance from today to the end of the plan, against your goal.",
            "Where it comes from lists each source and how much it adds.",
            "Ways to close the gap, when you are short: convert more rent, watch more ads a day, add more free Atlas Bucks a day, buy web packs at their real prices, or give it more time.",
            "Room to spare, when you reach the goal: the date you reach it, how many days early, and what is left over.",
          ]}
        />
      ),
    },
    {
      heading: "Good to know",
      body: (
        <p>
          Everything is an estimate from the game's published rates and the ladder on this site. Wheel prizes, badge income and the arcade, mini-game and
          survey rewards change, so treat those lines as averages. Your plan is saved in this browser, and balance, ad time, account and login day are
          shared with the rest of the site.
        </p>
      ),
    },
  ],
};

/* ------------------------------------------------------------- season pass */

export const SEASON_PASS_GUIDE: PageGuide = {
  title: "Season pass",
  intro: "How the Season pass status page, the reward ladder and the challenge tracker work.",
  sections: [
    {
      heading: "Three pages in one place",
      body: (
        <>
          <p>
            The Season pass page shows your month at a glance: rewards collected, Atlas Bucks left, level progress, the countdown and your challenge ticket
            status. Every month Atlas Earth runs a challenge ladder. Each level pays a free reward, and a season pass unlocks a second reward on the same
            level.
          </p>
          <p>
            Use the switch under the header, or the two cards on the Season pass page, to open the Reward ladder and the Challenges. All three pages share
            the same saved ticks.
          </p>
        </>
      ),
    },
    {
      heading: "The reward ladder",
      body: (
        <>
          <p>
            The Reward ladder page lists all levels with the free and season pass rewards. Tap a reward when you collect it. Tap a level number to tick every
            level up to it, or tap it again to undo. Clear all ticks starts the month over.
          </p>
          <p>
            The free track pays {formatCount(LADDER_FREE_AB)} Atlas Bucks a month, plus some Bid Tokens and a badge. The season pass adds{" "}
            {formatCount(LADDER_PASS_AB)} more Atlas Bucks, Diamonds and a Legendary parcel upgrade. Switch your track in the panel; pass rewards stay locked
            until you switch to the season pass. The panel also counts down the days, hours, minutes and seconds until the reset at the start of next month.
          </p>
        </>
      ),
    },
    {
      heading: "Challenges and tickets",
      body: (
        <>
          <p>
            The Challenges page lists every monthly challenge and its levels. Each level shows what it asks for and the Challenge Tickets it pays, such as 9
            for 25 tickets. Tap a challenge to plan it (gold). Tap it again when it is done (green). Tap it a third time to clear it.
          </p>
          <p>
            The progress bar adds your completed and planned tickets toward the {formatCount(1600)}-ticket goal. Completed tickets count toward the goal;
            planned tickets show what is still in reach, with the next reward in line. Every reward on the ladder unlocks at a ticket count, from 20 to{" "}
            {formatCount(1600)} tickets.
          </p>
          <p>
            Some challenges, such as AMP, are only in the USA. Switch the location to Global to hide them and see your totals for the rest of the world. Reset
            table clears all marks for the month. Tickets expire at the end of each month.
          </p>
        </>
      ),
    },
    {
      heading: "What is saved",
      body: (
        <p>
          Your reward ticks and track are saved in this browser on this device. Challenge marks are saved per month and start fresh when the new catalog
          arrives. Ticks start fresh each month; whether you own the pass is kept. Nothing is sent anywhere and no account is needed.
        </p>
      ),
    },
  ],
};

/* ------------------------------------------------------------- rates & tiers */

export const RATES_GUIDE: PageGuide = {
  title: "Rates and tiers",
  intro: "Every number that sets your rent, in one place, with your own tiers marked.",
  sections: [
    {
      heading: "How the numbers combine",
      body: (
        <p>
          Base rent comes from your parcels. Your ad boost and your passport bonus then multiply it: base rent × ad boost × passport = your rent. The side
          panel shows your own multiplier from the numbers saved in the calculator.
        </p>
      ),
    },
    {
      heading: "Base rent",
      body: <p>Each parcel earns a fixed amount every second, set by its rarity. Common pays the least and Legendary pays the most. The table shows each rate per second, hour and day.</p>,
    },
    {
      heading: "Ad boost",
      body: (
        <p>
          Each ad you watch adds an hour of boost. The boost is bigger when you own fewer parcels, and each location group has its own tier table. Pick
          your location in the calculator and your current tier is lit up here.
        </p>
      ),
    },
    {
      heading: "Passport bonus",
      body: (
        <p>
          Location badges raise your passport tier, and every tier adds a rent bonus. It starts at +5% with 1 badge and reaches +25% at 101 badges. The
          bonus multiplies your rent once: a 2× boost with +25% works out to 2.5×.
        </p>
      ),
    },
    {
      heading: "Super Rent Boost",
      body: (
        <p>
          During an SRB event, a running ad boost pays {formatMultiplier(SRB_MULTIPLIER)} instead of your normal boost for {SRB_EVENT_HOURS} hours. Only
          your first {formatCount(SRB_PARCEL_CAP)} parcels earn {formatMultiplier(SRB_MULTIPLIER)}; any parcels beyond that keep your normal boost. The two
          boosts never stack.
        </p>
      ),
    },
  ],
};

/* ------------------------------------------------------------- parcel map */

export const MAP_GUIDE: PageGuide = {
  title: "Parcel map",
  intro: "How to read the map, look up a place and find who owns a parcel.",
  sections: [
    {
      heading: "What this page shows",
      body: (
        <p>
          A live map of parcels bought in Atlas Earth. Each owned parcel is drawn in its rarity colour. The map opens on your location if you allow it,
          otherwise on the last place you looked at or the whole world.
        </p>
      ),
    },
    {
      heading: "Finding a place",
      body: <p>Type a city, an address or a place in the search box and press Enter. The map jumps there.</p>,
    },
    {
      heading: "Layers at the bottom",
      body: (
        <List
          items={[
            "Parcels: show or hide the owned parcels.",
            "Grid: show or hide the parcel grid lines.",
            "Owners: show or hide the owner outlines and names.",
            "Rarity chips: turn each rarity (Common, Rare, Epic, Legendary) on or off.",
          ]}
        />
      ),
    },
    {
      heading: "A parcel card",
      body: (
        <p>
          Click a parcel to see its rarity, its owner, the place and the grid position. A player's card shows how many parcels they own in total. Use in
          calculator sends their parcel counts to the rent calculator. Copy copies the location and Open in Maps opens it in Google Maps.
        </p>
      ),
    },
    {
      heading: "Leaderboard",
      body: <p>The Leaderboard button opens the biggest landowners, worldwide or for the place you are looking at. Tap a player to jump to their parcels.</p>,
    },
    {
      heading: "Zoom and locate",
      body: <p>The buttons on the left zoom in, zoom out and go to your own location. You can also move and zoom the map with your mouse, finger or the scroll wheel.</p>,
    },
    {
      heading: "How current the data is",
      body: (
        <p>
          Parcels can lag the game by up to an hour and owner totals by up to a day. A place nobody has looked at yet is loaded the first time someone
          opens it.
        </p>
      ),
    },
  ],
};
