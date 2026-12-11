require "test_helper"

class PushTest < ActionDispatch::IntegrationTest
  TOKEN = "ExponentPushToken[aaaaaaaaaaaaaaaaaaaaaa]".freeze
  OTHER = "ExponentPushToken[bbbbbbbbbbbbbbbbbbbbbb]".freeze

  setup do
    @ana = create_device(display_name: "Ana", username: "ana")
    @bea = create_device(display_name: "Bea", username: "bea", locale: "pt")
    @original = PushSender.transport
    @sent = []
  end

  teardown { PushSender.transport = @original }

  def expo_answers(*tickets)
    PushSender.transport = ->(messages) {
      @sent.concat(messages)
      { "data" => tickets.presence || messages.map { { "status" => "ok" } } }
    }
  end

  def send_verse(note: nil)
    post "/api/v1/messages", params: { to: "bea", book: 43, chapter: 3, verse: 16, note: note }, headers: auth(@ana), as: :json
    assert_response :created
  end

  test "a phone registers, moves with the account it signs in to, and unregisters" do
    put "/api/v1/push_token", params: { token: TOKEN, platform: "ios" }, headers: auth(@ana), as: :json
    assert_response :no_content
    put "/api/v1/push_token", params: { token: TOKEN, platform: "ios" }, headers: auth(@ana), as: :json
    assert_equal [ [ TOKEN, "ios" ] ], @ana.push_tokens.pluck(:token, :platform)

    put "/api/v1/push_token", params: { token: TOKEN }, headers: auth(@bea), as: :json
    assert_equal 0, @ana.push_tokens.count
    assert_equal 1, @bea.push_tokens.count

    delete "/api/v1/push_token", params: { token: TOKEN }, headers: auth(@ana), as: :json
    assert_equal 1, @bea.push_tokens.count, "only the owner can remove it"
    delete "/api/v1/push_token", params: { token: TOKEN }, headers: auth(@bea), as: :json
    assert_equal 0, PushToken.count
  end

  test "garbage tokens and anonymous requests are refused" do
    put "/api/v1/push_token", params: { token: "not a token" }, headers: auth(@ana), as: :json
    assert_response :unprocessable_entity
    put "/api/v1/push_token", params: { token: TOKEN }, as: :json
    assert_response :unauthorized
  end

  test "a verse sent reaches every phone of the recipient, in their language" do
    seed_john_3("livre")
    PushToken.register!(@bea, TOKEN, "ios")
    PushToken.register!(@bea, OTHER, "android")
    expo_answers

    perform_enqueued_jobs { send_verse }

    assert_equal [ TOKEN, OTHER ], @sent.pluck(:to)
    assert_equal "Ana enviou um versículo para você", @sent.first[:title]
    assert_equal "For God so loved the world.", @sent.first[:body]
    assert_equal({ url: "/inbox" }, @sent.first[:data])
  end

  test "the note is the body when there is one" do
    PushToken.register!(@bea, TOKEN, "ios")
    expo_answers
    perform_enqueued_jobs { send_verse(note: "Lembrei de você") }
    assert_equal "Lembrei de você", @sent.first[:body]
  end

  test "nothing is sent to someone with no phone registered, or from a blocked sender" do
    perform_enqueued_jobs { send_verse }
    assert_empty @sent

    PushToken.register!(@bea, TOKEN, "ios")
    @bea.blocks.create!(blocked_id: @ana.id, created_at: Time.current)
    assert_no_enqueued_jobs(only: NotifyMessageJob) { send_verse }
  end

  test "phones Expo no longer knows are forgotten" do
    PushToken.register!(@bea, TOKEN, "ios")
    PushToken.register!(@bea, OTHER, "android")
    expo_answers({ "status" => "error", "details" => { "error" => "DeviceNotRegistered" } }, { "status" => "ok" })

    perform_enqueued_jobs { send_verse }
    assert_equal [ OTHER ], @bea.push_tokens.pluck(:token)
  end

  test "a failing push service does not break sending the verse" do
    PushToken.register!(@bea, TOKEN, "ios")
    PushSender.transport = ->(_messages) { raise SocketError, "no network" }
    perform_enqueued_jobs { send_verse }
    assert_equal 1, @bea.received_messages.count
  end

  test "deleting the account forgets its phones" do
    PushToken.register!(@bea, TOKEN, "ios")
    delete "/api/v1/account", headers: auth(@bea)
    assert_equal 0, PushToken.count
  end
end
