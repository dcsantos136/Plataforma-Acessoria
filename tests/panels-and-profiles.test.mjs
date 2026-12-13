import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { sha256 } from "../functions/_lib/auth.js";
import { panelPeriods, panelToday, shiftPanelDate } from "../functions/_lib/panel.js";
import { onRequestGet as panel } from "../functions/api/panel.js";
import { onRequestGet as athleteProfile } from "../functions/api/trainer/athlete-profile.js";
import { onRequestGet as athleteRoster } from "../functions/api/trainer/athletes.js";
import { onRequestGet as coaches, onRequestPatch as setCoach } from "../functions/api/athlete/coaches.js";
import { onRequestPatch as setLevel } from "../functions/api/trainer/athlete-level.js";
import { onRequestGet as workoutDetail } from "../functions/api/workout-detail.js";
import { onRequestGet as records } from "../functions/api/records.js";
import { onRequestPost as changeWorkout } from "../functions/api/trainer/workout-changes.js";
import { onRequestPatch as release } from "../functions/api/trainer/workouts.js";
import { onRequestGet as athleteFeedback } from "../functions/api/athlete/feedback.js";
import { onRequestGet as trainerFeedback, onRequestPost as sendReply } from "../functions/api/trainer/feedback.js";
import { onRequestPatch as complete } from "../functions/api/athlete/workouts.js";

test("períodos do painel seguem as datas locais da assessoria", () => {
  const today = panelToday(new Date("2026-12-01T01:59:00Z"));
  assert.equal(today, "2026-11-30");
  assert.deepEqual(panelPeriods(new URLSearchParams(), today), {
    week: { start: "2026-11-30", end: "2026-12-06", current: "2026-11-30" },
    routine: { start: today, end: shiftPanelDate(today, 6), current: today },
    history: { start: "2026-11-23", end: "2026-11-29", current: "2026-11-29" },
  });
  assert.deepEqual(panelPeriods(new URLSearchParams("routineDate=2026-12-02"), today).routine,
    { start: "2026-12-02", end: "2026-12-08", current: today });
  assert.equal(panelPeriods(new URLSearchParams("week=2026-11-29"), today), null);
  assert.equal(panelPeriods(new URLSearchParams("routineDate=2026-02-30"), today), null);
  assert.equal(panelPeriods(new URLSearchParams("end=2026-02-30"), today), null);
  assert.equal(panelPeriods(new URLSearchParams("end=" + today), today), null);
});

test("card Treinos na rotina usa hoje e os seis dias seguintes", () => {
  const app=readFileSync(new URL("../app.js",import.meta.url),"utf8");
  assert.match(app,/panelStat\("routine", data\.routine\.length\)/);
  assert.match(app,/key === "routine" \? data\.routine : weekly \? data\.week/);
});

