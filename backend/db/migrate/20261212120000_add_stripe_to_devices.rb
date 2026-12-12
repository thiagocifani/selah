class AddStripeToDevices < ActiveRecord::Migration[8.1]
  def change
    # Subscriptions sold in the web app go through Stripe: who the customer is there, and
    # until when Stripe last said the subscription runs.
    add_column :devices, :stripe_customer_id, :string
    add_column :devices, :stripe_period_end, :datetime
    add_index :devices, :stripe_customer_id, unique: true
  end
end
