CREATE TABLE IF NOT EXISTS running_assessments (
  id TEXT PRIMARY KEY NOT NULL,
  trainer_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  athlete_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  test_type TEXT NOT NULL CHECK(length(test_type) BETWEEN 2 AND 80),
  test_date TEXT NOT NULL CHECK(date(test_date)=test_date),
  distance_meters INTEGER NOT NULL CHECK(distance_meters BETWEEN 50 AND 1000000),
  elapsed_seconds INTEGER NOT NULL CHECK(elapsed_seconds BETWEEN 1 AND 86400),
  average_heart_rate INTEGER CHECK(average_heart_rate IS NULL OR average_heart_rate BETWEEN 30 AND 250),
  average_pace_seconds_per_km INTEGER NOT NULL CHECK(average_pace_seconds_per_km > 0),
  threshold_speed_kmh REAL CHECK(threshold_speed_kmh IS NULL OR threshold_speed_kmh > 0),
  zone_method TEXT,
  zones_json TEXT NOT NULL DEFAULT '[]' CHECK(json_valid(zones_json)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_running_assessments_athlete
  ON running_assessments(trainer_id,athlete_id,test_date DESC,created_at DESC);

CREATE TABLE IF NOT EXISTS running_week_drafts (
  id TEXT PRIMARY KEY NOT NULL,
  trainer_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  athlete_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  assessment_id TEXT NOT NULL REFERENCES running_assessments(id) ON DELETE RESTRICT,
  payload_json TEXT NOT NULL CHECK(json_valid(payload_json)),
  status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','published')),
  review_confirmed_by TEXT REFERENCES users(id),
  review_confirmed_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  published_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_running_drafts_trainer_athlete
  ON running_week_drafts(trainer_id,athlete_id,status,updated_at DESC);

CREATE TABLE IF NOT EXISTS running_publications (
  id TEXT PRIMARY KEY NOT NULL,
  trainer_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  athlete_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  draft_id TEXT NOT NULL REFERENCES running_week_drafts(id) ON DELETE RESTRICT,
  assessment_id TEXT NOT NULL REFERENCES running_assessments(id) ON DELETE RESTRICT,
  version INTEGER NOT NULL CHECK(version > 0),
  week_start TEXT NOT NULL CHECK(date(week_start)=week_start),
  objective TEXT NOT NULL,
  weekly_frequency INTEGER NOT NULL CHECK(weekly_frequency BETWEEN 1 AND 7),
  available_days_json TEXT NOT NULL CHECK(json_valid(available_days_json)),
  recent_running_history TEXT NOT NULL DEFAULT '',
  snapshot_json TEXT NOT NULL CHECK(json_valid(snapshot_json)),
  zone_status TEXT NOT NULL DEFAULT 'method_pending' CHECK(zone_status IN ('estimated','method_pending')),
  zone_method TEXT,
  zones_json TEXT NOT NULL DEFAULT '[]' CHECK(json_valid(zones_json)),
  review_confirmed_by TEXT NOT NULL REFERENCES users(id),
  review_confirmed_at TEXT NOT NULL,
  published_at TEXT NOT NULL,
  UNIQUE(trainer_id,athlete_id,version)
);
CREATE INDEX IF NOT EXISTS idx_running_publications_athlete_week
  ON running_publications(athlete_id,week_start,published_at DESC);

CREATE TABLE IF NOT EXISTS running_publication_sessions (
  id TEXT PRIMARY KEY NOT NULL,
  publication_id TEXT NOT NULL REFERENCES running_publications(id) ON DELETE CASCADE,
  trainer_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  athlete_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  workout_date TEXT NOT NULL CHECK(date(workout_date)=workout_date),
  position INTEGER NOT NULL CHECK(position BETWEEN 0 AND 6),
  session_type TEXT NOT NULL CHECK(session_type IN ('easy','quality','continuous')),
  title TEXT NOT NULL CHECK(length(title) BETWEEN 2 AND 100),
  duration_minutes INTEGER NOT NULL CHECK(duration_minutes BETWEEN 1 AND 1440),
  blocks_text TEXT NOT NULL DEFAULT '',
  intensity_type TEXT NOT NULL CHECK(intensity_type IN ('text','pace')),
  intensity_text TEXT NOT NULL DEFAULT '',
  pace_fast_seconds_per_km INTEGER,
  pace_slow_seconds_per_km INTEGER,
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE(publication_id,position),
  UNIQUE(publication_id,workout_date),
  CHECK((intensity_type='text' AND length(intensity_text) BETWEEN 3 AND 600
      AND pace_fast_seconds_per_km IS NULL AND pace_slow_seconds_per_km IS NULL)
    OR (intensity_type='pace' AND pace_fast_seconds_per_km > 0
      AND pace_slow_seconds_per_km > pace_fast_seconds_per_km AND intensity_text=''))
);
CREATE INDEX IF NOT EXISTS idx_running_sessions_trainer_due
  ON running_publication_sessions(trainer_id,workout_date,athlete_id);
CREATE INDEX IF NOT EXISTS idx_running_sessions_athlete_week
  ON running_publication_sessions(athlete_id,workout_date,publication_id);

CREATE TABLE IF NOT EXISTS running_session_reports (
  id TEXT PRIMARY KEY NOT NULL,
  session_id TEXT NOT NULL UNIQUE REFERENCES running_publication_sessions(id) ON DELETE CASCADE,
  athlete_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  outcome TEXT NOT NULL CHECK(outcome IN ('completed','replaced','missed')),
  effort INTEGER CHECK(effort IS NULL OR effort BETWEEN 0 AND 10),
  comment TEXT NOT NULL DEFAULT '' CHECK(length(comment) <= 1200),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_running_reports_athlete ON running_session_reports(athlete_id,updated_at DESC);
