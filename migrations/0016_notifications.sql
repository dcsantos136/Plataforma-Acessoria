CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY NOT NULL,
  recipient_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  actor_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  type TEXT NOT NULL CHECK(type IN ('workout_published','workout_activity','workout_feedback_reply')),
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  resource_type TEXT NOT NULL CHECK(resource_type = 'workout'),
  resource_id TEXT NOT NULL,
  context_date TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  read_at TEXT,
  UNIQUE(recipient_user_id,type,resource_id)
);

CREATE INDEX IF NOT EXISTS idx_notifications_recipient_recent
  ON notifications(recipient_user_id,created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_recipient_unread
  ON notifications(recipient_user_id,read_at,created_at DESC);
