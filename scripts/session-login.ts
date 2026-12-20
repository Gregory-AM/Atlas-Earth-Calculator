/**
 * Establishes the backend's Atlas Earth session through an authorised sign-in. `npm run session:login`
 *
 * Opens Atlas Earth's own sign-in page in an Edge or Chrome window on this computer. The owner signs in there as usual
 * (phone code, Google, Facebook or Apple). The helper reads the resulting session from that window, keeps it only if Atlas
 * Earth accepts it, and hands it to the session manager, which stores it encrypted. Passwords are typed into Atlas Earth's
 * page and never reach this code. Nothing is generated or forged: without a real sign-in there is no session.
 */
import { BrowserSignIn } from "./browser-login";
import { openBackend } from "../server/backend";
import type { Env } from "../server/http";

const { store, session } = openBackend();
const env = {
  ALLOWED_ORIGIN: "",
  PUBLIC_BASE: "",
  ATLAS_API_BASE: process.env.ATLAS_API_BASE ?? "https://app.atlasearth.com/api",
  ATLAS_ME_PATH: "/players/me",
  OAUTH_CLIENT_ID: "",
  OAUTH_CLIENT_SECRET: "",
  OAUTH_AUTHORIZE_URL: "",
  OAUTH_TOKEN_URL: "",
  OAUTH_SCOPE: "",
  SESSION_SECRET: "x".repeat(32),
  // The helper verified the session with Atlas Earth; the manager verifies it again and keeps it encrypted.
  persistCookie: async (cookie: string) => {
    if (cookie) await session.establish(cookie);
  },
} as Env;

const signIn = new BrowserSignIn(env, { timeoutMs: 10 * 60_000 });
signIn.start();
console.log("Sign in to Atlas Earth in the window that just opened. This waits for you.");
for (;;) {
  await new Promise((resolve) => setTimeout(resolve, 1500));
  if (signIn.state === "waiting") continue;
  if (signIn.state === "done" && session.status().state === "active") {
    console.log("Signed in. The session is stored encrypted and will be kept alive by the backend.");
    store.close();
    process.exit(0);
  }
  console.error(`Sign-in did not finish (${signIn.state}${signIn.detail ? `: ${signIn.detail}` : ""}). Run it again.`);
  store.close();
  process.exit(1);
}
