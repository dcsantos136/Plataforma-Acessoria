ALTER TABLE wearable_connections ADD COLUMN expired INTEGER NOT NULL DEFAULT 0;
ALTER TABLE zepp_connections ADD COLUMN expired INTEGER NOT NULL DEFAULT 0;
ALTER TABLE zepp_connections ADD COLUMN last_sync_at TEXT;
CREATE TABLE garmin_states (
 user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 state_hash TEXT UNIQUE NOT NULL, verifier TEXT NOT NULL, expires INTEGER NOT NULL
);
CREATE TABLE garmin_connections (
 user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 account TEXT NOT NULL UNIQUE, access_enc TEXT NOT NULL, refresh_enc TEXT NOT NULL,
 expires INTEGER NOT NULL, expired INTEGER NOT NULL DEFAULT 0, last_sync_at TEXT
);
CREATE TABLE garmin_activities (
 account TEXT NOT NULL REFERENCES garmin_connections(account) ON DELETE CASCADE,
 id TEXT NOT NULL, title TEXT, started_at TEXT, distance_meters REAL, duration_seconds REAL,
 PRIMARY KEY(account,id)
);
CREATE INDEX garmin_recent ON garmin_activities(account,started_at DESC);
