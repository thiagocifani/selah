# Outgoing email (confirming an address, recovering a password) through any SMTP provider.
# Nothing is sent, and the app does not offer those features, until SMTP_ADDRESS is set.
ActiveSupport.on_load(:action_mailer) do
  if ENV["APP_HOST"].present?
    self.default_url_options = { host: ENV["APP_HOST"], protocol: Rails.env.production? ? "https" : "http" }
  end

  if ENV["SMTP_ADDRESS"].present?
    self.delivery_method = :smtp
    self.smtp_settings = {
      address: ENV["SMTP_ADDRESS"],
      port: Integer(ENV.fetch("SMTP_PORT", 587)),
      user_name: ENV["SMTP_USERNAME"].presence,
      password: ENV["SMTP_PASSWORD"].presence,
      authentication: ENV["SMTP_USERNAME"].present? ? :plain : nil,
      enable_starttls_auto: true
    }.compact
  elsif !Rails.env.test?
    self.perform_deliveries = false
  end
end
