# The key pair that signs this server's web pushes (VAPID). Browsers subscribe with the public
# half, and a push service only accepts pushes signed with the private one.
#
# It is derived from the app's secret key base, so there is nothing to configure. If that secret
# ever changes, existing subscriptions stop working: the push services answer 403, the server
# forgets them, and each browser subscribes again the next time the app is opened.
module WebPushKey
  CURVE = "prime256v1".freeze

  class << self
    # What WebPush.payload_send takes as `vapid:`.
    def vapid
      { subject: subject, public_key: public_key, private_key: private_key }
    end

    # The 65-byte public point, base64url: what the browser passes as applicationServerKey.
    def public_key
      keys.fetch(:public_key)
    end

    def private_key
      keys.fetch(:private_key)
    end

    private

    def keys
      @keys ||= begin
        group = OpenSSL::PKey::EC::Group.new(CURVE)
        seed = OpenSSL::BN.new(Rails.application.key_generator.generate_key("selah web push", 32), 2)
        # A private key is a number from 1 to the curve's order minus 1.
        secret = (seed % (group.order - 1)) + 1
        point = group.generator.mul(secret)
        {
          public_key: Base64.urlsafe_encode64(point.to_octet_string(:uncompressed), padding: false),
          private_key: Base64.urlsafe_encode64(secret.to_s(2).rjust(32, "\x00".b), padding: false)
        }
      end
    end

    # Who a push service can write to about this server's pushes.
    def subject
      contact = ENV["CONTACT_EMAIL"].presence
      return "mailto:#{contact}" if contact

      "https://#{ActionMailer::Base.default_url_options[:host].presence || 'localhost'}"
    end
  end
end
