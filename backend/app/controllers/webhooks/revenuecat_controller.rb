module Webhooks
  # POST /webhooks/revenuecat
  # https://www.revenuecat.com/docs/integrations/webhooks/event-types-and-fields
  class RevenuecatController < ActionController::API
    GRANTING_EVENTS = %w[INITIAL_PURCHASE RENEWAL UNCANCELLATION PRODUCT_CHANGE].freeze

    before_action :verify_authorization!

    def create
      event = params[:event]
      return render(json: { error: "invalid_params" }, status: :unprocessable_entity) unless event.is_a?(ActionController::Parameters)

      type = event[:type].to_s
      device = find_device(event)
      return render(json: { status: "ignored", reason: "unknown_device" }) unless device

      if GRANTING_EVENTS.include?(type)
        grant(device, event)
      elsif type == "EXPIRATION"
        device.update!(premium_until: expiration_time(event) || Time.current)
      else
        return render(json: { status: "ignored", reason: "unhandled_event" })
      end

      render json: { status: "ok" }
    end

    private

    def verify_authorization!
      expected = ENV["REVENUECAT_WEBHOOK_AUTH"].to_s
      given = request.authorization.to_s
      return if expected.present? && ActiveSupport::SecurityUtils.secure_compare(given, expected)

      render json: { error: "unauthorized" }, status: :unauthorized
    end

    # The mobile app logs in to RevenueCat with the device's public_id.
    def find_device(event)
      ids = [ event[:app_user_id], event[:original_app_user_id], *Array(event[:aliases]) ].map(&:to_s).compact_blank.uniq
      uuids = ids.grep(/\A\h{8}-\h{4}-\h{4}-\h{4}-\h{12}\z/)

      device = Device.where(public_id: uuids).or(Device.where(revenuecat_user_id: ids)).order(:id).first
      if device && device.revenuecat_user_id.blank? && event[:app_user_id].present?
        device.revenuecat_user_id = event[:app_user_id].to_s
      end
      device
    end

    def grant(device, event)
      expires_at = expiration_time(event)
      # PRODUCT_CHANGE can arrive without an expiration; keep the current entitlement then.
      device.premium_until = expires_at if expires_at
      if event[:type] == "INITIAL_PURCHASE" && event[:period_type].to_s == "TRIAL"
        device.trial_started_at ||= ms_time(event[:purchased_at_ms]) || Time.current
      end
      device.save!
    end

    def expiration_time(event)
      ms_time(event[:expiration_at_ms])
    end

    def ms_time(value)
      ms = Integer(value.to_s, exception: false)
      Time.zone.at(ms / 1000.0) if ms&.positive?
    end
  end
end
