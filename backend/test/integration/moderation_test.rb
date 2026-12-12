require "test_helper"

class ModerationTest < ActionDispatch::IntegrationTest
  PASSWORD = "admin-secret".freeze

  setup do
    @author = create_device(display_name: "Ana", username: "ana")
    @comment = @author.comments.create!(book: 43, chapter: 3, verse: 16, locale: "en", author_name: "Ana", body: "What a verse.")
  end

  def admin
    { "Authorization" => ActionController::HttpAuthentication::Basic.encode_credentials("admin", PASSWORD) }
  end

  def as_admin(&block)
    with_env("ADMIN_PASSWORD" => PASSWORD, &block)
  end

  # ---- word filter ----

  test "the filter catches disguised words and leaves ordinary and biblical ones alone" do
    [ "this is shit", "SHIIIT", "sh1t", "que merda", "MERDA!", "vete a la mierda", "cabrón", "niggger", "fuuuck you" ].each do |text|
      assert WordFilter.blocked?(text), text
    end
    [ "class", "Scunthorpe", "The ass spoke to Balaam", "to hell and back", "assassin", "computador", "disputa", "Simeon that was called Niger", "Mammon", "", nil ].each do |text|
      assert_not WordFilter.blocked?(text), text.inspect
    end
  end

  test "comments, names, usernames and notes with blocked words are refused" do
    reader = create_device(display_name: "Bea", username: "bea")

    post "/api/v1/verses/43/3/16/comments", params: { body: "what a shitty take" }, headers: auth(reader), as: :json
    assert_response :unprocessable_entity
    assert_equal({ "error" => "blocked_words" }, json)

    patch "/api/v1/me", params: { display_name: "Merda" }, headers: auth(reader), as: :json
    assert_equal({ "error" => "blocked_words" }, json)
    patch "/api/v1/me", params: { username: "big_shit" }, headers: auth(reader), as: :json
    assert_equal({ "error" => "blocked_words" }, json)

    post "/api/v1/messages", params: { to: "ana", book: 43, chapter: 3, verse: 16, note: "read this, asshole" }, headers: auth(reader), as: :json
    assert_response :unprocessable_entity
    assert_equal({ "error" => "blocked_words" }, json)
    assert_equal 0, Message.count
  end

  # ---- bans ----

  test "a banned account can read but not comment or send" do
    @author.ban!
    assert @comment.reload.hidden_at

    get "/api/v1/verses/43/3/16/comments", headers: auth(@author)
    assert_response :success

    post "/api/v1/verses/43/3/16/comments", params: { body: "hello again" }, headers: auth(@author), as: :json
    assert_response :forbidden
    assert_equal({ "error" => "banned" }, json)

    create_device(username: "bea")
    post "/api/v1/messages", params: { to: "bea", book: 43, chapter: 3, verse: 16 }, headers: auth(@author), as: :json
    assert_response :forbidden
  end

  # ---- admin screen ----

  test "the admin screen does not exist without ADMIN_PASSWORD and needs it when set" do
    with_env("ADMIN_PASSWORD" => nil) do
      get "/admin", headers: admin
      assert_response :not_found
    end
    as_admin do
      get "/admin"
      assert_response :unauthorized
      get "/admin", headers: { "Authorization" => ActionController::HttpAuthentication::Basic.encode_credentials("admin", "wrong") }
      assert_response :unauthorized
      get "/admin", headers: admin
      assert_response :success
    end
  end

  test "reported comments are listed first; all and hidden are filters" do
    quiet = @author.comments.create!(book: 19, chapter: 23, verse: 1, locale: "en", author_name: "Ana", body: "Quiet one.")
    @comment.report!(create_device)

    as_admin do
      get "/admin", headers: admin
      assert_select "article.admin-comment", 1
      assert_select "article", /What a verse\./
      assert_select "article", /John 3:16/
      assert_select "article", /1 report/

      get "/admin/comments", params: { filter: "all" }, headers: admin
      assert_select "article.admin-comment", 2

      quiet.update!(hidden_at: Time.current)
      get "/admin/comments", params: { filter: "hidden" }, headers: admin
      assert_select "article.admin-comment.is-hidden", 1
      assert_select "article", /Quiet one\./
    end
  end

  test "comment bodies are escaped" do
    @comment.update_columns(body: "<script>alert(1)</script>", reports_count: 1)
    as_admin { get "/admin", headers: admin }
    assert_not_includes response.body, "<script>alert(1)</script>"
    assert_includes response.body, "&lt;script&gt;"
  end

  test "hide, restore, delete, ban and unban" do
    3.times { @comment.report!(create_device) }
    assert @comment.reload.hidden_at

    as_admin do
      post "/admin/comments/#{@comment.id}/restore", headers: admin
      assert_redirected_to "/admin/comments"
      assert_equal [ nil, 0, 0 ], @comment.reload.then { |c| [ c.hidden_at, c.reports_count, c.comment_reports.count ] }

      post "/admin/comments/#{@comment.id}/hide", params: { filter: "all" }, headers: admin
      assert_redirected_to "/admin/comments?filter=all"
      assert @comment.reload.hidden_at

      other = @author.comments.create!(book: 19, chapter: 23, verse: 1, locale: "en", author_name: "Ana", body: "Another.")
      post "/admin/comments/#{@comment.id}/ban", headers: admin
      assert @author.reload.banned?
      assert other.reload.hidden_at

      post "/admin/comments/#{@comment.id}/unban", headers: admin
      assert_not @author.reload.banned?

      delete "/admin/comments/#{@comment.id}", headers: admin
      assert_not Comment.exists?(@comment.id)

      post "/admin/comments/#{@comment.id}/hide", headers: admin
      assert_redirected_to "/admin/comments"
    end
  end

  test "actions need the password too" do
    as_admin do
      post "/admin/comments/#{@comment.id}/hide"
      assert_response :unauthorized
      delete "/admin/comments/#{@comment.id}"
      assert_response :unauthorized
    end
    assert_nil @comment.reload.hidden_at
  end
end

class PrivacyTest < ActionDispatch::IntegrationTest
  test "the policy is published in each language and linked from the landing page" do
    { "pt" => "Política de privacidade", "es" => "Política de privacidad", "en" => "Privacy policy" }.each do |locale, title|
      get "/#{locale}/privacy"
      assert_response :success
      assert_select "html[lang=?]", locale
      assert_select "h1", title
      assert_select "h2", 13
      assert_not_includes response.body, "translation missing"

      get "/#{locale}"
      assert_select "footer a[href=?]", "/#{locale}/privacy", title
    end
  end

  test "/privacy follows the browser language, and shows the contact address when one is set" do
    get "/privacy", headers: { "Accept-Language" => "es-MX" }
    assert_select "html[lang=es]"
    assert_select "a[href^='mailto:']", 0

    with_env("CONTACT_EMAIL" => "privacy@example.com") do
      get "/privacy"
      assert_select "a[href=?]", "mailto:privacy@example.com"
    end
  end
end
