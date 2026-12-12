# The few calls Selah makes to Stripe, which sells the subscription in the web app:
# start a Checkout page, open the customer portal, read the price.
#
# Configured with STRIPE_SECRET_KEY and STRIPE_PRICE_ID (a recurring monthly price), plus
# STRIPE_ANNUAL_PRICE_ID for the yearly plan when there is one; the webhook
# also needs STRIPE_WEBHOOK_SECRET. Without the first two, the web app keeps its free trial and
# sells nothing.
class StripeApi
  class Error < StandardError; end

  BASE = "https://api.stripe.com".freeze
  TIMEOUT = 15
  CHECKOUT_LOCALES = { "pt" => "pt-BR", "es" => "es", "en" => "en" }.freeze
  TRIAL_DAYS = Device::TRIAL_DAYS

  # Tests replace this; nothing else should. Takes (method, path, params), returns the parsed answer.
  class_attribute :transport, default: ->(method, path, params) {
    uri = URI("#{BASE}#{path}")
    request = method == :get ? Net::HTTP::Get.new(uri) : Net::HTTP::Post.new(uri)
    request["Authorization"] = "Bearer #{ENV['STRIPE_SECRET_KEY']}"
    request.set_form(StripeApi.flatten(params)) if method == :post
    response = Net::HTTP.start(uri.host, uri.port, use_ssl: true, open_timeout: TIMEOUT, read_timeout: TIMEOUT) do |http|
      http.request(request)
    end
    body = JSON.parse(response.body)
    raise Error, body.dig("error", "message") || "Stripe answered #{response.code}" unless response.is_a?(Net::HTTPSuccess)
    body
  }

  def self.enabled?
    ENV["STRIPE_SECRET_KEY"].present? && ENV["STRIPE_PRICE_ID"].present?
  end

  # The plans on sale and the Stripe price behind each. The yearly one is optional.
  def self.price_ids
    { "monthly" => ENV["STRIPE_PRICE_ID"].presence, "annual" => ENV["STRIPE_ANNUAL_PRICE_ID"].presence }.compact
  end

  # Stripe takes nested values as form fields: { a: { b: [ 1 ] } } is sent as "a[b][0]=1".
  def self.flatten(value, prefix = nil)
    case value
    when Hash then value.flat_map { |key, inner| flatten(inner, prefix ? "#{prefix}[#{key}]" : key.to_s) }
    when Array then value.each_with_index.flat_map { |inner, index| flatten(inner, "#{prefix}[#{index}]") }
    when nil then []
    else [ [ prefix, value.to_s ] ]
    end
  end

  PRICE_TTL = 1.hour
  class << self
    # Prices last read from Stripe: { price id => [ { amount:, currency: }, read at ] }.
    attr_accessor :price_memo
  end

  # [ { id: "monthly", amount: 999, currency: "brl" }, { id: "annual", … } ], each remembered
  # for an hour in this process. A plan whose price cannot be read is left out.
  def plans
    self.class.price_ids.filter_map do |plan, price_id|
      price = price(price_id)
      { id: plan, **price } if price
    end
  end

  def price(price_id)
    memo = (self.class.price_memo ||= {})
    value, read_at = memo[price_id]
    return value if value && read_at > PRICE_TTL.ago

    data = call(:get, "/v1/prices/#{price_id}")
    value = { amount: data["unit_amount"], currency: data["currency"] }
    memo[price_id] = [ value, Time.current ]
    value
  rescue Error, SocketError, SystemCallError, Timeout::Error, OpenSSL::SSL::SSLError, JSON::ParserError => e
    Rails.logger.error("[stripe] could not read the price: #{e.message}")
    nil
  end

  # The address of a Checkout page for the monthly subscription. The account's public id rides
  # along on the subscription, which is how the webhook knows whom to give access to.
  def checkout_url(device, return_to:, plan: "monthly")
    params = {
      mode: "subscription",
      line_items: [ { price: self.class.price_ids.fetch(plan), quantity: 1 } ],
      client_reference_id: device.public_id,
      success_url: "#{return_to}?checkout=success",
      cancel_url: "#{return_to}?checkout=cancelled",
      locale: CHECKOUT_LOCALES.fetch(device.locale, "auto"),
      allow_promotion_codes: true,
      subscription_data: { metadata: { public_id: device.public_id } }
    }
    # The free trial is given once per account, like in the phone apps.
    params[:subscription_data][:trial_period_days] = TRIAL_DAYS if device.trial_started_at.nil?
    if device.stripe_customer_id
      params[:customer] = device.stripe_customer_id
    elsif device.email
      params[:customer_email] = device.email
    end
    call(:post, "/v1/checkout/sessions", params).fetch("url")
  end

  # The address of Stripe's own page for changing the card or cancelling.
  def portal_url(device, return_to:)
    call(:post, "/v1/billing_portal/sessions", { customer: device.stripe_customer_id, return_url: return_to }).fetch("url")
  end

  private

  def call(method, path, params = {})
    transport.call(method, path, params)
  end
end
