ALTER TABLE workout_file_imports ADD COLUMN source TEXT NOT NULL DEFAULT 'file' CHECK (source IN ('file','zepp'));

CREATE TABLE zepp_oauth_states (
  state_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);

CREATE TABLE zepp_connections (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  zepp_user_id TEXT NOT NULL UNIQUE,
  access_enc TEXT NOT NULL,
  refresh_enc TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  connected_at INTEGER NOT NULL
);

CREATE TABLE zepp_activities (
  id TEXT PRIMARY KEY,
  connection_id TEXT NOT NULL REFERENCES zepp_connections(id) ON DELETE CASCADE,
  summary_id TEXT NOT NULL,
  pull_enc TEXT,
  received_at INTEGER NOT NULL,
  lease_until INTEGER NOT NULL DEFAULT 0,
  lease_id TEXT,
  attempts INTEGER NOT NULL DEFAULT 0,
  started_at TEXT,
  sport TEXT,
  duration_seconds REAL,
  distance_meters REAL,
  workout_id TEXT REFERENCES workouts(id) ON DELETE SET NULL,
  UNIQUE(connection_id, summary_id)
);
CREATE INDEX zepp_activities_connection_recent ON zepp_activities(connection_id, started_at DESC);
