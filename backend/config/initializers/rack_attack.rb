# Throttling. Counters live in process memory (per dyno), which is enough to stop
# abuse of the two expensive endpoints; point Rack::Attack.cache.store at Redis
# if the app ever runs on several dynos and needs exact limits.
class Rack::Attack
  Rack::Attack.cache.store = ActiveSupport::Cache::MemoryStore.new
  Rack::Attack.enabled = !Rails.env.test?

  STUDY_PATH = %r{\A/api/v1/studies/}

  bearer = ->(req) { req.get_header("HTTP_AUTHORIZATION").to_s[/\ABearer\s+(.+)\z/i, 1] }

  throttle("devices/ip", limit: 10, period: 1.hour) do |req|
    req.ip if req.post? && req.path == "/api/v1/devices"
  end

  # Sign-in: slow down password guessing, by address and by the account being tried.
  throttle("session/ip", limit: 20, period: 15.minutes) do |req|
    req.ip if req.post? && req.path == "/api/v1/session"
  end

  throttle("session/email", limit: 8, period: 15.minutes) do |req|
    if req.post? && req.path == "/api/v1/session"
      email = (req.params["email"] || (JSON.parse(req.body.read)["email"] rescue nil)).to_s.strip.downcase.presence
      req.body.rewind
      email
    end
  end

  throttle("account/ip", limit: 10, period: 1.hour) do |req|
    req.ip if req.post? && req.path == "/api/v1/account"
  end

  # Emails cost money and can be used to pester someone: few per address, per account and per inbox.
  throttle("password_reset/ip", limit: 6, period: 1.hour) do |req|
    req.ip if req.post? && req.path == "/api/v1/password/reset"
  end

  throttle("password_reset/email", limit: 3, period: 1.hour) do |req|
    if req.post? && req.path == "/api/v1/password/reset"
      email = (req.params["email"] || (JSON.parse(req.body.read)["email"] rescue nil)).to_s.strip.downcase.presence
      req.body.rewind
      email
    end
  end

  throttle("confirmation/token", limit: 4, period: 1.hour) do |req|
    bearer.call(req) if req.post? && req.path == "/api/v1/account/confirmation"
  end

  # The web pages opened from those emails, and the admin sign-in.
  throttle("password_form/ip", limit: 20, period: 15.minutes) do |req|
    req.ip if req.patch? && req.path == "/password/reset"
  end

  throttle("admin/ip", limit: 300, period: 15.minutes) do |req|
    req.ip if req.path.start_with?("/admin")
  end

  throttle("studies/ip", limit: 120, period: 1.minute) do |req|
    req.ip if req.get? && req.path.match?(STUDY_PATH)
  end

  # The app asks every few seconds while a study is being written, so this is a ceiling on
  # polling; how many new studies an account may start is limited in StudiesController.
  throttle("studies/token", limit: 600, period: 1.hour) do |req|
    bearer.call(req) if req.get? && req.path.match?(STUDY_PATH)
  end

  # Community writes: enough for a person, too few for a script.
  throttle("comments/token", limit: 20, period: 1.hour) do |req|
    bearer.call(req) if req.post? && req.path.match?(%r{\A/api/v1/verses/\d+/\d+/\d+/comments\z})
  end

  throttle("messages/token", limit: 30, period: 1.hour) do |req|
    bearer.call(req) if req.post? && req.path == "/api/v1/messages"
  end

  throttle("billing/token", limit: 20, period: 1.hour) do |req|
    bearer.call(req) if req.post? && req.path.start_with?("/api/v1/billing/")
  end

  throttle("trial/token", limit: 20, period: 1.hour) do |req|
    bearer.call(req) if req.post? && req.path == "/api/v1/trial"
  end

  # A browser sends its reminders again whenever they change, a few times a day at most.
  throttle("push_token/token", limit: 120, period: 1.hour) do |req|
    bearer.call(req) if req.path == "/api/v1/push_token" || req.path == "/api/v1/push_key"
  end

  throttle("users/token", limit: 120, period: 1.hour) do |req|
    bearer.call(req) if req.get? && req.path == "/api/v1/users"
  end

  throttle("likes/token", limit: 300, period: 1.hour) do |req|
    bearer.call(req) if (req.put? || req.delete?) && req.path.end_with?("/like")
  end

  self.throttled_responder = lambda do |request|
    match = request.env["rack.attack.match_data"] || {}
    retry_after = (match[:period].to_i - (match[:epoch_time].to_i % [ match[:period].to_i, 1 ].max)).to_s
    [ 429, { "content-type" => "application/json", "retry-after" => retry_after }, [ { error: "rate_limited" }.to_json ] ]
  end
end
