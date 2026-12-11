require "test_helper"

class CorsTest < ActionDispatch::IntegrationTest
  test "API paths answer CORS preflight requests" do
    process :options, "/api/v1/me", headers: {
      "Origin" => "http://localhost:8081",
      "Access-Control-Request-Method" => "GET",
      "Access-Control-Request-Headers" => "authorization"
    }
    assert_response :ok
    assert_equal "*", response.headers["Access-Control-Allow-Origin"]
  end

  test "the webhook is not exposed to browsers" do
    post "/webhooks/revenuecat", headers: { "Origin" => "http://localhost:8081" }
    assert_nil response.headers["Access-Control-Allow-Origin"]
  end
end
