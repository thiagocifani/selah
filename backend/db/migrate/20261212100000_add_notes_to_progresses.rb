class AddNotesToProgresses < ActiveRecord::Migration[8.1]
  def change
    # The reader's own notes, one per verse: { "43-3-16" => "text" }. Private to the account.
    add_column :progresses, :notes, :jsonb, default: {}, null: false
  end
end
