module Api
  module V1
    class PushTokensController < BaseController
      # GET /api/v1/push_key
      # The key a browser subscribes to this server's pushes with (see WebPushKey).
      def key
        render json: { key: WebPushKey.public_key }
      end

      # PUT /api/v1/push_token
      #   phone:   { token, platform }
      #   browser: { token: <endpoint>, platform: "web", keys: { p256dh, auth }, reminders: [...] }
      # This install wants notifications for the account it is signed in to. A browser also says
      # which reminders it wants and when ({ at: ms, title, body, url }), replacing the ones it
      # sent before; without `reminders` they are left as they are.
      def update
        keys = params[:keys].respond_to?(:to_unsafe_h) ? params[:keys].to_unsafe_h : {}
        push_token = PushToken.register!(
          current_device, params[:token].to_s, params[:platform].to_s,
          p256dh: keys["p256dh"].to_s, auth: keys["auth"].to_s
        )
        push_token.plan_reminders!(params[:reminders]) if params.key?(:reminders) && push_token.web?
        head :no_content
      rescue ActiveRecord::RecordInvalid, PushToken::InvalidReminders
        render json: { error: "invalid_params" }, status: :unprocessable_entity
      end

      # DELETE /api/v1/push_token  { token }
      # Notifications were turned off here, or the install is signing out.
      def destroy
        current_device.push_tokens.where(token: params[:token].to_s).delete_all
        head :no_content
      end
    end
  end
end
