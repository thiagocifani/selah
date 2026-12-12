class Progress < ApplicationRecord
  MAX_DAYS = 5000
  COUNTERS = %w[current_streak longest_streak xp verses_read daily_goal streak_freezes goals_met].freeze
  MAX_SAVED = 2000
  MAX_CHAPTERS = 1189
  MAX_NOTES = 1000
  MAX_NOTE_LENGTH = 2000
  MAX_PLANS = 20
  MAX_PLAN_PACE = 50
  VERSE_ID = /\A\d{1,2}-\d{1,3}-\d{1,3}\z/
  CHAPTER_ID = /\A\d{1,2}-\d{1,3}\z/
  PLAN_ID = /\A[a-z][a-z0-9_]{0,31}\z/

  class InvalidState < StandardError; end

  belongs_to :device

  validates :current_streak, :longest_streak, :xp, :verses_read, :streak_freezes,
            numericality: { only_integer: true, greater_than_or_equal_to: 0 }
  validates :daily_goal, numericality: { only_integer: true, greater_than: 0 }

  # Conservatively merges a client-side progress snapshot into the server state.
  #
  # - xp / verses_read / longest_streak: the larger value wins (never goes down)
  # - days: union of both maps, taking the larger count for each day
  # - last_read_on: the later date wins and brings its current_streak and
  #   streak_freezes with it (on a tie, the larger streak and the client's freezes)
  # - daily_goal: a user setting, so the client's value wins when sent
  #
  # Raises InvalidState when the payload is malformed.
  def merge_client_state!(raw)
    incoming = self.class.normalize(raw)

    self.xp = [ xp, incoming[:xp] ].compact.max
    self.verses_read = [ verses_read, incoming[:verses_read] ].compact.max
    self.goals_met = [ goals_met, incoming[:goals_met] ].compact.max
    self.days = days.merge(incoming[:days] || {}) { |_day, mine, theirs| [ mine.to_i, theirs ].max }
    self.daily_goal = incoming[:daily_goal] if incoming[:daily_goal]

    merge_streak(incoming)

    self.longest_streak = [ longest_streak, incoming[:longest_streak], current_streak ].compact.max
    save!
    self
  end

  # Saved verses and chapters read. Chapters only ever grow. Saved verses are a list the reader
  # edits, so the phone's list replaces ours, except when a phone has just signed in to an
  # existing account (union: true) and must not wipe what the account already holds.
  #
  # Notes are the reader's own writing, so they are never replaced wholesale: the phone sends
  # only the notes it changed, an empty text deletes one, and the rest stay as they are. A phone
  # that has just signed in sends all of its notes, and a verse both wrote about keeps both texts.
  #
  # Reading plans are merged one by one: see merge_plans.
  def merge_lists!(saved:, chapters:, notes: nil, plans: nil, union: false)
    unless saved.nil?
      mine = self.class.id_list!("saved", saved, VERSE_ID, MAX_SAVED)
      self.saved = union ? (self.saved | mine).first(MAX_SAVED) : mine
    end
    unless chapters.nil?
      self.chapters = (self.chapters | self.class.id_list!("chapters", chapters, CHAPTER_ID, MAX_CHAPTERS)).first(MAX_CHAPTERS)
    end
    merge_notes(self.class.notes!(notes), union) unless notes.nil?
    merge_plans(self.class.plans!(plans), union) unless plans.nil?
    save!
    self
  end

  # Checks a { plan id => run } map and returns it in the shape it is stored in. A run is one
  # time through a plan:
  #   { started_at: ms since 1970 (which also names the run), per_day: chapters a day (0 = no goal),
  #     done: [chapter ids], day: the last day one was read, day_count: how many that day }
  # or { started_at:, removed: true } for a plan the reader stopped following.
  def self.plans!(raw)
    raise InvalidState, "plans must be an object of plan id => run" unless raw.is_a?(Hash)
    raise InvalidState, "plans has too many entries" if raw.size > MAX_PLANS

    raw.each_with_object({}) do |(id, run), memo|
      raise InvalidState, "plans keys must be plan ids" unless id.to_s.match?(PLAN_ID)
      raise InvalidState, "plans[#{id}] must be an object" unless run.is_a?(Hash)

      run = run.with_indifferent_access
      started_at = run[:started_at]
      raise InvalidState, "plans[#{id}].started_at must be milliseconds since 1970" unless started_at.is_a?(Integer) && started_at.between?(1, 9_999_999_999_999)

      memo[id.to_s] =
        if run[:removed] == true
          { "started_at" => started_at, "removed" => true }
        else
          per_day = non_negative_integer!("plans[#{id}].per_day", run[:per_day] || 0)
          raise InvalidState, "plans[#{id}].per_day is too large" if per_day > MAX_PLAN_PACE
          {
            "started_at" => started_at,
            "per_day" => per_day,
            "done" => id_list!("plans[#{id}].done", run[:done] || [], CHAPTER_ID, MAX_CHAPTERS),
            "day" => run[:day].presence && iso_date!("plans[#{id}].day", run[:day]).iso8601,
            "day_count" => non_negative_integer!("plans[#{id}].day_count", run[:day_count] || 0)
          }
        end
    end
  end

  # Checks a { verse id => text } map and returns it with the texts trimmed.
  def self.notes!(raw)
    raise InvalidState, "notes must be an object of verse id => text" unless raw.is_a?(Hash)
    raise InvalidState, "notes has too many entries" if raw.size > MAX_NOTES

    raw.each_with_object({}) do |(id, text), memo|
      raise InvalidState, "notes keys must be verse ids" unless id.to_s.match?(VERSE_ID)
      raise InvalidState, "notes[#{id}] must be text" unless text.is_a?(String)
      raise InvalidState, "notes[#{id}] is too long" if text.length > MAX_NOTE_LENGTH
      memo[id.to_s] = text.strip
    end
  end

  def self.id_list!(name, list, format, max)
    raise InvalidState, "#{name} must be a list of ids" unless list.is_a?(Array) && list.all? { |id| id.is_a?(String) && id.match?(format) }
    raise InvalidState, "#{name} has too many entries" if list.size > max
    list.uniq
  end

  def self.normalize(raw)
    raw = raw.to_h.with_indifferent_access
    out = {}

    COUNTERS.each do |key|
      next if raw[key].nil?
      out[key.to_sym] = non_negative_integer!(key, raw[key])
    end
    raise InvalidState, "daily_goal must be greater than 0" if out[:daily_goal]&.zero?

    out[:last_read_on] = iso_date!("last_read_on", raw[:last_read_on]) if raw[:last_read_on].present?
    out[:days] = normalize_days(raw[:days]) unless raw[:days].nil?
    out
  end

  def self.normalize_days(days)
    raise InvalidState, "days must be an object of ISO date => count" unless days.respond_to?(:to_h) && !days.is_a?(Array)
    days = days.to_h
    raise InvalidState, "days has too many entries" if days.size > MAX_DAYS

    days.each_with_object({}) do |(day, count), memo|
      memo[iso_date!("days key", day).iso8601] = non_negative_integer!("days[#{day}]", count)
    end
  end

  def self.non_negative_integer!(name, value)
    int = Integer(value, exception: false) if value.is_a?(Integer) || value.is_a?(String)
    raise InvalidState, "#{name} must be a non-negative integer" if int.nil? || int.negative? || int > 2_000_000_000
    int
  end

  def self.iso_date!(name, value)
    raise InvalidState, "#{name} must be an ISO date (YYYY-MM-DD)" unless value.to_s.match?(/\A\d{4}-\d{2}-\d{2}\z/)
    Date.iso8601(value.to_s)
  rescue Date::Error
    raise InvalidState, "#{name} must be an ISO date (YYYY-MM-DD)"
  end

  def as_json(*)
    {
      current_streak: current_streak,
      longest_streak: longest_streak,
      xp: xp,
      verses_read: verses_read,
      last_read_on: last_read_on&.iso8601,
      daily_goal: daily_goal,
      streak_freezes: streak_freezes,
      goals_met: goals_met,
      days: days,
      updated_at: updated_at&.iso8601
    }
  end

  private

  def merge_notes(changes, union)
    merged =
      if union
        notes.merge(changes.reject { |_id, text| text.empty? }) do |_id, mine, theirs|
          mine == theirs ? mine : "#{mine}\n\n#{theirs}".first(MAX_NOTE_LENGTH)
        end
      else
        notes.merge(changes).reject { |_id, text| text.empty? }
      end
    raise InvalidState, "notes has too many entries" if merged.size > MAX_NOTES && !union
    self.notes = merged.first(MAX_NOTES).to_h
  end

  # Two phones can follow the same plan, so a plan is never replaced by whichever phone spoke
  # last. `started_at` names a run:
  #
  # - a later run wins whole (the reader started the plan again), an earlier one is ignored;
  # - the same run on both sides is joined: chapters read on either phone stay read, the pace is
  #   the one this phone has, and a plan stopped on one phone stays stopped.
  #
  # A phone that has just signed in (union) joins its chapters with the account's whatever the
  # run, and the account keeps its own pace. Plans this phone says nothing about stay as they are.
  def merge_plans(incoming, union)
    merged = plans.dup
    incoming.each do |id, theirs|
      mine = merged[id]
      merged[id] =
        if mine.nil? then theirs
        elsif union then join_plan_runs(mine, theirs, pace: mine)
        elsif theirs["started_at"] != mine["started_at"] then [ mine, theirs ].max_by { |run| run["started_at"] }
        else join_plan_runs(mine, theirs, pace: theirs)
        end
    end
    raise InvalidState, "plans has too many entries" if merged.size > MAX_PLANS
    self.plans = merged
  end

  def join_plan_runs(mine, theirs, pace:)
    same_run = mine["started_at"] == theirs["started_at"]
    stopped, following = [ mine, theirs ].partition { |run| run["removed"] }
    # Stopped in this very run (or on both sides): it stays stopped. Otherwise the side still following it speaks.
    return stopped.max_by { |run| run["started_at"] } if following.empty? || (same_run && stopped.any?)
    return following.first if stopped.any?

    last = [ mine, theirs ].select { |run| run["day"] }.max_by { |run| [ run["day"], run["day_count"] ] }
    {
      "started_at" => [ mine["started_at"], theirs["started_at"] ].max,
      "per_day" => pace["per_day"],
      "done" => (mine["done"] | theirs["done"]).first(MAX_CHAPTERS),
      "day" => last && last["day"],
      "day_count" => last ? last["day_count"] : 0
    }
  end

  def merge_streak(incoming)
    theirs = incoming[:last_read_on]
    return if theirs.nil? && last_read_on.present?

    if last_read_on.nil? || (theirs && theirs > last_read_on)
      self.last_read_on = theirs
      self.current_streak = incoming[:current_streak] if incoming[:current_streak]
      self.streak_freezes = incoming[:streak_freezes] if incoming[:streak_freezes]
    elsif theirs == last_read_on
      self.current_streak = [ current_streak, incoming[:current_streak] ].compact.max
      self.streak_freezes = incoming[:streak_freezes] if incoming[:streak_freezes]
    end
  end
end
