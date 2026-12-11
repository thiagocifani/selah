require "test_helper"

class DeviceTest < ActiveSupport::TestCase
  test "generates a token and a public uuid" do
    device = Device.create!(locale: "pt")
    assert device.token.present?
    assert_match(/\A\h{8}-\h{4}-\h{4}-\h{4}-\h{12}\z/, device.public_id)
  end

  test "premium? is true only while premium_until is in the future" do
    assert_not Device.new.premium?
    assert_not Device.new(premium_until: 1.minute.ago).premium?
    assert Device.new(premium_until: 1.minute.from_now).premium?
  end

  test "rejects unknown locales" do
    assert_not Device.new(locale: "fr").valid?
  end
end
