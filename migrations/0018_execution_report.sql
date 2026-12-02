ALTER TABLE workouts ADD COLUMN execution_submission_hash TEXT;
ALTER TABLE workout_feedback ADD COLUMN execution_effort INTEGER CHECK(execution_effort BETWEEN 0 AND 10);
