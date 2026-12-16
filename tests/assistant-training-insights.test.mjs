import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { sha256 } from "../functions/_lib/auth.js";
import { loadAuthorizedAssistantContext } from "../functions/_lib/assistant-context.js";
import { panelToday, shiftPanelDate } from "../functions/_lib/panel.js";
import { onRequestPost } from "../functions/api/assistant/chat.js";

const root = new URL("../", import.meta.url);
const origin = "https://vetra.test";
const today = panelToday();
const day = offset => shiftPanelDate(today, offset);

async function fixture(t) {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  db.exec("PRAGMA foreign_keys=ON");
  const migrations = readdirSync(new URL("migrations/", root)).filter(name => name.endsWith(".sql")).sort();
  for (const file of ["api/migrations/0001_create_users.sql", ...migrations.map(name => "migrations/" + name)]) {
    db.exec(readFileSync(new URL(file, root), "utf8"));
  }

  const addUser = db.prepare("INSERT INTO users(id,name,email,email_normalized,role,password_salt,password_hash,terms_accepted_at) VALUES (?,?,?,?,?,'','','')");
  for (const [id, name, role] of [
    ["c1", "Treinadora Norte", "treinador(a)"], ["c2", "Treinador Sul", "treinador(a)"],
    ["a1", "Atleta Alfa", "atleta"], ["a2", "Atleta Beta", "atleta"], ["a3", "Atleta Gama", "atleta"],
  ]) {
    addUser.run(id, name, id + "@example.test", id + "@example.test", role);
    db.prepare("INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,'2099-01-01')").run(await sha256(id), id);
  }
  db.exec(`
    INSERT INTO assessments(id,name,owner_user_id) VALUES('team-a','Equipe A','c1'),('team-b','Equipe B','c2');
    INSERT INTO assessment_trainers(assessment_id,trainer_id) VALUES('team-a','c1'),('team-b','c2');
    INSERT INTO trainer_athletes(trainer_id,athlete_id,is_primary) VALUES('c1','a1',1),('c2','a1',0),('c2','a2',1),('c1','a3',1);
    UPDATE athlete_profiles SET assistant_context_consent_at='yes',health_notes='CAMPOSENSIVEL' WHERE user_id IN ('a1','a2');
  `);
  const addWorkout = db.prepare(`INSERT INTO workouts(id,trainer_id,athlete_id,workout_date,title,status,execution_outcome,
    prescription,prescribed_duration_minutes,prescribed_distance_km,recorded_duration_minutes,recorded_distance_km)
    VALUES(?,?,?,?,?,?,?,'Bloco de corrida',60,10,?,?)`);
  for (let i = 1; i <= 10; i += 1) {
    addWorkout.run("run"+i,"c1","a1",day(-i),"Corrida "+i,"completed",i === 2 ? "partial" : "completed",i === 1 ? null : 30,i === 1 ? null : 5);
  }
  addWorkout.run("missed","c1","a1",day(-3),"Sem execução","missed","missed",null,null);
  addWorkout.run("draft","c1","a1",day(2),"Rascunho reservado","planned",null,null,null);
  addWorkout.run("future","c1","a1",day(2),"Treino de amanhã","released",null,null,null);
  addWorkout.run("canceled","c1","a1",day(-1),"Treino cancelado","completed","completed",30,999);
  db.exec(`UPDATE workouts SET cancelled_at='yes' WHERE id='canceled';
    INSERT INTO device_activities(id,user_id,provider,provider_activity_id,title,started_at,duration_seconds,distance_meters,linked_workout_id)
    VALUES('watch','a1','strava','one','Atividade ligada','2026-01-01',1860,6000,'run1');
    INSERT INTO workout_feedback(id,workout_id,athlete_id,body,effort)
    VALUES('private-feedback','run1','a1','Senti dor. contato pessoa@example.test',8);
  `);
  addWorkout.run("other-coach","c2","a1",day(-2),"Treino de outro treinador","completed","completed",40,7);
  addWorkout.run("other-athlete","c2","a2",day(-2),"PAINELDEOUTROATLETA","completed","completed",90,17);

  const week = day(-10);
  db.prepare(`INSERT INTO running_assessments(id,trainer_id,athlete_id,test_type,test_date,distance_meters,
    elapsed_seconds,average_pace_seconds_per_km) VALUES('assessment','c1','a1','teste',?,5000,1800,360)`).run(week);
  db.exec(`INSERT INTO running_week_drafts(id,trainer_id,athlete_id,assessment_id,payload_json)
    VALUES('week-draft','c1','a1','assessment','{}')`);
  for (const [version, outcome] of [[1,"missed"],[2,"completed"]]) {
    db.prepare(`INSERT INTO running_publications(id,trainer_id,athlete_id,draft_id,assessment_id,version,week_start,objective,weekly_frequency,
      available_days_json,snapshot_json,review_confirmed_by,review_confirmed_at,published_at)
      VALUES(?,'c1','a1','week-draft','assessment',?,?,'Treino semanal',1,'[]','{}','c1','yes','yes')`).run("pub"+version,version,week);
    db.prepare(`INSERT INTO running_publication_sessions(id,publication_id,trainer_id,athlete_id,workout_date,position,
      session_type,title,duration_minutes,intensity_type,intensity_text)
      VALUES(?,?,'c1','a1',?,0,'easy','Sessão da Calculadora',60,'text','leve')`).run("session"+version,"pub"+version,week);
    db.prepare(`INSERT INTO running_session_reports(id,session_id,athlete_id,outcome,effort)
      VALUES(?,?,'a1',?,6)`).run("report"+version,"session"+version,outcome);
  }

  const DB = {
    prepare(sql) {
      const statement = db.prepare(sql);
      return { bind(...params) { return {
        first: () => statement.get(...params),
        all: () => ({ results: statement.all(...params) }),
        run: () => ({ meta: statement.run(...params) })
      }; } };
    }
  };
  return { db, env: { DB, APP_BASE_URL: origin, GEMINI_API_KEY: "test", ASSISTANT_PERSONAL_CONTEXT_ENABLED: "true", GEMINI_DATA_TIER: "paid" } };
}

