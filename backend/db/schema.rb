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

ActiveRecord::Schema[8.1].define(version: 2026_12_12_120000) do
  # These are extensions that must be enabled in order to support this database
  enable_extension "pg_catalog.plpgsql"
  enable_extension "pgcrypto"

  create_table "blocks", force: :cascade do |t|
    t.bigint "device_id", null: false
    t.bigint "blocked_id", null: false
    t.datetime "created_at", null: false
    t.index ["blocked_id"], name: "index_blocks_on_blocked_id"
    t.index ["device_id", "blocked_id"], name: "index_blocks_on_device_id_and_blocked_id", unique: true
  end

  create_table "comment_reports", force: :cascade do |t|
    t.bigint "comment_id", null: false
    t.bigint "device_id", null: false
    t.datetime "created_at", null: false
    t.index ["comment_id", "device_id"], name: "index_comment_reports_on_comment_id_and_device_id", unique: true
    t.index ["device_id"], name: "index_comment_reports_on_device_id"
  end

  create_table "comments", force: :cascade do |t|
    t.bigint "device_id", null: false
    t.integer "book", null: false
    t.integer "chapter", null: false
    t.integer "verse", null: false
    t.string "locale", null: false
    t.string "author_name", null: false
    t.text "body", null: false
    t.integer "reports_count", default: 0, null: false
    t.datetime "hidden_at"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["book", "chapter", "verse", "locale", "created_at"], name: "idx_on_book_chapter_verse_locale_created_at_620fb2e3f0"
    t.index ["device_id"], name: "index_comments_on_device_id"
    t.index ["id"], name: "index_comments_reported", where: "(reports_count > 0)"
  end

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
    t.string "display_name"
    t.string "username"
    t.string "email"
    t.string "password_digest"
    t.datetime "email_verified_at"
    t.datetime "banned_at"
    t.string "stripe_customer_id"
    t.datetime "stripe_period_end"
    t.index ["email"], name: "index_devices_on_email", unique: true
    t.index ["public_id"], name: "index_devices_on_public_id", unique: true
    t.index ["revenuecat_user_id"], name: "index_devices_on_revenuecat_user_id", unique: true
    t.index ["stripe_customer_id"], name: "index_devices_on_stripe_customer_id", unique: true
    t.index ["token"], name: "index_devices_on_token", unique: true
    t.index ["username"], name: "index_devices_on_username", unique: true
  end

  create_table "likes", force: :cascade do |t|
    t.bigint "device_id", null: false
    t.integer "book", null: false
    t.integer "chapter", null: false
    t.integer "verse", null: false
    t.datetime "created_at", null: false
    t.index ["book", "chapter", "verse"], name: "index_likes_on_book_and_chapter_and_verse"
    t.index ["device_id", "book", "chapter", "verse"], name: "index_likes_on_device_id_and_book_and_chapter_and_verse", unique: true
  end

  create_table "messages", force: :cascade do |t|
    t.bigint "sender_id", null: false
    t.bigint "recipient_id", null: false
    t.integer "book", null: false
    t.integer "chapter", null: false
    t.integer "verse", null: false
    t.string "note"
    t.datetime "read_at"
    t.datetime "created_at", null: false
    t.index ["recipient_id", "id"], name: "index_messages_on_recipient_id_and_id"
    t.index ["sender_id"], name: "index_messages_on_sender_id"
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
    t.integer "goals_met", default: 0, null: false
    t.jsonb "saved", default: [], null: false
    t.jsonb "chapters", default: [], null: false
    t.jsonb "notes", default: {}, null: false
    t.jsonb "plans", default: {}, null: false
    t.index ["device_id"], name: "index_progresses_on_device_id", unique: true
  end

  create_table "push_tokens", force: :cascade do |t|
    t.bigint "device_id", null: false
    t.string "token", null: false
    t.string "platform"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.string "p256dh"
    t.string "auth"
    t.jsonb "reminders", default: [], null: false
    t.datetime "next_reminder_at"
    t.index ["device_id"], name: "index_push_tokens_on_device_id"
    t.index ["next_reminder_at"], name: "index_push_tokens_on_next_reminder_at", where: "(next_reminder_at IS NOT NULL)"
    t.index ["token"], name: "index_push_tokens_on_token", unique: true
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
    t.string "status", default: "ready", null: false
    t.datetime "requested_at"
    t.string "error"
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

  add_foreign_key "blocks", "devices", column: "blocked_id", on_delete: :cascade
  add_foreign_key "blocks", "devices", on_delete: :cascade
  add_foreign_key "comment_reports", "comments", on_delete: :cascade
  add_foreign_key "comment_reports", "devices", on_delete: :cascade
  add_foreign_key "comments", "devices", on_delete: :cascade
  add_foreign_key "likes", "devices", on_delete: :cascade
  add_foreign_key "messages", "devices", column: "recipient_id", on_delete: :cascade
  add_foreign_key "messages", "devices", column: "sender_id", on_delete: :cascade
  add_foreign_key "progresses", "devices", on_delete: :cascade
  add_foreign_key "push_tokens", "devices", on_delete: :cascade
end
