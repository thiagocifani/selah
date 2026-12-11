class CommentReport < ApplicationRecord
  belongs_to :comment
  belongs_to :device
end
