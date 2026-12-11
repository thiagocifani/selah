module Api
  module V1
    class ProgressController < BaseController
      FIELDS = %w[current_streak longest_streak xp verses_read last_read_on daily_goal streak_freezes days].freeze

      # PUT /api/v1/progress
      # Accepts the fields either at the top level or nested under "progress".
      def update
        source = params[:progress].is_a?(ActionController::Parameters) ? params[:progress] : params
        state = source.to_unsafe_h.slice(*FIELDS)

        progress = current_device.progress!
        progress.with_lock { progress.merge_client_state!(state) }
        render json: { progress: progress }
      rescue Progress::InvalidState => e
        render json: { error: "invalid_params", details: [ e.message ] }, status: :unprocessable_entity
      rescue ActiveRecord::RecordInvalid => e
        render json: { error: "invalid_params", details: e.record.errors.full_messages }, status: :unprocessable_entity
      end
    end
  end
end
