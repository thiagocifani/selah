module Api
  module V1
    class TrialsController < BaseController
      # POST /api/v1/trial  { started_at }
      # Starts the 7-day free trial for this account, once. Used where there is no store to
      # start it (the web app); in the phone apps the store does, through the RevenueCat webhook.
      # Asking again changes nothing and answers with the trial as it stands.
      def create
        # Where the web app sells the subscription, the trial starts at Stripe's checkout, with a card.
        if StripeApi.enabled? && current_device.trial_started_at.nil?
          return render json: { error: "checkout_required" }, status: :conflict
        end

        current_device.start_trial!(claimed_start)
        render json: { entitlement: entitlement_json(current_device) }
      end

      private

      def claimed_start
        Time.iso8601(params[:started_at].to_s)
      rescue ArgumentError
        nil
      end
    end
  end
end
