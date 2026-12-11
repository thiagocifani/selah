module Api
  module V1
    class ChaptersController < BaseController
      skip_before_action :authenticate_device!

      # GET /api/v1/chapters/:translation/:book/:chapter
      def show
        translation = params[:translation].to_s.downcase
        book = params[:book].to_i
        chapter = params[:chapter].to_i

        verses = Verse::TRANSLATIONS.include?(translation) ? Verse.in_chapter(translation, book, chapter).pluck(:verse, :text) : []
        return render(json: { error: "not_found" }, status: :not_found) if verses.empty?

        expires_in 1.day, public: true
        render json: {
          translation: translation,
          book: book,
          chapter: chapter,
          verses: verses.map { |number, text| { verse: number, text: text } }
        }
      end
    end
  end
end
