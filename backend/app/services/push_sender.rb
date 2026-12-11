# Sends push notifications through Expo's push service, which hands them to Apple and Google.
#
#   PushSender.new.call(device.push_tokens, title: "…", body: "…", data: { url: "/inbox" })
#
# Tokens that Expo reports as no longer registered (app uninstalled) are deleted.
# Set EXPO_ACCESS_TOKEN if "enhanced push security" is on for the Expo project.
class PushSender
  ENDPOINT = URI("https://exp.host/--/api/v2/push/send")
  TIMEOUT = 10

  # Tests replace this; nothing else should. Takes the messages, returns Expo's parsed answer.
  class_attribute :transport, default: ->(messages) {
    request = Net::HTTP::Post.new(ENDPOINT, "Content-Type" => "application/json", "Accept" => "application/json")
    request["Authorization"] = "Bearer #{ENV['EXPO_ACCESS_TOKEN']}" if ENV["EXPO_ACCESS_TOKEN"].present?
    request.body = messages.to_json
    response = Net::HTTP.start(ENDPOINT.host, ENDPOINT.port, use_ssl: true, open_timeout: TIMEOUT, read_timeout: TIMEOUT) do |http|
      http.request(request)
    end
    JSON.parse(response.body)
  }

  def call(push_tokens, title:, body:, data: {})
    tokens = push_tokens.map(&:token)
    return 0 if tokens.empty?

    messages = tokens.map { |token| { to: token, title: title, body: body, data: data, sound: "default", channelId: "messages" } }
    tickets = Array(transport.call(messages)["data"])

    gone = tokens.zip(tickets).filter_map { |token, ticket| token if ticket.is_a?(Hash) && ticket.dig("details", "error") == "DeviceNotRegistered" }
    PushToken.where(token: gone).delete_all if gone.any?
    tickets.count { |ticket| ticket.is_a?(Hash) && ticket["status"] == "ok" }
  rescue JSON::ParserError, SocketError, SystemCallError, Timeout::Error, OpenSSL::SSL::SSLError => e
    Rails.logger.error("[push] could not send: #{e.class}: #{e.message}")
    0
  end
end
