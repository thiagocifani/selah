# `device` no longer receives verses from `blocked`.
class Block < ApplicationRecord
  belongs_to :device
  belongs_to :blocked, class_name: "Device"
end
