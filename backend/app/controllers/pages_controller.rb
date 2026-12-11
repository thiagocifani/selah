class PagesController < ApplicationController
  LOCALES = %w[pt es en].freeze

  def home
    locale = params[:locale].presence_in(LOCALES) ||
             http_accept_language_locale ||
             "en"
    I18n.with_locale(locale) { render :home }
  end

  private

  # First supported language in the Accept-Language header, if any.
  def http_accept_language_locale
    request.headers["Accept-Language"].to_s.scan(/[a-z]{2}/i).map(&:downcase).find { |code| LOCALES.include?(code) }
  end
end