test("resumos usam todo o histórico autorizado e distinguem prescrição, execução e ausência de medida", async t => {
  const { env } = await fixture(t);
  const trainer = { user_id: "c1", name: "Treinadora Norte", role: "treinador(a)" };
  const { status, data } = await loadAuthorizedAssistantContext(env, trainer, "a1", "run2");
  assert.equal(status, "ok");
  assert.equal(data.workouts.length, 8);
  assert.equal(data.runningReports.length, 1);
  assert.equal(data.runningReports[0].prescribedDurationMinutes, 60);
  assert.equal(data.runningReports[0].actualDurationMinutes, null);
  assert.equal(data.focusedWorkout.prescribedDurationMinutes, 60);
  assert.equal(data.focusedWorkout.actualDurationMinutes, 30);
  assert.equal(data.focusedWorkout.outcome, "partial");
  assert.equal(data.workouts[0].trainerName, trainer.name);
  assert.equal(data.workouts[0].comment, "[comentário omitido por segurança]");
  assert.deepEqual(data.history.fullPeriod, {
    start: day(-89), end: today, completed: 10, partial: 1, missed: 1, replaced: 0,
    actualDurationMinutes: { total: 301, measured: 10 }, actualDistanceKm: { total: 51, measured: 10 },
    effort: { mean: 7, measured: 2 },
  });
  assert.equal(data.history.lastSevenCompletedDays.completed, 6);
  assert.equal(data.history.previousSevenDays.completed, 4);
  assert.ok(data.agenda.some(item => item.status === "rascunho do treinador"));

  const athlete = { user_id: "a1", role: "atleta" };
  const own = await loadAuthorizedAssistantContext(env, athlete, "a1");
  assert.equal(own.data.history.fullPeriod.completed, 11);
  assert.ok(own.data.agenda.every(item => item.status === "publicado"));
  assert.equal((await loadAuthorizedAssistantContext(env, athlete, "a1", "draft")).status, "workout_not_found");
  assert.equal((await loadAuthorizedAssistantContext(env, trainer, "a1", "other-coach")).status, "workout_not_found");
});

