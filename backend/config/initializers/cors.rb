# The native apps do not need CORS; this is for Expo web and browser-based dev clients.
# The API authenticates with a bearer token (no cookies), so any origin is fine.
Rails.application.config.middleware.insert_before 0, Rack::Cors do
  allow do
    origins "*"
    resource "/api/*", headers: :any, methods: %i[get post put patch delete options head], max_age: 600
  end
end
