# Selah

Scroll Scripture one verse at a time. iOS and Android app (Expo), installable web app (PWA), Rails backend and landing page.

| Folder | What it is |
| --- | --- |
| `mobile/` | Expo SDK 58 app (Expo Router, Reanimated 4). Feed, chapter-by-chapter Bible reader, verses by mood (10 feelings, 180+ verses), accounts that carry progress to a new phone, likes and public comments, sending a verse to a friend by `@username`, verse images, streaks/XP/goals, 7-day trial, deep studies. PT / ES / EN. |
| `backend/` | Rails 8.1 API + landing page (`/pt`, `/es`, `/en`) + the PWA at `/app`. Deploys to Heroku. See `backend/README.md`. |

## Run it

```bash
cd mobile && npm run web        # app in the browser
cd mobile && npx expo start     # then press i (needs Xcode) or a (needs Android Studio), or scan with Expo Go
cd backend && bin/rails server -p 3055   # API + landing page at /pt, /es, /en
```

To point the app at the backend, copy `mobile/.env.example` to `mobile/.env`.

## Web app (PWA)

`cd mobile && npm run build:pwa` exports the Expo web build, adds the manifest and service worker, and copies it
to `backend/public/app`. That folder is committed, because Heroku only builds the Ruby app. Rebuild and commit it
whenever the app changes.

## Deploy

```bash
git push origin main
git subtree push --prefix backend heroku main
```

## Checks

```bash
cd mobile && npm test && npx tsc --noEmit && npx expo lint
cd backend && bin/rails test && bin/rubocop
```

## Not done yet

- **Store billing.** `mobile/src/lib/purchases.ts` is a local simulation of the 7-day trial. Release needs a
  RevenueCat implementation of the same interface, plus the subscription product (with a 7-day free
  introductory offer) in App Store Connect and Google Play. The backend webhook for it already exists.
- **Prices** in `mobile/src/i18n/index.ts` (`PRICE`) are placeholders.
- **Deep studies** are bundled for John 3:16, Psalm 23:1 and Philippians 4:13. Every other verse is generated
  by the backend with the Claude API on first request and cached. In production this runs on
  `ANTHROPIC_MODEL=claude-sonnet-5-5` and took about 20s for one verse, close to Heroku's 30s request limit;
  moving generation to a background job would remove that risk.
- **The Bible reader needs the backend.** Chapters come from `GET /api/v1/chapters/...`; run `bin/rails bible:import`
  once on each database (done locally: 1,189 chapters in all three translations).
- **Moderation is minimal.** Comments are public. A comment is hidden after 3 reports, people can block
  someone who sends them verses, and posting is rate limited; there is no admin screen or word filter yet.
- **Accounts have no password recovery or email check.** An account is an email and password (bcrypt)
  on top of the anonymous install; signing in on another phone restores streak, XP, saved verses,
  chapters read, likes, comments, messages, `@username` and the trial start. Recovering a forgotten
  password needs an email provider, which is not set up. All phones of an account share one token, so
  there is no "sign out everywhere". Deleting the account (in the app) removes everything it wrote.
- **A privacy policy** is now needed before store submission: the server stores emails.
- **Native builds are configured but not built.** `mobile/eas.json` has development, preview (Android
  APK) and production profiles pointing at the production API, and `expo prebuild` works for both
  platforms. Nothing has been compiled or run on a device: this needs `eas init` and `eas build` on an
  Expo account (plus an Apple Developer membership for iPhone), or a machine with Xcode / the Android
  SDK. The bundle id `com.selahbible.app` is a placeholder until the first store submission.

## Scripture text

King James Version (en), Bíblia Livre (pt, CC BY 3.0 BR — attribution required), Reina-Valera 1909 (es),
fetched from api.getbible.net. Confirm the licence terms of each before publishing.

Animation and interaction decisions follow https://github.com/emilkowalski/skills (`animate-expo`, `mobile-native`).
