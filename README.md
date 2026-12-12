# Selah

Scroll Scripture one verse at a time. iOS and Android app (Expo), installable web app (PWA), Rails backend and landing page.

| Folder | What it is |
| --- | --- |
| `mobile/` | Expo SDK 58 app (Expo Router, Reanimated 4). Feed, chapter-by-chapter Bible reader, verses by mood (10 feelings, 180+ verses), accounts that carry progress to a new phone, likes and public comments, sending a verse to a friend by `@username`, verse images, private notes on verses, reading plans with or without a daily goal, streaks/XP/goals, notifications in the apps and in the PWA (evening reminder about the streak and the plan, verse received), 7-day trial (RevenueCat), deep studies that can be saved, copied and shared. PT / ES / EN. |
| `backend/` | Rails 8.1 API + landing page and privacy policy (`/pt`, `/es`, `/en`) + the PWA at `/app` + moderation at `/admin`. Deploys to Heroku. See `backend/README.md`. |
| `store/` | Images for the store listings: screenshots, banners and icons. Not part of any build (`.easignore`). |

## Run it

```bash
cd mobile && npm run web        # app in the browser
cd mobile && npx expo start     # then press i (needs Xcode) or a (needs Android Studio), or scan with Expo Go
cd backend && bin/rails server -p 3055   # API + landing page at /pt, /es, /en
```

To point the app at the backend, copy `mobile/.env.example` to `mobile/.env`. The Bible reader needs the Bible in
the database: run `bin/rails bible:import` once (production has it).

## Web app (PWA)

`cd mobile && npm run build:pwa` exports the Expo web build, adds the manifest and service worker, and copies it
to `backend/public/app`. That folder is committed, because Heroku only builds the Ruby app. Rebuild and commit it
whenever the app changes. Each build keeps the bundles of the build it replaces (listed
in `build-files.json`), so a tab that was open during a deploy can still load its screens.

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

## Before release

The code for everything below is in place; each item needs an account or a decision that only the owner has.

- **Store billing.** Purchases go through RevenueCat (`mobile/src/lib/purchases-store.ts`) in any build that
  carries a RevenueCat key; without one, and on the web, the app keeps the local demo (no money moves). To switch
  it on: create two subscriptions with a 7-day free introductory offer in App Store Connect and Google
  Play (monthly at R$ 9,99 and yearly at R$ 95,90, which is 20% less than twelve months), add them to a
  RevenueCat project under one entitlement named `plus`, as the Monthly and Annual packages of the current offering, point
  RevenueCat's webhook at `/webhooks/revenuecat` (see `backend/README.md`), then set
  `EXPO_PUBLIC_REVENUECAT_IOS_KEY` and `EXPO_PUBLIC_REVENUECAT_ANDROID_KEY` for the build
  (`eas env:create`, or the `env` block of a profile in `mobile/eas.json`) and build again.
  The `development` and `preview` profiles already carry RevenueCat's Test Store key (`test_…`), which
  simulates purchases on both platforms with no store account. The `production` profile has no key on
  purpose: it needs the real `appl_…` and `goog_…` keys, and a build with a Test Store key must never be
  submitted to a store.
- **Address.** The site and API are at `https://theselahbible.com` (the builds and the store listing use it;
  the old `herokuapp.com` address still answers). `www.theselahbible.com` is not set up on Heroku.
- **Prices** shown in a store build are the ones the store reports, in the buyer's currency. `PRICE` in
  `mobile/src/i18n/index.ts` is only what the demo shows; keep it close to the real price.
- **Email** (confirming an address, recovering a password) needs an SMTP provider: set `SMTP_ADDRESS`,
  `SMTP_USERNAME`, `SMTP_PASSWORD` and `MAIL_FROM` on Heroku. Until then the app says email is not available.
- **Moderation screen** at `/admin`: set `ADMIN_PASSWORD` on Heroku (any username). Without it the screen
  answers 404.
- **Privacy policy** is published at `/pt/privacy`, `/es/privacy` and `/en/privacy` and linked from the app. Read
  it once as the owner, and set `CONTACT_EMAIL` so it shows where to write. Apple also asks for terms of use:
  the paywall links Apple's standard licence agreement on iPhone.
- **Native builds.** An Android test APK was built with EAS (`preview` profile). Adding RevenueCat brought a new
  native module, so build again after the changes are committed: `npx eas-cli@latest build -p android --profile
  preview`. iPhone needs an Apple Developer membership. The bundle id and Android package are `com.thiagocifani.selah`
  (`com.selahbible.app` was already taken at Apple); they cannot change after the first store submission.
