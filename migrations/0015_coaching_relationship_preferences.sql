ALTER TABLE trainer_athletes ADD COLUMN training_level TEXT CHECK(training_level IN ('beginner','intermediate','advanced'));
ALTER TABLE trainer_athletes ADD COLUMN is_primary INTEGER NOT NULL DEFAULT 0 CHECK(is_primary IN (0,1));
CREATE UNIQUE INDEX IF NOT EXISTS idx_trainer_athletes_primary ON trainer_athletes(athlete_id)
  WHERE status='active' AND is_primary=1;
