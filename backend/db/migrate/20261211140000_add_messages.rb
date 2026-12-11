class AddMessages < ActiveRecord::Migration[8.1]
  def change
    # The handle people type to find each other. Stored lowercase.
    add_column :devices, :username, :string
    add_index :devices, :username, unique: true

    create_table :messages do |t|
      t.references :sender, null: false, foreign_key: { to_table: :devices, on_delete: :cascade }
      t.references :recipient, null: false, foreign_key: { to_table: :devices, on_delete: :cascade }, index: false
      t.integer :book, null: false
      t.integer :chapter, null: false
      t.integer :verse, null: false
      t.string :note
      t.datetime :read_at
      t.datetime :created_at, null: false
    end
    add_index :messages, %i[recipient_id id]

    create_table :blocks do |t|
      t.references :device, null: false, foreign_key: { on_delete: :cascade }, index: false
      t.references :blocked, null: false, foreign_key: { to_table: :devices, on_delete: :cascade }
      t.datetime :created_at, null: false
    end
    add_index :blocks, %i[device_id blocked_id], unique: true
  end
end
