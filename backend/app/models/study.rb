# A cached AI-generated deep study of a single verse in one locale.
class Study < ApplicationRecord
  validates :book, inclusion: { in: Verse::BOOKS }
  validates :chapter, :verse, numericality: { only_integer: true, greater_than: 0 }
  validates :locale, inclusion: { in: Device::LOCALES }
  validates :content, presence: true

  def as_json(*)
    { book: book, chapter: chapter, verse: verse, locale: locale, content: content }
  end
end
