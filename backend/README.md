# Selah backend

Rails 8.1 JSON API for the Selah mobile app (verse-at-a-time Bible reading, streaks and XP, premium deep
studies; English, Portuguese, Spanish), plus the landing page, the privacy policy and a moderation screen.
Postgres only; no Redis and no worker dyno: background jobs run on Active Job's in-process queue.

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
| `ANTHROPIC_MODEL` | Model for deep studies. Default `claude-haiku-5-5`, the cheapest. If this is set on the app, it wins over the default. |
| `ANTHROPIC_EFFORT` | Effort for deep studies. Default `high`; `none` omits the parameter. |
| `REVENUECAT_WEBHOOK_AUTH` | Exact `Authorization` header value RevenueCat sends. Unset: every webhook gets 401. |
| `ADMIN_PASSWORD` | Password of the moderation screen at `/admin` (HTTP Basic, any username). Unset: `/admin` answers 404. |
| `SMTP_ADDRESS`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD` | SMTP server for account emails. Unset: the email endpoints answer 503 and nothing is sent. |
| `MAIL_FROM` | From address of those emails, for example `Selah <no-reply@yourdomain.com>`. Must be a sender the provider has verified. |
| `APP_HOST` | Host used in email links. Production defaults to the Heroku app's host. |
| `CONTACT_EMAIL` | Address shown in the privacy policy. |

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
| `GET /api/v1/studies/:book/:chapter/:verse?locale=pt` | bearer, premium | `200` with the study once it exists. The first request for a verse starts writing it in the background and answers `202 {"status":"pending","retry_after":3}`: ask again until it is `200`. `402 {"error":"premium_required"}` for free devices, `502` when writing it failed (a request 30s later tries again). |
| `POST /api/v1/account` | bearer | Body `{email, password}`. Gives the install an account and emails a confirmation link. |
| `POST /api/v1/account/confirmation` | bearer | Sends the confirmation link again. `{"verified":true}` when there is nothing left to confirm. |
| `POST /api/v1/password/reset` | none | Body `{email}`. Emails a link to choose a new password; answers `202` whether or not the address has an account. |
| `POST /api/v1/trial` | bearer | Starts the 7-day free trial once for an install with no store behind it (the web app); asking again never extends it. In the phone apps the store starts the trial, through the webhook. |
| `PUT /api/v1/push_token` | bearer | Body `{token, platform}`: this phone's Expo push token. `DELETE` with `{token}` removes it. |
| `POST /webhooks/revenuecat` | shared secret | `Authorization` must equal `REVENUECAT_WEBHOOK_AUTH`. |

Use the device's `public_id` as the RevenueCat app user id (`Purchases.logIn(public_id)`); the webhook
matches events to devices by it.

Throttles (per dyno, in memory): 10 device creations per IP per hour; an account may start 30 new studies per
hour (waiting for one and reading finished ones are not counted); 3 password-reset emails per address and
4 confirmation emails per account per hour. Over the limit: `429 {"error":"rate_limited"}` with `Retry-After`.

### Deep studies

A study is written once per verse and language and kept in the `studies` table: every later reader gets the
stored one, and Claude is not called again. `GET /studies/...` never waits for Claude. `Study.request!` creates
the row as `pending` and enqueues `GenerateStudyJob`, which fills it in (`ready`) or records why it could not
(`failed`). Jobs run inside the web dyno; if it restarts mid-way, the row is still `pending` three minutes later
and the next request starts it again.

### Accounts and email

The links in the two emails (`AccountMailer`) open pages served here: `/email/confirm?token=…` and
`/password/reset?token=…`. Tokens are signed and expire (3 days and 30 minutes); a reset link also stops
working once the password changes. Changing the password does not sign other phones out.

### Push notifications

When a verse is sent, `NotifyMessageJob` pushes "<name> sent you a verse" to every phone the recipient has
registered, in the recipient's language, through Expo's push service (`PushSender`). Phones Expo reports as
gone are forgotten. Set `EXPO_ACCESS_TOKEN` only if enhanced push security is on for the Expo project. The
evening streak reminder is scheduled by the phone itself and never touches the server.

### Moderation

- `WordFilter` refuses comments, names, usernames and notes containing a word from `config/blocked_words.yml`
  (`422 {"error":"blocked_words"}`). Words that appear in the Bible translations the app uses are kept off the
  list: after editing it, run `bin/rails bible:blocked_words` on a database with the Bible imported and expect none.
- A comment is hidden after 3 reports.
- `/admin` lists reported, hidden and all comments, and can keep, hide, delete a comment or ban its author.
  A banned account can read but gets `403 {"error":"banned"}` when it comments or sends a verse.

## Deploying to Heroku

The Heroku app must be built from this `backend/` directory. If `backend/` is its own git repository:

```sh
heroku create selah-api --stack heroku-24
heroku addons:create heroku-postgresql:essential-0
heroku config:set RAILS_MASTER_KEY="$(cat config/master.key)"
heroku config:set ANTHROPIC_API_KEY=sk-ant-...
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
