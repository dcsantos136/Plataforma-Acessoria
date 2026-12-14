ALTER TABLE trainer_athletes ADD COLUMN daily_grant TEXT;
CREATE TABLE coach_day (
 trainer TEXT REFERENCES users(id) ON DELETE CASCADE,
 athlete TEXT REFERENCES users(id) ON DELETE CASCADE,
 digest TEXT NOT NULL, result TEXT NOT NULL, useful INTEGER, created TEXT NOT NULL,
 PRIMARY KEY(trainer,athlete)
);
CREATE TRIGGER reset_day AFTER UPDATE OF status,daily_grant ON trainer_athletes BEGIN
 DELETE FROM coach_day WHERE athlete=NEW.athlete_id AND trainer=NEW.trainer_id;
 UPDATE trainer_athletes SET daily_grant=NULL WHERE athlete_id=NEW.athlete_id AND trainer_id=NEW.trainer_id AND NEW.status!='active' AND daily_grant IS NOT NULL;
END;
CREATE TRIGGER forget_day AFTER DELETE ON trainer_athletes BEGIN
 DELETE FROM coach_day WHERE athlete=OLD.athlete_id AND trainer=OLD.trainer_id;
END;
CREATE TRIGGER withdraw_day AFTER UPDATE OF assistant_context_consent_at ON athlete_profiles WHEN NEW.assistant_context_consent_at IS NULL BEGIN
 UPDATE trainer_athletes SET daily_grant=NULL WHERE athlete_id=NEW.user_id;
END;