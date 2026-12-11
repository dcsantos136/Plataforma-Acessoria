CREATE TABLE IF NOT EXISTS garmin_training_exports (
  workout_id TEXT PRIMARY KEY REFERENCES workouts(id) ON DELETE CASCADE,
  account TEXT NOT NULL,
  reference TEXT NOT NULL UNIQUE,
  garmin_workout_id TEXT,
  sent_at TEXT,
  sending INTEGER NOT NULL DEFAULT 1 CHECK (sending IN (0,1))
);
