require "test_helper"

class MessagesTest < ActionDispatch::IntegrationTest
  setup do
    @ana = create_device(locale: "pt", display_name: "Ana", username: "ana")
    @bruno = create_device(locale: "pt", display_name: "Bruno", username: "bruno_s")
  end

  def send_verse(from, to, note: nil)
    post "/api/v1/messages", headers: auth(from), as: :json,
         params: { to: to, book: 43, chapter: 3, verse: 16, note: note }
  end

  test "usernames are normalised, validated and unique" do
    new = create_device
    patch "/api/v1/me", headers: auth(new), params: { username: " @Carla_9 " }, as: :json
    assert_response :ok
    assert_equal "carla_9", json["username"]

    patch "/api/v1/me", headers: auth(new), params: { username: "a b" }, as: :json
    assert_response :unprocessable_entity

    patch "/api/v1/me", headers: auth(new), params: { username: "ANA" }, as: :json
    assert_response :conflict
    assert_equal "username_taken", json["error"]
    assert_equal "carla_9", new.reload.username
  end

  test "setting a username keeps the display name, and the reverse" do
    patch "/api/v1/me", headers: auth(@ana), params: { username: "ana2" }, as: :json
    assert_equal({ "display_name" => "Ana", "username" => "ana2" }, json)
    patch "/api/v1/me", headers: auth(@ana), params: { display_name: "Ana B" }, as: :json
    assert_equal({ "display_name" => "Ana B", "username" => "ana2" }, json)
  end

  test "user search matches username prefixes and leaves out the searcher and the nameless" do
    create_device(username: "brenda")
    create_device # no username

    get "/api/v1/users", headers: auth(@ana), params: { q: "@BR" }
    assert_equal [ { "username" => "brenda", "name" => nil }, { "username" => "bruno_s", "name" => "Bruno" } ], json["users"]

    get "/api/v1/users", headers: auth(@ana), params: { q: "an" }
    assert_empty json["users"]
    get "/api/v1/users", headers: auth(@ana), params: { q: "b" }
    assert_empty json["users"]
    get "/api/v1/users", headers: auth(@ana), params: { q: "b%" }
    assert_empty json["users"]
    get "/api/v1/users", params: { q: "br" }
    assert_response :unauthorized
  end

  test "a verse sent to a username lands in their inbox and in the sender's sent box" do
    send_verse(@ana, "@Bruno_S", note: "  Lembrei de   você ")
    assert_response :created

    get "/api/v1/messages", headers: auth(@bruno)
    assert_equal 1, json["unread"]
    message = json["messages"].sole
    assert_equal({ "username" => "ana", "name" => "Ana", "book" => 43, "chapter" => 3, "verse" => 16,
                   "note" => "Lembrei de você", "read" => false }, message.except("id", "created_at"))

    get "/api/v1/messages", headers: auth(@ana), params: { box: "sent" }
    assert_equal [ "bruno_s" ], json["messages"].pluck("username")
    get "/api/v1/messages", headers: auth(@ana)
    assert_empty json["messages"]

    get "/api/v1/social", headers: auth(@bruno), params: { ids: "43-3-16" }
    assert_equal 1, json["unread_messages"]

    post "/api/v1/messages/read", headers: auth(@bruno)
    assert_response :no_content
    get "/api/v1/messages", headers: auth(@bruno)
    assert_equal 0, json["unread"]
    assert_equal true, json["messages"].sole["read"]
  end

  test "sending needs a username, a real recipient, and a short note" do
    send_verse(create_device, "ana")
    assert_response :unprocessable_entity
    assert_equal "username_required", json["error"]

    send_verse(@ana, "nobody")
    assert_response :not_found
    send_verse(@ana, "ana")
    assert_response :not_found

    send_verse(@ana, "bruno_s", note: "a" * 281)
    assert_response :unprocessable_entity
    assert_equal 0, Message.count
  end

  test "blocking removes the sender's verses and silently drops new ones" do
    send_verse(@ana, "bruno_s")
    id = @bruno.received_messages.sole.id

    post "/api/v1/messages/#{id}/block", headers: auth(@ana) # not the recipient
    assert_response :not_found

    post "/api/v1/messages/#{id}/block", headers: auth(@bruno)
    assert_response :no_content
    assert_equal 0, @bruno.received_messages.count

    send_verse(@ana, "bruno_s")
    assert_response :created
    assert_equal 0, Message.count

    send_verse(@bruno, "ana") # the block is one-way
    assert_response :created
    assert_equal 1, @ana.received_messages.count
  end
end
