class AddAccounts < ActiveRecord::Migration[8.1]
  def change
    # An install becomes an account when it gets an email and password; signing in on
    # another phone hands that phone the same account.
    add_column :devices, :email, :string
    add_column :devices, :password_digest, :string
    add_index :devices, :email, unique: true

    # The rest of what the app keeps on the phone, so it can follow the account.
    add_column :progresses, :goals_met, :integer, null: false, default: 0
    add_column :progresses, :saved, :jsonb, null: false, default: []
    add_column :progresses, :chapters, :jsonb, null: false, default: []
  end
end
