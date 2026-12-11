CREATE TABLE IF NOT EXISTS garmin_workout_links (
  account TEXT NOT NULL,
  activity_id TEXT NOT NULL,
  workout_id TEXT NOT NULL UNIQUE REFERENCES workouts(id) ON DELETE CASCADE,
  PRIMARY KEY (account, activity_id)
);
