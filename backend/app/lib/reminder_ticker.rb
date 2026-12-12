# Delivers the reminders browsers asked for (see PushToken), once a minute, from a thread inside
# the web server. Started by config/puma.rb, so consoles, tasks and tests never run it.
#
# Nothing is lost when the server restarts: reminders wait in the database, and one that is up
# to PushToken::REMINDER_GRACE late still goes out.
module ReminderTicker
  INTERVAL = 60

  def self.start
    @thread = Thread.new do
      Thread.current.name = "reminder-ticker"
      loop do
        sleep INTERVAL
        tick
      end
    end
  end

  def self.tick
    Rails.application.executor.wrap { PushToken.deliver_due_reminders }
  rescue StandardError => e
    Rails.logger.error("[push] reminders failed: #{e.class}: #{e.message}")
  end
end
