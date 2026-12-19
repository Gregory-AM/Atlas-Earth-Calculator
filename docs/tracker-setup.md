# Player tracker setup (Firebase)

The tracker page at `/tracker/` keeps a player's stats in a spreadsheet-like sheet. Players can use it in one browser without an account. With an account, the sheet saves to Firebase and loads on every device.

## 1. Make a Firebase project

1. Open <https://console.firebase.google.com/> and select **Add project**.
2. Turn off Google Analytics if you do not need it, then create the project.

## 2. Turn on Email/Password and Google sign-in

1. Open **Build → Authentication → Get started**.
2. Open the **Sign-in method** tab.
3. Select **Email/Password**, turn it on, and select **Save**.
4. Select **Google**, turn it on, pick a support email, and select **Save**.
5. Open the **Settings** tab → **Authorized domains** and make sure your site domain is in the list (for example `atlasearthcalculator.pages.dev`).

## 3. Make the Firestore database

1. Open **Build → Firestore Database → Create database**.
2. Select a location near your players, then start in **Production mode**.

## 4. Add the security rules

1. In Firestore, open the **Rules** tab.
2. Replace the rules with the content of `firestore.rules` in this project.
3. Select **Publish**.

The rules let a player read and write only their own sheet at `users/{uid}/sheets/main`. The sheet holds at most 2000 rows. You can also publish the rules and indexes from this folder:

```bash
npx firebase deploy --only firestore:rules,firestore:indexes --project atlasearthcalculator
```

If a signed-in player sees **"Could not reach the database"**, the Cloud Firestore database is not made yet, or the Firestore API is not turned on for the project. Open **Build → Firestore Database** in the Firebase console and create the database. Then publish the rules.

## 5. Add the web app keys

1. Open **Project settings → Your apps** and select **Web** (or add a web app).
2. Copy the `firebaseConfig` values.
3. Put them in `.env.local` on this computer and in the hosting env settings:

```
VITE_FIREBASE_API_KEY=...
VITE_FIREBASE_AUTH_DOMAIN=...
VITE_FIREBASE_PROJECT_ID=...
VITE_FIREBASE_STORAGE_BUCKET=...
VITE_FIREBASE_MESSAGING_SENDER_ID=...
VITE_FIREBASE_APP_ID=...
```

Use a `.env` file that Vite loads for the build you deploy (for example `.env.production`). The keys are safe to ship in the browser; the rules protect the data.

## 6. Restart and check

1. Stop and start the dev server (Vite reads env files on start).
2. Open `/tracker/`, select **Create account**, and make an account.
3. Log a row, reload the page, and check that the row is still there.
4. If you see "Accounts are not ready on this site yet", the keys are missing from the env file.
5. If saving says "Could not reach the database", check that the Firestore database exists and the rules are published.

## Where the data lives

- Firebase Auth: the email and password hash.
- Firestore: `users/{uid}/sheets/main` with `{ rows, updatedAt, version }`. Each row is `{ id, date, common, rare, epic, legendary, badges, balance, note }`.
- Totals and rent per day are not saved. They are worked out in the browser from the row and the saved calculator settings.
