# Serves the installable web app (PWA) built from mobile/ by `npm run build:pwa`.
# Its files live in public/app; this controller answers the page itself, for
# /app and for any deep link under it, and makes sure the page is never cached
# so a new deploy shows up on the next visit.
class AppShellController < ActionController::Base
  SHELL = Rails.public_path.join("app/shell.html")

  def show
    return head :not_found unless SHELL.exist?

    response.headers["Cache-Control"] = "no-cache"
    render file: SHELL, layout: false, content_type: "text/html"
  end
end
