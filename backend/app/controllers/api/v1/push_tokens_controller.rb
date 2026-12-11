module Api
  module V1
    class PushTokensController < BaseController
      # PUT /api/v1/push_token  { token, platform }
      # This phone wants notifications for the account it is signed in to.
      def update
        PushToken.register!(current_device, params[:token].to_s, params[:platform].to_s)
        head :no_content
      rescue ActiveRecord::RecordInvalid
        render json: { error: "invalid_params" }, status: :unprocessable_entity
      end

      # DELETE /api/v1/push_token  { token }
      # Notifications were turned off here, or the phone is signing out.
      def destroy
        current_device.push_tokens.where(token: params[:token].to_s).delete_all
        head :no_content
      end
    end
  end
end
