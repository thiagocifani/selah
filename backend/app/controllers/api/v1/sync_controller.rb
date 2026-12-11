module Api
  module V1
    class SyncController < BaseController
      # PUT /api/v1/sync
      #   { progress: {...}, saved: [...], chapters: [...], trial_started_at: "...", merge: true|false }
      # Stores what the phone holds and answers with the account as it now stands.
      # `merge: true` is for a phone that has just signed in: its lists are added to the account's
      # and the account keeps its own daily goal.
      def update
        joining = ActiveModel::Type::Boolean.new.cast(params[:merge]) || false
        state = params[:progress].is_a?(ActionController::Parameters) ? params[:progress].to_unsafe_h.slice(*ProgressController::FIELDS, "goals_met") : {}
        state = state.except("daily_goal") if joining

        progress = current_device.progress!
        progress.with_lock do
          progress.merge_client_state!(state)
          progress.merge_lists!(saved: list(:saved), chapters: list(:chapters), union: joining)
        end
        current_device.note_trial_start(trial_start)

        render json: account_json(current_device)
      rescue Progress::InvalidState => e
        render json: { error: "invalid_params", details: [ e.message ] }, status: :unprocessable_entity
      rescue ActiveRecord::RecordInvalid => e
        render json: { error: "invalid_params", details: e.record.errors.full_messages }, status: :unprocessable_entity
      end

      private

      # nil when the key was not sent, so a partial sync leaves that list alone.
      def list(key)
        return nil unless params.key?(key)
        value = params[key]
        value.is_a?(Array) ? value : [ value ]
      end

      def trial_start
        Time.iso8601(params[:trial_started_at].to_s)
      rescue ArgumentError
        nil
      end
    end
  end
end
