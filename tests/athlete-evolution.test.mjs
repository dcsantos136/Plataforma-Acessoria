import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { sha256 } from "../functions/_lib/auth.js";
import { onRequestGet } from "../functions/api/athlete/workouts.js";

test("evolução do atleta em duas janelas encerradas", async t => {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  const base = new URL("../", import.meta.url);
  const migrations = ["api/migrations/0001_create_users.sql", ...readdirSync(new URL("migrations/", base))
    .filter(name => name.endsWith(".sql") && !name.startsWith("0012_")).sort()
    .map(name => "migrations/" + name)];
  for (const path of migrations) db.exec(readFileSync(new URL(path, base), "utf8"));

  const addUser = db.prepare("INSERT INTO users(id,name,email,email_normalized,role,password_salt,password_hash,terms_accepted_at) VALUES (?,?,?,?,?,'','','')");
  const addSession = db.prepare("INSERT INTO sessions(token_hash,user_id,expires_at) VALUES (?,?,?)");
  for (const [id, role] of [["coachA", "treinador(a)"], ["coachB", "treinador(a)"], ["athlete", "atleta"]]) {
    addUser.run(id, id, id + "@example.test", id + "@example.test", role);
    addSession.run(await sha256(id), id, "2099-01-01T00:00:00Z");
  }
  db.prepare("INSERT INTO trainer_athletes(trainer_id,athlete_id,status) VALUES ('coachA','athlete','active'),('coachB','athlete','active')").run();
  const env = { DB: { prepare: sql => ({ bind: (...params) => ({
    first: async () => db.prepare(sql).get(...params),
    all: async () => ({ results: db.prepare(sql).all(...params) }),
    run: () => ({ meta: db.prepare(sql).run(...params) }),
  }) }) } };
  const get = (actor = "athlete") => onRequestGet({ env, request: new Request(
    "http://vetra.test/api/athlete/workouts?view=evolution&start=2026-12-07",
    { headers: { cookie: "vetra_session=" + actor } }
  ) });
  const read = async () => (await get()).json();
  const add = db.prepare(`INSERT INTO workouts
    (id,trainer_id,athlete_id,workout_date,title,status,execution_outcome,duration_minutes,distance_km)
    VALUES (?,'coachA','athlete',?,?,?,?,90,15)`);
  assert.equal((await get("coachA")).status, 403);
  assert.equal((await read()).current.score, null);
  add.run("rest","2026-12-02","Descanso programado","released",null);
  add.run("draft","2026-12-02","Corrida","planned",null);
  add.run("today","2026-12-07","Corrida","completed","completed");
  add.run("future","2026-12-08","Corrida","released",null);
  for (const id of ["cancel","replaced","other","unknown"]) {
    add.run(id,"2026-12-06","Corrida","released",null);
  }
  db.exec(`UPDATE workouts SET cancelled_at='2026-12-01' WHERE id='cancel';
    UPDATE workouts SET replacement_id='unknown' WHERE id='replaced';
    UPDATE workouts SET athlete_id='coachB' WHERE id='other';`);
  const missing = await read();
  assert.equal(missing.current.total, 1);
  assert.equal(missing.current.unknown, 1);
  assert.equal(missing.current.score, null);
  add.run("part","2026-11-16","Corrida","completed","partial");
  const partial = await read();
  assert.equal(partial.current.score, 0);
  assert.equal(partial.current.partial, 1);
  for (const key of ["minutes","km","effort"]) assert.deepEqual(partial[key], { count:0, value:null });
  for (const date of ["11-09","11-10","11-18","11-23","11-24","12-01","12-06"]) {
    add.run(date,"2026-" + date,"Corrida","completed",null);
  }
  db.exec(`UPDATE workouts SET recorded_duration_minutes=30, recorded_distance_km=3 WHERE id='part';
    INSERT INTO workout_feedback(id,workout_id,athlete_id,body,revision,execution_effort) VALUES
      ('a','part','athlete','',1,10),('b','part','athlete','',2,4),('c','11-09','athlete','',1,8);
    INSERT INTO device_activities(id,user_id,provider,provider_activity_id,title,started_at,
      duration_seconds,distance_meters,linked_workout_id)
      VALUES ('d','athlete','strava','1','Corrida','2026-11-09',1200,2700,'11-09');`);
  const report = await read();
  assert.equal(report.athleteName, "athlete");
  assert.equal(report.records.length, 9);
  assert.ok(report.records.some(record => record.title === "Corrida" && record.outcome === "partial"));
  assert.ok(report.records.some(record => record.outcome === null));
  assert.equal(report.current.score, 78);
  assert.deepEqual(report.weeks.map(week => [week.completed, week.total]), [[2,2],[1,2],[2,2],[2,3]]);
  assert.deepEqual(report.minutes, { count:2, value:50 });
  assert.deepEqual(report.km, { count:2, value:5.7 });
  assert.deepEqual(report.effort, { count:2, value:6 });
  assert.equal(report.change, null);
  for (const date of ["10-12","10-19","10-26","11-02"]) {
    add.run(date,"2026-" + date,"Corrida","completed","completed");
  }
  assert.equal((await read()).change, null);
  db.exec("UPDATE workouts SET status='missed',execution_outcome='missed' WHERE id='unknown'");
  const compared = await read();
  assert.equal(compared.change, -22);
  assert.equal(compared.current.missed, 1);
  assert.equal(compared.current.unknown, 0);
});
