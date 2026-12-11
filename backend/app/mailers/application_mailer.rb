class ApplicationMailer < ActionMailer::Base
  default from: -> { ENV["MAIL_FROM"].presence || "Selah <no-reply@#{ActionMailer::Base.default_url_options[:host]}>" }
  layout "mailer"

  # Email goes out through any SMTP provider, set with SMTP_ADDRESS and friends (see README).
  # Without one, nothing that depends on email is offered.
  def self.enabled?
    Rails.env.test? || ENV["SMTP_ADDRESS"].present?
  end
end
