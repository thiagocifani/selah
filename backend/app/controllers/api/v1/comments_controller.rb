module Api
  module V1
    class CommentsController < BaseController
      PAGE = 50

      before_action :reject_banned!, only: :create

      # GET /api/v1/verses/:book/:chapter/:verse/comments?locale=pt&before=<id>
      # Newest first. Readers see the comments written in their own language.
      def index
        scope = Comment.visible.on_verse(*ref.values).where(locale: locale).order(id: :desc)
        scope = scope.where(id: ...params[:before].to_i) if params[:before].present?
        comments = scope.limit(PAGE + 1).to_a

        render json: { comments: comments.first(PAGE).map { |c| comment_json(c) }, more: comments.size > PAGE }
      end

      # POST /api/v1/verses/:book/:chapter/:verse/comments  { body }
      def create
        if current_device.display_name.blank?
          return render json: { error: "name_required" }, status: :unprocessable_entity
        end

        comment = current_device.comments.new(ref.merge(locale: locale, body: params[:body], author_name: current_device.display_name))
        if comment.save
          render json: { comment: comment_json(comment) }, status: :created
        elsif blocked_words?(comment)
          render json: { error: "blocked_words" }, status: :unprocessable_entity
        else
          render json: { error: "invalid_params", details: comment.errors.full_messages }, status: :unprocessable_entity
        end
      end

      # DELETE /api/v1/comments/:id — only the author
      def destroy
        comment = current_device.comments.find_by(id: params[:id])
        return render json: { error: "not_found" }, status: :not_found unless comment

        comment.destroy!
        head :no_content
      end

      # POST /api/v1/comments/:id/report — once per device; nobody reports their own
      def report
        comment = Comment.find_by(id: params[:id])
        return render json: { error: "not_found" }, status: :not_found unless comment

        comment.report!(current_device) unless comment.device_id == current_device.id
        head :no_content
      end

      private

      def ref
        { book: params[:book].to_i, chapter: params[:chapter].to_i, verse: params[:verse].to_i }
      end

      def locale
        params[:locale].presence_in(Device::LOCALES) || current_device.locale
      end

      def comment_json(comment)
        {
          id: comment.id,
          author: comment.author_name,
          body: comment.body,
          mine: comment.device_id == current_device.id,
          created_at: comment.created_at.iso8601
        }
      end
    end
  end
end