test("o chat só envia contexto ao Gemini para pedidos autorizados e mantém dados separados das instruções", async t => {
  const { db, env } = await fixture(t);
  const calls = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, options) => {
    assert.match(String(url), /^https:\/\/generativelanguage\.googleapis\.com\//);
    calls.push(JSON.parse(options.body));
    return Response.json({ candidates: [{ content: { parts: [{ text: "Resposta simulada" }] } }] });
  };
  t.after(() => { globalThis.fetch = originalFetch; });

  const ask = (id, data, overrides) => onRequestPost({
    env: { ...env, ...overrides },
    request: new Request(origin + "/api/assistant/chat", {
      method: "POST", headers: { origin, cookie: "__Host-vetra_session=" + id, "content-type": "application/json" },
      body: JSON.stringify(data)
    })
  });
  const question = { message: "Quantos km corri? Compare meus registros de 01/12/2026 a 07/12/2026.", includeContext: true };
  const response = await ask("a1", question);
  assert.equal(response.status, 200);
  assert.equal((await ask("a1",question)).status,429);
  const result = await response.json();
  assert.match(result.analysisPeriod, /Histórico: \d{2}\/\d{2}\/\d{4} a \d{2}\/\d{2}\/\d{4}\. Agenda:/);
  assert.equal(result.contextWasTruncated, true);
  const payload = JSON.stringify(calls[0].contents);
  assert.match(payload, /actualDistanceKm/);
  assert.match(payload, /Treinadora Norte/);
  assert.doesNotMatch(payload, /PAINELDEOUTROATLETA|CAMPOSENSIVEL|pessoa@example.test/);
  assert.doesNotMatch(JSON.stringify(calls[0].systemInstruction), /Atleta Alfa|Treinadora Norte/);

  assert.equal((await ask("c1", { message: "Compare as execuções", includeContext: true, athleteId: "a1" })).status, 200);
  assert.doesNotMatch(JSON.stringify(calls[1].contents), /Treinador Sul|PAINELDEOUTROATLETA/);
  assert.equal((await ask("c1", { message: "Compare as execuções", includeContext: true, athleteId: "a2" })).status, 404);
  assert.equal((await ask("a1", { ...question, athleteId: "a2" })).status, 403);
  assert.match((await (await ask("c1", { message: "Compare as execuções", athleteId: "a1" })).json()).answer, /Não consultei registros.*acesso da equipe está desativado/i);
  assert.match((await (await ask("c1", { message: "Compare as execuções", includeContext: true, athleteId: "a3" })).json()).answer, /ainda não autorizou/);
  assert.match((await (await ask("a1", question, { GEMINI_DATA_TIER: "free" })).json()).answer, /ainda não está habilitado/);
  db.exec("UPDATE trainer_athletes SET status='inactive' WHERE trainer_id='c1' AND athlete_id='a1'");
  assert.equal((await ask("c1", { message: "Compare as execuções", includeContext: true, athleteId: "a1" })).status, 404);
  assert.equal((await ask("a1", { ...question, focusedWorkoutId: "run2" })).status, 404);
  db.exec("UPDATE athlete_profiles SET assistant_context_consent_at=NULL WHERE user_id='a1'");
  assert.match((await (await ask("a1", question)).json()).answer, /compartilhamento de contexto está desativado/);
  assert.equal(calls.length, 2);

  assert.equal((await ask("c1", { message: "Como consulto a agenda de treinos?" })).status, 200);
  assert.equal(calls.length,2);
  db.exec("UPDATE athlete_profiles SET assistant_context_consent_at='yes' WHERE user_id='a3'");
  assert.match((await (await ask("a3", { message: "Quem é minha treinadora?", includeContext: true })).json()).answer,/Treinadora Norte/);
  assert.equal(calls.length,2);
});

test("Busca e atendimento respeitam sessão, vínculo e confirmação de entrega", async t=>{
  const {env,db}=await fixture(t);
  const {onRequest}=await import("../functions/api/discovery.js");
  const call=(id,q,body)=>onRequest({env,request:new Request(origin+"/api/discovery?q="+encodeURIComponent(q),{
    headers:{origin,cookie:"__Host-vetra_session="+id,"content-type":"application/json"},
    method:body?"POST":"GET",body:JSON.stringify(body)
  })});
  const search=async(id,q)=>(await (await call(id,q)).json()).items;
  assert.equal((await call("missing","")).status,401);
  assert.equal((await search("a1","Rascunho reservado")).length,0);
  assert.equal((await search("c1","Atleta Beta")).length,0);
  assert.equal((await search("c1","Atleta Alfa")).length,1);
  assert.equal((await search("a1","Treinadora Norte")).length,1);
  assert.equal((await search("c1","outro treinador")).length,0);
  db.exec("UPDATE trainer_athletes SET status='inactive' WHERE trainer_id='c1' AND athlete_id='a1'");
  assert.equal((await search("c1","Atleta Alfa")).length,0);
  const form={kind:"Problema",title:"Teste",category:"Agenda",page:"Agenda",description:"Teste local"};
  assert.equal((await call("a1","",form)).status,503);
  Object.assign(env,{RESEND_API_KEY:"test",EMAIL_FROM:"test@example.test"});
  t.mock.method(globalThis,"fetch",async()=>Response.json({id:"local"}));
  assert.equal((await (await call("a1","",form)).json()).ok,true);
});

