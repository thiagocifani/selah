# This file is auto-generated from the current state of the database. Instead
# of editing this file, please use the migrations feature of Active Record to
# incrementally modify your database, and then regenerate this schema definition.
#
# This file is the source Rails uses to define your schema when running `bin/rails
# db:schema:load`. When creating a new database, `bin/rails db:schema:load` tends to
# be faster and is potentially less error prone than running all of your
# migrations from scratch. Old migrations may fail to apply correctly if those
# migrations use external dependencies or application code.
#
# It's strongly recommended that you check this file into your version control system.

ActiveRecord::Schema[8.1].define(version: 2026_12_11_103553) do
  # These are extensions that must be enabled in order to support this database
  enable_extension "pg_catalog.plpgsql"
  enable_extension "pgcrypto"

  create_table "devices", force: :cascade do |t|
    t.string "token", null: false
    t.uuid "public_id", default: -> { "gen_random_uuid()" }, null: false
    t.string "locale", default: "en", null: false
    t.string "platform"
    t.string "revenuecat_user_id"
    t.datetime "premium_until"
    t.datetime "trial_started_at"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["public_id"], name: "index_devices_on_public_id", unique: true
    t.index ["revenuecat_user_id"], name: "index_devices_on_revenuecat_user_id", unique: true
    t.index ["token"], name: "index_devices_on_token", unique: true
  end

  create_table "progresses", force: :cascade do |t|
    t.bigint "device_id", null: false
    t.integer "current_streak", default: 0, null: false
    t.integer "longest_streak", default: 0, null: false
    t.integer "xp", default: 0, null: false
    t.integer "verses_read", default: 0, null: false
    t.date "last_read_on"
    t.integer "daily_goal", default: 5, null: false
    t.integer "streak_freezes", default: 1, null: false
    t.jsonb "days", default: {}, null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["device_id"], name: "index_progresses_on_device_id", unique: true
  end

  create_table "studies", force: :cascade do |t|
    t.integer "book", null: false
    t.integer "chapter", null: false
    t.integer "verse", null: false
    t.string "locale", null: false
    t.jsonb "content", default: {}, null: false
    t.string "model"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["book", "chapter", "verse", "locale"], name: "index_studies_on_book_and_chapter_and_verse_and_locale", unique: true
  end

  create_table "verses", force: :cascade do |t|
    t.string "translation", null: false
    t.integer "book", null: false
    t.integer "chapter", null: false
    t.integer "verse", null: false
    t.text "text", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["translation", "book", "chapter", "verse"], name: "index_verses_on_translation_and_book_and_chapter_and_verse", unique: true
  end

  add_foreign_key "progresses", "devices", on_delete: :cascade
end
