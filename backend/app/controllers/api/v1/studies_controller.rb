module Api
  module V1
    class StudiesController < BaseController
      before_action :require_premium!

      # GET /api/v1/studies/:book/:chapter/:verse?locale=pt
      def show
        locale = (params[:locale].presence || current_device.locale).to_s.downcase
        unless Device::LOCALES.include?(locale)
          return render json: { error: "invalid_params", details: [ "locale must be one of #{Device::LOCALES.join(', ')}" ] },
                        status: :unprocessable_entity
        end

        key = { book: params[:book].to_i, chapter: params[:chapter].to_i, verse: params[:verse].to_i, locale: locale }
        study = Study.find_by(key) || generate(key)
        render json: study if study
      rescue StudyGenerator::NotConfigured
        render json: { error: "study_unavailable" }, status: :service_unavailable
      rescue StudyGenerator::VerseNotFound
        render json: { error: "not_found" }, status: :not_found
      rescue StudyGenerator::GenerationFailed => e
        Rails.logger.error("[studies] generation failed for #{key.inspect}: #{e.message}")
        render json: { error: "study_generation_failed" }, status: :bad_gateway
      end

      private

      def require_premium!
        render json: { error: "premium_required" }, status: :payment_required unless current_device.premium?
      end

      def generate(key)
        generator = StudyGenerator.new
        content = generator.call(**key)
        Study.create!(**key, content: content, model: generator.model)
      rescue ActiveRecord::RecordNotUnique
        Study.find_by!(key)
      end
    end
  end
end
