# Writes a pending study with the Claude API. Runs on Active Job's in-process queue: if the
# dyno restarts mid-way the row stays pending and Study.request! starts over (Study::STALE_AFTER).
class GenerateStudyJob < ApplicationJob
  queue_as :default
  discard_on ActiveJob::DeserializationError

  def perform(study)
    return unless study.pending?

    generator = StudyGenerator.new
    content = generator.call(book: study.book, chapter: study.chapter, verse: study.verse, locale: study.locale)
    study.update!(status: "ready", content: content, model: generator.model, error: nil)
  rescue StudyGenerator::Error => e
    Rails.logger.error("[studies] generation failed for study #{study.id}: #{e.message}")
    study.update!(status: "failed", error: e.message.truncate(250))
  end
end
