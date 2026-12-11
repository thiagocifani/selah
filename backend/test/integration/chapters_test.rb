require "test_helper"

class ChaptersTest < ActionDispatch::IntegrationTest
  test "GET /api/v1/chapters/:translation/:book/:chapter is public and ordered" do
    seed_john_3
    Verse.create!(translation: "livre", book: 43, chapter: 3, verse: 16, text: "Porque Deus amou o mundo.")

    get "/api/v1/chapters/kjv/43/3"

    assert_response :ok
    assert_equal %w[book chapter translation verses], json.keys.sort
    assert_equal [ "kjv", 43, 3 ], json.values_at("translation", "book", "chapter")
    assert_equal [ 15, 16, 17 ], json["verses"].map { |v| v["verse"] }
    assert_equal({ "verse" => 16, "text" => "For God so loved the world." }, json["verses"][1])
    assert_match "public", response.headers["Cache-Control"]
  end

  test "unknown translation, book or chapter is a 404" do
    seed_john_3
    %w[/api/v1/chapters/niv/43/3 /api/v1/chapters/kjv/43/99 /api/v1/chapters/kjv/67/1].each do |path|
      get path
      assert_response :not_found, path
      assert_equal({ "error" => "not_found" }, json)
    end
  end
end
