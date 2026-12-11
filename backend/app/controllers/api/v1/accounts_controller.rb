module Api
  module V1
    class AccountsController < BaseController
      # POST /api/v1/account  { email, password }
      # Turns this install into an account its owner can sign in to from another phone.
      def create
        return render json: { error: "already_registered" }, status: :conflict if current_device.registered?

        password = params[:password].to_s
        return render json: { error: "weak_password" }, status: :unprocessable_entity unless Device::PASSWORD_LENGTH.cover?(password.length)

        if current_device.update(email: params[:email], password: password)
          return render json: { error: "invalid_email" }, status: :unprocessable_entity if current_device.email.nil?

          render json: account_json(current_device), status: :created
        elsif current_device.errors.of_kind?(:email, :taken)
          render json: { error: "email_taken" }, status: :conflict
        elsif current_device.errors.include?(:email)
          render json: { error: "invalid_email" }, status: :unprocessable_entity
        else
          render json: { error: "weak_password" }, status: :unprocessable_entity
        end
      rescue ActiveRecord::RecordNotUnique
        render json: { error: "email_taken" }, status: :conflict
      end

      # DELETE /api/v1/account
      # Removes the account and everything it wrote: progress, likes, comments and messages.
      def destroy
        current_device.destroy!
        head :no_content
      end
    end
  end
end
