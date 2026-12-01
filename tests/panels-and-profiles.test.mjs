import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { sha256 } from "../functions/_lib/auth.js";
import { panelPeriods, panelToday, shiftPanelDate } from "../functions/_lib/panel.js";
import { onRequestGet as panel } from "../functions/api/panel.js";
import { onRequestGet as athleteProfile } from "../functions/api/trainer/athlete-profile.js";
import { onRequestGet as coaches } from "../functions/api/athlete/coaches.js";
import { onRequestPatch as complete } from "../functions/api/athlete/workouts.js";

test("períodos do painel seguem as datas locais da assessoria", () => {
  const today = panelToday(new Date("2026-12-01T01:59:00Z"));
  assert.equal(today, "2026-11-30");
  assert.deepEqual(panelPeriods(new URLSearchParams(), today), {
    week: { start: "2026-11-30", end: "2026-12-06", current: "2026-11-30" },
    history: { start: "2026-11-23", end: "2026-11-29", current: "2026-11-29" },
  });
  assert.equal(panelPeriods(new URLSearchParams("week=2026-11-29"), today), null);
  assert.equal(panelPeriods(new URLSearchParams("end=2026-02-30"), today), null);
  assert.equal(panelPeriods(new URLSearchParams("end=" + today), today), null);
});

