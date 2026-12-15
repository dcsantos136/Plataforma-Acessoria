-- Separate from Strava-only OAuth tables. A disconnected account retains its history until deletion.
CREATE TABLE IF NOT EXISTS wearable_links(
 athlete TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, provider TEXT NOT NULL,
 consent_at INTEGER, share_from INTEGER, pair_hash TEXT UNIQUE, pair_end INTEGER,
 token_hash TEXT UNIQUE, token_end INTEGER, last_sync INTEGER, PRIMARY KEY(athlete,provider)
);
CREATE TABLE IF NOT EXISTS wearable_runs(
 id TEXT PRIMARY KEY, athlete TEXT NOT NULL, provider TEXT NOT NULL, identity_key TEXT NOT NULL,
 started TEXT NOT NULL, day TEXT NOT NULL, metrics TEXT NOT NULL, target TEXT,
 FOREIGN KEY(athlete,provider) REFERENCES wearable_links(athlete,provider) ON DELETE CASCADE,
 UNIQUE(athlete,provider,identity_key), UNIQUE(athlete,provider,started)
);
CREATE INDEX IF NOT EXISTS wearable_history ON wearable_runs(athlete,provider,started DESC);
CREATE UNIQUE INDEX IF NOT EXISTS wearable_match ON wearable_runs(athlete,target) WHERE target IS NOT NULL AND target!='extra';
CREATE TABLE IF NOT EXISTS wearable_sync_logs(
 athlete TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, provider TEXT NOT NULL, event TEXT NOT NULL,
 occurred INTEGER NOT NULL DEFAULT(unixepoch()), received INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS wearable_log_date ON wearable_sync_logs(occurred);
