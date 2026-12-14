import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { sha256 } from "../functions/_lib/auth.js";
import * as coachApi from "../functions/api/trainer/running-planner.js";
import * as athleteApi from "../functions/api/athlete/running-week.js";
import * as trainerWorkoutsApi from "../functions/api/trainer/workouts.js";
import * as athleteWorkoutsApi from "../functions/api/athlete/workouts.js";
import { onRequestGet as notificationsApi } from "../functions/api/notifications.js";
import * as panelApi from "../functions/api/panel.js";

test("planejamento conecta ações de salvar rascunho e continuar para revisão", () => {
  const ui=readFileSync(new URL("../assets/running-planner-ui.js",import.meta.url),"utf8");
  assert.match(ui,/\$\$\("\[data-day\]",box\)\.forEach/);
  assert.doesNotMatch(ui,/(?<!\$)\$\("\[data-day\]",box\)\.forEach/);
  assert.match(ui,/\$\("#running-save-draft",box\)\.onclick=async/);
  assert.match(ui,/\$\("#running-review",box\)\.onclick=async/);
});

test("registro da sessão de corrida reutiliza a tela de registro de treino", () => {
  const app=readFileSync(new URL("../app.js",import.meta.url),"utf8");
  const ui=readFileSync(new URL("../assets/running-planner-ui.js",import.meta.url),"utf8");
  assert.match(ui,/openCompletion\(btn\.dataset\.session/);
  assert.match(ui,/value:"replaced",label:"Substituída"/);
  assert.match(ui,/value:"missed",label:"Não realizada"/);
  assert.doesNotMatch(ui,/id="run-report"/);
  assert.match(app,/function openCompletion\(id,afterSave=\(\)=>navigate\("workouts"\),current=null,options=\{\}\)/);
  assert.match(app,/effortSelector\("completed-effort"\)/);
});

test("avaliação, zonas e planejamento respeitam escopo, publicação e divisão semanal", async t => {
  const db=new DatabaseSync(":memory:");t.after(()=>db.close());
  db.exec("PRAGMA foreign_keys=ON");
  const root=new URL("../",import.meta.url);
  db.exec(readFileSync(new URL("api/migrations/0001_create_users.sql",root),"utf8"));
  for(const name of readdirSync(new URL("migrations/",root)).filter(n=>n.endsWith(".sql")).sort())db.exec(readFileSync(new URL("migrations/"+name,root),"utf8"));
  const actor={coach:"10000000-0000-4000-8000-000000000001",otherCoach:"10000000-0000-4000-8000-000000000002",athlete:"10000000-0000-4000-8000-000000000003",otherAthlete:"10000000-0000-4000-8000-000000000004"};
  const addUser=db.prepare("INSERT INTO users(id,name,email,email_normalized,role,password_salt,password_hash,terms_accepted_at) VALUES (?,?,?,?,?,'','','')");
  for(const [key,role] of [["coach","treinador(a)"],["otherCoach","treinador(a)"],["athlete","atleta"],["otherAthlete","atleta"]])addUser.run(actor[key],key,key+"@test.invalid",key+"@test.invalid",role);
  const addSession=db.prepare("INSERT INTO sessions(token_hash,user_id,expires_at) VALUES (?,?,?)");
  for(const [key,id] of Object.entries(actor))addSession.run(await sha256(key),id,"2099-01-01T00:00:00Z");
  db.prepare("INSERT INTO trainer_athletes(trainer_id,athlete_id,status) VALUES(?,?,'active')").run(actor.coach,actor.athlete);
  db.prepare("UPDATE athlete_profiles SET weekly_availability=? WHERE user_id=?").run("[2,4,6]",actor.athlete);
  const DB={
    prepare(sql){return{bind(...params){const stmt=db.prepare(sql);return{raw:stmt,first:async()=>stmt.get(...params),all:async()=>({results:stmt.all(...params)}),run:()=>({meta:stmt.run(...params)})};}};},
    async batch(items){db.exec("BEGIN");try{const out=items.map(x=>({meta:x.raw.run(...(x.rawParams||[]))}));db.exec("COMMIT");return out;}catch(e){db.exec("ROLLBACK");throw e;}}
  };
  // D1 statement batches need the bound values retained by the lightweight SQLite adapter.
  const prepare=DB.prepare.bind(DB);DB.prepare=sql=>({bind(...params){const wrapper=prepare(sql).bind(...params);wrapper.rawParams=params;return wrapper;}});
  const env={DB},today=new Date().toISOString().slice(0,10),nextMonday=()=>{const d=new Date();d.setUTCHours(0,0,0,0);d.setUTCDate(d.getUTCDate()+((8-d.getUTCDay())%7||7));return d.toISOString().slice(0,10);};
  const req=(path,key,method="GET",body=null)=>new Request("http://vetra.test"+path,{method,headers:{cookie:"vetra_session="+key,...(method==="GET"?{}:{origin:"http://vetra.test","content-type":"application/json"})},body:body?JSON.stringify(body):null});
  const post=(path,key,body,api=coachApi)=>api.onRequestPost({request:req(path,key,"POST",body),env});

  assert.equal((await coachApi.onRequestGet({request:req("/api/trainer/running-planner","athlete"),env})).status,403);
  assert.equal((await post("/api/trainer/running-planner","otherCoach",{action:"assessment",athleteId:actor.athlete})).status,403);
  assert.equal((await coachApi.onRequestGet({request:req("/api/trainer/running-planner?athleteId="+actor.athlete,"otherCoach"),env})).status,403);
  const badTest=await post("/api/trainer/running-planner","coach",{action:"assessment",athleteId:actor.athlete,testType:"Teste de 20 minutos",testDate:today,distanceMeters:3000,elapsedSeconds:1190});
  assert.equal(badTest.status,400);
  const assessmentResponse=await post("/api/trainer/running-planner","coach",{action:"assessment",athleteId:actor.athlete,testType:"Teste de 20 minutos",testDate:today,distanceMeters:3000,elapsedSeconds:1200,averageHeartRate:160});
  assert.equal(assessmentResponse.status,201);const assessment=(await assessmentResponse.json()).assessment;
  assert.equal(assessment.average_pace_seconds_per_km,400);
  assert.equal(assessment.threshold_speed_kmh,8.55);
  assert.equal(assessment.zones[0].paceSlowSecondsPerKm,702);
  assert.equal(assessment.zones[0].paceFastSecondsPerKm,554);
  assert.equal(assessment.zones.at(-1).paceFastSecondsPerKm,366);
  assert.equal(assessment.zone_status,"estimated");
  const precisionAssessment=await (await post("/api/trainer/running-planner","coach",{action:"assessment",athleteId:actor.athlete,testType:"Teste de 20 minutos",testDate:today,distanceMeters:3100,elapsedSeconds:1200})).json();
  assert.equal(precisionAssessment.assessment.threshold_speed_kmh,8.835);
  assert.equal(precisionAssessment.assessment.zones[0].paceSlowSecondsPerKm,Math.round(3600/(8.835*.6)));
  const adjustedZones=assessment.zones.map(z=>({...z}));
  adjustedZones[0].minPercent=61;
  const zoneSave=await post("/api/trainer/running-planner","coach",{action:"save-zones",athleteId:actor.athlete,assessmentId:assessment.id,zones:adjustedZones});
  assert.equal(zoneSave.status,200);
  const savedZones=(await zoneSave.json()).zones;
  assert.equal(savedZones[0].minPercent,61);
  assert.equal(savedZones[0].paceSlowSecondsPerKm,Math.round(3600/(8.55*.61)));
  const week=nextMonday(),days=["2","4","6"];
  const generated=await post("/api/trainer/running-planner","coach",{action:"suggestions",athleteId:actor.athlete,assessmentId:assessment.id,frequency:3,totalWeeklyLoad:100,loadType:"time",availableDays:days});
  assert.equal(generated.status,200);
  const sessions=(await generated.json()).sessions;
  assert.deepEqual(sessions.map(s=>s.duration),[30,30,40]);
  assert.deepEqual(sessions.map(s=>s.loadSplit),[
    {easy:18,moderateHard:12,ratio:"60/40",unit:"min"},
    {easy:30,moderateHard:0,ratio:"100/0",unit:"min"},
    {easy:32,moderateHard:8,ratio:"80/20",unit:"min"}
  ]);
  assert.match(sessions[0].blocks,/10 min em Z1\/Z2 \(11:30–8:04\/km\)/);
  assert.match(sessions[0].blocks,/6 × \(2 min em Z4 \(6:53–6:06\/km\) \+ 1 min em Z1 \(11:30–9:14\/km\)\)/);
  assert.match(sessions[1].blocks,/30 min contínuos em Z2 \(9:14–8:04\/km\)/);
  assert.match(sessions[2].blocks,/24 min em Z2 \(9:14–8:04\/km\); bloco de limiar: 8 min em Z3 \(7:33–7:01\/km\); desaquecimento: 8 min em Z1\/Z2 \(11:30–8:04\/km\)/);
  for(const s of sessions){const date=new Date(week+"T00:00:00Z");date.setUTCDate(date.getUTCDate()+Number(s.day)-1);s.date=date.toISOString().slice(0,10);}
  const payload={weekStart:week,objective:"Construir base para corrida",frequency:3,availableDays:days,recentHistory:"Volume habitual de 100 min",loadType:"time",totalWeeklyLoad:100,sessions,zones:assessment.zones.map(({name,minPercent,maxPercent})=>({name,minPercent,maxPercent}))};
  const draftResponse=await post("/api/trainer/running-planner","coach",{action:"draft",athleteId:actor.athlete,assessmentId:assessment.id,payload});assert.equal(draftResponse.status,200);const draftId=(await draftResponse.json()).draftId;
  assert.equal((await post("/api/trainer/running-planner","coach",{action:"publish",athleteId:actor.athlete,draftId,reviewConfirmed:true,zonesPendingAcknowledged:true})).status,400);
  assert.equal((await post("/api/trainer/running-planner","coach",{action:"review",athleteId:actor.athlete,draftId,confirmed:true,zonesPendingAcknowledged:true})).status,200);
  const publish=await post("/api/trainer/running-planner","coach",{action:"publish",athleteId:actor.athlete,draftId});assert.equal(publish.status,201);assert.equal((await publish.json()).publication.version,1);
  const notice=db.prepare("SELECT * FROM notifications WHERE recipient_user_id=? AND type='workout_published'").get(actor.athlete);
  assert.equal(notice.title,"Treinos da semana disponíveis");assert.match(notice.body,/coach publicou 3 treinos de corrida/);assert.ok(notice.resource_id);
  const inbox=await (await notificationsApi({request:req("/api/notifications?limit=8","athlete"),env})).json();
  assert.ok(inbox.notifications.some(item=>item.id===notice.id&&item.title==="Treinos da semana disponíveis"));assert.equal(inbox.unreadCount,1);
  const athleteWeek=await athleteApi.onRequestGet({request:req("/api/athlete/running-week?week="+week,"athlete"),env}),weekData=await athleteWeek.json();
  assert.equal(weekData.sessions.length,3);assert.equal(weekData.publication.snapshot.loadSplit.easy,80);assert.equal(weekData.publication.snapshot.loadSplit.moderateHard,20);
  const athletePanel=await (await panelApi.onRequestGet({request:req("/api/panel?routineDate="+week,"athlete"),env})).json();
  assert.deepEqual(athletePanel.routine.filter(w=>w.source==="running_planner").map(w=>w.id).sort(),weekData.sessions.map(s=>s.id).sort());
  assert.equal(athletePanel.routine.length,3);
  assert.ok(weekData.sessions.some(session=>session.id===notice.resource_id&&session.workout_date===notice.context_date));
  db.prepare("DELETE FROM notifications WHERE id=?").run(notice.id);
  db.exec(readFileSync(new URL("../migrations/0025_running_publication_notifications.sql",import.meta.url),"utf8"));
  const backfilledNotice=db.prepare("SELECT * FROM notifications WHERE recipient_user_id=? AND type='workout_published'").get(actor.athlete);
  assert.equal(backfilledNotice.title,"Treinos da semana disponíveis");
  const defaultWeek=await athleteApi.onRequestGet({request:req("/api/athlete/running-week","athlete"),env}),defaultWeekData=await defaultWeek.json();
  assert.equal(defaultWeekData.publication.week_start,week);assert.equal(defaultWeekData.sessions.length,3);
  assert.equal(weekData.publication.zone_status,"estimated");
  assert.equal(weekData.publication.snapshot.assessment.thresholdSpeedKmh,8.55);
  const coachPlan=await (await coachApi.onRequestGet({request:req("/api/trainer/running-planner?athleteId="+actor.athlete,"coach"),env})).json();
  assert.equal(coachPlan.publication.sessions.length,3);
  assert.deepEqual(coachPlan.publication.sessions.map(s=>s.id),weekData.sessions.map(s=>s.id));
  const coachAgenda=await (await trainerWorkoutsApi.onRequestGet({request:req("/api/trainer/workouts?view=agenda&start="+week,"coach"),env})).json();
  assert.deepEqual(coachAgenda.workouts.filter(w=>w.source==="running_planner").map(w=>w.id).sort(),weekData.sessions.map(s=>s.id).sort());
  const athleteCalendar=await (await athleteWorkoutsApi.onRequestGet({request:req("/api/athlete/workouts?view=calendar&start="+week,"athlete"),env})).json();
  assert.deepEqual(athleteCalendar.workouts.filter(w=>w.source==="running_planner").map(w=>w.id).sort(),weekData.sessions.map(s=>s.id).sort());
  const athleteUpcoming=await (await athleteWorkoutsApi.onRequestGet({request:req("/api/athlete/workouts?view=upcoming","athlete"),env})).json();
  assert.deepEqual(athleteUpcoming.workouts.filter(w=>w.source==="running_planner").map(w=>w.id).sort(),weekData.sessions.map(s=>s.id).sort());
  const otherWeek=await athleteApi.onRequestGet({request:req("/api/athlete/running-week?week="+week,"otherAthlete"),env});assert.deepEqual(await otherWeek.json(),{publication:null,sessions:[],trainerName:null,trainerNames:[]});
  assert.equal((await coachApi.onRequestGet({request:req("/api/trainer/running-planner?athleteId="+actor.athlete,"athlete"),env})).status,403);
  const sessionId=weekData.sessions[1].id;
  assert.equal((await post("/api/athlete/running-week","coach",{sessionId,outcome:"replaced"},athleteApi)).status,403);
  assert.equal((await post("/api/athlete/running-week","athlete",{sessionId,outcome:"replaced",effort:6,comment:"Substituí pela esteira."},athleteApi)).status,200);
  const updated=await (await athleteApi.onRequestGet({request:req("/api/athlete/running-week?week="+week,"athlete"),env})).json();
  assert.equal(updated.sessions[1].outcome,"replaced");assert.equal(updated.sessions[1].effort,6);
  assert.equal((await coachApi.onRequestGet({request:req("/api/trainer/running-planner?athleteId="+actor.otherAthlete,"coach"),env})).status,403);

  // O atleta consulta dados sem autorização para enviar prescrições.
  const zeppApi=await import("../functions/api/athlete/integrations/zepp.js");
  const {sealToken}=await import("../functions/_lib/wearables.js");
  const {panelToday}=await import("../functions/_lib/panel.js");
  Object.assign(env,{ZEPP_CLIENT_ID:"fixture",ZEPP_CLIENT_SECRET:"fixture",WEARABLES_ENCRYPTION_KEY:btoa("k".repeat(32))});
  db.prepare("INSERT INTO zepp_connections(id,user_id,zepp_user_id,access_enc,refresh_enc,expires_at,connected_at) VALUES('z',?,'external',?,'y',9999999999,1)").run(actor.athlete,await sealToken(env,"fixture"));
  const zeppPost=action=>post("/api/athlete/integrations/zepp","athlete",{action},zeppApi);
  assert.equal((await zeppPost("sync")).status,403);
  assert.equal((await zeppPost("sync-workouts")).status,403);
  Object.assign(env,{ZEPP_ACTIVITY_FIT_ENABLED:"true",ZEPP_WEBHOOK_KEY:"z".repeat(40)});
  const original=globalThis.fetch;
  try{
    let query;
    globalThis.fetch=async(url,opts)=>{
      assert.equal(opts.headers.authorization,"Bearer fixture");
      assert.equal(opts.body,undefined);
      const target=new URL(url);
      assert.equal(target.origin+target.pathname,"https://api-open.zepp.com/wellness-api/rest/backfill/activities");
      query=target.searchParams;
      return new Response(null,{status:202});
    };
    const result=await zeppPost("sync");
    assert.deepEqual(await result.json(),{ok:true,pending:true});
    const end=Number(query.get("summaryEndTimeInSeconds"));
    assert.ok(Math.abs(Date.now()/1000-end)<5);
    assert.equal(Number(query.get("summaryStartTimeInSeconds")),zeppApi.zeppWindow(end).start);
    assert.equal(zeppApi.zeppWindow(Date.parse("2026-01-03T02:30:00Z")/1000).start,Date.parse("2025-12-27T03:00:00Z")/1000);
    globalThis.fetch=async()=>new Response(null,{status:429});
    assert.equal((await zeppPost("sync")).status,429);
  }finally{globalThis.fetch=original;}
});
