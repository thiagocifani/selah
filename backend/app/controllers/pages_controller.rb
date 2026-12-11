class PagesController < ApplicationController
  LOCALES = %w[pt es en].freeze

  def home
    I18n.with_locale(page_locale) { render :home }
  end

  def privacy
    I18n.with_locale(page_locale) { render :privacy, layout: "plain" }
  end

  private

  def page_locale
    params[:locale].presence_in(LOCALES) || http_accept_language_locale || "en"
  end

  # First supported language in the Accept-Language header, if any.
  def http_accept_language_locale
    request.headers["Accept-Language"].to_s.scan(/[a-z]{2}/i).map(&:downcase).find { |code| LOCALES.include?(code) }
  end
end
