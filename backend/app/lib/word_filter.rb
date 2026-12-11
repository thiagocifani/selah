# Keeps the worst language out of what people write in public: comments, names, usernames and
# the notes sent with a verse. The list is config/blocked_words.yml, for all three languages.
#
# It matches whole words only ("class" is fine), after undoing the usual disguises: capitals,
# accents, digits standing in for letters and stretched letters ("shiiit").
module WordFilter
  LEET = { "0" => "o", "1" => "i", "3" => "e", "4" => "a", "5" => "s", "7" => "t", "@" => "a", "$" => "s" }.freeze

  class << self
    def blocked?(text)
      return false if text.blank?

      tokens(text).any? { |token| words.include?(token) || words.include?(token.delete_suffix("s")) }
    end

    def words
      @words ||= YAML.load_file(Rails.root.join("config/blocked_words.yml")).values.flatten.to_set { |word| normalize(word) }
    end

    private

    def tokens(text)
      normalize(text).split(/[^a-z]+/).reject(&:empty?).flat_map { |token| unstretched(token) }
    end

    def normalize(text)
      text.to_s.downcase.unicode_normalize(:nfd).gsub(/\p{Mn}/, "").gsub(/[013457@$]/, LEET)
    end

    # "shiiit" is read as "shit"; a letter repeated three times or more may stand for one or two.
    def unstretched(token)
      [ token, token.gsub(/(.)\1{2,}/, '\1'), token.gsub(/(.)\1{2,}/, '\1\1') ].uniq
    end
  end
end
