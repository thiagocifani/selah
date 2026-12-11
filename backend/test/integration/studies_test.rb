require "test_helper"

class StudiesTest < ActionDispatch::IntegrationTest
  setup do
    seed_john_3("kjv")
    seed_john_3("livre")
    @premium = create_device(premium: true)
    @original_builder = StudyGenerator.client_builder
  end

  teardown { StudyGenerator.client_builder = @original_builder }

  def stub_claude(reply, **options)
    FakeAnthropic.new(reply, **options).tap { |fake| StudyGenerator.client_builder = ->(_key) { fake } }
  end

  test "requires auth" do
    get "/api/v1/studies/43/3/16"
    assert_response :unauthorized
  end

  test "is premium only: 402 for free and expired devices" do
    [ create_device, create_device(premium_until: 1.hour.ago) ].each do |device|
      get "/api/v1/studies/43/3/16", headers: auth(device)
      assert_response :payment_required
      assert_equal({ "error" => "premium_required" }, json)
    end
  end

  test "returns the cached study without calling Claude" do
    Study.create!(book: 43, chapter: 3, verse: 16, locale: "pt", content: valid_study)

    get "/api/v1/studies/43/3/16", params: { locale: "pt" }, headers: auth(@premium)

    assert_response :ok
    assert_equal({ "book" => 43, "chapter" => 3, "verse" => 16, "locale" => "pt", "content" => valid_study }, json)
  end

  test "generates, caches and returns a study on a cache miss" do
    fake = stub_claude(valid_study)

    with_env("ANTHROPIC_API_KEY" => "test-key") do
      assert_difference "Study.count", 1 do
        get "/api/v1/studies/43/3/16", params: { locale: "pt" }, headers: auth(@premium)
      end
      assert_response :ok
      assert_equal valid_study, json["content"]
      assert_equal "pt", json["locale"]

      get "/api/v1/studies/43/3/16", params: { locale: "pt" }, headers: auth(@premium)
      assert_response :ok
    end

    assert_equal 1, fake.requests.size, "second request must be served from the cache"
    assert_equal valid_study, Study.last.content
  end

  test "defaults the locale to the device's" do
    stub_claude(valid_study)
    with_env("ANTHROPIC_API_KEY" => "test-key") do
      get "/api/v1/studies/43/3/16", headers: auth(@premium)
    end
    assert_equal "en", json["locale"]
  end

  test "503 when no API key is configured" do
    with_env("ANTHROPIC_API_KEY" => nil) do
      get "/api/v1/studies/43/3/16", headers: auth(@premium)
    end
    assert_response :service_unavailable
    assert_equal({ "error" => "study_unavailable" }, json)
  end

  test "404 for a verse that is not in the Verse table" do
    stub_claude(valid_study)
    with_env("ANTHROPIC_API_KEY" => "test-key") do
      get "/api/v1/studies/43/3/99", headers: auth(@premium)
    end
    assert_response :not_found
    assert_equal({ "error" => "not_found" }, json)
  end

  test "422 for an unsupported locale" do
    get "/api/v1/studies/43/3/16", params: { locale: "fr" }, headers: auth(@premium)
    assert_response :unprocessable_entity
  end

  test "502 and nothing cached when Claude returns a malformed study" do
    stub_claude(valid_study.except("application"))
    with_env("ANTHROPIC_API_KEY" => "test-key") do
      assert_no_difference "Study.count" do
        get "/api/v1/studies/43/3/16", headers: auth(@premium)
      end
    end
    assert_response :bad_gateway
    assert_equal({ "error" => "study_generation_failed" }, json)
  end
end
