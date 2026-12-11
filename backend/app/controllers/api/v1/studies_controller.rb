module Api
  module V1
    class StudiesController < BaseController
      # New studies one account may start per hour. Reading finished ones is not counted.
      GENERATIONS_PER_HOUR = 30
      POLL_SECONDS = 3

      before_action :require_premium!

      # GET /api/v1/studies/:book/:chapter/:verse?locale=pt
      #
      # 200 with the study once it exists. The first request for a verse starts writing it in
      # the background and answers 202 {"status":"pending"}; ask again every few seconds.
      def show
        locale = (params[:locale].presence || current_device.locale).to_s.downcase
        unless Device::LOCALES.include?(locale)
          return render json: { error: "invalid_params", details: [ "locale must be one of #{Device::LOCALES.join(', ')}" ] },
                        status: :unprocessable_entity
        end

        key = { book: params[:book].to_i, chapter: params[:chapter].to_i, verse: params[:verse].to_i, locale: locale }
        study = Study.find_by(key)
        return render json: study if study&.ready?

        if study.nil? || study.restartable?
          return render json: { error: "study_unavailable" }, status: :service_unavailable unless StudyGenerator.new.configured?
          return render json: { error: "not_found" }, status: :not_found unless verse_exists?(key)
          return render json: { error: "rate_limited" }, status: :too_many_requests unless generation_allowed?

          study = Study.request!(key)
        end

        if study.ready?
          render json: study
        elsif study.failed?
          render json: { error: "study_generation_failed" }, status: :bad_gateway
        else
          response.headers["Retry-After"] = POLL_SECONDS.to_s
          render json: { status: "pending", retry_after: POLL_SECONDS }, status: :accepted
        end
      end

      private

      def require_premium!
        render json: { error: "premium_required" }, status: :payment_required unless current_device.premium?
      end

      def verse_exists?(key)
        Verse.exists?(translation: Verse.translation_for(key[:locale]), book: key[:book], chapter: key[:chapter], verse: key[:verse])
      end

      def generation_allowed?
        return true unless Rack::Attack.enabled

        Rack::Attack.cache.count("studies/generate:#{current_device.id}", 1.hour) <= GENERATIONS_PER_HOUR
      end
    end
  end
end
