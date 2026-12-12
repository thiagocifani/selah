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

  def run_of(started_at, done: [], per_day: 0, day: nil, day_count: 0)
    { "started_at" => started_at, "per_day" => per_day, "done" => done, "day" => day, "day_count" => day_count }
  end

  def merge_plans(plans, union: false)
    @progress.merge_lists!(saved: nil, chapters: nil, plans: plans, union: union)
    @progress.reload.plans
  end

  test "plans: the same run on two phones is joined, and the pace follows the phone" do
    merge_plans({ "john" => run_of(1000, done: %w[43-1 43-2], per_day: 1, day: "2026-12-10", day_count: 2) })
    plans = merge_plans({ "john" => run_of(1000, done: %w[43-2 43-3], per_day: 3, day: "2026-12-11", day_count: 1) })
    assert_equal run_of(1000, done: %w[43-1 43-2 43-3], per_day: 3, day: "2026-12-11", day_count: 1), plans["john"]

    # The same day on both: the larger count is the truer one.
    plans = merge_plans({ "john" => run_of(1000, done: %w[43-4], per_day: 3, day: "2026-12-11", day_count: 4) })
    assert_equal [ 4, 4 ], [ plans["john"]["done"].size, plans["john"]["day_count"] ]
  end

  test "plans: starting again replaces the run, and a phone still on the old run is ignored" do
    merge_plans({ "john" => run_of(1000, done: %w[43-1 43-2]) })
    assert_equal run_of(2000), merge_plans({ "john" => run_of(2000) })["john"]
    assert_equal run_of(2000), merge_plans({ "john" => run_of(1000, done: %w[43-1 43-2 43-3]) })["john"]
  end

  test "plans: a stopped plan stays stopped until it is started again" do
    merge_plans({ "john" => run_of(1000, done: %w[43-1]), "psalms" => run_of(500, done: %w[19-1]) })
    plans = merge_plans({ "john" => { "started_at" => 1000, "removed" => true } })
    assert_equal({ "started_at" => 1000, "removed" => true }, plans["john"])
    assert_equal %w[19-1], plans["psalms"]["done"], "a plan the phone did not mention is left alone"

    assert plans["john"] == merge_plans({ "john" => run_of(1000, done: %w[43-1 43-2]) })["john"]
    assert_equal run_of(3000), merge_plans({ "john" => run_of(3000) })["john"]
  end

  test "plans: a phone joining an account adds its chapters and takes the account's pace" do
    merge_plans({ "john" => run_of(1000, done: %w[43-1], per_day: 2), "psalms" => { "started_at" => 10, "removed" => true } })
    plans = merge_plans({ "john" => run_of(5000, done: %w[43-9], per_day: 5), "psalms" => run_of(5, done: %w[19-1]), "proverbs" => run_of(7) }, union: true)
    assert_equal run_of(5000, done: %w[43-1 43-9], per_day: 2), plans["john"]
    assert_equal %w[19-1], plans["psalms"]["done"], "the side still following the plan speaks"
    assert_equal run_of(7), plans["proverbs"]
  end

  test "plans: malformed ones are refused and nothing changes" do
    merge_plans({ "john" => run_of(1000, done: %w[43-1]) })
    [
      [ "john" ], { "John!" => run_of(1) }, { "john" => "x" }, { "john" => run_of(0) }, { "john" => run_of("soon") },
      { "john" => run_of(1, done: %w[nope]) }, { "john" => run_of(1, per_day: Progress::MAX_PLAN_PACE + 1) },
      { "john" => run_of(1, day: "yesterday") }, (1..Progress::MAX_PLANS + 1).to_h { |n| [ "plan#{n}", run_of(n) ] }
    ].each do |plans|
      assert_raises(Progress::InvalidState, plans.inspect) { @progress.merge_lists!(saved: nil, chapters: nil, plans: plans) }
    end
    assert_equal({ "john" => run_of(1000, done: %w[43-1]) }, @progress.reload.plans)
  end
end
