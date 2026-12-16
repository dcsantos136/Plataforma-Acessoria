-- Additive. Reserved sessions have no workouts row.
CREATE TABLE studio_plans (
 id TEXT PRIMARY KEY, trainer_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 assessment_id TEXT NOT NULL REFERENCES assessments(id) ON DELETE CASCADE,
 group_id TEXT REFERENCES studio_groups(id), template_id TEXT REFERENCES studio_templates(id),
 template_version INTEGER NOT NULL, request_key TEXT NOT NULL, data_json TEXT NOT NULL CHECK(json_valid(data_json)),
 version INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE(assessment_id,trainer_id,request_key)
);
CREATE INDEX studio_plans_group ON studio_plans(group_id,created_at);
CREATE TABLE studio_sessions (
 id TEXT PRIMARY KEY, plan_id TEXT NOT NULL REFERENCES studio_plans(id) ON DELETE CASCADE,
 athlete_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, workout_date TEXT NOT NULL,
 live INTEGER NOT NULL CHECK(live IN (0,1)), sync INTEGER NOT NULL CHECK(sync IN (0,1)),
 version INTEGER NOT NULL CHECK(version>0),data_json TEXT NOT NULL CHECK(json_valid(data_json))
);
CREATE INDEX studio_by_plan ON studio_sessions(plan_id,live,workout_date);
CREATE INDEX studio_by_person ON studio_sessions(athlete_id,workout_date);
CREATE TABLE studio_session_history (
 session_id TEXT NOT NULL REFERENCES studio_sessions(id) ON DELETE CASCADE, version INTEGER NOT NULL,
 actor TEXT NOT NULL REFERENCES users(id), data_json TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(session_id,version)
);
CREATE TRIGGER studio_insert AFTER INSERT ON studio_sessions BEGIN
 SELECT CASE WHEN NOT EXISTS (
 SELECT 1 FROM studio_plans p JOIN assessment_trainers m ON m.assessment_id=p.assessment_id AND m.trainer_id=p.trainer_id
 JOIN trainer_athletes a ON a.trainer_id=p.trainer_id AND a.athlete_id=NEW.athlete_id
 WHERE p.id=NEW.plan_id AND m.status='active' AND a.status='active'
 AND (p.group_id IS NULL OR EXISTS (SELECT 1 FROM studio_memberships g WHERE g.group_id=p.group_id AND g.athlete_id=NEW.athlete_id AND g.left_at IS NULL)))
 THEN RAISE(ABORT,'studio_access') END;
 INSERT INTO studio_session_history(session_id,version,actor,data_json)
 SELECT NEW.id,NEW.version,trainer_id,NEW.data_json FROM studio_plans WHERE id=NEW.plan_id;
 INSERT INTO workouts(id,trainer_id,athlete_id,workout_date,modality,title,prescription,duration_minutes,distance_km,status)
 SELECT NEW.id,trainer_id,NEW.athlete_id,NEW.workout_date,json_extract(NEW.data_json,'$.modality'),json_extract(NEW.data_json,'$.title'),
 json_extract(NEW.data_json,'$.prescription'),json_extract(NEW.data_json,'$.minutes'),json_extract(NEW.data_json,'$.km'),'released'
 FROM studio_plans WHERE id=NEW.plan_id AND NEW.live=1;
END;
CREATE TRIGGER studio_update AFTER UPDATE ON studio_sessions BEGIN
 SELECT CASE WHEN NEW.version!=OLD.version+1 OR NEW.live<OLD.live OR NOT EXISTS (
 SELECT 1 FROM studio_plans p JOIN assessment_trainers m ON m.assessment_id=p.assessment_id AND m.trainer_id=p.trainer_id
 JOIN trainer_athletes a ON a.trainer_id=p.trainer_id AND a.athlete_id=NEW.athlete_id
 WHERE p.id=NEW.plan_id AND m.status='active' AND a.status='active'
 AND (p.group_id IS NULL OR EXISTS (SELECT 1 FROM studio_memberships g WHERE g.group_id=p.group_id AND g.athlete_id=NEW.athlete_id AND g.left_at IS NULL)))
 THEN RAISE(ABORT,'studio_conflict') END;
 SELECT CASE WHEN OLD.live=1 AND NOT EXISTS (SELECT 1 FROM workouts WHERE id=OLD.id AND status='released'
 AND cancelled_at IS NULL AND replacement_id IS NULL AND execution_revision=0 AND workout_date=OLD.workout_date)
 THEN RAISE(ABORT,'studio_history') END;
 INSERT INTO studio_session_history(session_id,version,actor,data_json)
 SELECT NEW.id,NEW.version,trainer_id,NEW.data_json FROM studio_plans WHERE id=NEW.plan_id;
 INSERT INTO workouts(id,trainer_id,athlete_id,workout_date,modality,title,prescription,duration_minutes,distance_km,status)
 SELECT NEW.id,trainer_id,NEW.athlete_id,NEW.workout_date,json_extract(NEW.data_json,'$.modality'),json_extract(NEW.data_json,'$.title'),
 json_extract(NEW.data_json,'$.prescription'),json_extract(NEW.data_json,'$.minutes'),json_extract(NEW.data_json,'$.km'),'released'
 FROM studio_plans WHERE id=NEW.plan_id AND OLD.live=0 AND NEW.live=1;
 UPDATE workouts SET workout_date=NEW.workout_date,title=json_extract(NEW.data_json,'$.title'),
 prescription=json_extract(NEW.data_json,'$.prescription'),duration_minutes=json_extract(NEW.data_json,'$.minutes'),
 distance_km=json_extract(NEW.data_json,'$.km') WHERE id=NEW.id AND OLD.live=1;
END;