import {onRequestGet as dayGet,onRequestPost as dayPost,analyze} from "../functions/api/trainer/day.js";
test("painel diário • escopo, dados reais, cache, avaliação, atualização e revogação",async t=>{
 const {env,db}=await fixture(t);
 const call=(actor,body,id="")=>(body?dayPost:dayGet)({env,request:new Request(origin+"/api/trainer/day?id="+id,{method:body?"POST":"GET",headers:{origin,cookie:"__Host-vetra_session="+actor,"content-type":"application/json"},body:JSON.stringify(body)})});
 assert.equal((await call("c1",undefined,"a2")).status,403);
 const roster=await (await call("c1")).json();
 assert.equal(roster.people.length,2);
 assert.ok(!JSON.stringify(roster).includes("pessoa@"));
 const [a]= (await (await call("c1",undefined,"a1")).json()).people;
 assert.equal(a.pending,1);
 assert.equal(a.week.km,31);
 assert.deepEqual(a.flags,["reply","miss","review"]);
 assert.ok(!JSON.stringify(a).includes("outro treinador"));
 const insight={action:"insight",id:"a1"};
 const grant=value=>call("a1",{action:"grant",id:"c1",value});
 assert.equal((await call("c1",insight)).status,403);
 assert.equal((await grant(true)).status,200);
 env.GEMINI_DATA_TIER="free";
 assert.equal((await call("c1",insight)).status,403);
 assert.equal((await call("c1",{...insight,action:"suggest",feedbackId:"private-feedback"})).status,403);
 assert.equal(db.prepare("SELECT count(*) n FROM vito_calls").get().n,0);
 env.GEMINI_DATA_TIER="paid";
 let calls=0;
 t.mock.method(globalThis,"fetch",async(url,opt)=>{
   calls++;assert.doesNotMatch(opt.body,/pessoa@|Alfa|CAMPOSENSIVEL/);
   return Response.json({candidates:[{content:{parts:[{text:JSON.stringify({index:0,title:"Registro para conferir",message:"O relato aguarda retorno.",recommendation:"Confira o registro.",question:"Como foi?",feedback:"Como se sentiu?"})}]}}]});
 });
 const first=await (await call("c1",insight)).json();
 assert.equal(first.result?.category,"Retorno pendente",JSON.stringify(first));
 assert.equal((await call("c1",{...insight,action:"rate",digest:first.digest,value:true})).status,200);
 assert.equal((await (await call("c1",insight)).json()).useful,1);
 assert.equal(calls,1);
 assert.equal((await call("c2",insight)).status,403);
 db.exec("UPDATE workouts SET recorded_distance_km=9 WHERE id='run2'");
 assert.equal((await (await call("c1",insight)).json()).status,"limit");
 db.exec("DELETE FROM vito_calls");
 assert.ok((await (await call("c1",{...insight,action:"suggest",feedbackId:"private-feedback"})).json()).text);
 db.exec("DELETE FROM vito_calls");
 globalThis.fetch=async()=>{throw Error()};
 assert.equal((await (await call("c1",insight)).json()).status,"offline");
 await grant(false);
 assert.equal((await call("c1",insight)).status,403);
 assert.equal(db.prepare("SELECT count(*) n FROM coach_day").get().n,0);
 assert.deepEqual(analyze([{date:day(-1),outcome:"unrecorded"},{date:day(1),outcome:"missed"}],today).flags,["late"]);
});
import {onRequestPost as sendReply} from "../functions/api/trainer/feedback.js";
test("retorno oficial atualiza pendências, notifica e respeita vínculo e assessoria",async t=>{
 const {env,db}=await fixture(t);
 const id=crypto.randomUUID();
 db.prepare("UPDATE workout_feedback SET id=? WHERE id='private-feedback'").run(id);
 const headers={origin,cookie:"__Host-vetra_session=c1","content-type":"application/json"};
 const read=()=>dayGet({env,request:new Request(origin+"/api/trainer/day?id=a1",{headers})});
 assert.equal((await (await read()).json()).people[0].pending,1);
 const response=await sendReply({env,request:new Request(origin+"/api/trainer/feedback",{method:"POST",headers,body:JSON.stringify({action:"reply",id,body:"Como foi o treino?"})})});
 assert.equal(response.status,200);
 assert.equal((await (await read()).json()).people[0].pending,0);
 assert.equal(db.prepare("SELECT recipient_user_id FROM notifications WHERE type='workout_feedback_reply'").get().recipient_user_id,"a1");
 db.exec("UPDATE assessment_trainers SET status='inactive' WHERE trainer_id='c1'");
 assert.equal((await read()).status,403);
 db.exec("UPDATE assessment_trainers SET status='active' WHERE trainer_id='c1'; UPDATE trainer_athletes SET status='inactive' WHERE athlete_id='a1' AND trainer_id='c1'");
 assert.equal((await read()).status,403);
});
test("Gemma exige novo consentimento e separa indicadores de nomes e comentários", async t=>{
  const {db,env}=await fixture(t)
  db.exec(readFileSync(new URL("docs/vito/schema.sql",root),"utf8"))
  const calls=[]
  Object.assign(env,{VITO_PROVIDER:"gemma",GEMINI_DATA_TIER:"free",VITO_DB:env.DB,VITO_AI:{run:async(model,input)=>{
    assert.equal(model,"@cf/google/gemma-4-26b-a4b-it")
    calls.push(JSON.stringify(input))
    return {choices:[{message:{content:"Compare os períodos completos."}}],usage:{prompt_tokens:900,completion_tokens:20}}
  }}})
  const ask=(id,athleteId)=>onRequestPost({env,request:new Request(origin+"/api/assistant/chat",{method:"POST",
    headers:{origin,cookie:"__Host-vetra_session="+id,"content-type":"application/json"},
    body:JSON.stringify({message:"Como foi minha evolução?",includeContext:true,athleteId})})})
  await ask("a1","a1")
  assert.equal(calls.length,0)
  db.exec("UPDATE athlete_profiles SET assistant_context_consent_at='cf1:2026-12-15' WHERE user_id='a1'")
  assert.equal((await ask("c1","a2")).status,404)
  for(const role of ["a1","c1"]) {
    const result=await (await ask(role,"a1")).json()
    assert.match(result.answer,/^Compare os períodos completos\./)
    assert.equal(result.mode,"gemma")
  }
  assert.equal(calls.length,2)
  assert.match(calls[0],/previousSevenDays/)
  assert.doesNotMatch(calls.join(""),/Alfa|Beta|Norte|CAMPOSENSIVEL/)
  db.exec("UPDATE athlete_profiles SET assistant_context_consent_at=NULL WHERE user_id='a1'")
  await ask("c1","a1")
  assert.equal(calls.length,2)
})

