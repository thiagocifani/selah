# Where to reach one phone with a push notification: its Expo push token.
class PushToken < ApplicationRecord
  FORMAT = /\AExpo(nent)?PushToken\[[\w\-:.]{10,200}\]\z/

  belongs_to :device

  validates :token, format: { with: FORMAT }
  validates :platform, length: { maximum: 32 }

  # A phone belongs to whichever account last registered it, so signing in moves it.
  def self.register!(device, token, platform)
    record = find_or_initialize_by(token: token)
    record.update!(device: device, platform: platform.presence)
    record
  rescue ActiveRecord::RecordNotUnique
    retry
  end
end
