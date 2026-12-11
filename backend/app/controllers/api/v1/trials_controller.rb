module Api
  module V1
    class TrialsController < BaseController
      # POST /api/v1/trial  { started_at }
      # Starts the 7-day free trial for this account, once. Used where there is no store to
      # start it (the web app); in the phone apps the store does, through the RevenueCat webhook.
      # Asking again changes nothing and answers with the trial as it stands.
      def create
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
