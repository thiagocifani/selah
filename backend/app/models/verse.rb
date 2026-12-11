class Verse < ApplicationRecord
  TRANSLATIONS = %w[kjv livre valera].freeze
  BOOKS = (1..66).freeze
  LOCALE_TRANSLATIONS = { "en" => "kjv", "pt" => "livre", "es" => "valera" }.freeze
  BOOK_NAMES = [
    "Genesis", "Exodus", "Leviticus", "Numbers", "Deuteronomy", "Joshua", "Judges", "Ruth", "1 Samuel", "2 Samuel",
    "1 Kings", "2 Kings", "1 Chronicles", "2 Chronicles", "Ezra", "Nehemiah", "Esther", "Job", "Psalms", "Proverbs",
    "Ecclesiastes", "Song of Solomon", "Isaiah", "Jeremiah", "Lamentations", "Ezekiel", "Daniel", "Hosea", "Joel",
    "Amos", "Obadiah", "Jonah", "Micah", "Nahum", "Habakkuk", "Zephaniah", "Haggai", "Zechariah", "Malachi",
    "Matthew", "Mark", "Luke", "John", "Acts", "Romans", "1 Corinthians", "2 Corinthians", "Galatians", "Ephesians",
    "Philippians", "Colossians", "1 Thessalonians", "2 Thessalonians", "1 Timothy", "2 Timothy", "Titus", "Philemon",
    "Hebrews", "James", "1 Peter", "2 Peter", "1 John", "2 John", "3 John", "Jude", "Revelation"
  ].freeze

  validates :translation, inclusion: { in: TRANSLATIONS }
  validates :book, inclusion: { in: BOOKS }
  validates :chapter, :verse, numericality: { only_integer: true, greater_than: 0 }
  validates :text, presence: true

  scope :in_chapter, ->(translation, book, chapter) {
    where(translation: translation, book: book, chapter: chapter).order(:verse)
  }

  def self.book_name(book)
    BOOK_NAMES.fetch(book - 1)
  end

  def self.translation_for(locale)
    LOCALE_TRANSLATIONS.fetch(locale.to_s, "kjv")
  end
end
