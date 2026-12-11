require "test_helper"

class BibleImporterTest < ActiveSupport::TestCase
  def payload(text)
    { "abbreviation" => "kjv", "nr" => 43, "chapters" => [
      { "chapter" => 1, "verses" => [
        { "chapter" => 1, "verse" => 1, "text" => " #{text} " },
        { "chapter" => 1, "verse" => 2, "text" => "The same was in the beginning with God." },
        { "chapter" => 1, "verse" => 3, "text" => "" }
      ] },
      { "chapter" => 2, "verses" => [ { "chapter" => 2, "verse" => 1, "text" => "And the third day there was a marriage." } ] }
    ] }
  end

  test "imports each requested book of each translation" do
    calls = []
    fetcher = ->(translation, book) { calls << [ translation, book ]; payload("In the beginning was the Word.") }

    total = BibleImporter.new(translations: %w[kjv valera], books: [ 43, 19 ], fetcher: fetcher, out: StringIO.new).call

    assert_equal [ [ "kjv", 43 ], [ "kjv", 19 ], [ "valera", 43 ], [ "valera", 19 ] ], calls
    assert_equal 12, total
    assert_equal 12, Verse.count
    assert_equal "In the beginning was the Word.", Verse.find_by!(translation: "kjv", book: 43, chapter: 1, verse: 1).text
  end

  test "re-importing updates text without duplicating verses" do
    2.times do |i|
      BibleImporter.new(translations: %w[kjv], books: [ 43 ], fetcher: ->(*) { payload("version #{i}") }, out: StringIO.new).call
    end
    assert_equal 3, Verse.count
    assert_equal "version 1", Verse.find_by!(translation: "kjv", book: 43, chapter: 1, verse: 1).text
  end

  test "a book that cannot be fetched is skipped and reported" do
    out = StringIO.new
    fetcher = ->(_translation, book) { book == 19 ? raise(BibleImporter::FetchError, "HTTP 404") : payload("x") }

    total = BibleImporter.new(translations: %w[kjv], books: [ 19, 43 ], fetcher: fetcher, out: out).call

    assert_equal 3, total
    assert_match(/book 19: SKIPPED \(HTTP 404\)/, out.string)
  end

  test "rejects unknown translations and books" do
    assert_raises(ArgumentError) { BibleImporter.new(translations: %w[niv]) }
    assert_raises(ArgumentError) { BibleImporter.new(books: [ 0, 67 ]) }
  end
end
