# Tells the recipient's phones that someone sent them a verse.
class NotifyMessageJob < ApplicationJob
  queue_as :default
  discard_on ActiveJob::DeserializationError

  def perform(message)
    recipient = message.recipient
    tokens = recipient.push_tokens.to_a
    return if tokens.empty? || message.read_at

    sender = message.sender
    I18n.with_locale(recipient.locale) do
      PushSender.new.call(
        tokens,
        title: I18n.t("push.message.title", name: sender.display_name.presence || "@#{sender.username}"),
        body: message.note.presence || verse_text(message, recipient.locale) || I18n.t("push.message.body"),
        data: { url: "/inbox" }
      )
    end
  end

  private

  def verse_text(message, locale)
    Verse.find_by(translation: Verse.translation_for(locale), book: message.book, chapter: message.chapter, verse: message.verse)
         &.text&.truncate(140)
  end
end
