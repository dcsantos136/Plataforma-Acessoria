import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { sha256 } from "../functions/_lib/auth.js";
import { onRequestGet as getAvailability, onRequestPatch as saveAvailability } from "../functions/api/athlete/availability.js";
import { onRequestGet as trainerAthletes } from "../functions/api/trainer/athletes.js";

test("disponibilidade semanal persiste e só fica visível a treinadores vinculados", async t => {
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
  const request = (actor, method = "GET", body) => new Request("http://vetra.test/api/athlete/availability", {
    method,
    headers: { ...(actor ? { cookie: "vetra_session=" + actor } : {}), ...(body ? { origin: "http://vetra.test", "content-type": "application/json" } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const call = (fn, actor, method, body) => fn({ request: request(actor, method, body), env });
  assert.equal((await call(getAvailability, null)).status, 401);
  assert.equal((await call(getAvailability, "coachA")).status, 403);
  assert.equal((await call(saveAvailability, "athlete", "PATCH", { days: [1, 8] })).status, 400);
  assert.equal((await call(saveAvailability, "athlete", "PATCH", { days: [1, 1] })).status, 400);
  assert.equal((await call(saveAvailability, "athlete", "PATCH", { days: [5, 1, 3] })).status, 200);
  assert.deepEqual((await (await call(getAvailability, "athlete")).json()).days, [1, 3, 5]);

  const linked = await (await trainerAthletes({ request: new Request("http://vetra.test/api/trainer/athletes", {
    headers: { cookie: "vetra_session=coachA" },
  }), env })).json();
  assert.deepEqual(JSON.parse(linked.athletes[0].weekly_availability), [1, 3, 5]);
  const secondCoach = await (await trainerAthletes({ request: new Request("http://vetra.test/api/trainer/athletes", {
    headers: { cookie: "vetra_session=coachB" },
  }), env })).json();
  assert.deepEqual(JSON.parse(secondCoach.athletes[0].weekly_availability), [1, 3, 5]);
  db.prepare("UPDATE trainer_athletes SET status='inactive' WHERE trainer_id='coachB'").run();
  const inactive = await (await trainerAthletes({ request: new Request("http://vetra.test/api/trainer/athletes", {
    headers: { cookie: "vetra_session=coachB" },
  }), env })).json();
  assert.equal(inactive.athletes[0].weekly_availability, null);

  assert.equal((await call(saveAvailability, "athlete", "PATCH", { days: [] })).status, 200);
  assert.deepEqual((await (await call(getAvailability, "athlete")).json()).days, []);
  assert.deepEqual(JSON.parse((await (await trainerAthletes({ request: new Request("http://vetra.test/api/trainer/athletes", {
    headers: { cookie: "vetra_session=coachA" },
  }), env })).json()).athletes[0].weekly_availability), []);
});
