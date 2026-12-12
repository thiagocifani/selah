# Reading plans the reader follows (on the account), and what a browser needs to receive
# pushes: the keys its subscription came with and the reminders it asked for.
class AddPlansAndWebPush < ActiveRecord::Migration[8.1]
  def change
    add_column :progresses, :plans, :jsonb, default: {}, null: false

    change_table :push_tokens, bulk: true do |t|
      t.string :p256dh
      t.string :auth
      t.jsonb :reminders, default: [], null: false
      t.datetime :next_reminder_at
    end
    add_index :push_tokens, :next_reminder_at, where: "next_reminder_at IS NOT NULL"
  end
end
