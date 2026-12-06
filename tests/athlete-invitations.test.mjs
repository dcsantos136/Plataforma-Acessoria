import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { sha256 } from "../functions/_lib/auth.js";
import { onRequestPost as create, onRequestPatch as edit, onRequestDelete as revoke } from "../functions/api/trainer/athletes.js";
import { onRequestPost as lookup } from "../functions/api/auth/athlete-invitation.js";

test("convites pendentes permitem troca de e-mail e revogação apenas pelo treinador responsável", async t => {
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
  const env = { DB: {
    prepare: sql => ({ bind: (...params) => ({
      first: () => db.prepare(sql).get(...params),
      run: () => ({ meta: db.prepare(sql).run(...params) }),
    }) }),
    batch: statements => statements.map(statement => statement.run()),
  } };
  const call = (handler, actor, body, origin = "http://vetra.test") => handler({ env,
    request: new Request("http://vetra.test/api/trainer/athletes", {
      method: handler === edit ? "PATCH" : handler === revoke ? "DELETE" : "POST",
      headers: { origin, cookie: "vetra_session=" + actor, "content-type":"application/json",
        "CF-Connecting-IP": actor === "coachA" ? "192.0.2.1" : "192.0.2.2" },
      body: JSON.stringify(body)
    })
  });
  const verify = invite => call(lookup, "athlete", {token:invite.inviteUrl.split("#convite=")[1]});
  const initial = await (await call(create,"coachA",{email:"first@example.test"})).json();
  const id = initial.invitation.id;
  const change = {id,email:"athlete@example.test"};
  assert.equal((await call(edit,"coachB",change)).status,409);
  assert.equal((await call(revoke,"coachB",{id})).status,409);
  assert.equal((await call(edit,"athlete",change)).status,403);
  assert.equal((await call(revoke,"coachA",{id},"https://outside.test")).status,403);
  await call(create,"coachA",{email:"other@example.test"});
  assert.equal((await call(edit,"coachA",{id,email:"other@example.test"})).status,409);
  assert.equal((await verify(initial)).status,200);
  const edited = await (await call(edit,"coachA",change)).json();
  assert.equal((await verify(initial)).status,404);
  assert.equal((await (await verify(edited)).json()).email,change.email);
  assert.equal((await call(edit,"coachA",change)).status,409);
  const resent = await (await call(edit,"coachA",edited.invitation)).json();
  assert.equal((await verify(edited)).status,404);
  assert.equal((await verify(resent)).status,200);
  assert.equal((await call(revoke,"coachA",resent.invitation)).status,200);
  assert.equal((await verify(resent)).status,404);
  const accepted = await (await call(create,"coachA",{email:"accepted@example.test"})).json();
  db.prepare("UPDATE athlete_invitations SET status='accepted' WHERE id=?").run(accepted.invitation.id);
  assert.equal((await call(revoke,"coachA",accepted.invitation)).status,409);
  assert.equal((await call(edit,"coachA",accepted.invitation)).status,409);
  const expired = await (await call(create,"coachA",{email:"expired@example.test"})).json();
  db.prepare("UPDATE athlete_invitations SET expires_at='2000-01-01' WHERE id=?").run(expired.invitation.id);
  assert.equal((await call(edit,"coachA",expired.invitation)).status,409);
  assert.equal((await call(revoke,"coachA",expired.invitation)).status,409);
});
