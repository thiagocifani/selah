# The pages opened from the links in AccountMailer's emails: confirm an address, choose a new password.
class AccountLinksController < ApplicationController
  layout "plain"

  before_action { response.headers["Referrer-Policy"] = "no-referrer" }
  around_action :in_reader_locale

  # GET /email/confirm?token=…
  def confirm
    device = Device.find_by_token_for(:email_confirmation, params[:token].to_s)
    return render_expired unless device

    device.verify_email!
    render_done "confirmed"
  end

  # GET /password/reset?token=…
  def edit
    return render_expired unless resetting
    @token = params[:token]
  end

  # PATCH /password/reset  { token, password }
  def update
    return render_expired unless resetting
    @token = params[:token]

    password = params[:password].to_s
    if !Device::PASSWORD_LENGTH.cover?(password.length) || !resetting.update(password: password)
      @error = true
      return render :edit, status: :unprocessable_entity
    end

    # Whoever opened this link reads that inbox, so the address is confirmed too.
    resetting.verify_email!
    render_done "password_changed"
  end

  private

  def resetting
    @resetting ||= Device.find_by_token_for(:password_reset, params[:token].to_s)
  end

  def render_done(key)
    @key = key
    render :done
  end

  def render_expired
    @key = "expired"
    render :done, status: :gone
  end

  # The account's language when the link is good; the browser's otherwise.
  def in_reader_locale(&block)
    device = Device.find_by_token_for(:email_confirmation, params[:token].to_s) || resetting
    locale = device&.locale || request.headers["Accept-Language"].to_s.scan(/[a-z]{2}/i).map(&:downcase).find { |code| PagesController::LOCALES.include?(code) } || "en"
    I18n.with_locale(locale, &block)
  end
end
