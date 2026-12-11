module Api
  module V1
    class PasswordsController < BaseController
      skip_before_action :authenticate_device!

      # POST /api/v1/password/reset  { email }
      # Emails a link to choose a new password. The answer is the same whether or not the
      # address has an account, so this cannot be used to find out who reads here.
      def create
        return render json: { error: "email_unavailable" }, status: :service_unavailable unless AccountMailer.enabled?

        device = Device.find_by(email: params[:email].to_s.strip.downcase.presence)
        AccountMailer.reset(device).deliver_later if device&.registered?
        render json: { sent: true }, status: :accepted
      end
    end
  end
end
