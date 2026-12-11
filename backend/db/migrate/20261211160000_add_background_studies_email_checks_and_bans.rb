class AddBackgroundStudiesEmailChecksAndBans < ActiveRecord::Migration[8.1]
  def change
    # Studies are written by a background job: a row exists from the first request on.
    add_column :studies, :status, :string, null: false, default: "ready"
    add_column :studies, :requested_at, :datetime
    add_column :studies, :error, :string

    add_column :devices, :email_verified_at, :datetime
    # A banned account can read, but no longer comments or sends verses.
    add_column :devices, :banned_at, :datetime

    add_index :comments, :id, where: "reports_count > 0", name: "index_comments_reported"
  end
end
