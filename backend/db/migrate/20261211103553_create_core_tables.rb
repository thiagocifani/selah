class CreateCoreTables < ActiveRecord::Migration[8.1]
  def change
    enable_extension "pgcrypto" unless extension_enabled?("pgcrypto")

    create_table :devices do |t|
      t.string :token, null: false
      t.uuid :public_id, null: false, default: -> { "gen_random_uuid()" }
      t.string :locale, null: false, default: "en"
      t.string :platform
      t.string :revenuecat_user_id
      t.datetime :premium_until
      t.datetime :trial_started_at
      t.timestamps
    end
    add_index :devices, :token, unique: true
    add_index :devices, :public_id, unique: true
    add_index :devices, :revenuecat_user_id, unique: true

    create_table :progresses do |t|
      t.references :device, null: false, foreign_key: { on_delete: :cascade }, index: { unique: true }
      t.integer :current_streak, null: false, default: 0
      t.integer :longest_streak, null: false, default: 0
      t.integer :xp, null: false, default: 0
      t.integer :verses_read, null: false, default: 0
      t.date :last_read_on
      t.integer :daily_goal, null: false, default: 5
      t.integer :streak_freezes, null: false, default: 1
      t.jsonb :days, null: false, default: {}
      t.timestamps
    end

    create_table :verses do |t|
      t.string :translation, null: false
      t.integer :book, null: false
      t.integer :chapter, null: false
      t.integer :verse, null: false
      t.text :text, null: false
      t.timestamps
    end
    add_index :verses, %i[translation book chapter verse], unique: true

    create_table :studies do |t|
      t.integer :book, null: false
      t.integer :chapter, null: false
      t.integer :verse, null: false
      t.string :locale, null: false
      t.jsonb :content, null: false, default: {}
      t.string :model
      t.timestamps
    end
    add_index :studies, %i[book chapter verse locale], unique: true
  end
end
