module Api
  module V1
    class LikesController < BaseController
      # PUT /api/v1/verses/:book/:chapter/:verse/like — idempotent
      def create
        current_device.likes.create!(ref.merge(created_at: Time.current))
        render_state(liked: true)
      rescue ActiveRecord::RecordNotUnique
        render_state(liked: true)
      rescue ActiveRecord::RecordInvalid
        render json: { error: "invalid_params" }, status: :unprocessable_entity
      end

      # DELETE /api/v1/verses/:book/:chapter/:verse/like — idempotent
      def destroy
        current_device.likes.where(ref).delete_all
        render_state(liked: false)
      end

      private

      def ref
        { book: params[:book].to_i, chapter: params[:chapter].to_i, verse: params[:verse].to_i }
      end

      def render_state(liked:)
        render json: { likes: Like.where(ref).count, liked: liked }
      end
    end
  end
end