import {grounded,compact} from "../functions/_lib/gemma.js"
test("Períodos validados não viram contagem de sessões",()=>{
 const facts=JSON.stringify(compact({periodDays:90,agendaDays:14,agenda:[],history:{fullPeriod:{start:"2026-09-17",completed:5}}}))
 assert.ok(grounded("Você concluiu 5 sessões nos últimos 90 dias.",facts))
 assert.ok(grounded("Desde 17/09/2026, foram 5 sessões.",facts))
 assert.ok(!grounded("Foram 90 sessões.",facts))
 assert.ok(!grounded("Foram 17 sessões.",facts))
 assert.ok(!grounded("Você melhorou 5%.",facts))
})
test("Sugestão sobre performance, reescrita, continuidade e limite diário",async t=>{
 const {db,env}=await fixture(t)
 db.exec(readFileSync(new URL("docs/vito/schema.sql",root),"utf8"))
 db.exec("UPDATE athlete_profiles SET assistant_context_consent_at='cf1:test' WHERE user_id='a1'")
 const calls=[]
 Object.assign(env,{VITO_PROVIDER:"gemma",VITO_DB:env.DB,VITO_AI:{run:async(_,input)=>{
   calls.push(input)
   return {response:calls.length===1?"Você correu 99999 km.":"Compare o esforço em corridas parecidas nos últimos 90 dias."}
 }}})
 const ask=async(message,topics=[])=> (await onRequestPost({env,request:new Request(origin+"/api/assistant/chat",{method:"POST",headers:{origin,cookie:"__Host-vetra_session=a1","content-type":"application/json"},body:JSON.stringify({message,topics,includeContext:true})})})).json()
 const q="Com base nos meus registros. Qual a sua sugestão para melhorar minha performance?"
 const first=await ask(q)
 assert.equal(first.mode,"retry")
 assert.equal(first.topic,"evolucao")
 assert.equal(calls.length,2)
 assert.equal((await ask("Quero correr mais rápido",[first.topic,"segredo"])).topic,"ritmo")
 assert.deepEqual(JSON.parse(calls.at(-1).messages[1].content).assuntosAnteriores,["evolucao"])
 db.exec("UPDATE counters SET n=5000")
 const local=await ask(q)
 assert.equal(local.mode,"local")
 assert.match(local.answer,/comparando o ritmo/)
 assert.equal(calls.length,3)
})

