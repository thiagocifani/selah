require "test_helper"

class RackAttackTest < ActionDispatch::IntegrationTest
  setup do
    Rack::Attack.enabled = true
    Rack::Attack.reset!
  end

  teardown do
    Rack::Attack.reset!
    Rack::Attack.enabled = false
  end

  test "throttles device creation per IP" do
    10.times do
      post "/api/v1/devices", params: { locale: "en" }, as: :json
      assert_response :created
    end

    post "/api/v1/devices", params: { locale: "en" }, as: :json
    assert_response :too_many_requests
    assert_equal({ "error" => "rate_limited" }, json)
    assert response.headers["Retry-After"].to_i.positive?
  end

  test "throttles the studies endpoint per token" do
    device = create_device
    30.times do
      get "/api/v1/studies/43/3/16", headers: auth(device)
      assert_response :payment_required
    end

    get "/api/v1/studies/43/3/16", headers: auth(device)
    assert_response :too_many_requests

    get "/api/v1/chapters/kjv/43/3"
    assert_response :not_found
  end
end
