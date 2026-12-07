DROP INDEX IF EXISTS idx_notifications_recipient_recent;
DROP INDEX IF EXISTS idx_notifications_recipient_unread;

CREATE TABLE notifications_new (
  id TEXT PRIMARY KEY NOT NULL,
  recipient_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  actor_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  type TEXT NOT NULL CHECK(type IN ('workout_published','workout_activity','workout_feedback_reply','conversation_message')),
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  resource_type TEXT NOT NULL CHECK(resource_type IN ('workout','conversation')),
  resource_id TEXT NOT NULL,
  context_date TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  read_at TEXT,
  UNIQUE(recipient_user_id,type,resource_id),
  CHECK((type='conversation_message' AND resource_type='conversation') OR
        (type<>'conversation_message' AND resource_type='workout'))
);
INSERT INTO notifications_new
  (id,recipient_user_id,actor_user_id,type,title,body,resource_type,resource_id,context_date,created_at,read_at)
SELECT id,recipient_user_id,actor_user_id,type,title,body,resource_type,resource_id,context_date,created_at,read_at
FROM notifications;
DROP TABLE notifications;
ALTER TABLE notifications_new RENAME TO notifications;
CREATE INDEX idx_notifications_recipient_recent ON notifications(recipient_user_id,created_at DESC);
CREATE INDEX idx_notifications_recipient_unread ON notifications(recipient_user_id,read_at,created_at DESC);

CREATE TABLE conversations (
  id TEXT PRIMARY KEY NOT NULL,
  trainer_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  athlete_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  context_type TEXT NOT NULL CHECK(context_type IN ('general','workout','running_session')),
  context_key TEXT NOT NULL,
  context_label TEXT NOT NULL,
  context_version TEXT,
  context_snapshot_json TEXT NOT NULL DEFAULT '{}' CHECK(json_valid(context_snapshot_json)),
  athlete_last_read_seq INTEGER NOT NULL DEFAULT 0 CHECK(athlete_last_read_seq>=0),
  trainer_last_read_seq INTEGER NOT NULL DEFAULT 0 CHECK(trainer_last_read_seq>=0),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  retention_expires_at TEXT NOT NULL,
  UNIQUE(athlete_id,trainer_id,context_key),
  CHECK((context_type='general' AND context_version IS NULL) OR
        (context_type IN ('workout','running_session') AND context_version IS NOT NULL))
);
CREATE INDEX idx_conversations_trainer_recent ON conversations(trainer_id,updated_at DESC);
CREATE INDEX idx_conversations_athlete_recent ON conversations(athlete_id,updated_at DESC);
CREATE INDEX idx_conversations_retention ON conversations(retention_expires_at);

CREATE TABLE conversation_messages (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  id TEXT NOT NULL UNIQUE,
  conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  sender_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  client_message_id TEXT NOT NULL,
  body TEXT NOT NULL CHECK(length(body) BETWEEN 1 AND 1500),
  created_at TEXT NOT NULL,
  UNIQUE(conversation_id,sender_id,client_message_id)
);
CREATE INDEX idx_conversation_messages_history ON conversation_messages(conversation_id,seq);
