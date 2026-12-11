namespace :bible do
  desc "Import Bible text from api.getbible.net. Filters: TRANSLATIONS=kjv,livre,valera BOOKS=43,19 (default: everything)"
  task import: :environment do
    list = ->(name) { ENV[name].to_s.split(",").map(&:strip).reject(&:empty?) }
    translations = list.call("TRANSLATIONS").map(&:downcase).presence || Verse::TRANSLATIONS
    books = list.call("BOOKS").map { |book| Integer(book) }.presence || Verse::BOOKS.to_a

    total = BibleImporter.new(translations: translations, books: books).call
    puts "Done: #{total} verses upserted (#{Verse.count} in the table)."
  end
end
