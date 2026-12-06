import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { sha256 } from "../functions/_lib/auth.js";
import { onRequestGet } from "../functions/api/trainer/workouts.js";

test("agenda entrega só a carteira ativa do treinador e preserva a consulta anterior", async t => {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  for (const path of ["api/migrations/0001_create_users.sql", "migrations/0002_auth_and_trainer.sql", "migrations/0003_role_profiles.sql", "migrations/0010_gender.sql", "migrations/0014_prescribed_workout_measures.sql", "migrations/0018_execution_report.sql", "migrations/0019_execution_revisions.sql", "migrations/0022_athlete_weekly_availability.sql", "migrations/0024_running_assessment_planner.sql"]) {
    db.exec(readFileSync(new URL("../" + path, import.meta.url), "utf8"));
  }

  const user = db.prepare("INSERT INTO users(id,name,email,email_normalized,role,password_salt,password_hash,terms_accepted_at) VALUES (?,?,?,?,?,'','','')");
  for (const [id, name, role] of [
    ["coach", "Treinador A", "treinador(a)"], ["external", "Treinador B", "treinador(a)"],
    ["active", "Ana", "atleta"], ["inactive", "Bruno", "atleta"], ["nearby", "Clara", "atleta"],
  ]) user.run(id, name, id + "@example.test", id + "@example.test", role);

  db.exec("INSERT INTO trainer_athletes(trainer_id,athlete_id,status) VALUES ('coach','active','active'),('coach','inactive','inactive'),('external','nearby','active')");
  db.exec("INSERT INTO workouts(id,trainer_id,athlete_id,workout_date,title,prescription,status) VALUES ('visible','coach','active','2026-12-02','Rodagem','Manter ritmo leve','planned'),('hidden','coach','inactive','2026-12-02','Sessão anterior','','released'),('external','external','nearby','2026-12-02','Sessão externa','','released'),('next','coach','active','2026-12-07','Próxima semana','','released')");
  const addSession = db.prepare("INSERT INTO sessions(token_hash,user_id,expires_at) VALUES (?,?,?)");
  for (const id of ["coach", "active"]) addSession.run(await sha256(id), id, "2099-12-01T00:00:00.000Z");

  const env = { DB: { prepare: sql => ({ bind: (...params) => ({
    first: async () => db.prepare(sql).get(...params),
    all: async () => ({ results: db.prepare(sql).all(...params) }),
  }) }) } };
  const get = (session, options = "") => onRequestGet({
    request: new Request("http://vetra.test/api/trainer/workouts?start=2026-11-30" + options,
      { headers: { cookie: "vetra_session=" + session } }),
    env,
  });

  const response = await get("coach", "&view=agenda&trainerId=external&athleteId=nearby");
  assert.equal(response.status, 200);
  const agenda = await response.json();
  assert.deepEqual(agenda.athletes, [{ id: "active", name: "Ana", weekly_availability: "[]" }]);
  assert.deepEqual(agenda.workouts.map(workout => workout.id), ["visible"]);
  assert.equal(agenda.workouts[0].prescription, "Manter ritmo leve");
  assert.equal(agenda.workouts[0].status, "planned");
  const existing = await (await get("coach")).json();
  assert.deepEqual(existing.workouts.map(workout => workout.id), ["visible", "hidden"]);
  assert.equal((await get("active", "&view=agenda")).status, 403);
});
