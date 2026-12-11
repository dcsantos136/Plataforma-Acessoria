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
  const trainerName = "Ana & João";
  for (const [id, role] of [["coachA", "treinador(a)"], ["coachB", "treinador(a)"], ["athlete", "atleta"]]) {
    addUser.run(id, id === "coachA" ? trainerName : id, id + "@example.test", id + "@example.test", role);
    addSession.run(await sha256(id), id, "2099-01-01T00:00:00Z");
  }
  const env = { DB: {
    prepare: sql => ({ bind: (...params) => ({
      first: () => db.prepare(sql).get(...params),
      run: () => ({ meta: db.prepare(sql).run(...params) }),
    }) }),
    batch: statements => statements.map(statement => statement.run()),
  }, APP_BASE_URL: "https://vetra.test", RESEND_API_KEY: "test-key", EMAIL_FROM: "Vetra <convites@vetrafit.com.br>" };
  const messages = new Map();
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, options) => {
    assert.equal(String(url), "https://api.resend.com/emails");
    messages.set(options.headers["idempotency-key"], JSON.parse(options.body));
    return Response.json({ id: "invitation-test" });
  };
  t.after(() => { globalThis.fetch = originalFetch; });
  const call = (handler, actor, body, origin = "https://vetra.test") => handler({ env,
    request: new Request("https://vetra.test/api/trainer/athletes", {
      method: handler === edit ? "PATCH" : handler === revoke ? "DELETE" : "POST",
      headers: { origin, cookie: "__Host-vetra_session=" + actor, "content-type":"application/json",
        "CF-Connecting-IP": actor === "coachA" ? "192.0.2.1" : "192.0.2.2" },
      body: JSON.stringify(body)
    })
  });
  const verify = invite => call(lookup, "athlete", {token:invite.inviteUrl.split("#convite=")[1]});
  const assertInvitationEmail = ({ invitation, sent, inviteUrl }) => {
    assert.equal(sent, true);
    const mail = messages.get("athlete-invite-" + invitation.id);
    assert.equal(mail.from, env.EMAIL_FROM);
    assert.deepEqual(mail.to, [invitation.email]);
    assert.equal(mail.subject, trainerName + " convidou você para a Vetra");
    assert.match(mail.html, /mso-hide:all;">Acesse a Vetra para acompanhar os treinos prescritos pelo seu treinador\.<\/div>/);
    assert.match(mail.html, /Ana &amp; João convidou você/);
    assert.deepEqual([...mail.html.matchAll(/href="([^"]+)"[^>]*>([^<]+)<\/a>/g)].map(([, href, label]) => [href, label]),
      [[inviteUrl, "Abrir convite"], [inviteUrl, inviteUrl]]);
    assert.ok(mail.text.includes(`Abrir convite\n${inviteUrl}`));
    const { expires_at } = db.prepare("SELECT expires_at FROM athlete_invitations WHERE id=?").get(invitation.id);
    assert.equal(invitation.expiresAt, expires_at);
    const expiry = new Date(expires_at).toLocaleString("pt-BR", {
      day: "2-digit", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit",
      hourCycle: "h23", timeZone: "America/Sao_Paulo", timeZoneName: "shortOffset",
    });
    for (const body of [mail.html, mail.text]) assert.ok(body.includes(`O convite vence em ${expiry}.`));
  };
  const initial = await (await call(create,"coachA",{email:"first@example.test"})).json();
  assertInvitationEmail(initial);
  const id = initial.invitation.id;
  const change = {id,email:"athlete@example.test"};
  assert.equal((await call(edit,"coachB",change)).status,409);
  assert.equal((await call(revoke,"coachB",{id})).status,409);
  assert.equal((await call(edit,"athlete",change)).status,403);
  assert.equal((await call(revoke,"coachA",{id},"https://outside.test")).status,403);
  await call(create,"coachA",{email:"other@example.test"});
  assert.equal((await call(edit,"coachA",{id,email:"other@example.test"})).status,409);
  assert.equal((await (await verify(initial)).json()).hasAccount,false);
  const edited = await (await call(edit,"coachA",change)).json();
  assertInvitationEmail(edited);
  assert.equal((await verify(initial)).status,404);
  const existingAthlete = await (await verify(edited)).json();
  assert.equal(existingAthlete.email,change.email);
  assert.equal(existingAthlete.hasAccount,true);
  assert.equal((await call(edit,"coachA",change)).status,409);
  const resent = await (await call(edit,"coachA",edited.invitation)).json();
  assertInvitationEmail(resent);
  assert.notEqual(resent.inviteUrl, edited.inviteUrl);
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
