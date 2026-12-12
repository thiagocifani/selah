require "test_helper"

class DevicesTest < ActionDispatch::IntegrationTest
  test "POST /api/v1/devices creates an anonymous device without auth" do
    assert_difference [ "Device.count", "Progress.count" ], 1 do
      post "/api/v1/devices", params: { locale: "pt", platform: "ios" }, as: :json
    end

    assert_response :created
    device = Device.last
    assert_equal %w[premium premium_until public_id token], json.keys.sort
    assert_equal device.token, json["token"]
    assert_equal device.public_id, json["public_id"]
    assert_equal false, json["premium"]
    assert_nil json["premium_until"]
    assert_equal [ "pt", "ios" ], [ device.locale, device.platform ]
  end

  test "POST /api/v1/devices defaults the locale to en" do
    post "/api/v1/devices", params: {}, as: :json
    assert_response :created
    assert_equal "en", Device.last.locale
  end

  test "POST /api/v1/devices rejects an unknown locale" do
    assert_no_difference "Device.count" do
      post "/api/v1/devices", params: { locale: "fr" }, as: :json
    end
    assert_response :unprocessable_entity
    assert_equal "invalid_params", json["error"]
  end

  test "GET /api/v1/me returns device, progress and entitlement" do
    device = create_device(premium: true, locale: "es", trial_started_at: Time.utc(2026, 12, 1))
    device.progress!.update!(xp: 42, days: { "2026-12-10" => 5 }, last_read_on: "2026-12-10")

    get "/api/v1/me", headers: auth(device)

    assert_response :ok
    assert_equal %w[chapters device entitlement notes plans progress saved], json.keys.sort
    assert_equal({ "public_id" => device.public_id, "display_name" => nil, "username" => nil, "email" => nil, "email_verified" => false, "locale" => "es",
                   "platform" => "ios",
                   "created_at" => device.created_at.iso8601 }, json["device"])
    assert_equal true, json["entitlement"]["premium"]
    assert_equal device.premium_until.iso8601, json["entitlement"]["premium_until"]
    assert_equal "2026-12-01T00:00:00Z", json["entitlement"]["trial_started_at"]
    assert_equal 42, json["progress"]["xp"]
    assert_equal "2026-12-10", json["progress"]["last_read_on"]
    assert_equal({ "2026-12-10" => 5 }, json["progress"]["days"])
    assert_equal %w[current_streak daily_goal days goals_met last_read_on longest_streak streak_freezes updated_at verses_read xp],
                 json["progress"].keys.sort
  end

  test "GET /api/v1/me reports an expired entitlement as not premium" do
    device = create_device(premium_until: 1.day.ago)
    get "/api/v1/me", headers: auth(device)
    assert_equal false, json["entitlement"]["premium"]
  end

  test "GET /api/v1/me requires a valid bearer token" do
    get "/api/v1/me"
    assert_response :unauthorized
    assert_equal({ "error" => "unauthorized" }, json)

    get "/api/v1/me", headers: { "Authorization" => "Bearer nope" }
    assert_response :unauthorized

    get "/api/v1/me", headers: { "Authorization" => create_device.token }
    assert_response :unauthorized
  end
end
