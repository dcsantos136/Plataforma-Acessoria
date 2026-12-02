ALTER TABLE workouts ADD COLUMN execution_revision INTEGER NOT NULL DEFAULT 0 CHECK(execution_revision >= 0);
ALTER TABLE workout_feedback ADD COLUMN revision INTEGER CHECK(revision > 0);
ALTER TABLE workout_feedback ADD COLUMN execution_result TEXT;
ALTER TABLE workout_feedback ADD COLUMN execution_duration INTEGER;
ALTER TABLE workout_feedback ADD COLUMN execution_distance REAL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_workout_feedback_revision ON workout_feedback(workout_id,revision) WHERE revision IS NOT NULL;

ALTER TABLE workouts ADD COLUMN cancelled_at TEXT;
ALTER TABLE workouts ADD COLUMN replacement_id TEXT REFERENCES workouts(id);
