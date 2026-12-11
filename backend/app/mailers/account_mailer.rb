# The two messages an account can receive, written in the reader's language.
class AccountMailer < ApplicationMailer
  def confirm(device)
    @url = confirm_email_url(token: device.generate_token_for(:email_confirmation))
    localized(device, "confirm")
  end

  def reset(device)
    @url = edit_password_url(token: device.generate_token_for(:password_reset))
    localized(device, "reset")
  end

  private

  def localized(device, key)
    @key = key
    I18n.with_locale(device.locale) do
      mail(to: device.email, subject: t("mail.#{key}.subject"), template_name: "message")
    end
  end
end
