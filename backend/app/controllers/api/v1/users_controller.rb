module Api
  module V1
    class UsersController < BaseController
      # GET /api/v1/users?q=ana — people whose username starts with q. Only people who chose a username can be found.
      def index
        query = params[:q].to_s.strip.delete_prefix("@").downcase
        return render json: { users: [] } unless query.match?(/\A[a-z0-9_]{2,20}\z/)

        users = Device.where("username LIKE ?", "#{Device.sanitize_sql_like(query)}%")
                      .where.not(id: current_device.id).order(:username).limit(10)
        render json: { users: users.map { |u| { username: u.username, name: u.display_name } } }
      end
    end
  end
end
