CREATE TABLE athlete_daily_insights (
  id TEXT PRIMARY KEY NOT NULL,
  athlete_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day TEXT NOT NULL,
  context_hash TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('pending','ready','error')),
  content_json TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE(athlete_id,day,context_hash)
);
CREATE INDEX athlete_daily_insights_recent ON athlete_daily_insights(athlete_id,day DESC);
CREATE TABLE athlete_insight_feedback (
  insight_id TEXT NOT NULL REFERENCES athlete_daily_insights(id) ON DELETE CASCADE,
  athlete_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  useful INTEGER NOT NULL CHECK(useful IN (0,1)),
  reason TEXT CHECK(reason IN ('incorrect','repeated','irrelevant','unclear','other')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY(insight_id,athlete_id)
);
