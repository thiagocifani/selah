require "test_helper"

class CommunityTest < ActionDispatch::IntegrationTest
  VERSE = "/api/v1/verses/43/3/16".freeze

  setup do
    @ana = create_device(locale: "pt", display_name: "Ana")
    @bruno = create_device(locale: "pt", display_name: "Bruno")
  end

  test "every community endpoint needs a device token" do
    put "#{VERSE}/like"
    assert_response :unauthorized
    get "#{VERSE}/comments"
    assert_response :unauthorized
    post "#{VERSE}/comments", params: { body: "x" }, as: :json
    assert_response :unauthorized
    get "/api/v1/social", params: { ids: "43-3-16" }
    assert_response :unauthorized
  end

  test "liking is idempotent and counted across devices" do
    2.times { put "#{VERSE}/like", headers: auth(@ana) }
    assert_equal({ "likes" => 1, "liked" => true }, json)

    put "#{VERSE}/like", headers: auth(@bruno)
    assert_equal 2, json["likes"]

    2.times { delete "#{VERSE}/like", headers: auth(@ana) }
    assert_equal({ "likes" => 1, "liked" => false }, json)
  end

  test "a display name is required before commenting, and is validated" do
    nameless = create_device(locale: "pt")
    post "#{VERSE}/comments", headers: auth(nameless), params: { body: "Amém" }, as: :json
    assert_response :unprocessable_entity
    assert_equal "name_required", json["error"]

    patch "/api/v1/me", headers: auth(nameless), params: { display_name: "A" }, as: :json
    assert_response :unprocessable_entity

    patch "/api/v1/me", headers: auth(nameless), params: { display_name: "  Maria   Clara " }, as: :json
    assert_response :ok
    assert_equal "Maria Clara", json["display_name"]
    assert_equal "Maria Clara", nameless.reload.display_name

    post "#{VERSE}/comments", headers: auth(nameless), params: { body: "Amém" }, as: :json
    assert_response :created
    assert_equal "Maria Clara", json.dig("comment", "author")
  end

  test "comments are public within a language, newest first, and mark the author's own" do
    post "#{VERSE}/comments", headers: auth(@ana), params: { body: "  Primeiro\n\n\n\ncomentário " }, as: :json
    assert_response :created
    post "#{VERSE}/comments", headers: auth(@bruno), params: { body: "Segundo" }, as: :json

    english = create_device(locale: "en", display_name: "Eve")
    post "#{VERSE}/comments", headers: auth(english), params: { body: "In English" }, as: :json

    get "#{VERSE}/comments", headers: auth(@ana)
    assert_equal [ "Segundo", "Primeiro\n\ncomentário" ], json["comments"].pluck("body")
    assert_equal [ false, true ], json["comments"].pluck("mine")
    assert_equal [ "Bruno", "Ana" ], json["comments"].pluck("author")
    assert_equal false, json["more"]

    get "#{VERSE}/comments", headers: auth(@ana), params: { locale: "en" }
    assert_equal [ "In English" ], json["comments"].pluck("body")
  end

  test "empty and oversized comments are rejected" do
    post "#{VERSE}/comments", headers: auth(@ana), params: { body: "   " }, as: :json
    assert_response :unprocessable_entity
    post "#{VERSE}/comments", headers: auth(@ana), params: { body: "a" * 501 }, as: :json
    assert_response :unprocessable_entity
    assert_equal 0, Comment.count
  end

  test "comments page with before" do
    ids = Array.new(52) { |i| @ana.comments.create!(book: 43, chapter: 3, verse: 16, locale: "pt", author_name: "Ana", body: "c#{i}").id }

    get "#{VERSE}/comments", headers: auth(@bruno)
    assert_equal 50, json["comments"].size
    assert_equal true, json["more"]

    get "#{VERSE}/comments", headers: auth(@bruno), params: { before: json["comments"].last["id"] }
    assert_equal ids.first(2).reverse, json["comments"].pluck("id")
    assert_equal false, json["more"]
  end

  test "only the author can delete a comment" do
    comment = @ana.comments.create!(book: 43, chapter: 3, verse: 16, locale: "pt", author_name: "Ana", body: "meu")

    delete "/api/v1/comments/#{comment.id}", headers: auth(@bruno)
    assert_response :not_found
    assert Comment.exists?(comment.id)

    delete "/api/v1/comments/#{comment.id}", headers: auth(@ana)
    assert_response :no_content
    assert_not Comment.exists?(comment.id)
  end

  test "a comment is hidden after three different devices report it" do
    comment = @ana.comments.create!(book: 43, chapter: 3, verse: 16, locale: "pt", author_name: "Ana", body: "spam")

    post "/api/v1/comments/#{comment.id}/report", headers: auth(@ana) # own comment: ignored
    2.times { post "/api/v1/comments/#{comment.id}/report", headers: auth(@bruno) } # same device: once
    assert_response :no_content
    assert_equal 1, comment.reload.reports_count
    assert_nil comment.hidden_at

    2.times { post "/api/v1/comments/#{comment.id}/report", headers: auth(create_device(locale: "pt")) }
    assert_equal 3, comment.reload.reports_count
    assert_not_nil comment.hidden_at

    get "#{VERSE}/comments", headers: auth(@bruno)
    assert_empty json["comments"]
  end

  test "GET /api/v1/social returns counts for many verses in one request" do
    put "#{VERSE}/like", headers: auth(@ana)
    put "#{VERSE}/like", headers: auth(@bruno)
    put "/api/v1/verses/19/23/1/like", headers: auth(@bruno)
    @bruno.comments.create!(book: 43, chapter: 3, verse: 16, locale: "pt", author_name: "Bruno", body: "oi")
    @bruno.comments.create!(book: 43, chapter: 3, verse: 16, locale: "pt", author_name: "Bruno", body: "x", hidden_at: Time.current)

    get "/api/v1/social", headers: auth(@ana), params: { ids: "43-3-16,19-23-1,1-1-1,bogus,1-2" }
    assert_response :ok
    assert_equal 0, json["unread_messages"]
    assert_equal({
      "43-3-16" => { "likes" => 2, "liked" => true, "comments" => 1 },
      "19-23-1" => { "likes" => 1, "liked" => false, "comments" => 0 },
      "1-1-1" => { "likes" => 0, "liked" => false, "comments" => 0 }
    }, json["verses"])
  end

  test "deleting a device removes its likes and comments" do
    put "#{VERSE}/like", headers: auth(@ana)
    @ana.comments.create!(book: 43, chapter: 3, verse: 16, locale: "pt", author_name: "Ana", body: "oi")
    @ana.destroy!
    assert_equal 0, Like.count
    assert_equal 0, Comment.count
  end
end
