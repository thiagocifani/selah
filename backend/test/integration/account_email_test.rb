require "test_helper"

class AccountEmailTest < ActionDispatch::IntegrationTest
  include ActionMailer::TestHelper

  setup do
    @device = create_device(locale: "pt")
    @device.update!(email: "ana@example.com", password: "old password")
  end

  def link_in(email, path)
    email.text_part.body.to_s[%r{http://[^\s]+#{Regexp.escape(path)}\?token=[^\s]+}] or flunk "no #{path} link in the email"
  end

  test "creating an account sends a confirmation email in the reader's language, and the link confirms" do
    device = create_device(locale: "es")
    assert_emails 1 do
      perform_enqueued_jobs do
        post "/api/v1/account", params: { email: "luz@example.com", password: "long enough" }, headers: auth(device), as: :json
      end
    end
    assert_response :created
    assert_equal false, json["device"]["email_verified"]

    email = ActionMailer::Base.deliveries.last
    assert_equal [ "luz@example.com" ], email.to
    assert_equal "Confirma tu correo en Selah", email.subject

    get link_in(email, "/email/confirm")
    assert_response :success
    assert_select "html[lang=es]"
    assert_select "h1", "Correo confirmado"
    assert device.reload.email_verified?

    get "/api/v1/me", headers: auth(device)
    assert_equal true, json["device"]["email_verified"]
  end

  test "the confirmation can be sent again, until the address is confirmed" do
    assert_enqueued_emails 1 do
      post "/api/v1/account/confirmation", headers: auth(@device)
    end
    assert_response :accepted

    @device.verify_email!
    assert_no_enqueued_emails do
      post "/api/v1/account/confirmation", headers: auth(@device)
    end
    assert_equal({ "verified" => true }, json)

    post "/api/v1/account/confirmation", headers: auth(create_device)
    assert_response :unprocessable_entity
  end

  test "a confirmation link for an address the account no longer has does nothing" do
    token = @device.generate_token_for(:email_confirmation)
    @device.update!(email: "other@example.com")

    get "/email/confirm", params: { token: token }
    assert_response :gone
    assert_not @device.reload.email_verified?
  end

  test "asking for a reset answers the same for known and unknown addresses" do
    assert_enqueued_emails 1 do
      post "/api/v1/password/reset", params: { email: " Ana@Example.com " }, as: :json
    end
    assert_response :accepted
    known = json

    assert_no_enqueued_emails do
      post "/api/v1/password/reset", params: { email: "nobody@example.com" }, as: :json
    end
    assert_response :accepted
    assert_equal known, json
  end

  test "the reset link sets a new password, once" do
    perform_enqueued_jobs { post "/api/v1/password/reset", params: { email: "ana@example.com" }, as: :json }
    email = ActionMailer::Base.deliveries.last
    assert_equal "Escolha uma nova senha do Selah", email.subject
    link = link_in(email, "/password/reset")
    token = Rack::Utils.parse_query(URI(link).query).fetch("token")

    get link
    assert_response :success
    assert_select "html[lang=pt]"
    assert_select "input[type=password][name=password]"

    patch "/password/reset", params: { token: token, password: "short" }
    assert_response :unprocessable_entity
    assert_select ".plain-error"

    patch "/password/reset", params: { token: token, password: "a brand new one" }
    assert_response :success
    assert_select "h1", "Senha alterada"
    assert @device.reload.email_verified?, "opening the link proves the inbox is theirs"

    post "/api/v1/session", params: { email: "ana@example.com", password: "a brand new one" }, as: :json
    assert_response :success
    assert_equal @device.token, json["token"], "phones already signed in keep working"
    post "/api/v1/session", params: { email: "ana@example.com", password: "old password" }, as: :json
    assert_response :unauthorized

    # The link died with the old password.
    get link
    assert_response :gone
    patch "/password/reset", params: { token: token, password: "yet another one" }
    assert_response :gone
  end

  test "reset links expire and garbage tokens are refused" do
    token = @device.generate_token_for(:password_reset)
    travel 31.minutes do
      get "/password/reset", params: { token: token }
      assert_response :gone
    end
    get "/password/reset", params: { token: "nonsense" }
    assert_response :gone
    assert_select "h1", "This link no longer works"
  end

  test "without an email provider the features answer 503 and nothing is sent" do
    AccountMailer.define_singleton_method(:enabled?) { false }
    begin
      assert_no_enqueued_emails do
        post "/api/v1/password/reset", params: { email: "ana@example.com" }, as: :json
        assert_response :service_unavailable
        assert_equal({ "error" => "email_unavailable" }, json)

        post "/api/v1/account/confirmation", headers: auth(@device)
        assert_response :service_unavailable

        post "/api/v1/account", params: { email: "new@example.com", password: "long enough" }, headers: auth(create_device), as: :json
        assert_response :created
      end
    ensure
      AccountMailer.singleton_class.remove_method(:enabled?)
    end
  end
end
