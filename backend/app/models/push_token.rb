# Where to reach one install with a push notification.
#
# A phone is an Expo push token. A browser (the installed web app) is a Web Push subscription:
# `token` is the endpoint its push service gave it, and `p256dh` and `auth` are the keys every
# message to it is encrypted with.
#
# A phone schedules its own evening reminders. A browser cannot, so it sends the ones it wants
# (`reminders`: when, and what to say) and the server delivers each at its time: see
# PushToken.deliver_due_reminders and ReminderTicker.
class PushToken < ApplicationRecord
  EXPO = /\AExpo(nent)?PushToken\[[\w\-:.]{10,200}\]\z/
  # The push services of Chrome and the browsers built on it, Firefox, Edge and Safari.
  # The server posts to these addresses, so anything else is refused.
  WEB_HOSTS = /(\A|\.)(fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com|push\.apple\.com)\z/
  WEB_KEY = /\A[\w\-]{16,200}=*\z/
  MAX_ENDPOINT = 1000

  MAX_REMINDERS = 14
  # How far ahead a reminder may be planned, and how late one may still go out.
  REMINDER_HORIZON = 8.days
  REMINDER_GRACE = 3.hours
  REMINDER_URL = %r{\A/[a-z0-9_/\-]{0,60}\z}

  class InvalidReminders < StandardError; end

  belongs_to :device

  validate :address_is_known
  validates :platform, length: { maximum: 32 }

  # An install belongs to whichever account last registered it, so signing in moves it.
  def self.register!(device, token, platform, p256dh: nil, auth: nil)
    record = find_or_initialize_by(token: token)
    record.update!(device: device, platform: platform.presence, p256dh: p256dh.presence, auth: auth.presence)
    record
  rescue ActiveRecord::RecordNotUnique
    retry
  end

  # Sends every reminder whose time has come. Safe to run from several processes at once: each
  # reminder is taken under a row lock, so it goes out once. Returns how many were delivered.
  def self.deliver_due_reminders(now = Time.current)
    where(next_reminder_at: ..now).find_each.sum do |token|
      reminder = token.with_lock { token.take_due_reminder(now) }
      next 0 unless reminder

      PushSender.new.call(
        [ token ],
        title: reminder["title"], body: reminder["body"], data: { url: reminder["url"] },
        ttl: REMINDER_GRACE.to_i
      )
    end
  end

  def web?
    token.to_s.start_with?("https://")
  end

  # Replaces the reminders this browser asked for. Each is { at: ms since epoch, title, body, url }.
  def plan_reminders!(raw, now = Time.current)
    list = self.class.reminders!(raw, now)
    update!(reminders: list, next_reminder_at: list.first && Time.zone.at(list.first["at"]))
  end

  # Removes the reminders that are due and returns the one to send: the latest of them, unless
  # even that one is too old to be worth saying (the server was down, or the day is over).
  def take_due_reminder(now)
    due, later = reminders.partition { |reminder| reminder["at"] <= now.to_i }
    update!(reminders: later, next_reminder_at: later.first && Time.zone.at(later.first["at"]))
    due.last if due.any? && due.last["at"] > (now - REMINDER_GRACE).to_i
  end

  def self.reminders!(raw, now)
    raise InvalidReminders, "reminders must be a list" unless raw.is_a?(Array)
    raise InvalidReminders, "too many reminders" if raw.size > MAX_REMINDERS

    list = raw.map do |item|
      item = item.to_unsafe_h if item.respond_to?(:to_unsafe_h)
      raise InvalidReminders, "each reminder must be an object" unless item.is_a?(Hash)

      at, title, body, url = item.with_indifferent_access.values_at(:at, :title, :body, :url)
      raise InvalidReminders, "at must be milliseconds since 1970" unless at.is_a?(Integer)
      raise InvalidReminders, "title and body must be text" unless title.is_a?(String) && body.is_a?(String)
      raise InvalidReminders, "title or body is too long" if title.length > 120 || body.length > 240
      raise InvalidReminders, "url must be a path inside the app" unless url.nil? || (url.is_a?(String) && url.match?(REMINDER_URL))

      { "at" => at / 1000, "title" => title.strip, "body" => body.strip, "url" => url.presence || "/" }
    end
    list.select { |reminder| reminder["at"].between?(now.to_i, (now + REMINDER_HORIZON).to_i) && reminder["title"].present? }
        .sort_by { |reminder| reminder["at"] }
  end

  private

  def address_is_known
    return if token.to_s.match?(EXPO) && p256dh.nil? && auth.nil?
    return if web_endpoint? && p256dh.to_s.match?(WEB_KEY) && auth.to_s.match?(WEB_KEY)

    errors.add(:token, :invalid)
  end

  def web_endpoint?
    return false unless web? && token.length <= MAX_ENDPOINT

    uri = URI.parse(token)
    uri.is_a?(URI::HTTPS) && uri.port == 443 && uri.userinfo.nil? && uri.host.to_s.match?(WEB_HOSTS)
  rescue URI::InvalidURIError
    false
  end
end
