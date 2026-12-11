require "test_helper"

class ProgressRequestTest < ActionDispatch::IntegrationTest
  setup do
    @device = create_device
    @device.progress!.update!(
      current_streak: 3, longest_streak: 7, xp: 100, verses_read: 40, last_read_on: "2026-12-10",
      days: { "2026-12-09" => 5, "2026-12-10" => 8 }
    )
  end

  test "PUT /api/v1/progress merges the client state and returns the result" do
    put "/api/v1/progress", headers: auth(@device), as: :json, params: {
      current_streak: 4, longest_streak: 4, xp: 130, verses_read: 35, last_read_on: "2026-12-11",
      daily_goal: 10, streak_freezes: 0, days: { "2026-12-10" => 2, "2026-12-11" => 6 }
    }

    assert_response :ok
    assert_equal({
      "current_streak" => 4, "longest_streak" => 7, "xp" => 130, "verses_read" => 40,
      "last_read_on" => "2026-12-11", "daily_goal" => 10, "streak_freezes" => 0, "goals_met" => 0,
      "days" => { "2026-12-09" => 5, "2026-12-10" => 8, "2026-12-11" => 6 }
    }, json["progress"].except("updated_at"))
    assert_equal 130, @device.progress.reload.xp
  end

  test "PUT /api/v1/progress accepts the state nested under progress" do
    put "/api/v1/progress", headers: auth(@device), as: :json,
        params: { progress: { xp: 500, days: { "2026-12-01" => 1 } } }

    assert_response :ok
    assert_equal 500, json["progress"]["xp"]
    assert_equal 1, json["progress"]["days"]["2026-12-01"]
  end

  test "PUT /api/v1/progress with stale client state keeps the server state" do
    put "/api/v1/progress", headers: auth(@device), as: :json,
        params: { current_streak: 1, xp: 5, verses_read: 5, last_read_on: "2026-11-30", days: { "2026-11-30" => 5 } }

    assert_response :ok
    assert_equal [ 3, 100, 40, "2026-12-10" ], json["progress"].values_at("current_streak", "xp", "verses_read", "last_read_on")
    assert_equal 3, json["progress"]["days"].size
  end

  test "PUT /api/v1/progress creates the progress row when missing" do
    @device.progress.destroy!
    put "/api/v1/progress", headers: auth(@device.reload), as: :json, params: { xp: 10 }
    assert_response :ok
    assert_equal 10, json["progress"]["xp"]
    assert_equal 5, json["progress"]["daily_goal"]
  end

  test "PUT /api/v1/progress rejects malformed state" do
    put "/api/v1/progress", headers: auth(@device), as: :json, params: { xp: -5 }
    assert_response :unprocessable_entity
    assert_equal "invalid_params", json["error"]

    put "/api/v1/progress", headers: auth(@device), as: :json, params: { days: { "not-a-date" => 1 } }
    assert_response :unprocessable_entity
    assert_equal 100, @device.progress.reload.xp
  end

  test "PUT /api/v1/progress requires auth" do
    put "/api/v1/progress", as: :json, params: { xp: 10 }
    assert_response :unauthorized
  end
end