- **Selling in the web app (Stripe).** The code is in place and off until three variables are set on Heroku:
  `STRIPE_SECRET_KEY`, `STRIPE_PRICE_ID` and `STRIPE_WEBHOOK_SECRET` (steps in `backend/README.md`). Add
  `STRIPE_ANNUAL_PRICE_ID` to sell the yearly plan next to the monthly one. With them,
  the paywall in the PWA opens Stripe Checkout (7 days free with a card, then monthly) and a "manage
  subscription" link opens Stripe's portal. Without them the PWA keeps its free 7-day trial
  (`POST /api/v1/trial`, once per install) and has nothing to sell after it.

- **Notifications.** The evening reminder (20:00 on days with no reading yet, or with a plan's goal still open;
  it names the streak at risk and the plan's next chapter) works in any build once the reader turns notifications
  on. The phone plans it a week ahead by itself. The push sent when a friend sends a verse goes through Expo's
  push service and needs push credentials in EAS: an FCM service account key and `google-services.json` for
  Android (Firebase project), and an APNs key for iPhone (`eas credentials`). Without them the app still works;
  that one notification simply does not arrive.
- **Notifications in the web app** use Web Push and need no setup: the server signs with a key pair derived from
  `SECRET_KEY_BASE` (rotating that secret makes every browser subscribe again the next time the app opens). A
  browser cannot schedule anything, so it uploads its week of reminders and a thread in the web dyno sends each
  one at its time (see `backend/README.md`). On iPhone this only exists after Selah is added to the Home Screen
  (iOS 16.4+); in a Safari tab the settings screen says so. Real delivery through Google's, Mozilla's and Apple's
  push services has not been tried yet: test it once on a phone after the deploy.
- **Reading plans** are a list built into the app (`mobile/src/data/plans.ts`), so adding one needs a new build
  (or a PWA deploy). What a reader follows, their pace and the chapters done sync with the account.
- **App Store screenshots** in `store/` are rendered from the web build (see below). Replace them with captures
  from a real iPhone build before submitting; Apple expects screenshots of the app as it runs on the device.

Known limits: all phones of an account share one token, so there is no "sign out everywhere" (changing the
password does not sign other phones out); jobs run inside the web dyno, so a study being written when the dyno
restarts is started again by the next request; throttles count per dyno.

## Store listing images

Everything is in Portuguese, Spanish and English (`pt`, `es`, `en`).

| Files | Size | Use |
| --- | --- | --- |
| `store/screenshots/ios-6.9/<locale>/` | 1320 × 2868 | App Store, iPhone 6.9" |
| `store/screenshots/ios-6.3/<locale>/` | 1206 × 2622 | App Store, iPhone 6.1" and 6.3" |
| `store/screenshots/ipad-13/<locale>/` | 2064 × 2752 | App Store, iPad 13" (the app supports iPad, full screen and portrait) |
| `store/screenshots/android/<locale>/` | 1080 × 1920 (9:16, which Google Play requires) | Google Play, phone |
| `store/listing/<locale>.md` | text | Name, subtitle, short description, promotional text, keywords and description, each within its store's length limit |
| `store/icons/app-store-1024.png` | 1024 × 1024, no transparency | App Store Connect app icon |
| `store/icons/google-play-512.png` | 512 × 512 | Google Play listing icon |
| `store/banners/google-play-feature-1024x500-<locale>.png` | 1024 × 500 | Google Play feature graphic |
| `store/banners/apple-<size>-<locale>.png` | 5244 × 2950, 3840 × 2560, 3840 × 1646, 1920 × 1280 | Landscape artwork for App Store Connect's asset uploader |
| `store/banners/share-1200x630-<locale>.png` | 1200 × 630 | Link preview image (website, shared links) |
| `store/banners/header-1500x500-<locale>.png` | 1500 × 500 | Header for social profiles or a web page |

Each screenshot folder has seven screens, numbered in upload order: feed, verse by mood, deep study, Bible book
list, chapter, journey, achievements. The landing page shows smaller copies of four of them
(`backend/public/landing/<locale>/`); regenerate both together. The App Store has no header image, so the banners other than the Play feature graphic
are for the web.

How they were made: the PWA served by a local backend, opened in headless Chromium at each store's pixel size,
with sample progress (12-day streak, 1,240 XP, Plus active) and a status bar drawn on top. They are not captures
from a phone, so the tab bar differs from the native one. The icons are `mobile/assets/images/icon.png` resized,
square, because each store applies its own mask. Redo the screenshots and banners when the design changes.

## Scripture text

King James Version (en), Bíblia Livre (pt, CC BY 3.0 BR — attribution required), Reina-Valera 1909 (es),
fetched from api.getbible.net. Confirm the licence terms of each before publishing.

Animation and interaction decisions follow https://github.com/emilkowalski/skills (`animate-expo`, `mobile-native`).
