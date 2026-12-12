module Webhooks
  # POST /webhooks/stripe
  # Stripe says what happened to a subscription; this gives or ends access accordingly.
  # Every request must carry Stripe's signature, made with STRIPE_WEBHOOK_SECRET.
  class StripeController < ActionController::API
    TOLERANCE = 5.minutes
    SUBSCRIPTION_EVENTS = %w[customer.subscription.created customer.subscription.updated customer.subscription.deleted].freeze

    before_action :verify_signature!

    def create
      event = JSON.parse(request.raw_post)
      object = event.dig("data", "object") || {}

      case event["type"]
      when "checkout.session.completed"
        # The first thing Stripe says after a payment: remember who the customer is.
        device = Device.find_by(public_id: object["client_reference_id"].to_s)
        device&.update!(stripe_customer_id: object["customer"]) if object["customer"].present?
      when *SUBSCRIPTION_EVENTS
        device = find_device(object)
        return render(json: { status: "ignored", reason: "unknown_account" }) unless device

        device.apply_stripe_subscription!(object)
      else
        return render(json: { status: "ignored", reason: "unhandled_event" })
      end

      render json: { status: "ok" }
    rescue JSON::ParserError
      render json: { error: "invalid_params" }, status: :unprocessable_entity
    rescue ActiveRecord::RecordNotUnique
      # Two accounts cannot share one Stripe customer; the first one keeps it.
      render json: { status: "ignored", reason: "customer_taken" }
    end

    private

    def find_device(subscription)
      public_id = subscription.dig("metadata", "public_id").to_s
      (public_id.match?(/\A\h{8}-\h{4}-\h{4}-\h{4}-\h{12}\z/) && Device.find_by(public_id: public_id)) ||
        (subscription["customer"].present? && Device.find_by(stripe_customer_id: subscription["customer"])) || nil
    end

    # https://docs.stripe.com/webhooks#verify-manually
    def verify_signature!
      secret = ENV["STRIPE_WEBHOOK_SECRET"].to_s
      parts = request.headers["Stripe-Signature"].to_s.split(",").filter_map { |part| part.split("=", 2) if part.include?("=") }
      timestamp = parts.find { |key, _| key == "t" }&.last.to_s
      given = parts.select { |key, _| key == "v1" }.map(&:last)

      expected = OpenSSL::HMAC.hexdigest("SHA256", secret, "#{timestamp}.#{request.raw_post}")
      fresh = timestamp.match?(/\A\d+\z/) && (Time.current.to_i - timestamp.to_i).abs <= TOLERANCE
      return if secret.present? && fresh && given.any? { |signature| ActiveSupport::SecurityUtils.secure_compare(signature, expected) }

      render json: { error: "unauthorized" }, status: :unauthorized
    end
  end
end
