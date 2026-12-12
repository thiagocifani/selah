require "test_helper"

class ProgressTest < ActiveSupport::TestCase
  setup do
    @progress = create_device.progress!
    @progress.update!(
      current_streak: 3, longest_streak: 7, xp: 100, verses_read: 40, last_read_on: "2026-12-10",
      days: { "2026-12-09" => 5, "2026-12-10" => 8 }
    )
  end

  test "defaults" do
    fresh = create_device.progress!
    assert_equal [ 0, 0, 0, 0, 5, 1, {} ],
                 [ fresh.current_streak, fresh.longest_streak, fresh.xp, fresh.verses_read, fresh.daily_goal, fresh.streak_freezes, fresh.days ]
    assert_nil fresh.last_read_on
  end

  test "counters take the larger value and never go down" do
    @progress.merge_client_state!(xp: 50, verses_read: 60, longest_streak: 2)
    assert_equal 100, @progress.xp
    assert_equal 60, @progress.verses_read
    assert_equal 7, @progress.longest_streak
  end

  test "days are unioned taking the larger count per day" do
    @progress.merge_client_state!(days: { "2026-12-10" => 3, "2026-12-09" => 9, "2026-12-11" => 2 })
    assert_equal({ "2026-12-09" => 9, "2026-12-10" => 8, "2026-12-11" => 2 }, @progress.days)
  end

  test "a later last_read_on wins and brings its streak and freezes" do
    @progress.merge_client_state!(last_read_on: "2026-12-11", current_streak: 1, streak_freezes: 0)
    assert_equal Date.new(2026, 12, 11), @progress.last_read_on
    assert_equal 1, @progress.current_streak
    assert_equal 0, @progress.streak_freezes
  end

  test "an earlier last_read_on loses and keeps the server streak" do
    @progress.merge_client_state!(last_read_on: "2026-12-01", current_streak: 30, streak_freezes: 4)
    assert_equal Date.new(2026, 12, 10), @progress.last_read_on
    assert_equal 3, @progress.current_streak
    assert_equal 1, @progress.streak_freezes
  end

  test "the same last_read_on keeps the larger streak" do
    @progress.merge_client_state!(last_read_on: "2026-12-10", current_streak: 4)
    assert_equal 4, @progress.current_streak
    @progress.merge_client_state!(last_read_on: "2026-12-10", current_streak: 2)
    assert_equal 4, @progress.current_streak
  end

  test "longest_streak is at least the current streak" do
    @progress.merge_client_state!(last_read_on: "2026-12-11", current_streak: 12, longest_streak: 9)
    assert_equal 12, @progress.longest_streak
  end

  test "daily_goal follows the client" do
    @progress.merge_client_state!(daily_goal: 10)
    assert_equal 10, @progress.daily_goal
  end

  test "an empty payload changes nothing" do
    before = @progress.as_json.except(:updated_at)
    @progress.merge_client_state!({})
    assert_equal before, @progress.reload.as_json.except(:updated_at)
  end

  test "rejects malformed payloads" do
    [
      { xp: -1 }, { xp: "abc" }, { xp: 1.5 }, { daily_goal: 0 }, { last_read_on: "yesterday" },
      { last_read_on: "2026-13-40" }, { days: [ 1 ] }, { days: { "nope" => 1 } }, { days: { "2026-12-10" => -2 } }
    ].each do |payload|
      assert_raises(Progress::InvalidState, payload.inspect) { @progress.merge_client_state!(payload) }
    end
    assert_equal 100, @progress.reload.xp
  end

  test "notes never grow past the limits" do
    long = "a" * Progress::MAX_NOTE_LENGTH
    @progress.update!(notes: { "43-3-16" => long })
    @progress.merge_lists!(saved: nil, chapters: nil, notes: { "43-3-16" => "more" }, union: true)
    assert_equal({ "43-3-16" => long }, @progress.reload.notes)

    full = (1..Progress::MAX_NOTES).to_h { |verse| [ "19-119-#{verse}", "x" ] }
    @progress.update!(notes: full)
    assert_raises(Progress::InvalidState) { @progress.merge_lists!(saved: nil, chapters: nil, notes: { "43-3-16" => "one more" }) }
    assert_equal full, @progress.reload.notes

    # Replacing one and deleting another still fits.
    @progress.merge_lists!(saved: nil, chapters: nil, notes: { "19-119-1" => "", "43-3-16" => "one more" })
    assert_equal Progress::MAX_NOTES, @progress.reload.notes.size
  end
end
