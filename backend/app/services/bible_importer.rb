require "net/http"

# Imports public-domain Bible text from api.getbible.net, one request per book.
#
#   BibleImporter.new(translations: %w[kjv], books: [43]).call
#
# Book payload shape (v2/<translation>/<book>.json):
#   { "abbreviation": "kjv", "nr": 43, "name": "John",
#     "chapters": [ { "chapter": 1, "verses": [ { "chapter": 1, "verse": 1, "text": "..." } ] } ] }
class BibleImporter
  BASE_URL = "https://api.getbible.net/v2".freeze
  ATTEMPTS = 3

  class FetchError < StandardError; end

  def initialize(translations: Verse::TRANSLATIONS, books: Verse::BOOKS.to_a, fetcher: nil, out: $stdout)
    @translations = translations
    @books = books
    @fetcher = fetcher || method(:fetch)
    @out = out
    validate!
  end

  # Returns the number of verses upserted.
  def call
    total = 0
    @translations.each do |translation|
      @books.each do |book|
        count = import_book(translation, book)
        total += count
        @out.puts format("%-8s book %2d: %d verses", translation, book, count)
      rescue FetchError => e
        @out.puts format("%-8s book %2d: SKIPPED (%s)", translation, book, e.message)
      end
    end
    total
  end

  def import_book(translation, book)
    rows = rows_for(translation, book, @fetcher.call(translation, book))
    return 0 if rows.empty?

    Verse.upsert_all(rows, unique_by: %i[translation book chapter verse], update_only: %i[text])
    rows.size
  end

  private

  def validate!
    unknown = @translations - Verse::TRANSLATIONS
    raise ArgumentError, "unknown translations: #{unknown.join(', ')}" if unknown.any?
    invalid = @books.reject { |book| Verse::BOOKS.cover?(book) }
    raise ArgumentError, "books must be between 1 and 66: #{invalid.join(', ')}" if invalid.any?
  end

  def rows_for(translation, book, payload)
    chapters = payload["chapters"]
    chapters = chapters.values if chapters.is_a?(Hash)

    Array(chapters).flat_map do |chapter|
      verses = chapter["verses"]
      verses = verses.values if verses.is_a?(Hash)
      Array(verses).filter_map do |verse|
        text = verse["text"].to_s.strip
        next if text.empty?
        { translation: translation, book: book, chapter: Integer(chapter["chapter"]), verse: Integer(verse["verse"]), text: text }
      end
    end.uniq { |row| row.values_at(:chapter, :verse) }
  end

  def fetch(translation, book)
    uri = URI("#{BASE_URL}/#{translation}/#{book}.json")
    attempt = 0
    begin
      attempt += 1
      response = Net::HTTP.start(uri.host, uri.port, use_ssl: true, open_timeout: 10, read_timeout: 60) do |http|
        http.get(uri.request_uri, "Accept" => "application/json", "User-Agent" => "bible-import")
      end
      raise FetchError, "HTTP #{response.code}" unless response.is_a?(Net::HTTPSuccess)
      JSON.parse(response.body.force_encoding("UTF-8"))
    rescue FetchError, JSON::ParserError, SocketError, SystemCallError, Timeout::Error, OpenSSL::SSL::SSLError => e
      raise FetchError, e.message if attempt >= ATTEMPTS
      sleep attempt
      retry
    end
  end
end
