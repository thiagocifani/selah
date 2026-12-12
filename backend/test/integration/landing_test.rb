require "test_helper"

class LandingTest < ActionDispatch::IntegrationTest
  test "each locale renders its own copy" do
    { "pt" => "Sua próxima rolagem", "es" => "Tu próximo scroll", "en" => "Your next scroll" }.each do |locale, text|
      get "/#{locale}"
      assert_response :success
      assert_select "html[lang=?]", locale
      assert_select "h1", /#{text}/
      assert_select "details", 8
    end
  end

  test "root follows Accept-Language and falls back to English" do
    get "/", headers: { "Accept-Language" => "pt-BR,pt;q=0.9,en;q=0.8" }
    assert_select "html[lang=pt]"
    get "/", headers: { "Accept-Language" => "de-DE" }
    assert_select "html[lang=en]"
  end

  test "locale routes do not swallow other paths" do
    get "/up"
    assert_response :success
    get "/fr"
    assert_response :not_found
  end
end

class AppShellTest < ActionDispatch::IntegrationTest
  test "the web app shell answers /app and deep links, uncached" do
    skip "PWA not built (run npm run build:pwa in mobile/)" unless AppShellController::SHELL.exist?

    [ "/app", "/app/journey", "/app/read/43/3" ].each do |path|
      get path
      assert_response :success
      assert_equal "no-cache", response.headers["Cache-Control"]
      assert_includes response.body, "/app/manifest.json"
    end
  end

  test "a missing file under /app is not answered with the shell" do
    get "/app/missing.js"
    assert_response :not_found
  end
end
