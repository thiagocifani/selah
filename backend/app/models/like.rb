# One device liking one verse. Likes are shared across languages.
class Like < ApplicationRecord
  belongs_to :device

  validates :book, :chapter, :verse, numericality: { only_integer: true, greater_than: 0 }
end
