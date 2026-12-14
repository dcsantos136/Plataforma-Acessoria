import assert from "node:assert/strict";
import { readFileSync,readdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import * as inboxApi from "../functions/api/conversations.js";
import * as messagesApi from "../functions/api/conversations/[id]/messages.js";
import { onRequestGet as notificationsApi } from "../functions/api/notifications.js";
import { sha256 } from "../functions/_lib/auth.js";

test("conversas exigem vínculo ativo, guardam contexto versionado, não expõem conteúdo em avisos e suportam retentativa",async t=>{
  const db=new DatabaseSync(":memory:");t.after(()=>db.close());db.exec("PRAGMA foreign_keys=ON");
  const root=new URL("../",import.meta.url);db.exec(readFileSync(new URL("api/migrations/0001_create_users.sql",root),"utf8"));
  for(const name of readdirSync(new URL("migrations/",root)).filter(item=>item.endsWith(".sql")).sort())db.exec(readFileSync(new URL("migrations/"+name,root),"utf8"));
  const id={trainer:"10000000-0000-4000-8000-000000000001",otherTrainer:"10000000-0000-4000-8000-000000000002",athlete:"10000000-0000-4000-8000-000000000003",otherAthlete:"10000000-0000-4000-8000-000000000004"};
  const addUser=db.prepare("INSERT INTO users(id,name,email,email_normalized,role,password_salt,password_hash,terms_accepted_at) VALUES (?,?,?,?,?,'','','')");
  for(const [key,role] of [["trainer","treinador(a)"],["otherTrainer","treinador(a)"],["athlete","atleta"],["otherAthlete","atleta"]])addUser.run(id[key],key,key+"@test.invalid",key+"@test.invalid",role);
  const addSession=db.prepare("INSERT INTO sessions(token_hash,user_id,expires_at) VALUES (?,?,?)");
  for(const [key,userId] of Object.entries(id))addSession.run(await sha256(key),userId,"2099-01-01T00:00:00Z");
  db.prepare("INSERT INTO trainer_athletes(trainer_id,athlete_id,status) VALUES(?,?,'active')").run(id.trainer,id.athlete);
  const workoutId="20000000-0000-4000-8000-000000000001";
  db.prepare("INSERT INTO workouts(id,trainer_id,athlete_id,workout_date,title,prescription,status) VALUES(?,?,?,'2026-12-08','Corrida progressiva','Prescrição original','released')").run(workoutId,id.trainer,id.athlete);
  const assessmentId="30000000-0000-4000-8000-000000000001",draftId="30000000-0000-4000-8000-000000000002",publicationId="30000000-0000-4000-8000-000000000003",sessionId="30000000-0000-4000-8000-000000000004";
  db.prepare("INSERT INTO running_assessments(id,trainer_id,athlete_id,test_type,test_date,distance_meters,elapsed_seconds,average_pace_seconds_per_km,zones_json) VALUES(?,?,?,'20 min','2026-12-01',3000,1200,400,'[]')").run(assessmentId,id.trainer,id.athlete);
  db.prepare("INSERT INTO running_week_drafts(id,trainer_id,athlete_id,assessment_id,payload_json) VALUES(?,?,?,?, '{}')").run(draftId,id.trainer,id.athlete,assessmentId);
  db.prepare(`INSERT INTO running_publications(id,trainer_id,athlete_id,draft_id,assessment_id,version,week_start,objective,weekly_frequency,available_days_json,snapshot_json,review_confirmed_by,review_confirmed_at,published_at)
    VALUES(?,?,?,?,?,1,'2026-12-07','Base',1,'[2]','{}',?,'2026-12-01T00:00:00Z','2026-12-01T00:00:00Z')`).run(publicationId,id.trainer,id.athlete,draftId,assessmentId,id.trainer);
  db.prepare(`INSERT INTO running_publication_sessions(id,publication_id,trainer_id,athlete_id,workout_date,position,session_type,title,duration_minutes,intensity_type,intensity_text)
    VALUES(?,?,?,?, '2026-12-08',0,'easy','Rodagem leve',30,'text','Zona confortável')`).run(sessionId,publicationId,id.trainer,id.athlete);
  const DB={prepare(sql){return{bind(...params){const statement=db.prepare(sql);return{raw:statement,first:async()=>statement.get(...params),all:async()=>({results:statement.all(...params)}),run:()=>({meta:statement.run(...params)})};}};}};
  const originalPrepare=DB.prepare.bind(DB);DB.prepare=sql=>({bind(...params){const value=originalPrepare(sql).bind(...params);value.rawParams=params;return value;}});
  const env={DB};
  const request=(path,actor,method="GET",body=null)=>new Request("http://vetra.test"+path,{method,headers:{...(actor?{cookie:"vetra_session="+actor}:{}),...(method==="GET"?{}:{origin:"http://vetra.test","content-type":"application/json"})},body:body?JSON.stringify(body):null});
  const call=(api,path,actor,method="GET",body=null,params={})=>{const handler=typeof api==="function"?api:method==="GET"?api.onRequestGet:api.onRequestPost;return handler({request:request(path,actor,method,body),env,params});};

  assert.equal((await call(inboxApi,"/api/conversations",null)).status,401);
  const created=await call(inboxApi,"/api/conversations","athlete","POST",{contextType:"general",trainerId:id.trainer});
  assert.equal(created.status,201);const conversation=(await created.json()).conversation;
  const clientMessageId="40000000-0000-4000-8000-000000000001",privateText="Detalhe privado que não deve aparecer no sino";
  const send=()=>call(messagesApi,"/api/conversations/"+conversation.id+"/messages","athlete","POST",{body:privateText,clientMessageId},{id:conversation.id});
  assert.equal((await send()).status,201);const retry=await send();assert.equal(retry.status,200);assert.equal((await retry.json()).duplicate,true);
  const bell=await call(notificationsApi,"/api/notifications","trainer");const notice=(await bell.json()).notifications[0];
  assert.equal(notice.type,"conversation_message");assert.equal(notice.resource_type,"conversation");assert.doesNotMatch(notice.body,new RegExp(privateText));
  const trainerInbox=await call(inboxApi,"/api/conversations","trainer");assert.equal((await trainerInbox.json()).conversations[0].unread_count,1);
  const read=await call(messagesApi,"/api/conversations/"+conversation.id+"/messages","trainer","GET",null,{id:conversation.id});assert.equal(read.status,200);
  assert.equal((await read.json()).messages[0].delivery_state,"read");
  const readInbox=await call(inboxApi,"/api/conversations","trainer");assert.equal((await readInbox.json()).conversations[0].unread_count,0);
  assert.equal((await call(messagesApi,"/api/conversations/"+conversation.id+"/messages","otherTrainer","GET",null,{id:conversation.id})).status,404);

  const linkedWorkout=await call(inboxApi,"/api/conversations","trainer","POST",{contextType:"workout",workoutId});assert.equal(linkedWorkout.status,201);
  const workoutConversation=(await linkedWorkout.json()).conversation;assert.ok(workoutConversation.context_version);
  db.prepare("UPDATE workouts SET title='Corrida alterada',prescription='Prescrição nova' WHERE id=?").run(workoutId);
  const workoutContext=await call(messagesApi,"/api/conversations/"+workoutConversation.id+"/messages","athlete","GET",null,{id:workoutConversation.id});
  assert.match((await workoutContext.json()).conversation.context_snapshot_json,/Prescrição original/);
  const linkedSession=await call(inboxApi,"/api/conversations","athlete","POST",{contextType:"running_session",sessionId});assert.equal(linkedSession.status,201);
  const runningConversation=(await linkedSession.json()).conversation;assert.equal(runningConversation.context_version,"1");
  const runningHistory=await call(messagesApi,"/api/conversations/"+runningConversation.id+"/messages","trainer","GET",null,{id:runningConversation.id});assert.equal(runningHistory.status,200);
  assert.match((await runningHistory.json()).conversation.context_snapshot_json,/publicationVersion/);
  assert.equal((await call(inboxApi,"/api/conversations","otherTrainer","POST",{contextType:"workout",workoutId})).status,404);

  db.prepare("UPDATE trainer_athletes SET status='inactive' WHERE trainer_id=? AND athlete_id=?").run(id.trainer,id.athlete);
  const inactiveInbox=await call(inboxApi,"/api/conversations","athlete");assert.equal((await inactiveInbox.json()).conversations.length,0);
  const denied=await call(messagesApi,"/api/conversations/"+conversation.id+"/messages","athlete","GET",null,{id:conversation.id});assert.equal(denied.status,404);
  const deniedSend=await call(messagesApi,"/api/conversations/"+conversation.id+"/messages","trainer","POST",{body:"Mensagem após o vínculo",clientMessageId:"40000000-0000-4000-8000-000000000002"},{id:conversation.id});assert.equal(deniedSend.status,404);
});

test("a interface oferece conversa separada do feedback, contexto móvel e retentativa local",()=>{
  const app=readFileSync(new URL("../app.js",import.meta.url),"utf8"),css=readFileSync(new URL("../assets/ritmo-cobalto-app.css",import.meta.url),"utf8");
  assert.match(readFileSync(new URL("../assets/navigation.js",import.meta.url),"utf8"),/feedback:"Retornos",conversations:"Conversas"/);assert.match(app,/data-conversation-workout/);assert.match(app,/startSession=/);
  assert.match(app,/vetra:conversation-draft:/);assert.match(app,/Tentar novamente/);assert.match(app,/role="log" aria-live="polite"/);
  assert.match(app,/panelLink\("conversations",\{id:/);assert.match(css,/\.conversation-layout\.show-list/);assert.match(css,/conversation-back:focus-visible/);
});
