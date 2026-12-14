# Request to Atlas Earth: OAuth access for a fan-made calculator and map

Draft. Fill in the `<…>` parts, then send it to Atlas Earth through their support or developer contact.
Do not include any password, cookie or token in it.

---

**Subject:** Request for OAuth sign-in access for a fan-made Atlas Earth rent calculator and parcel map

Hello Atlas Earth team,

I run a free, fan-made tool for Atlas Earth players: <site name> (<https://yoursite.com>). It has a rent calculator,
an Atlas Bucks planner, and a parcel map with a leaderboard. It is not affiliated with Atlas Earth, and says so on the site.

**What I'm asking for**

An OAuth 2.0 client for "Sign in with Atlas Earth", so each player can sign in with their own account (password, phone PIN,
or Google, Facebook or Apple, on your own sign-in page) and see their own view of the map and leaderboards. I want players on
phones to be able to do this without me handling their password, PIN or session cookie.

**How I would use it**

- The authorization-code flow with PKCE (S256), from a small server I run (not from the browser).
- Redirect URI: `https://<yoursite.com>/api/auth/callback`
- Read-only. I would only read: the signed-in player's basic profile, the leaderboard pages
  (`/places/globalleaderboard`, country, state and city), and map tiles (`/places/tiles/{z}/{x}/{y}.mvt`).
- I would not buy, sell, change, or write anything, and I would not store passwords.
- Each player's token is kept in an encrypted, HttpOnly cookie on my server; nothing is shared between players.
- I cache boards for 60 seconds and fetch tiles only for what a player is looking at, to stay light on your servers.
- Parcel owner names are removed from the tiles before they reach the browser.

**What I need from you**

1. A client id and client secret (confidential client).
2. The authorize URL, token URL, and the scope(s) to request.
3. Confirmation that an OAuth access token is accepted by the `/api` endpoints above. Today your web app authenticates its
   API calls with a session cookie and an `X-CSRF` header, so I need to know whether a bearer token works there, or what the
   supported way to call them is.
4. How to read the signed-in player's profile (the "who am I" endpoint), since `/players/me` does not answer for a web session.
5. Any rate limits, attribution requirements or terms I should follow, and how to tell you if you want me to change or stop.

I'm happy to share the code, change how it works, or stop if you ask. Thank you for the game and for considering this.

<Your name> · <contact email> · <https://yoursite.com>
