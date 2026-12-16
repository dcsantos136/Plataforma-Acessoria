CREATE TABLE studio_delivery(
 session_id TEXT NOT NULL REFERENCES studio_sessions(id) ON DELETE CASCADE,
 revision INTEGER NOT NULL, provider TEXT NOT NULL, state TEXT NOT NULL DEFAULT 'pending',
 attempts INTEGER NOT NULL DEFAULT 0,updated_at INTEGER NOT NULL DEFAULT 0,
 PRIMARY KEY(session_id,revision,provider)
);
CREATE INDEX studio_delivery_ready ON studio_delivery(state,updated_at);
CREATE TRIGGER studio_enqueue_INSERT AFTER INSERT ON studio_sessions WHEN NEW.live=1 BEGIN
 INSERT INTO studio_delivery(session_id,revision,provider)
 SELECT NEW.id,NEW.version,'notice' WHERE 1;
 INSERT INTO studio_delivery(session_id,revision,provider)
 SELECT NEW.id,NEW.version,'garmin' WHERE NEW.sync=1 AND EXISTS(SELECT 1 FROM garmin_connections WHERE user_id=NEW.athlete_id)
 UNION ALL SELECT NEW.id,NEW.version,'zepp' WHERE NEW.sync=1 AND EXISTS(SELECT 1 FROM zepp_connections WHERE user_id=NEW.athlete_id);
END;
CREATE TRIGGER studio_enqueue_UPDATE AFTER UPDATE ON studio_sessions WHEN NEW.live=1 BEGIN
 INSERT INTO studio_delivery(session_id,revision,provider)
 SELECT NEW.id,NEW.version,'notice' WHERE OLD.live=0;
 INSERT INTO studio_delivery(session_id,revision,provider)
 SELECT NEW.id,NEW.version,'garmin' WHERE NEW.sync=1 AND EXISTS(SELECT 1 FROM garmin_connections WHERE user_id=NEW.athlete_id)
 UNION ALL SELECT NEW.id,NEW.version,'zepp' WHERE NEW.sync=1 AND EXISTS(SELECT 1 FROM zepp_connections WHERE user_id=NEW.athlete_id);
END;
