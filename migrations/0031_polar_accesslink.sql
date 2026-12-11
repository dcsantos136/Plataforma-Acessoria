CREATE TABLE IF NOT EXISTS polar_oauth_states (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  state_hash TEXT NOT NULL UNIQUE,
  expires_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS polar_connections (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  account TEXT NOT NULL UNIQUE,
  access_enc TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  expired INTEGER NOT NULL DEFAULT 0,
  last_sync_at TEXT
);

CREATE TABLE IF NOT EXISTS polar_activities (
  account TEXT NOT NULL REFERENCES polar_connections(account) ON DELETE CASCADE,
  id TEXT NOT NULL,
  title TEXT NOT NULL,
  started_at TEXT NOT NULL,
  duration_seconds REAL,
  distance_meters REAL,
  PRIMARY KEY (account,id)
);

CREATE INDEX IF NOT EXISTS polar_activities_recent ON polar_activities(account,started_at DESC,id DESC);
