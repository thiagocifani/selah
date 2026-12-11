module Api
  module V1
    class SessionsController < BaseController
      skip_before_action :authenticate_device!

      # POST /api/v1/session  { email, password }
      # Signs a phone in to an existing account. The answer carries the account's token, which the
      # phone uses from then on in place of its anonymous one.
      def create
        device = Device.authenticate_by(email: params[:email].to_s, password: params[:password].to_s)
        return render json: { error: "invalid_credentials" }, status: :unauthorized unless device

        render json: account_json(device).merge(token: device.token)
      end
    end
  end
end
