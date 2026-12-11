namespace :bible do
  desc "Import Bible text from api.getbible.net. Filters: TRANSLATIONS=kjv,livre,valera BOOKS=43,19 (default: everything)"
  task import: :environment do
    list = ->(name) { ENV[name].to_s.split(",").map(&:strip).reject(&:empty?) }
    translations = list.call("TRANSLATIONS").map(&:downcase).presence || Verse::TRANSLATIONS
    books = list.call("BOOKS").map { |book| Integer(book) }.presence || Verse::BOOKS.to_a

    total = BibleImporter.new(translations: translations, books: books).call
    puts "Done: #{total} verses upserted (#{Verse.count} in the table)."
  end

  desc "List the verses the word filter would refuse (run after editing config/blocked_words.yml; expect none)"
  task blocked_words: :environment do
    hits = Verse.find_each(batch_size: 5000).select { |verse| WordFilter.blocked?(verse.text) }
    hits.each { |verse| puts "#{verse.translation} #{Verse.book_name(verse.book)} #{verse.chapter}:#{verse.verse}  #{verse.text.truncate(100)}" }
    puts "#{hits.size} of #{Verse.count} verses contain a blocked word."
    abort if hits.any?
  end
end
