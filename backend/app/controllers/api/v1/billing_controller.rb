module Api
  module V1
    # Selling the subscription in the web app, through Stripe.
    class BillingController < BaseController
      UNREACHABLE = [ StripeApi::Error, SocketError, SystemCallError, Timeout::Error, OpenSSL::SSL::SSLError, JSON::ParserError, KeyError ].freeze

      before_action :require_stripe!, except: :show

      # GET /api/v1/billing
      # Whether the web app sells anything, what it costs and what this account can do.
      def show
        price = StripeApi.new.price if StripeApi.enabled?
        render json: {
          enabled: StripeApi.enabled? && price.present?,
          amount: price&.dig(:amount),
          currency: price&.dig(:currency),
          trial_available: current_device.trial_started_at.nil?,
          manageable: current_device.stripe_customer_id.present?
        }
      end

      # POST /api/v1/billing/checkout  → { url }: Stripe's payment page for the subscription.
      def checkout
        return render json: { error: "already_subscribed" }, status: :conflict if current_device.stripe_subscribed?

        render json: { url: StripeApi.new.checkout_url(current_device, return_to: paywall_url) }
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
