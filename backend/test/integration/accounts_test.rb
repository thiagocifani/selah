require "test_helper"

class AccountsTest < ActionDispatch::IntegrationTest
  PASSWORD = "a-long-test-phrase".freeze

  def register(device, email: "ana@example.com", password: PASSWORD)
    post "/api/v1/account", params: { email: email, password: password }, headers: auth(device), as: :json
  end

  test "an install becomes an account, with the email normalized and the password hashed" do
    device = create_device
    register(device, email: "  Ana@Example.com ")

    assert_response :created
    assert_equal "ana@example.com", json["device"]["email"]
    device.reload
    assert device.registered?
    assert_not_equal PASSWORD, device.password_digest
    assert device.authenticate(PASSWORD)
    assert_not_includes response.body, device.token
  end

  test "account creation needs a token, a real email, a long enough password and a free email" do
    post "/api/v1/account", params: { email: "ana@example.com", password: PASSWORD }, as: :json
    assert_response :unauthorized

    device = create_device
    register(device, email: "not-an-email")
    assert_equal [ 422, "invalid_email" ], [ response.status, json["error"] ]
    register(device, email: "")
    assert_equal [ 422, "invalid_email" ], [ response.status, json["error"] ]
    register(device, password: "short")
    assert_equal [ 422, "weak_password" ], [ response.status, json["error"] ]
    assert_not device.reload.registered?

    register(device)
    assert_response :created
    register(device, email: "other@example.com")
    assert_equal [ 409, "already_registered" ], [ response.status, json["error"] ]

    register(create_device, email: "ANA@example.com")
    assert_equal [ 409, "email_taken" ], [ response.status, json["error"] ]
  end

  test "signing in from another phone returns the same account and its token" do
    device = create_device
    register(device)
    device.update!(username: "ana", display_name: "Ana")
    device.progress!.update!(xp: 420, current_streak: 9, last_read_on: "2026-12-10", saved: [ "43-3-16" ], chapters: [ "43-3" ])

    post "/api/v1/session", params: { email: "Ana@example.com", password: PASSWORD }, as: :json

    assert_response :ok
    assert_equal device.token, json["token"]
    assert_equal [ "ana", "Ana", "ana@example.com" ], json["device"].values_at("username", "display_name", "email")
    assert_equal [ 420, 9 ], json["progress"].values_at("xp", "current_streak")
    assert_equal [ [ "43-3-16" ], [ "43-3" ] ], [ json["saved"], json["chapters"] ]
  end

  test "a wrong password, an unknown email and an anonymous install all get the same refusal" do
    register(create_device)
    create_device

    [ { email: "ana@example.com", password: "wrong-password" }, { email: "nobody@example.com", password: PASSWORD },
      { email: "", password: "" }, {} ].each do |attempt|
      post "/api/v1/session", params: attempt, as: :json
      assert_equal [ 401, "invalid_credentials" ], [ response.status, json["error"] ]
      assert_nil json["token"]
    end
  end

  test "sync stores the phone's state and answers with the account" do
    device = create_device
    put "/api/v1/sync", headers: auth(device), as: :json, params: {
      progress: { xp: 120, verses_read: 12, current_streak: 3, longest_streak: 3, last_read_on: "2026-12-10",
                  daily_goal: 10, streak_freezes: 2, goals_met: 4, days: { "2026-12-10" => 5 } },
      saved: [ "43-3-16", "19-23-1" ], chapters: [ "43-3" ], trial_started_at: "2026-12-05T10:00:00Z"
    }

    assert_response :ok
    assert_equal %w[chapters device entitlement notes plans progress saved], json.keys.sort
    assert_equal [ 120, 10, 4 ], json["progress"].values_at("xp", "daily_goal", "goals_met")
    assert_equal [ "43-3-16", "19-23-1" ], json["saved"]
    assert_equal "2026-12-05T10:00:00Z", json["entitlement"]["trial_started_at"]

    # Later the reader unsaves one verse and reads another chapter: saved is replaced, chapters grow.
    put "/api/v1/sync", headers: auth(device), as: :json, params: { saved: [ "19-23-1" ], chapters: [ "19-23" ] }
    assert_equal [ "19-23-1" ], json["saved"]
    assert_equal [ "43-3", "19-23" ], json["chapters"]
    assert_equal 120, json["progress"]["xp"]
  end

  test "a phone that just signed in adds to the account instead of replacing it" do
    account = create_device
    account.progress!.update!(xp: 900, daily_goal: 20, saved: [ "43-3-16" ], chapters: [ "43-3" ], last_read_on: "2026-12-10", current_streak: 30)

    put "/api/v1/sync", headers: auth(account), as: :json, params: {
      merge: true, progress: { xp: 40, daily_goal: 5, current_streak: 1, last_read_on: "2026-12-09" },
      saved: [ "19-23-1" ], chapters: [ "19-23" ]
    }

    assert_response :ok
    assert_equal [ 900, 20, 30 ], json["progress"].values_at("xp", "daily_goal", "current_streak")
    assert_equal [ "43-3-16", "19-23-1" ], json["saved"]
    assert_equal [ "43-3", "19-23" ], json["chapters"]
  end

  test "notes: a phone sends the ones it changed, an empty text deletes, sign-in joins" do
    device = create_device
    put "/api/v1/sync", headers: auth(device), as: :json, params: { notes: { "43-3-16" => "  God gave first.  ", "19-23-1" => "My shepherd." } }
    assert_response :ok
    assert_equal({ "43-3-16" => "God gave first.", "19-23-1" => "My shepherd." }, json["notes"])

    # Another phone, which never saw those, writes its own: nothing else is touched.
    put "/api/v1/sync", headers: auth(device), as: :json, params: { saved: [ "19-23-1" ], notes: { "45-8-28" => "All things." } }
    assert_equal %w[19-23-1 43-3-16 45-8-28], json["notes"].keys.sort

    # An older app does not send notes at all, and an empty map changes nothing.
    put "/api/v1/sync", headers: auth(device), as: :json, params: { saved: [] }
    put "/api/v1/sync", headers: auth(device), as: :json, params: { notes: {} }
    assert_equal 3, json["notes"].size

    # Editing one and deleting another.
    put "/api/v1/sync", headers: auth(device), as: :json, params: { notes: { "19-23-1" => "I lack nothing.", "45-8-28" => " " } }
    assert_equal({ "43-3-16" => "God gave first.", "19-23-1" => "I lack nothing." }, json["notes"])

    # A phone signing in brings its own: new verses are added, a verse both wrote about keeps both texts.
    put "/api/v1/sync", headers: auth(device), as: :json, params: {
      merge: true, notes: { "43-3-16" => "For the whole world.", "19-23-1" => "I lack nothing.", "45-8-28" => "", "1-1-1" => "Beginning." }
    }
    assert_equal(
      { "43-3-16" => "God gave first.\n\nFor the whole world.", "19-23-1" => "I lack nothing.", "1-1-1" => "Beginning." },
      device.progress!.reload.notes
    )
  end

  test "plans: sync stores them, joins two phones and leaves them alone when not sent" do
    device = create_device
    john = { started_at: 1_765_500_000_000, per_day: 2, done: [ "43-1" ], day: "2026-12-12", day_count: 1 }
    put "/api/v1/sync", headers: auth(device), as: :json, params: { plans: { john: john } }
    assert_response :ok
    assert_equal john.stringify_keys, json["plans"]["john"]

    put "/api/v1/sync", headers: auth(device), as: :json, params: { plans: { john: john.merge(done: [ "43-2" ], day_count: 2) }, saved: [] }
    assert_equal [ %w[43-1 43-2], 2 ], json["plans"]["john"].values_at("done", "day_count")

    # An older app does not send plans at all.
    put "/api/v1/sync", headers: auth(device), as: :json, params: { saved: [ "19-23-1" ] }
    assert_equal %w[43-1 43-2], json["plans"]["john"]["done"]

    put "/api/v1/sync", headers: auth(device), as: :json, params: { plans: { john: { started_at: john[:started_at], removed: true } } }
    assert_equal({ "started_at" => john[:started_at], "removed" => true }, json["plans"]["john"])

    put "/api/v1/sync", headers: auth(device), as: :json, params: { plans: { john: { started_at: "x" } } }
    assert_equal [ 422, "invalid_params" ], [ response.status, json["error"] ]
  end

  test "sync rejects malformed notes" do
    device = create_device
    device.progress!.update!(notes: { "43-3-16" => "kept" })
    [ { "not-a-verse" => "x" }, { "43-3-16" => 7 }, { "43-3-16" => "x" * (Progress::MAX_NOTE_LENGTH + 1) }, [ "43-3-16" ], "text" ].each do |notes|
      put "/api/v1/sync", headers: auth(device), as: :json, params: { notes: notes }
      assert_equal [ 422, "invalid_params" ], [ response.status, json["error"] ], notes.inspect
    end
    assert_equal({ "43-3-16" => "kept" }, device.progress!.reload.notes)
  end

  test "the trial start only ever moves earlier, and never into the future" do
    device = create_device(trial_started_at: Time.utc(2026, 12, 5))
    put "/api/v1/sync", headers: auth(device), as: :json, params: { trial_started_at: "2026-12-09T00:00:00Z" }
    assert_equal "2026-12-05T00:00:00Z", json["entitlement"]["trial_started_at"]
    put "/api/v1/sync", headers: auth(device), as: :json, params: { trial_started_at: "2026-12-01T00:00:00Z" }
    assert_equal "2026-12-01T00:00:00Z", json["entitlement"]["trial_started_at"]

    fresh = create_device
    put "/api/v1/sync", headers: auth(fresh), as: :json, params: { trial_started_at: 1.year.from_now.iso8601 }
    assert_nil json["entitlement"]["trial_started_at"]
    put "/api/v1/sync", headers: auth(fresh), as: :json, params: { trial_started_at: "garbage" }
    assert_response :ok
  end

  test "sync rejects malformed lists" do
    device = create_device
    put "/api/v1/sync", headers: auth(device), as: :json, params: { saved: [ "not-a-verse" ] }
    assert_equal [ 422, "invalid_params" ], [ response.status, json["error"] ]
    put "/api/v1/sync", headers: auth(device), as: :json, params: { chapters: "43-3-16" }
    assert_response :unprocessable_entity
    assert_equal [], device.progress!.reload.saved
  end

  test "deleting the account removes it and what it wrote, and its token stops working" do
    device = create_device
    register(device)
    other = create_device
    Like.create!(device: device, book: 43, chapter: 3, verse: 16)
    device.progress!

    assert_difference [ "Device.count", "Progress.count", "Like.count" ], -1 do
      delete "/api/v1/account", headers: auth(device)
    end
    assert_response :no_content
    get "/api/v1/me", headers: auth(device)
    assert_response :unauthorized
    get "/api/v1/me", headers: auth(other)
    assert_response :ok

    post "/api/v1/session", params: { email: "ana@example.com", password: PASSWORD }, as: :json
    assert_response :unauthorized
  end
end
