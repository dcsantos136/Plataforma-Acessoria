CREATE TABLE workout_file_imports (
  id TEXT PRIMARY KEY,
  athlete_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  workout_id TEXT NOT NULL UNIQUE REFERENCES workouts(id) ON DELETE CASCADE,
  fingerprint TEXT NOT NULL,
  format TEXT NOT NULL CHECK (format IN ('fit', 'tcx')),
  started_at TEXT NOT NULL,
  sport TEXT NOT NULL,
  duration_seconds REAL NOT NULL CHECK (duration_seconds > 0 AND duration_seconds <= 86400),
  distance_meters REAL CHECK (distance_meters BETWEEN 0 AND 1000000),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (athlete_id, fingerprint)
);
