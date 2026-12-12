# Sends push notifications to phones and browsers.
#
#   PushSender.new.call(device.push_tokens, title: "…", body: "…", data: { url: "/inbox" })
#
# Phones are reached through Expo's push service, which hands the message to Apple and Google.
# Browsers (the installed web app) are reached with Web Push, straight to the browser's own push
# service, encrypted for that browser and signed with this server's key (WebPushKey).
#
# Addresses a service reports as gone (app uninstalled, permission withdrawn) are deleted.
# Set EXPO_ACCESS_TOKEN if "enhanced push security" is on for the Expo project.
class PushSender
  ENDPOINT = URI("https://exp.host/--/api/v2/push/send")
  TIMEOUT = 10
  NETWORK_ERRORS = [ SocketError, SystemCallError, Timeout::Error, OpenSSL::SSL::SSLError ].freeze

  # Tests replace these two; nothing else should.
  # Takes the messages for Expo and returns its parsed answer.
  class_attribute :transport, default: ->(messages) {
    request = Net::HTTP::Post.new(ENDPOINT, "Content-Type" => "application/json", "Accept" => "application/json")
    request["Authorization"] = "Bearer #{ENV['EXPO_ACCESS_TOKEN']}" if ENV["EXPO_ACCESS_TOKEN"].present?
    request.body = messages.to_json
    response = Net::HTTP.start(ENDPOINT.host, ENDPOINT.port, use_ssl: true, open_timeout: TIMEOUT, read_timeout: TIMEOUT) do |http|
      http.request(request)
    end
    JSON.parse(response.body)
  }

  # Takes one browser's PushToken, the message (JSON) and how long the push service may hold it.
  # Raises a WebPush error when the service refuses.
  class_attribute :web_transport, default: ->(push_token, message, ttl) {
    WebPush.payload_send(
      message: message, endpoint: push_token.token, p256dh: push_token.p256dh, auth: push_token.auth,
      vapid: WebPushKey.vapid, ttl: ttl, urgency: "normal", open_timeout: TIMEOUT, read_timeout: TIMEOUT
    )
  }

  # Returns how many were accepted for delivery. `ttl` (seconds) is how long a browser that is
  # offline may still receive the message.
  def call(push_tokens, title:, body:, data: {}, ttl: 1.day.to_i)
    browsers, phones = push_tokens.partition(&:web?)
    to_phones(phones, title: title, body: body, data: data) +
      browsers.count { |browser| to_browser(browser, { title: title, body: body, url: data[:url] || "/" }.to_json, ttl) }
  end

  private

  def to_phones(push_tokens, title:, body:, data:)
    tokens = push_tokens.map(&:token)
    return 0 if tokens.empty?

    messages = tokens.map { |token| { to: token, title: title, body: body, data: data, sound: "default", channelId: "messages" } }
    tickets = Array(transport.call(messages)["data"])

    gone = tokens.zip(tickets).filter_map { |token, ticket| token if ticket.is_a?(Hash) && ticket.dig("details", "error") == "DeviceNotRegistered" }
    PushToken.where(token: gone).delete_all if gone.any?
    tickets.count { |ticket| ticket.is_a?(Hash) && ticket["status"] == "ok" }
  rescue JSON::ParserError, *NETWORK_ERRORS => e
    Rails.logger.error("[push] could not send: #{e.class}: #{e.message}")
    0
  end

  def to_browser(push_token, message, ttl)
    web_transport.call(push_token, message, ttl)
    true
  rescue WebPush::ExpiredSubscription, WebPush::InvalidSubscription, WebPush::Unauthorized
    # Gone, or subscribed with a key this server no longer signs with: the app subscribes again.
    push_token.delete
    false
  rescue WebPush::Error, *NETWORK_ERRORS => e
    Rails.logger.error("[push] could not send to a browser: #{e.class}: #{e.message.lines.first.to_s.strip}")
    false
  end
end