test("protocolos de painel, conclusão e perfis usam registros de execução e vínculos ativos", async t => {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  const base = new URL("../", import.meta.url);
  const migrations = ["api/migrations/0001_create_users.sql", ...readdirSync(new URL("migrations/", base))
    .filter(name => name.endsWith(".sql") && !name.startsWith("0012_")).sort()
    .map(name => "migrations/" + name)];
  for (const path of migrations) db.exec(readFileSync(new URL(path, base), "utf8"));

  const addUser = db.prepare("INSERT INTO users(id,name,email,email_normalized,role,password_salt,password_hash,terms_accepted_at) VALUES (?,?,?,?,?,'','','')");
  const addSession = db.prepare("INSERT INTO sessions(token_hash,user_id,expires_at) VALUES (?,?,?)");
  for (const [id, name, role] of [
    ["coachA", "Carlos", "treinador(a)"], ["coachB", "Raquel", "treinador(a)"], ["coachC", "Beatriz", "treinador(a)"],
    ["ana", "Ana", "atleta"], ["bruno", "Bruno", "atleta"], ["clara", "Clara", "atleta"], ["davi", "Davi", "atleta"],
  ]) {
    addUser.run(id, name, id + "@example.test", id + "@example.test", role);
    addSession.run(await sha256(id), id, "2099-01-01T00:00:00Z");
  }
  db.exec(`INSERT INTO trainer_athletes(trainer_id,athlete_id,status) VALUES
    ('coachA','ana','active'),('coachA','bruno','active'),('coachA','clara','inactive'),
    ('coachB','ana','active'),('coachC','ana','pending');
    UPDATE athlete_profiles SET birth_date='1990-02-02',training_goal='10 km',training_group='Manhã',
      weight_kg=65,health_notes='privado' WHERE user_id IN ('ana','bruno');
    UPDATE athlete_profiles SET health_data_consent_at='2026-01-01' WHERE user_id='ana';
    UPDATE coach_profiles SET organization='Nome anterior',specialty='Corrida',bio='Treinador' WHERE user_id='coachA';
    INSERT INTO assessments(id,name,owner_user_id) VALUES ('team','Horizonte','coachA');
    INSERT INTO assessment_trainers(assessment_id,trainer_id,member_role,status) VALUES ('team','coachA','owner','active');`);

  const today = panelToday(), yesterday = shiftPanelDate(today, -1);
  const { week } = panelPeriods(new URLSearchParams(), today);
  const addWorkout = db.prepare(`INSERT INTO workouts
    (id,trainer_id,athlete_id,workout_date,title,status,duration_minutes,distance_km) VALUES (?,?,?,?,?,?,70,20)`);
  const manualId = "68fe1fb9-8941-4c51-b657-fb531ef23066";
  const emptyId = "d8aad069-e81a-438f-9ed5-dcc5c2089ab8";
  for (const [id, coach, athlete, day, status] of [
    [manualId, "coachA", "ana", yesterday, "released"], [emptyId, "coachA", "ana", yesterday, "released"],
    ["strava", "coachA", "ana", yesterday, "completed"], ["old", "coachA", "bruno", yesterday, "completed"],
    ["inactive", "coachA", "clara", yesterday, "completed"], ["other", "coachB", "ana", yesterday, "completed"],
    ["draft", "coachA", "ana", week.start, "planned"], ["next", "coachA", "ana", today, "released"],
    ["today", "coachA", "ana", today, "completed"], ["too-old", "coachA", "ana", shiftPanelDate(today, -8), "completed"],
  ]) addWorkout.run(id, coach, athlete, day, id, status);
  db.exec(`INSERT INTO device_activities(id,user_id,provider,provider_activity_id,title,started_at,
    duration_seconds,distance_meters,linked_workout_id) VALUES
    ('a','ana','strava','1','Corrida','2026-01-01',1890,4301,'strava'),
    ('b','bruno','strava','2','Corrida','2026-01-01',2150,9321,'strava');`);

  const env = { DB: { prepare: sql => ({ bind: (...params) => ({
    first: async () => db.prepare(sql).get(...params),
    all: async () => ({ results: db.prepare(sql).all(...params) }),
    run: async () => ({ meta: db.prepare(sql).run(...params) }),
  }) }) } };
  const call = (fn, actor, params = "", body) => fn({
    request: new Request("http://vetra.test/?" + params, body ? {
      method: "PATCH", headers: { cookie: "vetra_session=" + actor, origin: "http://vetra.test", "content-type": "application/json" },
      body: JSON.stringify(body),
    } : { headers: actor ? { cookie: "vetra_session=" + actor } : {} }),
    env,
  });
  assert.equal((await call(complete, "bruno", "", { id: manualId, action: "complete", distanceKm: 0 })).status, 404);
  assert.equal((await call(complete, "ana", "", { id: manualId, action: "complete", durationMinutes: 25, distanceKm: 0 })).status, 200);
  assert.equal((await call(complete, "ana", "", { id: emptyId, action: "complete" })).status, 200);
  assert.equal((await call(complete, "ana", "", { id: manualId, action: "complete" })).status, 404);

  assert.equal((await call(panel, null)).status, 401);
  const response = await call(panel, "coachA");
  assert.equal(response.headers.get("cache-control"), "no-store");
  const all = await response.json();
  assert.deepEqual(all.athletes.map(row => row.id), ["ana", "bruno"]);
  assert.equal(all.athletes[1].training_group, null);
  assert(all.week.some(row => row.id === "draft"));
  assert.equal(all.history.find(row => row.id === emptyId).distance_km, null);
  assert.equal(all.history.find(row => row.id === manualId).distance_km, 0);
  assert.deepEqual(all.execution, { completed: 4, duration: { total: 56.5, measured: 2 }, distance: { total: 4.301, measured: 2 } });
  const filtered = await (await call(panel, "coachA", "athlete=bruno")).json();
  assert.deepEqual(filtered.history.map(row => row.id), ["old"]);
  assert.deepEqual(filtered.execution.distance, { total: null, measured: 0 });
  assert.equal((await (await call(panel, "coachA", "athlete=clara")).json()).history.length, 0);
  const own = await (await call(panel, "ana", "athlete=bruno")).json();
  assert(!own.week.some(row => row.id === "draft"));
  assert.equal(own.history.length, 4);
  assert(own.history.every(row => row.athlete_id === "ana"));

  const shared = await (await call(athleteProfile, "coachA", "id=ana")).json();
  assert.equal(shared.profile.training_goal, "10 km");
  assert(Number.isInteger(shared.profile.age));
  assert.equal(shared.profile.training_group, "Manhã");
  assert.equal(shared.next.id, "next");
  for (const privateField of ["birth_date", "weight_kg", "health_notes", "email"]) assert(!(privateField in shared.profile));
  const limited = await (await call(athleteProfile, "coachA", "id=bruno")).json();
  assert.equal(limited.profile.shared, 0);
  assert.equal(limited.profile.training_goal, null);
  assert.equal(limited.profile.age, null);
  assert.equal(limited.profile.linked_at, null);
  assert(!("recent" in limited));
  assert.equal((await call(athleteProfile, "coachA", "id=clara")).status, 404);
  assert.equal((await call(athleteProfile, "ana", "id=bruno")).status, 403);
  const linked = await (await call(coaches, "ana")).json();
  assert.deepEqual(linked.coaches.map(row => row.id), ["coachA", "coachB"]);
  assert.equal(linked.coaches[0].organization, "Horizonte");
  assert(!("email" in linked.coaches[0]));
  assert.deepEqual(await (await call(coaches, "davi")).json(), { coaches: [] });
});
