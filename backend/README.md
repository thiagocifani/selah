# Selah backend

Rails 8.1 JSON API for the Selah mobile app (verse-at-a-time Bible reading, streaks and XP, premium deep
studies; English, Portuguese, Spanish). Postgres only; no Redis, no background workers.

## Local setup

Needs Ruby 3.4 and a local Postgres reachable on the default socket.

```sh
bundle install
bin/rails db:prepare              # creates selah_development / selah_test and migrates
BOOKS=43,19 bin/rails bible:import   # John and Psalms in all three translations (a few seconds)
bin/rails server                  # http://localhost:3000
```

Optional environment variables (see `.env.example`; Rails does not load `.env` files by itself, so export them):

| Variable | Purpose |
| --- | --- |
| `ANTHROPIC_API_KEY` | Claude API key for deep studies. Unset: the studies endpoint answers 503. |
| `ANTHROPIC_MODEL` | Model for deep studies. Default `claude-opus-5-5`. |
| `ANTHROPIC_EFFORT` | Effort for deep studies. Default `low`; `none` omits the parameter. |
| `REVENUECAT_WEBHOOK_AUTH` | Exact `Authorization` header value RevenueCat sends. Unset: every webhook gets 401. |

### Importing the Bible

```sh
bin/rails bible:import                                  # everything: 3 translations x 66 books
BOOKS=43,19 bin/rails bible:import                      # only John and Psalms
TRANSLATIONS=kjv,valera BOOKS=1 bin/rails bible:import  # Genesis in two translations
```

Text comes from `https://api.getbible.net/v2/<translation>/<book>.json` (one request per book) and is
upserted, so the task is safe to re-run. Translations: `kjv` (en), `livre` (pt), `valera` (es).

### Tests and linting

```sh
bin/rails test
bin/rubocop
bin/brakeman
```

Tests never call the Claude API: `test/test_helper.rb` replaces the client builder with one that raises,
and tests inject `FakeAnthropic` (`test/support/fake_anthropic.rb`).

## API

All bodies are JSON. Authenticated endpoints take `Authorization: Bearer <token>` (the token from
`POST /api/v1/devices`) and answer `401 {"error":"unauthorized"}` without a valid one.

| Method and path | Auth | Notes |
| --- | --- | --- |
| `POST /api/v1/devices` | none | Body `{locale, platform}`. Returns `{token, public_id, premium, premium_until}`. |
| `GET /api/v1/me` | bearer | `{device, progress, entitlement}`. |
| `PUT /api/v1/progress` | bearer | Body: local progress state. Returns `{progress}` after a conservative merge. |
| `GET /api/v1/chapters/:translation/:book/:chapter` | none | `{translation, book, chapter, verses: [{verse, text}]}`. |
| `GET /api/v1/studies/:book/:chapter/:verse?locale=pt` | bearer, premium | `402 {"error":"premium_required"}` for free devices. |
| `POST /webhooks/revenuecat` | shared secret | `Authorization` must equal `REVENUECAT_WEBHOOK_AUTH`. |

Use the device's `public_id` as the RevenueCat app user id (`Purchases.logIn(public_id)`); the webhook
matches events to devices by it.

Throttles (per dyno, in memory): 10 device creations per IP per hour; studies 30 per token per hour and
60 per IP per minute. Over the limit: `429 {"error":"rate_limited"}` with `Retry-After`.

## Deploying to Heroku

The Heroku app must be built from this `backend/` directory. If `backend/` is its own git repository:

```sh
heroku create selah-api --stack heroku-24
heroku addons:create heroku-postgresql:essential-0
heroku config:set RAILS_MASTER_KEY="$(cat config/master.key)"
heroku config:set ANTHROPIC_API_KEY=sk-ant-... ANTHROPIC_MODEL=claude-opus-5-5
heroku config:set REVENUECAT_WEBHOOK_AUTH="$(openssl rand -hex 32)"
git push heroku main
heroku run BOOKS=43,19 bin/rails bible:import   # or without BOOKS for the whole Bible
heroku open /up
```

If `backend/` is a subdirectory of a larger repository (next to `mobile/`), replace the push with:

```sh
git subtree push --prefix backend heroku main
```

The `release` process in `Procfile` runs `bin/rails db:migrate` on every deploy. `DATABASE_URL` is set by
the Postgres add-on, `force_ssl` is on in production, and `app.json` lists the add-on and variables.

Then in RevenueCat (Project settings, Integrations, Webhooks) set the URL to
`https://<app>.herokuapp.com/webhooks/revenuecat` and the Authorization header value to the same
`REVENUECAT_WEBHOOK_AUTH`.

`config/master.key` is git-ignored; keep a copy somewhere safe.
