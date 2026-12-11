module Admin
  # The moderation screen: what readers reported, what is hidden, and everything recent.
  # Protected by HTTP Basic auth with ADMIN_PASSWORD (any username); without that variable
  # the screen does not exist.
  class CommentsController < ApplicationController
    PAGE = 50
    FILTERS = %w[reported hidden all].freeze

    layout "plain"
    before_action :authenticate
    before_action :set_comment, except: :index

    def index
      @filter = params[:filter].presence_in(FILTERS) || "reported"
      scope = Comment.includes(:device).order(id: :desc)
      scope = scope.reported if @filter == "reported"
      scope = scope.hidden if @filter == "hidden"
      @counts = { "reported" => Comment.reported.visible.count, "hidden" => Comment.hidden.count }
      scope = scope.where(id: ...params[:before].to_i) if params[:before].present?
      comments = scope.limit(PAGE + 1).to_a
      @comments = comments.first(PAGE)
      @more = comments.size > PAGE
    end

    def hide
      @comment.update!(hidden_at: Time.current) unless @comment.hidden_at
      back "Comment #{@comment.id} hidden."
    end

    # Puts a comment back and clears its reports, so it takes three new ones to hide it again.
    def restore
      Comment.transaction do
        @comment.comment_reports.delete_all
        @comment.update!(hidden_at: nil, reports_count: 0)
      end
      back "Comment #{@comment.id} restored."
    end

    def destroy
      @comment.destroy!
      back "Comment #{@comment.id} deleted."
    end

    def ban
      @comment.device.ban!
      back "Author banned; all their comments are hidden."
    end

    def unban
      @comment.device.unban!
      back "Author can write again. Their comments stay hidden until restored."
    end

    private

    def authenticate
      password = ENV["ADMIN_PASSWORD"].to_s
      return head :not_found if password.blank?

      authenticate_or_request_with_http_basic("Selah admin") do |_name, given|
        ActiveSupport::SecurityUtils.secure_compare(given, password)
      end
    end

    def set_comment
      @comment = Comment.find_by(id: params[:id])
      back "That comment no longer exists." unless @comment
    end

    def back(notice)
      redirect_to admin_comments_path(filter: params[:filter].presence_in(FILTERS)), notice: notice, status: :see_other
    end
  end
end
