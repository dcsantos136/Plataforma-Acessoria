import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { summarizePerformance, loadAthletePerformance } from "../functions/_lib/athlete-performance.js";
import { validateInsight } from "../functions/api/athlete/daily-insight.js";
import { onRequestPost as dailyInsight } from "../functions/api/athlete/daily-insight.js";
import { sha256 } from "../functions/_lib/auth.js";

const today = "2026-12-13";
const row = (id, date, outcome = "unrecorded", distance = null, duration = null, effort = null) =>
  ({ id, source: "workout", date, title: id, modality: "Corrida", outcome, actualDistanceKm: distance, actualDurationMinutes: duration, effort, updatedAt: date });

test("progresso, consistência, medidas realizadas e semanas usam somente registros próprios", () => {
  const rows = [row("done", "2026-12-08", "completed", 5, 30, 4), row("missed", "2026-12-09", "missed"),
    row("pending", "2026-12-10"), row("future", "2026-12-13"), row("partial", "2026-12-12", "partial", 2, 15, 5)];
  const result = summarizePerformance(rows, today);
  assert.equal(result.week.total, 5);
  assert.equal(result.week.completed, 1);
  assert.equal(result.week.progressPercent, 20);
  assert.equal(result.week.missed, 1);
  assert.equal(result.distance.value, 7);
  assert.equal(result.duration.value, 45);
  assert.equal(result.effort.value, 4.5);
  assert.equal(result.week.unrecorded, 1);
  assert.equal(result.scenario, "workout_today");
  assert.equal(result.weeks[3].inProgress, false);
});

test("seis cenários distinguem execução, plano, descanso, retomada, falta de plano e início", () => {
  assert.equal(summarizePerformance([row("a", today, "completed")], today).scenario, "workout_completed");
  assert.equal(summarizePerformance([row("a", today)], today).scenario, "workout_today");
  assert.equal(summarizePerformance([row("a", "2026-12-14")], today).scenario, "rest_day");
  assert.equal(summarizePerformance([row("a", "2026-12-08", "missed"), row("b", "2026-12-09", "missed")], today).scenario, "low_consistency");
  assert.equal(summarizePerformance([row("a", "2026-12-08", "completed")], today).scenario, "no_workout");
  assert.equal(summarizePerformance([], today).scenario, "new_athlete");
});

test("insight rejeita cenário, ação, fontes e métricas inventadas", () => {
  const context = { scenario: "workout_today", sources: [{ id: "a" }] };
  const base = { scenario: "workout_today", action: "VIEW_TODAY_WORKOUT", title: "Seu treino de hoje", message: "Há uma sessão publicada para hoje. Confira a prescrição do seu treinador e, depois de treinar, registre como foi a execução. Assim, você poderá acompanhar sua rotina com dados reais e conversar sobre o treino se precisar.", sources: ["a"] };
  assert.ok(validateInsight(base, context));
  assert.equal(validateInsight({ ...base, scenario: "workout_completed" }, context), null);
  assert.equal(validateInsight({ ...base, action: "CHANGE_TRAINING" }, context), null);
  assert.equal(validateInsight({ ...base, sources: ["another"] }, context), null);
  assert.equal(validateInsight({ ...base, message: base.message + " Você correu 50 km." }, context), null);
});

test("consulta SQL usa vínculo ativo e ignora prescrição como execução", async t => {
  const db = new DatabaseSync(":memory:"); t.after(() => db.close());
  const root = new URL("../", import.meta.url);
  const migrations = ["api/migrations/0001_create_users.sql", ...readdirSync(new URL("migrations/", root)).filter(name => name.endsWith(".sql") && !name.startsWith("0012_")).sort().map(name => "migrations/" + name)];
  for (const path of migrations) db.exec(readFileSync(new URL(path, root), "utf8"));
  const insert = db.prepare("INSERT INTO users(id,name,email,email_normalized,role,password_salt,password_hash,terms_accepted_at) VALUES (?,?,?,?,?,'','','')");
  for (const [id, role] of [["coach", "treinador(a)"], ["athlete", "atleta"], ["other", "atleta"]]) insert.run(id, id, id + "@example.test", id + "@example.test", role);
  db.prepare("INSERT INTO trainer_athletes(trainer_id,athlete_id,status) VALUES('coach','athlete','active')").run();
  db.prepare("INSERT INTO workouts(id,trainer_id,athlete_id,workout_date,title,duration_minutes,distance_km,status) VALUES('planned','coach','athlete',?,'Corrida leve',40,8,'released')").run(today);
  db.prepare("INSERT INTO workouts(id,trainer_id,athlete_id,workout_date,title,duration_minutes,distance_km,status) VALUES('other-workout','coach','other',?,'Outro',40,8,'completed')").run(today);
  const env = { DB: { prepare: sql => ({ bind: (...params) => ({
    first: async () => db.prepare(sql).get(...params),
    all: async () => ({ results: db.prepare(sql).all(...params) }),
    run: async () => ({ meta: db.prepare(sql).run(...params) }),
  }) }) } };
  const result = await loadAthletePerformance(env, { user_id: "athlete", name: "Atleta" }, today);
  assert.equal(result.week.total, 1);
  assert.equal(result.distance.value, null);
  assert.equal(result.duration.value, null);
  assert.equal(result.week.completed, 0);
  assert.deepEqual(result.sources.map(source => source.id), ["planned"]);
});

