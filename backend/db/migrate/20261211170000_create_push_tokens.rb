class CreatePushTokens < ActiveRecord::Migration[8.1]
  def change
    # One row per phone that allowed notifications. An account signed in on two phones has two.
    create_table :push_tokens do |t|
      t.references :device, null: false, foreign_key: { on_delete: :cascade }
      t.string :token, null: false
      t.string :platform
      t.timestamps
      t.index :token, unique: true
    end
  end
end
