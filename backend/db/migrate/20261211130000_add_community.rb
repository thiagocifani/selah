class AddCommunity < ActiveRecord::Migration[8.1]
  def change
    add_column :devices, :display_name, :string

    create_table :likes do |t|
      t.references :device, null: false, foreign_key: { on_delete: :cascade }, index: false
      t.integer :book, null: false
      t.integer :chapter, null: false
      t.integer :verse, null: false
      t.datetime :created_at, null: false
    end
    add_index :likes, %i[device_id book chapter verse], unique: true
    add_index :likes, %i[book chapter verse]

    create_table :comments do |t|
      t.references :device, null: false, foreign_key: { on_delete: :cascade }
      t.integer :book, null: false
      t.integer :chapter, null: false
      t.integer :verse, null: false
      t.string :locale, null: false
      t.string :author_name, null: false
      t.text :body, null: false
      t.integer :reports_count, null: false, default: 0
      t.datetime :hidden_at
      t.timestamps
    end
    add_index :comments, %i[book chapter verse locale created_at]

    create_table :comment_reports do |t|
      t.references :comment, null: false, foreign_key: { on_delete: :cascade }, index: false
      t.references :device, null: false, foreign_key: { on_delete: :cascade }
      t.datetime :created_at, null: false
    end
    add_index :comment_reports, %i[comment_id device_id], unique: true
  end
end
