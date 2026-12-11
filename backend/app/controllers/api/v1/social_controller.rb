module Api
  module V1
    # Like and comment counts for many verses at once, so the feed needs one request.
    class SocialController < BaseController
      MAX_VERSES = 100

      # GET /api/v1/social?ids=43-3-16,19-23-1&locale=pt
      def index
        refs = params[:ids].to_s.split(",").first(MAX_VERSES).filter_map do |id|
          parts = id.split("-")
          parts.map(&:to_i) if parts.size == 3 && parts.all? { |p| p.match?(/\A\d+\z/) }
        end
        locale = params[:locale].presence_in(Device::LOCALES) || current_device.locale

        likes = count_by_verse(Like.all, refs)
        mine = count_by_verse(current_device.likes, refs)
        comments = count_by_verse(Comment.visible.where(locale: locale), refs)

        render json: {
          unread_messages: current_device.received_messages.unread.count,
          verses: refs.to_h do |ref|
            [ ref.join("-"), { likes: likes[ref] || 0, liked: mine.key?(ref), comments: comments[ref] || 0 } ]
          end
        }
      end

      private

      def count_by_verse(scope, refs)
        return {} if refs.empty?

        scope.where([ :book, :chapter, :verse ] => refs).group(:book, :chapter, :verse).count
      end
    end
  end
end
