# A verse one person sends to another, with an optional short note.
class Message < ApplicationRecord
  NOTE_MAX = 280

  belongs_to :sender, class_name: "Device"
  belongs_to :recipient, class_name: "Device"

  normalizes :note, with: ->(note) { note.to_s.squish.presence }

  validates :book, :chapter, :verse, numericality: { only_integer: true, greater_than: 0 }
  validates :note, length: { maximum: NOTE_MAX }
  validate { errors.add(:recipient, "cannot be yourself") if sender_id == recipient_id }
  validate(on: :create) { errors.add(:note, :blocked) if WordFilter.blocked?(note) }

  scope :unread, -> { where(read_at: nil) }
end
