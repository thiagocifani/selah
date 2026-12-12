require "test_helper"

class StripeTest < ActionDispatch::IntegrationTest
  SECRET = "whsec_test".freeze
  ENVIRONMENT = { "STRIPE_SECRET_KEY" => "sk_test_x", "STRIPE_PRICE_ID" => "price_1", "STRIPE_WEBHOOK_SECRET" => SECRET }.freeze

  setup do
    @device = create_device(locale: "pt")
    @original = StripeApi.transport
    @calls = []
    StripeApi.transport = ->(method, path, params) {
      @calls << [ method, path, params ]
      case path
      when "/v1/prices/price_year" then { "unit_amount" => 9590, "currency" => "brl" }
      when %r{/v1/prices/} then { "unit_amount" => 999, "currency" => "brl" }
      when "/v1/checkout/sessions" then { "url" => "https://checkout.stripe.test/session" }
      when "/v1/billing_portal/sessions" then { "url" => "https://billing.stripe.test/portal" }
      end
    }
    StripeApi.price_memo = nil
  end

  teardown { StripeApi.transport = @original }

  def stripe(&block)
    with_env(ENVIRONMENT, &block)
  end

  def webhook(type, object, secret: SECRET, at: Time.current)
    body = { type: type, data: { object: object } }.to_json
    signature = OpenSSL::HMAC.hexdigest("SHA256", secret, "#{at.to_i}.#{body}")
    post "/webhooks/stripe", params: body,
         headers: { "Content-Type" => "application/json", "Stripe-Signature" => "t=#{at.to_i},v1=#{signature}" }
  end

  def subscription(status: "active", period_end: 30.days.from_now, **extra)
    { "id" => "sub_1", "customer" => "cus_1", "status" => status, "current_period_end" => period_end.to_i,
      "metadata" => { "public_id" => @device.public_id } }.merge(extra.stringify_keys)
  end

  # ---- what the app asks ----

  test "without Stripe configured the web app sells nothing, and the free trial still works" do
    get "/api/v1/billing", headers: auth(@device)
    assert_equal false, json["enabled"]

    post "/api/v1/billing/checkout", headers: auth(@device)
    assert_response :service_unavailable

    post "/api/v1/trial", headers: auth(@device)
    assert_response :success
    assert_empty @calls
  end

  test "billing says the price, whether a trial is left and whether there is something to manage" do
    stripe do
      get "/api/v1/billing", headers: auth(@device)
      assert_equal({ "enabled" => true, "plans" => [ { "id" => "monthly", "amount" => 999, "currency" => "brl" } ],
                     "amount" => 999, "currency" => "brl", "trial_available" => true, "manageable" => false }, json)

      @device.update!(trial_started_at: 10.days.ago, stripe_customer_id: "cus_1")
      get "/api/v1/billing", headers: auth(@device)
      assert_equal [ false, true ], json.values_at("trial_available", "manageable")
      assert_equal 1, @calls.count { |_, path, _| path.include?("/v1/prices/") }, "the price is asked once and remembered"
    end
  end

  test "with a yearly price there are two plans, and checkout sells the one asked for" do
    stripe do
      with_env("STRIPE_ANNUAL_PRICE_ID" => "price_year") do
        get "/api/v1/billing", headers: auth(@device)
        assert_equal [ { "id" => "monthly", "amount" => 999, "currency" => "brl" }, { "id" => "annual", "amount" => 9590, "currency" => "brl" } ],
                     json["plans"]

        post "/api/v1/billing/checkout", params: { plan: "annual" }, headers: auth(@device), as: :json
        assert_equal [ { price: "price_year", quantity: 1 } ], @calls.last.last[:line_items]
        assert_equal 7, @calls.last.last[:subscription_data][:trial_period_days]

        post "/api/v1/billing/checkout", params: { plan: "lifetime" }, headers: auth(@device), as: :json
        assert_response :unprocessable_entity
      end

      # Without a yearly price, asking for it is refused rather than sold as monthly.
      post "/api/v1/billing/checkout", params: { plan: "annual" }, headers: auth(@device), as: :json
      assert_response :unprocessable_entity
    end
  end

  test "checkout opens a subscription with a 7-day trial for someone who never had one" do
    stripe do
      post "/api/v1/billing/checkout", headers: auth(@device)
      assert_response :success
      assert_equal "https://checkout.stripe.test/session", json["url"]
    end

    params = @calls.last.last
    assert_equal "subscription", params[:mode]
    assert_equal [ { price: "price_1", quantity: 1 } ], params[:line_items]
    assert_equal @device.public_id, params[:client_reference_id]
    assert_equal({ metadata: { public_id: @device.public_id }, trial_period_days: 7 }, params[:subscription_data])
    assert_equal "pt-BR", params[:locale]
    assert_equal "http://www.example.com/app/paywall?checkout=success", params[:success_url]
    assert_includes StripeApi.flatten(params), [ "line_items[0][price]", "price_1" ]
    assert_includes StripeApi.flatten(params), [ "subscription_data[metadata][public_id]", @device.public_id ]
  end

  test "no second trial, a known customer is reused, and nobody subscribes twice" do
    @device.update!(trial_started_at: 20.days.ago, stripe_customer_id: "cus_1")
    stripe do
      post "/api/v1/billing/checkout", headers: auth(@device)
      params = @calls.last.last
      assert_not params[:subscription_data].key?(:trial_period_days)
      assert_equal "cus_1", params[:customer]

      @device.update!(stripe_period_end: 10.days.from_now)
      post "/api/v1/billing/checkout", headers: auth(@device)
      assert_response :conflict
    end
  end

  test "where Stripe sells the subscription, the free trial needs the checkout" do
    stripe do
      post "/api/v1/trial", headers: auth(@device)
      assert_response :conflict
      assert_equal({ "error" => "checkout_required" }, json)
    end
    assert_nil @device.reload.trial_started_at
  end

  test "the portal opens for a customer and only for one" do
    stripe do
      post "/api/v1/billing/portal", headers: auth(@device)
      assert_response :not_found

      @device.update!(stripe_customer_id: "cus_1")
      post "/api/v1/billing/portal", headers: auth(@device)
      assert_equal "https://billing.stripe.test/portal", json["url"]
      assert_equal "cus_1", @calls.last.last[:customer]
    end
  end

  test "Stripe failing answers 502 without leaking why" do
    StripeApi.transport = ->(*) { raise StripeApi::Error, "No such price: 'price_1'" }
    stripe do
      post "/api/v1/billing/checkout", headers: auth(@device)
      assert_response :bad_gateway
      assert_equal({ "error" => "billing_unavailable" }, json)
    end
  end

  # ---- what Stripe says ----

  test "the webhook refuses unsigned, wrongly signed and stale requests" do
    stripe do
      post "/webhooks/stripe", params: "{}", headers: { "Content-Type" => "application/json" }
      assert_response :unauthorized
      webhook "customer.subscription.created", subscription, secret: "whsec_other"
      assert_response :unauthorized
      webhook "customer.subscription.created", subscription, at: 10.minutes.ago
      assert_response :unauthorized
    end
    with_env("STRIPE_WEBHOOK_SECRET" => nil) do
      webhook "customer.subscription.created", subscription, secret: ""
      assert_response :unauthorized
    end
    assert_not @device.reload.premium?
  end

  test "a trial that starts at checkout gives access and spends the trial" do
    started = Time.current.change(usec: 0)
    stripe do
      webhook "checkout.session.completed", { "client_reference_id" => @device.public_id, "customer" => "cus_1" }
      assert_equal "cus_1", @device.reload.stripe_customer_id

      webhook "customer.subscription.created",
              subscription(status: "trialing", period_end: started + 7.days, trial_start: started.to_i)
      assert_response :success
    end
    @device.reload
    assert @device.premium?
    assert_equal started, @device.trial_started_at
    assert_equal started + 7.days, @device.premium_until
  end

  test "a renewal extends access; newer API versions carry the period on the item" do
    stripe do
      webhook "customer.subscription.updated", subscription(period_end: 30.days.from_now)
      later = 60.days.from_now.change(usec: 0)
      webhook "customer.subscription.updated",
              subscription.except("current_period_end").merge("items" => { "data" => [ { "current_period_end" => later.to_i } ] })
      assert_equal later, @device.reload.premium_until
    end
  end

  test "cancelling ends access when the subscription ends, not before" do
    stripe do
      webhook "customer.subscription.updated", subscription(period_end: 12.days.from_now, cancel_at_period_end: true)
      assert @device.reload.premium?

      webhook "customer.subscription.deleted", subscription(status: "canceled", ended_at: Time.current.to_i)
      assert_not @device.reload.premium?
      assert_not @device.stripe_subscribed?
    end
  end

  test "the end of a Stripe subscription does not cut a longer store purchase" do
    stripe { webhook "customer.subscription.updated", subscription(period_end: 10.days.from_now) }
    @device.reload.update!(premium_until: 90.days.from_now)

    stripe { webhook "customer.subscription.deleted", subscription(status: "canceled", ended_at: Time.current.to_i) }
    assert_operator @device.reload.premium_until, :>, 80.days.from_now
  end

  test "an event for nobody we know, or of another kind, is acknowledged and ignored" do
    stripe do
      webhook "customer.subscription.updated", subscription.merge("metadata" => {}, "customer" => "cus_unknown")
      assert_equal "ignored", json["status"]
      webhook "invoice.paid", { "id" => "in_1" }
      assert_equal "ignored", json["status"]
    end
  end

  test "a subscription with no public id is matched by its customer" do
    @device.update!(stripe_customer_id: "cus_1")
    stripe { webhook "customer.subscription.updated", subscription.merge("metadata" => {}) }
    assert @device.reload.premium?
  end
end
