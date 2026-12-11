require "test_helper"

class RevenuecatWebhookTest < ActionDispatch::IntegrationTest
  SECRET = "Bearer rc-test-secret".freeze
  EXPIRES_MS = 1_800_000_000_000 # 2027-01-15T08:00:00Z

  setup { @device = create_device }

  def deliver(type, auth: SECRET, **event)
    with_env("REVENUECAT_WEBHOOK_AUTH" => SECRET) do
      post "/webhooks/revenuecat", as: :json, headers: { "Authorization" => auth }.compact,
           params: { api_version: "1.0", event: { type: type, app_user_id: @device.public_id }.merge(event) }
    end
  end

  test "rejects a missing or wrong Authorization header" do
    [ nil, "Bearer wrong", "rc-test-secret" ].each do |header|
      deliver("INITIAL_PURCHASE", auth: header, expiration_at_ms: EXPIRES_MS)
      assert_response :unauthorized
      assert_equal({ "error" => "unauthorized" }, json)
    end
    assert_nil @device.reload.premium_until
  end

  test "rejects everything when no secret is configured" do
    with_env("REVENUECAT_WEBHOOK_AUTH" => nil) do
      post "/webhooks/revenuecat", as: :json, headers: { "Authorization" => "" },
           params: { event: { type: "RENEWAL", app_user_id: @device.public_id, expiration_at_ms: EXPIRES_MS } }
    end
    assert_response :unauthorized
    assert_nil @device.reload.premium_until
  end

  %w[INITIAL_PURCHASE RENEWAL UNCANCELLATION PRODUCT_CHANGE].each do |type|
    test "#{type} sets premium_until from expiration_at_ms" do
      deliver(type, expiration_at_ms: EXPIRES_MS, period_type: "NORMAL")

      assert_response :ok
      assert_equal({ "status" => "ok" }, json)
      @device.reload
      assert_equal Time.utc(2027, 1, 15, 8), @device.premium_until
      assert @device.premium?
      assert_nil @device.trial_started_at
      assert_equal @device.public_id, @device.revenuecat_user_id
    end
  end

  test "a trial INITIAL_PURCHASE also sets trial_started_at" do
    purchased_ms = 1_797_000_000_000
    deliver("INITIAL_PURCHASE", expiration_at_ms: EXPIRES_MS, period_type: "TRIAL", purchased_at_ms: purchased_ms)

    assert_response :ok
    @device.reload
    assert_equal Time.zone.at(purchased_ms / 1000), @device.trial_started_at
    assert @device.premium?
  end

  test "a trial RENEWAL does not touch trial_started_at" do
    deliver("RENEWAL", expiration_at_ms: EXPIRES_MS, period_type: "TRIAL")
    assert_nil @device.reload.trial_started_at
  end

  test "EXPIRATION sets premium_until to the expiration time" do
    @device.update!(premium_until: 1.month.from_now)
    expired_ms = (1.hour.ago.to_f * 1000).to_i

    deliver("EXPIRATION", expiration_at_ms: expired_ms)

    assert_response :ok
    @device.reload
    assert_in_delta expired_ms / 1000.0, @device.premium_until.to_f, 0.01
    assert_not @device.premium?
  end

  test "matches a device by its stored revenuecat_user_id" do
    @device.update!(revenuecat_user_id: "$RCAnonymousID:abc")
    deliver("RENEWAL", app_user_id: "$RCAnonymousID:abc", expiration_at_ms: EXPIRES_MS)
    assert_response :ok
    assert @device.reload.premium?
  end

  test "CANCELLATION and other events leave the entitlement alone" do
    @device.update!(premium_until: Time.utc(2027, 1, 1))
    %w[CANCELLATION BILLING_ISSUE TEST].each do |type|
      deliver(type, expiration_at_ms: 1)
      assert_response :ok
      assert_equal({ "status" => "ignored", "reason" => "unhandled_event" }, json)
    end
    assert_equal Time.utc(2027, 1, 1), @device.reload.premium_until
  end

  test "an unknown app_user_id is acknowledged and ignored" do
    deliver("RENEWAL", app_user_id: "someone-else", expiration_at_ms: EXPIRES_MS)
    assert_response :ok
    assert_equal({ "status" => "ignored", "reason" => "unknown_device" }, json)
    assert_nil @device.reload.premium_until
  end

  test "a body without an event is a 422" do
    with_env("REVENUECAT_WEBHOOK_AUTH" => SECRET) do
      post "/webhooks/revenuecat", as: :json, headers: { "Authorization" => SECRET }, params: { api_version: "1.0" }
    end
    assert_response :unprocessable_entity
  end
end
