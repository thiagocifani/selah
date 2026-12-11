module Api
  module V1
    class DevicesController < BaseController
      skip_before_action :authenticate_device!, only: :create

      # POST /api/v1/devices
      def create
        device = Device.new(locale: params[:locale].presence || "en", platform: params[:platform].presence)

        if device.save
          device.progress!
          render json: {
            token: device.token,
            public_id: device.public_id,
            premium: device.premium?,
            premium_until: device.premium_until&.iso8601
          }, status: :created
        else
          render json: { error: "invalid_params", details: device.errors.full_messages }, status: :unprocessable_entity
        end
      end

      # GET /api/v1/me
      def show
        render json: {
          device: {
            public_id: current_device.public_id,
            locale: current_device.locale,
            platform: current_device.platform,
            created_at: current_device.created_at.iso8601
          },
          progress: current_device.progress!,
          entitlement: entitlement_json(current_device)
        }
      end
    end
  end
end
