Rails.application.routes.draw do
  # Reveal health status on /up that returns 200 if the app boots with no exceptions, otherwise 500.
  get "up" => "rails/health#show", as: :rails_health_check

  namespace :api do
    namespace :v1 do
      resources :devices, only: :create
      get "me", to: "devices#show"
      put "progress", to: "progress#update"
      get "chapters/:translation/:book/:chapter", to: "chapters#show", as: :chapter,
          constraints: { book: /\d+/, chapter: /\d+/ }
      get "studies/:book/:chapter/:verse", to: "studies#show", as: :study,
          constraints: { book: /\d+/, chapter: /\d+/, verse: /\d+/ }
    end
  end

  post "webhooks/revenuecat", to: "webhooks/revenuecat#create"

  # The web app (PWA). Paths with a file extension are static files in public/app.
  get "app", to: "app_shell#show"
  get "app/*path", to: "app_shell#show", constraints: ->(req) { !req.path.match?(/\.\w+\z/) }

  # Landing page, in Portuguese, Spanish and English.
  root "pages#home"
  get ":locale", to: "pages#home", as: :localized_home, constraints: { locale: /pt|es|en/ }
end
