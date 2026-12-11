require "test_helper"

class TrialTest < ActionDispatch::IntegrationTest
  test "starts a 7-day trial once, and the studies open for it" do
    seed_john_3
    Study.create!(book: 43, chapter: 3, verse: 16, locale: "en", content: valid_study)
    device = create_device

    get "/api/v1/studies/43/3/16", headers: auth(device)
    assert_response :payment_required

    freeze_time do
      post "/api/v1/trial", headers: auth(device)
      assert_response :success
      assert_equal true, json["entitlement"]["premium"]
      assert_equal Time.current.iso8601, json["entitlement"]["trial_started_at"]
      assert_equal 7.days.from_now.iso8601, json["entitlement"]["premium_until"]
    end

    get "/api/v1/studies/43/3/16", headers: auth(device)
    assert_response :ok
  end

  test "asking again does not extend it, and it ends after 7 days" do
    device = create_device
    post "/api/v1/trial", headers: auth(device)
    ends = device.reload.premium_until

    travel 3.days do
      post "/api/v1/trial", headers: auth(device)
      assert_equal ends.iso8601, json["entitlement"]["premium_until"]
    end
    travel 8.days do
      post "/api/v1/trial", headers: auth(device)
      assert_equal false, json["entitlement"]["premium"]
    end
  end

  test "a trial the app started a few days ago keeps its start; an old or future claim starts now" do
    freeze_time do
      recent = create_device
      post "/api/v1/trial", params: { started_at: 2.days.ago.iso8601 }, headers: auth(recent), as: :json
      assert_equal 5.days.from_now.iso8601, json["entitlement"]["premium_until"]

      [ 30.days.ago, 2.days.from_now ].each do |claim|
        device = create_device
        post "/api/v1/trial", params: { started_at: claim.iso8601 }, headers: auth(device), as: :json
        assert_equal 7.days.from_now.iso8601, json["entitlement"]["premium_until"]
      end
    end
  end

  test "it never shortens a paid period, and needs an account token" do
    paid = create_device(premium_until: 30.days.from_now)
    post "/api/v1/trial", headers: auth(paid)
    assert_operator paid.reload.premium_until, :>, 29.days.from_now

    post "/api/v1/trial"
    assert_response :unauthorized
  end
end