test("Pace recebe orientação educativa quando o modelo só encaminha ao treinador",async t=>{
 const {db,env}=await fixture(t)
 db.exec(readFileSync(new URL("docs/vito/schema.sql",root),"utf8"))
 let calls=0
 Object.assign(env,{VITO_PROVIDER:"gemma",VITO_DB:env.DB,VITO_AI:{run:async()=>{
   calls++
   return {response:"Para alterar o ritmo procure seu treinador. O Vito não cria planos."}
 }}})
 const result=await (await onRequestPost({env,request:new Request(origin+"/api/assistant/chat",{method:"POST",headers:{origin,cookie:"__Host-vetra_session=a1","content-type":"application/json"},body:JSON.stringify({message:"Quero aumentar meu pace",includeContext:false})})})).json()
 assert.equal(calls,2)
 assert.match(result.answer,/baixar o tempo por quilômetro/)
 assert.match(result.answer,/Compare percursos/)
 assert.match(result.answer,/Converse com seu treinador/)
 assert.equal(result.indicators,null)
 assert.equal(result.goal,"ritmo")
})

test("Agenda da semana exige autorização e vínculo e cobre sete dias",async t=>{
 const {db,env}=await fixture(t)
 Object.assign(env,{VITO_PROVIDER:"gemma",VITO_DB:env.DB,VITO_AI:{run:()=>{throw Error("sem inferência")}}})
 const ask=(id,athleteId,includeContext=true)=>onRequestPost({env,request:new Request(origin+"/api/assistant/chat",{method:"POST",headers:{origin,cookie:"__Host-vetra_session="+id,"content-type":"application/json"},body:JSON.stringify({message:"Qual a minha agenda da semana?",includeContext,athleteId})})})
 assert.equal((await (await ask("a1","a1")).json()).consentRequired,true)
 db.exec("UPDATE athlete_profiles SET assistant_context_consent_at='cf1:test' WHERE user_id='a1'")
 assert.equal((await ask("c1","a2")).status,404)
 assert.equal((await (await ask("c1","a1",false)).json()).table,undefined)
 for(const user of ["a1","c1"]){
   const result=await (await ask(user,"a1")).json()
   assert.equal(new Set(result.table.rows.map(r=>r[0])).size,7)
   assert.match(result.table.rows[0][0],/^Seg/)
   assert.match(result.table.rows.at(-1)[0],/^Dom/)
 }
})

test("Vito distingue relato pessoal, apoio ao treinador, suporte e dados sensíveis",async t=>{
 const {env}=await fixture(t)
 let calls=0
 Object.assign(env,{VITO_PROVIDER:"gemma",VITO_DB:env.DB,VITO_AI:{run:()=>{calls++;throw Error("unexpected")}}})
 const ask=async(id,message)=> (await (await onRequestPost({env,request:new Request(origin+"/api/assistant/chat",{method:"POST",headers:{origin,cookie:"__Host-vetra_session="+id,"content-type":"application/json"},body:JSON.stringify({message})})})).json()).answer
 assert.match(await ask("a1","Falta um treino na agenda"),/localizar/)
 assert.match(await ask("a1","Como registrar meu esforço?"),/Meus treinos/)
 assert.match(await ask("a1","Como relato uma dor na perna?"),/comentário do treino/)
 assert.match(await ask("c1","Meu aluno relatou dor na perna"),/responder ao atleta/)
 assert.match(await ask("a1","Sinto falta de ar"),/192/)
 assert.match(await ask("a1","Esqueci minha senha"),/Esqueci minha senha/)
 assert.match(await ask("a1","Onde vejo os batimentos?"),/Relógios e apps/)
 assert.match(await ask("c1","Como publicar a semana?"),/Calculadora/)
 assert.match(await ask("a1","Como revogar autorização do Vito?"),/Dados/)
 assert.equal(calls,0)
})
