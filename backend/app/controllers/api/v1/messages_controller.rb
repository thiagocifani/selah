module Api
  module V1
    class MessagesController < BaseController
      PAGE = 50

      before_action :reject_banned!, only: :create

      # GET /api/v1/messages?box=inbox|sent — newest first
      def index
        sent = params[:box] == "sent"
        scope = sent ? current_device.sent_messages.includes(:recipient) : current_device.received_messages.includes(:sender)
        messages = scope.order(id: :desc).limit(PAGE)

        render json: {
          unread: current_device.received_messages.unread.count,
          messages: messages.map do |m|
            other = sent ? m.recipient : m.sender
            {
              id: m.id, username: other.username, name: other.display_name,
              book: m.book, chapter: m.chapter, verse: m.verse, note: m.note,
              read: m.read_at.present?, created_at: m.created_at.iso8601
            }
          end
        }
      end

      # POST /api/v1/messages  { to, book, chapter, verse, note }
      def create
        return render json: { error: "username_required" }, status: :unprocessable_entity if current_device.username.blank?

        recipient = Device.find_by(username: params[:to].to_s.strip.delete_prefix("@").downcase)
        if recipient.nil? || recipient.id == current_device.id
          return render json: { error: "recipient_not_found" }, status: :not_found
        end

        message = current_device.sent_messages.new(
          recipient: recipient, book: params[:book], chapter: params[:chapter], verse: params[:verse],
          note: params[:note], created_at: Time.current
        )
        unless message.valid?
          return render json: { error: "blocked_words" }, status: :unprocessable_entity if blocked_words?(message)
          return render json: { error: "invalid_params", details: message.errors.full_messages }, status: :unprocessable_entity
        end

        # A blocked sender gets the same answer as anyone else, so a block is never revealed.
        unless recipient.blocked?(current_device)
          message.save!
          NotifyMessageJob.perform_later(message)
        end
        render json: { sent: true }, status: :created
      end

      # POST /api/v1/messages/read — marks the whole inbox as read
      def read
        current_device.received_messages.unread.update_all(read_at: Time.current)
        head :no_content
      end

      # POST /api/v1/messages/:id/block — stop receiving from this message's sender, and drop what they sent
      def block
        message = current_device.received_messages.find_by(id: params[:id])
        return render json: { error: "not_found" }, status: :not_found unless message

        begin
          current_device.blocks.create!(blocked_id: message.sender_id, created_at: Time.current)
        rescue ActiveRecord::RecordNotUnique
          nil
        end
        current_device.received_messages.where(sender_id: message.sender_id).delete_all
        head :no_content
      end
    end
  end
end
