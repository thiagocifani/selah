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

  test "an account can start a limited number of new studies per hour; finished ones stay readable" do
    device = create_device(premium: true)
    limit = Api::V1::StudiesController::GENERATIONS_PER_HOUR
    Verse.insert_all((1..limit + 1).map { |n| { translation: "kjv", book: 19, chapter: 119, verse: n, text: "Verse #{n}." } })
    Study.create!(book: 43, chapter: 3, verse: 16, locale: "en", content: valid_study)

    with_env("ANTHROPIC_API_KEY" => "test-key") do
      limit.times do |n|
        get "/api/v1/studies/19/119/#{n + 1}", headers: auth(device)
        assert_response :accepted
      end

      # Waiting for one that is already being written is not a new study.
      get "/api/v1/studies/19/119/1", headers: auth(device)
      assert_response :accepted

      get "/api/v1/studies/19/119/#{limit + 1}", headers: auth(device)
      assert_response :too_many_requests
      assert_equal({ "error" => "rate_limited" }, json)
      assert_equal limit, Study.where(status: "pending").count

      get "/api/v1/studies/43/3/16", headers: auth(device)
      assert_response :ok
    end
  end
end
