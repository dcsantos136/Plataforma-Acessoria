ALTER TABLE workouts ADD COLUMN prescribed_duration_minutes INTEGER;
ALTER TABLE workouts ADD COLUMN prescribed_distance_km REAL;
ALTER TABLE workouts ADD COLUMN execution_outcome TEXT CHECK(execution_outcome IN ('completed','partial','missed'));

CREATE TRIGGER IF NOT EXISTS preserve_workout_prescription_measures
AFTER UPDATE OF status ON workouts
WHEN OLD.status='released' AND NEW.status IN ('completed','missed')
BEGIN
  UPDATE workouts SET prescribed_duration_minutes=OLD.duration_minutes,
    prescribed_distance_km=OLD.distance_km WHERE id=NEW.id;
END;
