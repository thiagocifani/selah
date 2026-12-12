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

  teardown do
    PushSender.transport = @original
    PushSender.web_transport = @original_web if @original_web
  end

  ENDPOINT = "https://fcm.googleapis.com/fcm/send/abc123:APA91b".freeze
  KEYS = { p256dh: "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM", auth: "tBHItJI5svbpez7KI4CCXg" }.freeze

  # Browsers answer through this instead of a real push service. `refuse` maps an endpoint to the error it raises.
  def browsers_answer(refuse = {})
    @original_web = PushSender.web_transport
    @web = []
    PushSender.web_transport = ->(push_token, message, ttl) {
      raise refuse[push_token.token].new(Struct.new(:body).new("gone"), "host") if refuse[push_token.token]
      @web << { to: push_token.token, message: JSON.parse(message), ttl: ttl }
    }
  end

  def subscribe(device, endpoint: ENDPOINT, keys: KEYS, **extra)
    put "/api/v1/push_token", params: { token: endpoint, platform: "web", keys: keys, **extra }, headers: auth(device), as: :json
  end

  def reminder(at, title: "Your 3-day streak is waiting", body: "Read one verse today to keep it.", url: "/")
    { at: (at.to_f * 1000).to_i, title: title, body: body, url: url }
  end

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

  # ---- The web app: Web Push ----

  test "the key browsers subscribe with is a P-256 point, the same every time" do
    get "/api/v1/push_key", headers: auth(@ana)
    assert_response :ok
    point = Base64.urlsafe_decode64(json["key"])
    assert_equal [ 65, 4 ], [ point.bytesize, point.getbyte(0) ]
    assert_equal json["key"], WebPushKey.public_key

    get "/api/v1/push_key"
    assert_response :unauthorized
  end

  test "pushes are signed with that key" do
    request = WebPush::Request.new(message: "hi", subscription: { endpoint: ENDPOINT, keys: KEYS }, vapid: WebPushKey.vapid)
    header = request.headers.fetch("Authorization")
    jwt = header[/t=([^,]+)/, 1]
    assert_equal WebPushKey.public_key, header[/k=(.+)\z/, 1]

    group = OpenSSL::PKey::EC::Group.new("prime256v1")
    point = OpenSSL::PKey::EC::Point.new(group, OpenSSL::BN.new(Base64.urlsafe_decode64(WebPushKey.public_key), 2))
    public_key = OpenSSL::PKey::EC.new(OpenSSL::ASN1::Sequence([
      OpenSSL::ASN1::Sequence([ OpenSSL::ASN1::ObjectId("id-ecPublicKey"), OpenSSL::ASN1::ObjectId("prime256v1") ]),
      OpenSSL::ASN1::BitString(point.to_octet_string(:uncompressed))
    ]).to_der)
    claims, = JWT.decode(jwt, public_key, true, algorithm: "ES256")
    assert_equal "https://fcm.googleapis.com", claims["aud"]
    assert_equal "https://example.com", claims["sub"]
  end

  test "a browser subscribes with its endpoint and keys" do
    subscribe(@bea)
    assert_response :no_content
    token = @bea.push_tokens.sole
    assert_equal [ ENDPOINT, "web", KEYS[:p256dh], KEYS[:auth] ], [ token.token, token.platform, token.p256dh, token.auth ]
    assert token.web?
  end

  test "only real push services are accepted, and only with keys" do
    [
      "https://evil.example.com/push", "https://fcm.googleapis.com.evil.com/x", "http://fcm.googleapis.com/fcm/send/x",
      "https://user@fcm.googleapis.com/x", "https://fcm.googleapis.com:8443/x", "https://169.254.169.254/latest", "https://#{'a' * 1000}.push.apple.com/x"
    ].each do |endpoint|
      subscribe(@bea, endpoint: endpoint)
      assert_response :unprocessable_entity, endpoint
    end
    subscribe(@bea, keys: {})
    assert_response :unprocessable_entity
    put "/api/v1/push_token", params: { token: TOKEN, platform: "ios", keys: KEYS }, headers: auth(@bea), as: :json
    assert_response :unprocessable_entity
    assert_equal 0, PushToken.count

    %w[https://updates.push.services.mozilla.com/wpush/v2/gAAA https://web.push.apple.com/QGd https://wns2-by3p.notify.windows.com/w/?token=BQYAAAD].each do |endpoint|
      subscribe(@bea, endpoint: endpoint)
      assert_response :no_content, endpoint
    end
  end

  test "a verse sent reaches the recipient's browser and phone alike" do
    PushToken.register!(@bea, TOKEN, "ios")
    subscribe(@bea)
    expo_answers
    browsers_answer

    perform_enqueued_jobs { send_verse(note: "Lembrei de você") }

    assert_equal [ TOKEN ], @sent.pluck(:to)
    assert_equal [ { to: ENDPOINT, message: { "title" => "Ana enviou um versículo para você", "body" => "Lembrei de você", "url" => "/inbox" }, ttl: 1.day.to_i } ], @web
  end

  test "a browser that is gone is forgotten, and one failing does not stop the rest" do
    other = "https://updates.push.services.mozilla.com/wpush/v2/gAAA"
    subscribe(@bea)
    subscribe(@bea, endpoint: other)
    browsers_answer(ENDPOINT => WebPush::ExpiredSubscription)

    perform_enqueued_jobs { send_verse }
    assert_equal [ other ], @web.pluck(:to)
    assert_equal [ other ], @bea.push_tokens.pluck(:token)
  end

  test "a browser's reminders go out at their time, once" do
    now = Time.zone.parse("2026-12-12 12:00")
    travel_to now
    tonight = now.change(hour: 20)
    subscribe(@bea, reminders: [ reminder(tonight + 1.day, title: "Tomorrow"), reminder(tonight, url: "/plan/john"), reminder(now - 1.hour, title: "Past") ])
    assert_response :no_content
    token = @bea.push_tokens.sole
    assert_equal [ 2, tonight ], [ token.reminders.size, token.next_reminder_at ]
    browsers_answer

    assert_equal 0, PushToken.deliver_due_reminders
    travel_to tonight + 30.seconds
    assert_equal 1, PushToken.deliver_due_reminders
    assert_equal 0, PushToken.deliver_due_reminders
    assert_equal [ { to: ENDPOINT, message: { "title" => "Your 3-day streak is waiting", "body" => "Read one verse today to keep it.", "url" => "/plan/john" }, ttl: 3.hours.to_i } ], @web
    assert_equal [ 1, tonight + 1.day ], [ token.reload.reminders.size, token.next_reminder_at ]
  end

  test "a reminder that is hours late is dropped, and registering again keeps the plan" do
    now = Time.zone.parse("2026-12-12 12:00")
    travel_to now
    subscribe(@bea, reminders: [ reminder(now + 1.hour), reminder(now + 2.hours, title: "Second") ])
    subscribe(@bea)
    assert_equal 2, @bea.push_tokens.sole.reminders.size, "registering without reminders leaves them alone"
    browsers_answer

    # Two are due at once: only the latest is said.
    travel_to now + 2.hours + 1.minute
    assert_equal 1, PushToken.deliver_due_reminders
    assert_equal [ "Second" ], @web.map { |push| push[:message]["title"] }

    subscribe(@bea, reminders: [ reminder(Time.current + 1.hour) ])
    travel_to Time.current + 1.hour + PushToken::REMINDER_GRACE + 1.minute
    assert_equal 0, PushToken.deliver_due_reminders
    assert_equal [ [], nil ], @bea.push_tokens.sole.then { |token| [ token.reminders, token.next_reminder_at ] }
  end

  test "an empty list cancels the reminders, and malformed ones are refused" do
    travel_to Time.zone.parse("2026-12-12 12:00")
    subscribe(@bea, reminders: [ reminder(Time.current + 1.hour) ])
    [
      "soon", [ "soon" ], [ { at: "20:00", title: "x", body: "y" } ], [ reminder(Time.current, title: "x" * 121) ],
      [ reminder(Time.current, url: "https://evil.example.com") ], Array.new(PushToken::MAX_REMINDERS + 1) { reminder(Time.current + 1.hour) }
    ].each do |reminders|
      subscribe(@bea, reminders: reminders)
      assert_response :unprocessable_entity, reminders.inspect
    end
    assert_equal 1, @bea.push_tokens.sole.reminders.size

    subscribe(@bea, reminders: [])
    assert_response :no_content
    assert_equal [ [], nil ], @bea.push_tokens.sole.then { |token| [ token.reminders, token.next_reminder_at ] }

    # Reminders beyond the coming week are not kept, and phones plan their own.
    subscribe(@bea, reminders: [ reminder(Time.current + 30.days) ])
    assert_empty @bea.push_tokens.sole.reminders
    put "/api/v1/push_token", params: { token: TOKEN, platform: "ios", reminders: [ reminder(Time.current + 1.hour) ] }, headers: auth(@bea), as: :json
    assert_empty PushToken.find_by(token: TOKEN).reminders
  end
end
