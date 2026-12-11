# A cached AI-generated deep study of a single verse in one locale.
#
# Writing one takes the Claude API around 20 seconds, so it happens in GenerateStudyJob and
# not in the request: the row is created "pending", the job fills it in ("ready") or records
# why it could not ("failed").
class Study < ApplicationRecord
  STATUSES = %w[pending ready failed].freeze
  # A pending study older than this lost its job (the dyno restarted); the next request starts another.
  STALE_AFTER = 3.minutes
  # After a failure, wait this long before a request may try again.
  RETRY_AFTER = 30.seconds

  validates :book, inclusion: { in: Verse::BOOKS }
  validates :chapter, :verse, numericality: { only_integer: true, greater_than: 0 }
  validates :locale, inclusion: { in: Device::LOCALES }
  validates :status, inclusion: { in: STATUSES }
  validates :content, presence: true, if: :ready?

  STATUSES.each { |name| define_method(:"#{name}?") { status == name } }

  # The study for `key`, asking for it to be written when it is missing, stuck or due a retry.
  def self.request!(key)
    study = find_by(key) || create!(**key, status: "pending", requested_at: Time.current).tap(&:enqueue)
    study.restart! if study.restartable?
    study
  rescue ActiveRecord::RecordNotUnique
    find_by!(key)
  end

  def restartable?
    (pending? && (requested_at.nil? || requested_at < STALE_AFTER.ago)) || (failed? && updated_at < RETRY_AFTER.ago)
  end

  def restart!
    update!(status: "pending", requested_at: Time.current, error: nil)
    enqueue
  end

  def enqueue
    GenerateStudyJob.perform_later(self)
  end

  def as_json(*)
    { book: book, chapter: chapter, verse: verse, locale: locale, content: content }
  end
end
