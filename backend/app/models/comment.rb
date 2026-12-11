# A public comment on a verse. Everyone reading in the same language sees it,
# until enough readers report it (see HIDE_AT_REPORTS).
class Comment < ApplicationRecord
  MAX_LENGTH = 500
  # A comment disappears for everyone once this many different devices report it.
  HIDE_AT_REPORTS = 3

  belongs_to :device
  has_many :comment_reports, dependent: :delete_all

  normalizes :body, with: ->(body) { body.to_s.gsub(/\r\n?/, "\n").gsub(/\n{3,}/, "\n\n").strip }

  validates :book, :chapter, :verse, numericality: { only_integer: true, greater_than: 0 }
  validates :locale, inclusion: { in: Device::LOCALES }
  validates :author_name, presence: true
  validates :body, presence: true, length: { maximum: MAX_LENGTH }
  validate(on: :create) { errors.add(:body, :blocked) if WordFilter.blocked?(body) }

  scope :visible, -> { where(hidden_at: nil) }
  scope :reported, -> { where(reports_count: 1..) }
  scope :hidden, -> { where.not(hidden_at: nil) }
  scope :on_verse, ->(book, chapter, verse) { where(book: book, chapter: chapter, verse: verse) }

  # Records a report from `device` (once per device) and hides the comment at the threshold.
  def report!(device)
    comment_reports.create!(device: device)
    with_lock do
      increment(:reports_count)
      self.hidden_at ||= Time.current if reports_count >= HIDE_AT_REPORTS
      save!
    end
  rescue ActiveRecord::RecordNotUnique
    nil
  end
end
