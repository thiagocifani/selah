module Api
  module V1
    class SyncController < BaseController
      # PUT /api/v1/sync
      #   { progress: {...}, saved: [...], chapters: [...], notes: { "43-3-16": "..." },
      #     trial_started_at: "...", merge: true|false }
      # Stores what the phone holds and answers with the account as it now stands.
      # `merge: true` is for a phone that has just signed in: its lists and notes are added to
      # the account's and the account keeps its own daily goal. `notes` holds only the notes this
      # phone changed; an empty text deletes that note (see Progress#merge_lists!).
      def update
        joining = ActiveModel::Type::Boolean.new.cast(params[:merge]) || false
        state = params[:progress].is_a?(ActionController::Parameters) ? params[:progress].to_unsafe_h.slice(*ProgressController::FIELDS, "goals_met") : {}
        state = state.except("daily_goal") if joining

        progress = current_device.progress!
        progress.with_lock do
          progress.merge_client_state!(state)
          progress.merge_lists!(saved: list(:saved), chapters: list(:chapters), notes: notes, union: joining)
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

      # nil when the key was not sent (an older app), so the account's notes are left alone.
      def notes
        return nil unless params.key?(:notes)
        value = params[:notes]
        value.is_a?(ActionController::Parameters) ? value.to_unsafe_h : value
      end

      def trial_start
        Time.iso8601(params[:trial_started_at].to_s)
      rescue ArgumentError
        nil
      end
    end
  end
end
