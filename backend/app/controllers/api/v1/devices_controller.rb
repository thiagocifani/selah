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
            display_name: current_device.display_name,
            username: current_device.username,
            locale: current_device.locale,
            platform: current_device.platform,
            created_at: current_device.created_at.iso8601
          },
          progress: current_device.progress!,
          entitlement: entitlement_json(current_device)
        }
      end

      # PATCH /api/v1/me  { display_name } and/or { username }
      def update
        attrs = params.permit(:display_name, :username).to_h
        if current_device.update(attrs)
          render json: { display_name: current_device.display_name, username: current_device.username }
        elsif current_device.errors.of_kind?(:username, :taken)
          render json: { error: "username_taken" }, status: :conflict
        else
          render json: { error: "invalid_params", details: current_device.errors.full_messages }, status: :unprocessable_entity
        end
      rescue ActiveRecord::RecordNotUnique
        render json: { error: "username_taken" }, status: :conflict
      end
    end
  end
end
