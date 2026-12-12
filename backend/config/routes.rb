Rails.application.routes.draw do
  # Reveal health status on /up that returns 200 if the app boots with no exceptions, otherwise 500.
  get "up" => "rails/health#show", as: :rails_health_check

  namespace :api do
    namespace :v1 do
      resources :devices, only: :create
      get "me", to: "devices#show"
      patch "me", to: "devices#update"

      # Accounts: an email and password on top of the install, so it can move to another phone.
      post "account", to: "accounts#create"
      post "account/confirmation", to: "accounts#confirm"
      post "password/reset", to: "passwords#create"
      delete "account", to: "accounts#destroy"
      post "session", to: "sessions#create"
      put "sync", to: "sync#update"
      post "trial", to: "trials#create"
      get "billing", to: "billing#show"
      post "billing/checkout", to: "billing#checkout"
      post "billing/portal", to: "billing#portal"
      put "push_token", to: "push_tokens#update"
      delete "push_token", to: "push_tokens#destroy"
      get "push_key", to: "push_tokens#key"

      # Community: likes and public comments on a verse.
      get "social", to: "social#index"
      scope "verses/:book/:chapter/:verse", constraints: { book: /\d+/, chapter: /\d+/, verse: /\d+/ } do
        put "like", to: "likes#create"
        delete "like", to: "likes#destroy"
        get "comments", to: "comments#index"
        post "comments", to: "comments#create"
      end
      # Verses sent from one person to another.
      get "users", to: "users#index"
      get "messages", to: "messages#index"
      post "messages", to: "messages#create"
      post "messages/read", to: "messages#read"
      post "messages/:id/block", to: "messages#block", constraints: { id: /\d+/ }

      delete "comments/:id", to: "comments#destroy", constraints: { id: /\d+/ }
      post "comments/:id/report", to: "comments#report", constraints: { id: /\d+/ }
      put "progress", to: "progress#update"
      get "chapters/:translation/:book/:chapter", to: "chapters#show", as: :chapter,
          constraints: { book: /\d+/, chapter: /\d+/ }
      get "studies/:book/:chapter/:verse", to: "studies#show", as: :study,
          constraints: { book: /\d+/, chapter: /\d+/, verse: /\d+/ }
    end
  end

  post "webhooks/revenuecat", to: "webhooks/revenuecat#create"
  post "webhooks/stripe", to: "webhooks/stripe#create"

  # The web app (PWA). Paths with a file extension are static files in public/app.
  get "app", to: "app_shell#show"
  get "app/*path", to: "app_shell#show", constraints: ->(req) { !req.path.match?(/\.\w+\z/) }

  # Pages opened from the emails an account receives.
  get "email/confirm", to: "account_links#confirm", as: :confirm_email
  get "password/reset", to: "account_links#edit", as: :edit_password
  patch "password/reset", to: "account_links#update", as: :update_password

  # Moderation screen (needs ADMIN_PASSWORD).
  namespace :admin do
    root to: "comments#index"
    resources :comments, only: %i[index destroy] do
      member do
        post :hide
        post :restore
        post :ban
        post :unban
      end
    end
  end

  # Landing page and privacy policy, in Portuguese, Spanish and English.
  root "pages#home"
  get "privacy", to: "pages#privacy", as: :default_privacy
  get ":locale/privacy", to: "pages#privacy", as: :privacy, constraints: { locale: /pt|es|en/ }
  get ":locale", to: "pages#home", as: :localized_home, constraints: { locale: /pt|es|en/ }
end
