# Generates a deep study of a single verse with the Claude API.
#
#   content = StudyGenerator.new.call(book: 43, chapter: 3, verse: 16, locale: "pt")
#
# Returns a validated Hash (see SCHEMA). Raises NotConfigured when there is no
# API key, VerseNotFound when the verse is not in the Verse table, and
# GenerationFailed when the API call fails or returns an unusable answer.
class StudyGenerator
  class Error < StandardError; end
  class NotConfigured < Error; end
  class VerseNotFound < Error; end
  class GenerationFailed < Error; end

  # The cheapest current model. A study is written once per verse and language and then served
  # from the studies table, so this is the whole cost of a verse.
  DEFAULT_MODEL = "claude-haiku-5-5".freeze
  # Haiku is cheap enough to let it think: the study has to get Greek, Hebrew and history right.
  DEFAULT_EFFORT = "high".freeze
  MAX_TOKENS = 16_000
  # Studies are written by GenerateStudyJob, outside the request, so this can be generous.
  REQUEST_TIMEOUT = 120
  FALLBACK_BETA = "server-side-fallback-2026-07-01".freeze
  LANGUAGES = { "en" => "English", "pt" => "Brazilian Portuguese", "es" => "Spanish" }.freeze
  ORIGINAL_LANGUAGES = %w[greek hebrew].freeze
  STRING_KEYS = %w[summary historical_context literary_context application].freeze

  string = { type: "string" }
  SCHEMA = {
    type: "object",
    additionalProperties: false,
    required: %w[summary historical_context literary_context original_language cross_references reflection_questions application],
    properties: {
      summary: string,
      historical_context: string,
      literary_context: string,
      original_language: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: %w[word transliteration language meaning],
          properties: {
            word: string,
            transliteration: string,
            language: { type: "string", enum: ORIGINAL_LANGUAGES },
            meaning: string
          }
        }
      },
      cross_references: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: %w[reference note],
          properties: { reference: string, note: string }
        }
      },
      reflection_questions: { type: "array", items: string },
      application: string
    }
  }.freeze

  SYSTEM_PROMPT = <<~PROMPT.freeze
    You write deep studies of single Bible verses for Selah, a mobile Bible-reading app whose readers are
    ordinary people, not scholars. Each study helps a reader understand one verse well.

    How to write:
    - Be faithful to mainstream biblical scholarship. Prefer what is widely accepted across the academic and
      church traditions over novel or fringe readings.
    - Stay denominationally neutral. Readers are Catholic, Orthodox, Protestant, and unaffiliated. Where
      traditions genuinely read the verse differently, say so briefly and fairly without taking a side.
    - Flag uncertainty honestly. When authorship, dating, translation, or meaning is debated or unknown, say
      so in plain words ("scholars are divided", "the meaning of this word is uncertain") instead of
      presenting one view as settled. Never invent facts, quotations, or sources.
    - Write warmly and plainly, in complete sentences, without jargon. Explain any technical term you need.
    - Write every field in the requested language, including cross-reference book names in that language's
      usual form. Keep original-language words in their own script.

    Reply with a single JSON object and nothing else, with exactly these keys:
    - "summary": a plain-language explanation of what the verse says and means (one or two short paragraphs).
    - "historical_context": who wrote or spoke this, to whom, when, and what was happening.
    - "literary_context": how the verse fits the surrounding passage and the book, including its genre.
    - "original_language": 2 to 5 key words from the Greek (New Testament) or Hebrew (Old Testament; treat
      Aramaic passages as "hebrew" and mention Aramaic in the meaning). Each item has "word" (original
      script), "transliteration", "language" ("greek" or "hebrew"), and "meaning" (what it means and why it
      matters here).
    - "cross_references": 3 to 5 related passages, each with "reference" (for example "Romans 5:8") and a
      "note" on how it connects.
    - "reflection_questions": 3 or 4 open questions for personal reflection.
    - "application": a short, practical suggestion for living this verse out today, inviting and not preachy.
  PROMPT

  # Tests replace this to inject a fake client; nothing else should set it.
  class_attribute :client_builder, default: ->(api_key) {
    Anthropic::Client.new(api_key: api_key, timeout: REQUEST_TIMEOUT, max_retries: 0)
  }

  attr_reader :model

  def initialize(client: nil, api_key: ENV["ANTHROPIC_API_KEY"], model: ENV["ANTHROPIC_MODEL"].presence || DEFAULT_MODEL)
    @client = client
    @api_key = api_key
    @model = model
  end

  def configured?
    @client.present? || @api_key.present?
  end

  def call(book:, chapter:, verse:, locale:)
    raise NotConfigured, "ANTHROPIC_API_KEY is not set" unless configured?

    locale = locale.to_s
    raise ArgumentError, "unsupported locale #{locale.inspect}" unless LANGUAGES.key?(locale)

    chapter_verses = Verse.in_chapter(Verse.translation_for(locale), book, chapter).pluck(:verse, :text)
    target = chapter_verses.find { |number, _text| number == verse }
    raise VerseNotFound, "no verse #{book}:#{chapter}:#{verse} for locale #{locale}" unless target

    message = request(user_prompt(book, chapter, verse, locale, target.last, chapter_verses))
    self.class.validate!(parse(message))
  end

  # Checks the shape of a study and returns it with string keys.
  def self.validate!(data)
    raise GenerationFailed, "study is not a JSON object" unless data.is_a?(Hash)
    data = data.deep_stringify_keys

    expected = SCHEMA[:required]
    missing = expected - data.keys
    raise GenerationFailed, "study is missing keys: #{missing.join(', ')}" if missing.any?

    STRING_KEYS.each { |key| text!(data[key], key) }

    list!(data["original_language"], "original_language").each do |entry|
      fields!(entry, "original_language", %w[word transliteration language meaning])
      unless ORIGINAL_LANGUAGES.include?(entry["language"])
        raise GenerationFailed, "original_language.language must be greek or hebrew"
      end
    end
    list!(data["cross_references"], "cross_references").each { |entry| fields!(entry, "cross_references", %w[reference note]) }
    questions = list!(data["reflection_questions"], "reflection_questions")
    raise GenerationFailed, "reflection_questions must not be empty" if questions.empty?
    questions.each { |question| text!(question, "reflection_questions") }

    data.slice(*expected)
  end

  def self.text!(value, name)
    raise GenerationFailed, "#{name} must be a non-empty string" unless value.is_a?(String) && value.strip.present?
  end

  def self.list!(value, name)
    raise GenerationFailed, "#{name} must be an array" unless value.is_a?(Array)
    value
  end

  def self.fields!(entry, name, keys)
    raise GenerationFailed, "#{name} entries must be objects" unless entry.is_a?(Hash)
    keys.each { |key| text!(entry[key], "#{name}.#{key}") }
    extra = entry.keys - keys
    raise GenerationFailed, "#{name} entries have unexpected keys: #{extra.join(', ')}" if extra.any?
  end

  private

  def client
    @client ||= client_builder.call(@api_key)
  end

  def request(prompt)
    client.beta.messages.create(**request_params(prompt))
  rescue Anthropic::Errors::APIError => e
    raise GenerationFailed, "Claude API error: #{e.class}: #{e.message}"
  end

  def request_params(prompt)
    params = {
      model: model,
      max_tokens: MAX_TOKENS,
      system_: SYSTEM_PROMPT,
      messages: [ { role: "user", content: prompt } ],
      output_config: { format: { type: :json_schema, schema: SCHEMA } }
    }
    # If a larger model declines for policy reasons, let the API retry on its default fallback
    # model. Haiku has no server-side fallback: a refusal there is a failed study (see #parse).
    params.merge!(betas: [ FALLBACK_BETA ], fallbacks: :default) unless model.include?("haiku")
    # Set ANTHROPIC_EFFORT=none for models that reject the effort parameter.
    effort = ENV.fetch("ANTHROPIC_EFFORT", DEFAULT_EFFORT)
    params[:output_config][:effort] = effort unless effort.blank? || effort == "none"
    params
  end

  def user_prompt(book, chapter, verse, locale, text, chapter_verses)
    name = Verse.book_name(book)
    translation = Verse.translation_for(locale)
    passage = chapter_verses.map { |number, line| "#{number} #{line}" }.join("\n")

    <<~PROMPT
      Write a deep study of #{name} #{chapter}:#{verse} (book #{book} of the 66-book canon).

      Write the whole study in #{LANGUAGES.fetch(locale)}.

      The verse, as the reader sees it in the app (#{translation} translation):
      <verse>
      #{text}
      </verse>

      The full chapter it comes from, for context (#{name} #{chapter}, #{translation} translation):
      <chapter>
      #{passage}
      </chapter>

      This is an older public-domain translation; base the study on the original text and mainstream
      scholarship, and gently note it if this translation's wording could mislead a modern reader.
    PROMPT
  end

  def parse(message)
    reason = message.stop_reason&.to_sym
    raise GenerationFailed, "the model declined the request" if reason == :refusal
    raise GenerationFailed, "the answer was cut off (max_tokens)" if reason == :max_tokens

    text = message.content.select { |block| block.type.to_sym == :text }.map(&:text).join
    raise GenerationFailed, "the answer had no text" if text.blank?

    JSON.parse(text)
  rescue JSON::ParserError => e
    raise GenerationFailed, "the answer was not valid JSON: #{e.message}"
  end
end
