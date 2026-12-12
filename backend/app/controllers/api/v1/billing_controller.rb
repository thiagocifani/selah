module Api
  module V1
    # Selling the subscription in the web app, through Stripe.
    class BillingController < BaseController
      UNREACHABLE = [ StripeApi::Error, SocketError, SystemCallError, Timeout::Error, OpenSSL::SSL::SSLError, JSON::ParserError, KeyError ].freeze

      before_action :require_stripe!, except: :show

      # GET /api/v1/billing
      # Whether the web app sells anything, what it costs and what this account can do.
      def show
        plans = StripeApi.enabled? ? StripeApi.new.plans : []
        monthly = plans.find { |plan| plan[:id] == "monthly" }
        render json: {
          enabled: monthly.present?,
          plans: plans,
          # The monthly price on its own, for versions of the app from before there were plans.
          amount: monthly&.dig(:amount),
          currency: monthly&.dig(:currency),
          trial_available: current_device.trial_started_at.nil?,
          manageable: current_device.stripe_customer_id.present?
        }
      end

      # POST /api/v1/billing/checkout  { plan: "monthly" | "annual" }  → { url }: Stripe's payment page.
      def checkout
        return render json: { error: "already_subscribed" }, status: :conflict if current_device.stripe_subscribed?

        plan = params[:plan].presence || "monthly"
        return render json: { error: "invalid_params" }, status: :unprocessable_entity unless StripeApi.price_ids.key?(plan)

        render json: { url: StripeApi.new.checkout_url(current_device, return_to: paywall_url, plan: plan) }
      rescue *UNREACHABLE => e
        unreachable(e)
      end

      # POST /api/v1/billing/portal  → { url }: Stripe's page to change the card or cancel.
      def portal
        return render json: { error: "no_subscription" }, status: :not_found if current_device.stripe_customer_id.blank?

        render json: { url: StripeApi.new.portal_url(current_device, return_to: paywall_url) }
      rescue *UNREACHABLE => e
        unreachable(e)
      end

      private

      def require_stripe!
        render json: { error: "billing_unavailable" }, status: :service_unavailable unless StripeApi.enabled?
      end

      def paywall_url
        "#{request.base_url}/app/paywall"
      end

      def unreachable(error)
        Rails.logger.error("[stripe] #{error.class}: #{error.message}")
        render json: { error: "billing_unavailable" }, status: :bad_gateway
      end
    end
  end
end
