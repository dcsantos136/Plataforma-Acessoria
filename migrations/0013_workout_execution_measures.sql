ALTER TABLE workouts ADD COLUMN recorded_duration_minutes INTEGER;
ALTER TABLE workouts ADD COLUMN recorded_distance_km REAL;
CREATE INDEX IF NOT EXISTS idx_device_activities_linked_workout ON device_activities(linked_workout_id, user_id, imported_at DESC, id DESC);
