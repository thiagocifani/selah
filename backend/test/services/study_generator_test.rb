require "test_helper"

class StudyGeneratorTest < ActiveSupport::TestCase
  setup do
    seed_john_3("kjv")
    seed_john_3("livre")
  end

  def generate(fake, locale: "pt", verse: 16, **options)
    StudyGenerator.new(client: fake, **options).call(book: 43, chapter: 3, verse: verse, locale: locale)
  end

  test "returns the validated study" do
    assert_equal valid_study, generate(FakeAnthropic.new(valid_study))
  end

  test "sends the model, a strict JSON schema, and the verse with its chapter" do
    fake = FakeAnthropic.new(valid_study)
    with_env("ANTHROPIC_MODEL" => nil, "ANTHROPIC_EFFORT" => nil) { generate(fake) }

    request = fake.requests.sole
    assert_equal "claude-haiku-5-5", request[:model]
    assert_equal StudyGenerator::MAX_TOKENS, request[:max_tokens]
    assert_equal :json_schema, request.dig(:output_config, :format, :type)
    assert_equal StudyGenerator::SCHEMA, request.dig(:output_config, :format, :schema)
    assert_equal "high", request.dig(:output_config, :effort)
    # Haiku has no server-side fallback, so none is asked for.
    assert_not request.key?(:fallbacks)
    assert_not request.key?(:betas)
    assert_equal [ "user" ], request[:messages].map { |m| m[:role] }
    assert_not request.key?(:temperature)

    system = request[:system_]
    assert_match "mainstream biblical scholarship", system
    assert_match "denominationally neutral", system
    assert_match "Flag uncertainty", system

    prompt = request[:messages].first[:content]
    assert_match "John 3:16", prompt
    assert_match "Brazilian Portuguese", prompt
    assert_match "<verse>\nFor God so loved the world.\n</verse>", prompt
    assert_match "15 That whosoever believeth in him should not perish.", prompt
    assert_match "17 For God sent not his Son to condemn the world.", prompt
    assert_match "livre", prompt
  end

  test "the model comes from ANTHROPIC_MODEL" do
    fake = FakeAnthropic.new(valid_study)
    with_env("ANTHROPIC_MODEL" => "claude-sonnet-5-5") { generate(fake) }
    request = fake.requests.sole
    assert_equal "claude-sonnet-5-5", request[:model]
    # A larger model may decline; the API then retries on its fallback model.
    assert_equal [ :default, [ StudyGenerator::FALLBACK_BETA ] ], request.values_at(:fallbacks, :betas)
  end

  test "ANTHROPIC_EFFORT=none omits the effort parameter" do
    fake = FakeAnthropic.new(valid_study)
    with_env("ANTHROPIC_EFFORT" => "none") { generate(fake) }
    assert_not fake.requests.sole[:output_config].key?(:effort)
  end

  test "raises NotConfigured without an API key and never builds a client" do
    assert_raises(StudyGenerator::NotConfigured) do
      StudyGenerator.new(api_key: nil).call(book: 43, chapter: 3, verse: 16, locale: "en")
    end
    assert_raises(StudyGenerator::NotConfigured) do
      StudyGenerator.new(api_key: "").call(book: 43, chapter: 3, verse: 16, locale: "en")
    end
  end

  test "raises VerseNotFound before calling the API" do
    fake = FakeAnthropic.new(valid_study)
    assert_raises(StudyGenerator::VerseNotFound) { generate(fake, verse: 99) }
    assert_raises(StudyGenerator::VerseNotFound) { generate(fake, locale: "es") }
    assert_empty fake.requests
  end

  test "rejects studies with the wrong shape" do
    bad = {
      "missing key" => valid_study.except("summary"),
      "blank string" => valid_study.merge("application" => " "),
      "wrong type" => valid_study.merge("historical_context" => [ "x" ]),
      "not an array" => valid_study.merge("cross_references" => "Romans 5:8"),
      "bad language" => valid_study.merge("original_language" => [ valid_study["original_language"][0].merge("language" => "latin") ]),
      "word missing field" => valid_study.merge("original_language" => [ { "word" => "x" } ]),
      "extra field" => valid_study.merge("cross_references" => [ { "reference" => "a", "note" => "b", "url" => "c" } ]),
      "non-string question" => valid_study.merge("reflection_questions" => [ 1 ]),
      "no questions" => valid_study.merge("reflection_questions" => []),
      "an array" => [ valid_study ]
    }
    bad.each do |name, payload|
      assert_raises(StudyGenerator::GenerationFailed, name) { generate(FakeAnthropic.new(payload)) }
    end
  end

  test "drops unknown top-level keys" do
    assert_equal valid_study, generate(FakeAnthropic.new(valid_study.merge("extra" => "x")))
  end

  test "an empty original_language list is allowed" do
    study = valid_study.merge("original_language" => [])
    assert_equal study, generate(FakeAnthropic.new(study))
  end

  test "raises GenerationFailed for non-JSON text, refusals, truncation and API errors" do
    not_json = FakeAnthropic.new("Here is your study!")
    refusal = FakeAnthropic.new(FakeAnthropic::Message.new(content: [], stop_reason: :refusal))
    truncated = FakeAnthropic.new(valid_study.to_json[0, 40], stop_reason: :max_tokens)
    api_error = FakeAnthropic.new(Anthropic::Errors::APIConnectionError.new(url: URI("https://api.anthropic.com")))

    [ not_json, refusal, truncated, api_error ].each do |fake|
      assert_raises(StudyGenerator::GenerationFailed) { generate(fake) }
    end
  end

  test "the default client builder is blocked in tests" do
    error = assert_raises(RuntimeError) do
      StudyGenerator.new(api_key: "test-key").call(book: 43, chapter: 3, verse: 16, locale: "en")
    end
    assert_match "not allowed in tests", error.message
  end
end
