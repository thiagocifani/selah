ENV["RAILS_ENV"] ||= "test"
require_relative "../config/environment"
require "rails/test_help"
require_relative "support/fake_anthropic"

# Tests must never reach the real Claude API: any client that is not injected blows up.
StudyGenerator.client_builder = ->(_api_key) { raise "Real Claude API calls are not allowed in tests" }

# Nor Expo's push service, nor a browser's.
PushSender.transport = ->(_messages) { raise "Real push notifications are not allowed in tests" }
PushSender.web_transport = ->(*) { raise "Real push notifications are not allowed in tests" }

# Nor Stripe.
StripeApi.transport = ->(_method, _path, _params) { raise "Real Stripe calls are not allowed in tests" }

module ActiveSupport
  class TestCase
    parallelize(workers: :number_of_processors)

    def with_env(vars)
      previous = vars.keys.to_h { |key| [ key, ENV[key] ] }
      vars.each { |key, value| ENV[key] = value }
      yield
    ensure
      previous.each { |key, value| ENV[key] = value }
    end

    def create_device(premium: false, **attrs)
      Device.create!({ locale: "en", platform: "ios", premium_until: (premium ? 1.month.from_now : nil) }.merge(attrs))
    end

    def auth(device)
      { "Authorization" => "Bearer #{device.token}" }
    end

    def json
      response.parsed_body
    end

    def seed_john_3(translation = "kjv")
      Verse.insert_all([
        { translation: translation, book: 43, chapter: 3, verse: 15, text: "That whosoever believeth in him should not perish." },
        { translation: translation, book: 43, chapter: 3, verse: 16, text: "For God so loved the world." },
        { translation: translation, book: 43, chapter: 3, verse: 17, text: "For God sent not his Son to condemn the world." }
      ])
    end

    def valid_study
      {
        "summary" => "God loves the world.",
        "historical_context" => "Jesus speaks with Nicodemus in Jerusalem.",
        "literary_context" => "Part of the Nicodemus discourse.",
        "original_language" => [
          { "word" => "ἀγαπάω", "transliteration" => "agapao", "language" => "greek", "meaning" => "to love" }
        ],
        "cross_references" => [ { "reference" => "Romans 5:8", "note" => "God shows his love." } ],
        "reflection_questions" => [ "What does this love mean to you?" ],
        "application" => "Receive and share love today."
      }
    end
  end
end