test("insight diário usa Gemini uma vez por contexto e revogação apaga o cache", async t => {
  const db = new DatabaseSync(":memory:"); t.after(() => db.close());
  const root = new URL("../", import.meta.url);
  const migrations = ["api/migrations/0001_create_users.sql", ...readdirSync(new URL("migrations/", root)).filter(name => name.endsWith(".sql") && !name.startsWith("0012_")).sort().map(name => "migrations/" + name)];
  for (const path of migrations) db.exec(readFileSync(new URL(path, root), "utf8"));
  db.prepare("INSERT INTO users(id,name,email,email_normalized,role,password_salt,password_hash,terms_accepted_at) VALUES('athlete','Teste','teste@example.test','teste@example.test','atleta','','','')").run();
  db.prepare("INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,'athlete','2099-01-01T00:00:00Z')").run(await sha256("athlete"));
  db.prepare("UPDATE athlete_profiles SET assistant_context_consent_at='2026-12-01T00:00:00Z' WHERE user_id='athlete'").run();
  const env = { DB: { prepare: sql => ({ bind: (...params) => ({
    first: async () => db.prepare(sql).get(...params),
    all: async () => ({ results: db.prepare(sql).all(...params) }),
    run: async () => ({ meta: db.prepare(sql).run(...params) }),
  }) }) }, ASSISTANT_PERSONAL_CONTEXT_ENABLED: "true", GEMINI_DATA_TIER: "paid", GEMINI_API_KEY: "test" };
  const previousFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async (_, options) => {
    const prompt = JSON.parse(JSON.parse(options.body).contents[0].parts[0].text);
    assert.equal(prompt.action, "COMPLETE_PROFILE");
    calls++; return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ scenario: "new_athlete", action: "COMPLETE_PROFILE", title: "Vamos começar sua jornada", message: "Ainda não há treinos publicados nem registros suficientes para analisar sua evolução. Conforme você concluir e registrar suas sessões, poderei ajudar a entender sua rotina com informações reais. Comece completando seu perfil e mantenha contato com seu treinador.", sources: [] }) }] } }], usageMetadata: { promptTokenCount: 100, candidatesTokenCount: 80 } }), { status: 200 }); };
  t.after(() => { globalThis.fetch = previousFetch; });
  const request = () => new Request("https://vetrafit.com.br/api/athlete/daily-insight", { method: "POST", headers: { origin: "https://vetrafit.com.br", cookie: "__Host-vetra_session=athlete", "content-type": "application/json" }, body: "{}" });
  db.exec("ALTER TABLE athlete_daily_insights RENAME TO temporarily_missing");
  const unavailable = await dailyInsight({ request: request(), env });
  assert.equal(unavailable.status, 503);
  assert.equal((await unavailable.json()).status, "error");
  assert.equal(calls, 0);
  db.exec("ALTER TABLE temporarily_missing RENAME TO athlete_daily_insights");
  const first = await (await dailyInsight({ request: request(), env })).json();
  assert.equal(first.status, "ready", JSON.stringify(first));
  assert.equal(first.cached, false);
  const second = await (await dailyInsight({ request: request(), env })).json();
  assert.equal(second.cached, true);
  assert.equal(calls, 1);
  db.exec("UPDATE athlete_daily_insights SET status='error',content_json=NULL");
  const recentFailure = await (await dailyInsight({ request: request(), env })).json();
  assert.equal(recentFailure.status, "error");
  assert.equal(calls, 1);
  db.exec("UPDATE athlete_daily_insights SET updated_at='2000-01-01T00:00:00Z'");
  db.exec("UPDATE vito_calls SET started=started-90000");
  const recovered = await (await dailyInsight({ request: request(), env })).json();
  assert.equal(recovered.status, "ready");
  assert.equal(calls, 2);
  db.prepare("UPDATE athlete_profiles SET assistant_context_consent_at=NULL WHERE user_id='athlete'").run();
  const revoked = await (await dailyInsight({ request: request(), env })).json();
  assert.equal(revoked.status, "consent_required");
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM athlete_daily_insights").get().n, 0);
});

test("painel aceita nova tentativa depois de HTML ou JSON incompleto sem expor o erro", async () => {
  const { runInNewContext } = await import("node:vm");
  const window = {}, body = { querySelector: () => button }, vote = { querySelectorAll: () => [] };
  const button = { addEventListener: (_, fn) => { button.click = fn; } };
  const box = { querySelectorAll: () => [], querySelector: key => key === "#performance-insight-body" ? body : key === "#performance-vote" ? vote : button };
  const responses = [
    new Response("<!DOCTYPE html>", { headers: { "content-type": "text/html" } }),
    new Response("{", { headers: { "content-type": "application/json" } }),
    Response.json({ status: "ready", id: "id", insight: { title: "Sua jornada", focus: "Hoje", message: "Tudo pronto" } })
  ];
  runInNewContext(readFileSync(new URL("../assets/athlete-performance.js", import.meta.url), "utf8"), { window, fetch: async () => responses.shift() });
  window.renderAthletePerformance(box, { ...summarizePerformance([], today), today, firstName: "Teste", insightAllowed: true }, () => {});
  await new Promise(resolve => setImmediate(resolve));
  for (let i = 0; i < 2; i++) {
    assert.match(body.innerHTML, /Tentar novamente/);
    assert.doesNotMatch(body.innerHTML, /Unexpected|DOCTYPE|JSON|SyntaxError/i);
    await button.click();
  }
  assert.match(body.innerHTML, /Sua jornada/);
});
