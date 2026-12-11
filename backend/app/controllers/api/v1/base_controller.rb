module Api
  module V1
    class BaseController < ActionController::API
      before_action :authenticate_device!

      rescue_from ActionController::ParameterMissing do |e|
        render json: { error: "invalid_params", details: [ e.message ] }, status: :unprocessable_entity
      end

      private

      attr_reader :current_device

      def authenticate_device!
        token = request.authorization.to_s[/\ABearer\s+(.+)\z/i, 1]
        @current_device = Device.find_by(token: token) if token.present?
        render json: { error: "unauthorized" }, status: :unauthorized unless @current_device
      end

      # Everything an install needs to restore itself: who it is, progress, lists and access.
      def account_json(device)
        progress = device.progress!
        {
          device: {
            public_id: device.public_id,
            display_name: device.display_name,
            username: device.username,
            email: device.email,
            locale: device.locale,
            platform: device.platform,
            created_at: device.created_at.iso8601
          },
          progress: progress,
          saved: progress.saved,
          chapters: progress.chapters,
          entitlement: entitlement_json(device)
        }
      end

      def entitlement_json(device)
        {
          premium: device.premium?,
          premium_until: device.premium_until&.iso8601,
          trial_started_at: device.trial_started_at&.iso8601
        }
      end
    end
  end
end