test("painéis simplificados preservam o acesso aos detalhes sem datas nos indicadores", () => {
  const app=readFileSync(new URL("../app.js",import.meta.url),"utf8");
  const cards=app.slice(app.indexOf("function panelCards("),app.indexOf("\n}",app.indexOf("function panelCards(")));
  assert.doesNotMatch(cards,/panelRange|data\.periods/);
  assert.doesNotMatch(app,/athleteActionQueue|next-actions-card|<h2>(Próximas ações|Atalhos|Acessos rápidos)<\/h2>/);
  assert.match(app,/panelLink\("indicator", \{ metric: key \}\)/);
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
    INSERT INTO assessment_trainers(assessment_id,trainer_id,member_role,status) VALUES
      ('team','coachA','owner','active'),('team','coachB','trainer','active');
    INSERT INTO assessments(id,name,owner_user_id) VALUES ('other-team','Outra','coachC');
    INSERT INTO assessment_trainers(assessment_id,trainer_id,member_role,status) VALUES ('other-team','coachC','owner','active');
    INSERT INTO trainer_athletes(trainer_id,athlete_id,status) VALUES ('coachC','clara','active');
`);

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
  addWorkout.run("routine-last", "coachA", "ana", shiftPanelDate(today,6), "Último dia da rotina", "released");
  addWorkout.run("routine-next", "coachA", "ana", shiftPanelDate(today,7), "Fora da rotina", "released");
  db.exec(`INSERT INTO device_activities(id,user_id,provider,provider_activity_id,title,started_at,
    duration_seconds,distance_meters,linked_workout_id) VALUES
    ('a','ana','strava','1','Corrida','2026-01-01',1890,4301,'strava'),
    ('b','bruno','strava','2','Corrida','2026-01-01',2150,9321,'strava');`);

  const env = { DB: { batch: async statements => statements.map(statement => statement.run()),
    prepare: sql => ({ bind: (...params) => ({
    first: async () => db.prepare(sql).get(...params),
    all: async () => ({ results: db.prepare(sql).all(...params) }),
    run: () => ({ meta: db.prepare(sql).run(...params) }),
  }) }) } };
  const call = (fn, actor, params = "", body) => fn({
    request: new Request("http://vetra.test/?" + params, body ? {
      method: fn === sendReply || fn === changeWorkout ? "POST" : "PATCH", headers: { cookie: "vetra_session=" + actor, origin: "http://vetra.test", "content-type": "application/json" },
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
  const athletePanel=await (await call(panel,"ana")).json();
  assert.deepEqual(athletePanel.periods.routine,{start:today,end:shiftPanelDate(today,6),current:today});
  assert.deepEqual(athletePanel.routine.map(row=>row.id),["next","today","routine-last"]);
  assert(!athletePanel.routine.some(row=>["manualId","routine-next"].includes(row.id)));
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
  assert.equal(shared.profile.training_group, "Manhã");
  assert.deepEqual(Object.keys(shared.profile).sort(), ["has_photo","id","link_status","name","shared","trainer_name","training_goal","training_group","watch_model"].sort());
  assert.equal(shared.period.days, 7);
  assert.equal(shared.weekPeriod.start, week.start);
  assert(shared.week.every(row => row.athlete_id === "ana" && ["planned","released","completed","missed"].includes(row.status)));
  assert(shared.week.some(row => row.id === "draft"));
  assert(!shared.week.some(row => ["other","inactive"].includes(row.id)));
  assert.equal(shared.lastRecord.id, "today");
  for (const privateField of ["birth_date","weight_kg","health_notes","email","age","training_level","primary_modality"]) {
    assert(!(privateField in shared.profile));
  }
  assert.equal(shared.next.id, "next");
  const month = await (await call(athleteProfile, "coachA", "id=ana&days=30")).json();
  assert.equal(month.period.days, 30);
  assert.equal(month.period.end, today);
  assert.equal((await call(athleteProfile, "coachA", "id=ana&days=14")).status, 400);
  const limited = await (await call(athleteProfile, "coachA", "id=bruno")).json();
  assert.equal(limited.profile.shared, 0);
  assert.equal(limited.profile.training_goal, null);
  assert.equal(limited.profile.training_group, null);
  assert(limited.recent && Array.isArray(limited.week));
  addUser.run("dora","Dora","dora@example.test","dora@example.test","atleta");
  addSession.run(await sha256("dora"),"dora","2099-01-01T00:00:00Z");
  db.prepare("INSERT INTO trainer_athletes(trainer_id,athlete_id,status) VALUES ('coachA','dora','active')").run();
  const noActivity = await (await call(athleteProfile,"coachA","id=dora")).json();
  assert.equal(noActivity.profile.training_goal,null);
  assert.equal(noActivity.eligible,0);
  assert.equal(noActivity.recent.completed,0);
  assert.equal(noActivity.lastRecord,null);
  assert.equal(noActivity.next,null);
  assert.deepEqual(noActivity.week,[]);
  assert.equal((await call(athleteProfile, "coachA", "id=clara")).status, 404);
  const managedRoster=await (await call(athleteRoster,"coachA","view=roster&assessmentId=team")).json();
  assert.equal(managedRoster.assessment.name,"Horizonte");
  assert(managedRoster.athletes.some(person=>person.id==="ana"&&person.trainer_name==="Carlos"));
  assert(!managedRoster.athletes.some(person=>person.id==="clara"&&person.status==="active"));
  const managerProfile=await (await call(athleteProfile,"coachA","id=ana&assessmentId=team")).json();
  assert.equal(managerProfile.profile.trainer_name,"Carlos");
  assert.equal((await call(athleteProfile,"coachA","id=clara&assessmentId=team")).status,404);
  const coachRoster=await (await call(athleteRoster,"coachB","view=roster&assessmentId=team")).json();
  assert(coachRoster.athletes.every(person=>person.trainer_id==="coachB"));
  assert.equal((await call(athleteProfile,"coachB","id=bruno&assessmentId=team")).status,404);
  assert.equal((await call(athleteProfile, "ana", "id=bruno")).status, 403);
  const linked = await (await call(coaches, "ana")).json();
  assert.deepEqual(linked.coaches.map(row => row.id), ["coachA", "coachB"]);
  assert.equal(linked.coaches[0].organization, "Horizonte");
  assert(!("email" in linked.coaches[0]));
  assert.deepEqual(await (await call(coaches, "davi")).json(), { coaches: [] });

  assert.equal((await call(workoutDetail, "ana", "id=draft")).status, 404);
  assert.equal((await call(workoutDetail, "coachA", "id=inactive")).status, 404);
  assert.equal((await call(workoutDetail, "coachB", "id=" + manualId)).status, 404);
  db.prepare("UPDATE workout_feedback SET body=?,effort=6 WHERE workout_id=?")
    .run("Relato de execução",manualId);
  db.prepare("INSERT INTO workout_coach_replies(feedback_id,trainer_id,body) SELECT id,'coachA',? FROM workout_feedback WHERE workout_id=?")
    .run("Retorno do treinador",manualId);
  const detail = await (await call(workoutDetail, "coachA", "id=" + manualId)).json();
  assert.equal(detail.workout.prescribed_duration,70);
  assert.equal(detail.workout.prescribed_distance,20);
  assert.equal(detail.workout.recorded_duration,25);
  assert.equal(detail.workout.recorded_distance,0);
  assert.equal(detail.workout.athlete_comment,"Relato de execução");
  assert.equal(detail.workout.coach_reply,"Retorno do treinador");
  assert.equal((await (await call(workoutDetail, "ana", "id=strava")).json()).workout.recorded_distance,4.301);
  assert.equal((await (await call(workoutDetail, "ana", "id=strava")).json()).workout.prescribed_distance,null);

  const partial = "e7e131c7-2cdf-4ece-96dc-4df2eb0c3c3e";
  const missed = "9876c2f6-47be-4780-b92f-19029b6761f1";
  addWorkout.run(partial,"coachA","ana",yesterday,"Parcial","released");
  addWorkout.run(missed,"coachA","ana",yesterday,"Ausência","released");
  assert.equal((await call(complete, "ana", "", { id:partial, action:"complete", outcome:"partial", durationMinutes:15 })).status,200);
  assert.equal((await call(complete, "ana", "", { id:missed, action:"complete", outcome:"missed", durationMinutes:90 })).status,200);
  const updated = await (await call(panel, "coachA")).json();
  assert.equal(updated.execution.completed,4);
  assert.equal(updated.execution.duration.total,71.5);
  assert.equal(updated.history.find(row => row.id === partial).execution_outcome,"partial");
  assert(!updated.history.some(row => row.id === missed));
  const absence = (await (await call(workoutDetail, "ana", "id=" + missed)).json()).workout;
  assert.equal(absence.status,"missed");
  assert.equal(absence.recorded_duration,null);
  assert.equal(absence.prescribed_duration,70);

  addWorkout.run("late","coachA","ana",shiftPanelDate(today,-3),"Prazo encerrado","released");
  addWorkout.run("not-late","coachA","ana",shiftPanelDate(today,-2),"Prazo aberto","released");
  const entries = (await (await call(records, "coachA")).json()).workouts;
  assert(entries.some(row => row.id === "late"));
  assert(entries.some(row => row.id === manualId && row.has_reply));
  assert(entries.some(row => row.id === missed && row.status === "missed"));
  assert(!entries.some(row => ["not-late","inactive","other"].includes(row.id)));

  const draftInWeek = "ee038ca1-4a8f-4729-ac14-7bfa011d4cc3";
  const unrelatedDraft = "526df130-f7c2-4224-92ed-955357452ffb";
  addWorkout.run(draftInWeek,"coachA","ana",week.start,"Publicar","planned");
  addWorkout.run(unrelatedDraft,"coachB","ana",week.start,"Outro treinador","planned");
  const action = { action:"release-week", week:week.start, ids:[draftInWeek,unrelatedDraft] };
  assert.equal((await (await call(release,"coachA","",action)).json()).published,1);
  assert.equal((await (await call(release,"coachA","",action)).json()).published,0);
  assert.equal(db.prepare("SELECT status FROM workouts WHERE id=?").get(unrelatedDraft).status,"planned");

  assert.equal((await call(setLevel, "coachA", "", {id:"ana",trainingLevel:"intermediate"})).status,200);
  assert.equal((await call(setLevel, "coachA", "", {id:"bruno",trainingLevel:"advanced"})).status,404);
  assert.equal((await call(setCoach, "ana", "", {id:"coachB"})).status,200);
  assert.equal((await call(setCoach, "ana", "", {id:"coachC"})).status,404);
  let choices = (await (await call(coaches, "ana")).json()).coaches;
  assert.equal(choices[0].id,"coachB");
  assert.equal(choices[0].is_primary,1);
  assert.equal(choices[1].training_level,"intermediate");
  assert.equal((await call(setCoach, "ana", "", {id:"coachA"})).status,200);
  choices = (await (await call(coaches, "ana")).json()).coaches;
  assert.deepEqual(choices.map(coach => [coach.id,coach.is_primary]),[["coachA",1],["coachB",0]]);

  const reportId = "ef0a443c-fd1f-426e-8448-537cc4035fa0";
  addWorkout.run(reportId,"coachA","ana",yesterday,"Relato com esforço zero","released");
  const submission = {
    id:reportId, action:"complete", outcome:"missed", effort:"0", comment:"Não consegui sair.",
    submissionId:"bd48ebc5-57e6-4966-9892-dbfb291c4f90",
  };
  assert.equal((await call(complete,"bruno","",submission)).status,404);
  assert.equal((await call(complete,"ana","",{...submission,effort:11})).status,400);
  assert.equal((await call(complete,"ana","",{...submission,comment:"x".repeat(1201)})).status,400);
  assert.deepEqual(await (await call(complete,"ana","",submission)).json(),{ok:true,replayed:false});
  db.prepare("UPDATE notifications SET read_at='2026-01-01' WHERE resource_id=?").run(reportId);
  assert.deepEqual(await (await call(complete,"ana","",submission)).json(),{ok:true,replayed:true});
  assert.equal((await call(complete,"ana","",{...submission,comment:"Texto alterado"})).status,404);
  assert.deepEqual(db.prepare("SELECT body,execution_effort FROM workout_feedback WHERE workout_id=?").all(reportId)
    .map(x=>[x.body,x.execution_effort]),[["Não consegui sair.",0]]);
  assert.equal(db.prepare("SELECT read_at FROM notifications WHERE resource_id=?").get(reportId).read_at,"2026-01-01");
  const fullReport = (await (await call(workoutDetail,"coachA","id="+reportId)).json()).workout;
  assert.equal(fullReport.effort,0);
  assert.equal(fullReport.athlete_comment,"Não consegui sair.");
  assert.equal(fullReport.recorded_duration,null);
  const athleteFeedbackData=await (await call(athleteFeedback,"ana")).json();
  assert.equal(athleteFeedbackData.feedback.find(x=>x.workout_id===reportId).effort,0);
  assert.equal(athleteFeedbackData.trainerName,"Carlos");
  assert.equal(athleteFeedbackData.feedback.find(x=>x.workout_id===reportId).trainer_name,"Carlos");
  assert.equal((await (await call(trainerFeedback,"coachA")).json()).feedback.find(x=>x.id===fullReport.feedback_id).effort,0);
  const athleteFeedbackForCoach = await (await call(trainerFeedback,"coachA","athlete=ana")).json();
  assert(athleteFeedbackForCoach.feedback.length > 0);
  assert(athleteFeedbackForCoach.feedback.every(row => row.athlete_id === "ana"));
  assert.deepEqual((await (await call(trainerFeedback,"coachB","athlete=ana")).json()).feedback, []);

  const firstReply = await call(sendReply,"coachA","",{ id:fullReport.feedback_id, action:"reply", body:"Primeira orientação." });
  assert.equal(firstReply.status,200);
  const before = (await (await call(workoutDetail,"ana","id="+reportId)).json()).workout;
  assert.equal(before.coach_reply,"Primeira orientação.");
  assert.equal(before.execution_revision,1);

  const correction = { ...submission,action:"correct",revision:1,outcome:"partial",durationMinutes:18,effort:"5",
    comment:"Corri parte do treino.",submissionId:"6a713b96-1414-4256-b512-a558b29da213" };
  assert.equal((await call(complete,"bruno","",correction)).status,404);
  assert.deepEqual(await (await call(complete,"ana","",correction)).json(),{ok:true,replayed:false});
  assert.deepEqual(await (await call(complete,"ana","",correction)).json(),{ok:true,replayed:true});
  assert.equal((await call(complete,"ana","",{...correction,comment:"Edição concorrente."})).status,409);
  assert.equal((await call(sendReply,"coachA","",{ id:fullReport.feedback_id, action:"reply", body:"Minha tela está desatualizada." })).status,409);

  const after = await (await call(workoutDetail,"ana","id="+reportId)).json();
  assert.equal(after.workout.execution_revision,2);
  assert.equal(after.workout.coach_reply,null);
  assert.equal(after.workout.athlete_comment,"Corri parte do treino.");
  assert.equal(after.workout.recorded_duration,18);
  assert.equal(after.previousRevisions[0].execution_result,"missed");
  assert.equal(after.previousRevisions[0].coach_reply,"Primeira orientação.");
  assert.equal(after.previousRevisions[0].effort,0);
  const coachQueue = (await (await call(trainerFeedback,"coachA")).json()).feedback;
  assert(!coachQueue.some(row => row.id===fullReport.feedback_id));
  assert.equal(coachQueue.find(row=>row.id===after.workout.feedback_id).coach_seen_at,null);
  assert.equal((await call(sendReply,"coachB","",{ id:after.workout.feedback_id,action:"reply",body:"Outro treinador." })).status,404);
  assert.equal((await call(sendReply,"coachA","",{ id:after.workout.feedback_id,action:"reply",body:"Orientação da segunda revisão." })).status,200);
  assert.equal((await (await call(athleteFeedback,"ana")).json()).feedback.find(x=>x.workout_id===reportId).coach_reply,
    "Orientação da segunda revisão.");
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM notifications WHERE resource_id=? AND type='workout_activity'").get(reportId).n,1);
  const lateId = "65438844-89f2-4154-ad82-04a4d7be7529";
  addWorkout.run(lateId,"coachA","ana",shiftPanelDate(today,-3),"Treino atrasado","released");
  assert((await (await call(records,"coachA")).json()).workouts.some(x=>x.id===lateId && x.status==="released"));
  assert.equal((await call(complete,"ana","",{ id:lateId,action:"complete",outcome:"completed" })).status,200);
  const lateReport = (await (await call(records,"coachA")).json()).workouts.find(x=>x.id===lateId);
  assert.equal(lateReport.status,"completed");
  assert(lateReport.feedback_id);

  const cancelled = "024fe74a-51ee-43e5-9770-2c18c6e44c10";
  const replaced = "9f247b39-73e6-4284-a60b-753af8e0d80b";
  const replacement = "60da0eb3-9b63-4f3e-a51a-5153bf88503e";
  addWorkout.run(cancelled,"coachA","ana",shiftPanelDate(today,-3),"Cancelar","released");
  addWorkout.run(replaced,"coachA","ana",yesterday,"Substituir","released");
  addWorkout.run(replacement,"coachA","ana",today,"Nova sessão","planned");
  assert.equal((await call(changeWorkout,"coachB","",{ id:cancelled })).status,404);
  assert.equal((await call(changeWorkout,"coachA","",{ id:replaced,replacementId:unrelatedDraft })).status,409);
  assert.equal((await call(changeWorkout,"coachA","",{ id:cancelled })).status,200);
  assert.equal((await call(complete,"ana","",{ id:cancelled,action:"complete" })).status,404);
  assert(!(await (await call(records,"coachA")).json()).workouts.some(x=>x.id===cancelled));
  assert.equal((await call(changeWorkout,"coachA","",{ id:replaced,replacementId:replacement })).status,200);
  assert.equal((await (await call(changeWorkout,"coachA","",{ id:replaced,replacementId:replacement })).json()).replayed,true);
  const originalDetail = (await (await call(workoutDetail,"ana","id="+replaced)).json()).workout;
  assert.equal(originalDetail.replacement_id,replacement);
  assert(originalDetail.cancelled_at);
  assert.equal(db.prepare("SELECT status FROM workouts WHERE id=?").get(replacement).status,"released");
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM notifications WHERE resource_id=? AND type='workout_published'").get(replacement).n,1);
});
