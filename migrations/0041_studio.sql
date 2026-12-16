-- D1, migração aditiva. Datas de vigência UTC. Nunca copiar tokens ou históricos de execução.
CREATE TABLE studio_groups(
 id TEXT PRIMARY KEY NOT NULL, assessment_id TEXT NOT NULL, trainer_id TEXT NOT NULL,
 version INTEGER NOT NULL CHECK(version>0), data_json TEXT NOT NULL CHECK(json_valid(data_json)),
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY(assessment_id,trainer_id) REFERENCES assessment_trainers(assessment_id,trainer_id) ON DELETE CASCADE
);
CREATE INDEX studio_groups_scope ON studio_groups(assessment_id,trainer_id);
CREATE TABLE studio_memberships(
 id TEXT PRIMARY KEY NOT NULL, group_id TEXT NOT NULL REFERENCES studio_groups(id) ON DELETE CASCADE,
 athlete_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 is_primary INTEGER NOT NULL CHECK(is_primary IN (0,1)), joined_at TEXT NOT NULL, left_at TEXT
);
CREATE UNIQUE INDEX studio_active_member ON studio_memberships(group_id,athlete_id) WHERE left_at IS NULL;
CREATE INDEX studio_active_athlete ON studio_memberships(athlete_id,left_at);
CREATE TABLE studio_templates(
 id TEXT PRIMARY KEY NOT NULL, assessment_id TEXT NOT NULL, trainer_id TEXT NOT NULL,
 version INTEGER NOT NULL CHECK(version>0), data_json TEXT NOT NULL CHECK(json_valid(data_json)),
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY(assessment_id,trainer_id) REFERENCES assessment_trainers(assessment_id,trainer_id) ON DELETE CASCADE
);
CREATE INDEX studio_templates_scope ON studio_templates(assessment_id,trainer_id);
CREATE TABLE studio_template_versions(
 template_id TEXT NOT NULL REFERENCES studio_templates(id) ON DELETE CASCADE,
 version INTEGER NOT NULL, data_json TEXT NOT NULL CHECK(json_valid(data_json)), created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(template_id,version)
);
CREATE TABLE studio_drafts(
 id TEXT PRIMARY KEY NOT NULL, assessment_id TEXT NOT NULL, trainer_id TEXT NOT NULL,
 version INTEGER NOT NULL CHECK(version>0), data_json TEXT NOT NULL CHECK(json_valid(data_json)),
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY(assessment_id,trainer_id) REFERENCES assessment_trainers(assessment_id,trainer_id) ON DELETE CASCADE
);
CREATE INDEX studio_drafts_scope ON studio_drafts(assessment_id,trainer_id);
CREATE TABLE studio_audit(
 id TEXT PRIMARY KEY NOT NULL, assessment_id TEXT NOT NULL REFERENCES assessments(id) ON DELETE CASCADE,
 trainer_id TEXT REFERENCES users(id) ON DELETE SET NULL,
 action TEXT NOT NULL, entity_id TEXT NOT NULL, version INTEGER NOT NULL,
 valid INTEGER NOT NULL CHECK(valid=1), created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX studio_audit_scope ON studio_audit(assessment_id,trainer_id,created_at);
-- A desvinculação encerra a participação, sem reativação implícita se o atleta voltar.
CREATE TRIGGER studio_close_link AFTER UPDATE OF status ON trainer_athletes
WHEN NEW.status<>'active' BEGIN
 UPDATE studio_memberships SET left_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE athlete_id=NEW.athlete_id AND left_at IS NULL
 AND group_id IN(SELECT id FROM studio_groups WHERE trainer_id=NEW.trainer_id);
END;
CREATE TRIGGER studio_remove_link BEFORE DELETE ON trainer_athletes BEGIN
 UPDATE studio_memberships SET left_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE athlete_id=OLD.athlete_id AND left_at IS NULL
 AND group_id IN(SELECT id FROM studio_groups WHERE trainer_id=OLD.trainer_id);
END;
