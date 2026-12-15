import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { coachRequest, continueReply, remember } from "../assets/vito-conversation.mjs";
import { executionSummary } from "../functions/_lib/vito-executions.js";
import { onRequestPost } from "../functions/api/assistant/chat.js";
import { sha256 } from "../functions/_lib/auth.js";

const coach = { role:"treinador(a)", user_id:"coach" };
const T="2026-12-15";
const ask = (q,previous) => coachRequest(previous,q,"");
const follow = (answer,text) => continueReply({role:"assistant",text:answer,memory:remember({answer},"")},text,"atleta");

test("O Vito entende escolhas, respostas curtas e novas perguntas",()=>{
  const q="Você quer ganhar velocidade ou manter o ritmo até o fim?\n\n> Converse com seu treinador.";
  assert.match(follow(q,"A segunda opção").text,/começo e o fim/);
  assert.match(follow(q,"a primeira").text,/quilômetro/);
  assert.match(follow(q,"sim").text,/Qual opção/);
  assert.match(follow("Em que trecho o esforço mudou?","No final").text,/no final/);
  assert.match(follow("Quer comparar os últimos 7 ou 28 dias de treino?","28 dias").requestText,/28 dias/);
  assert.match(follow("Quer comparar seus treinos?","sim").requestText,/Compare/);
  assert.match(follow("Quer comparar seus treinos?","não").text,/deixar/);
  assert.equal(follow(q,"Não, estou com dor"),null);
  assert.equal(follow(q,"Como sincronizo meu relógio?"),null);
  assert.equal(continueReply(null,"Sim","atleta"),null);
  assert.equal(follow("Fale com o treinador.","Sim"),null);
});

test("O treinador pode responder por nome, equipe, cancelar ou mudar de assunto",()=>{
  const previous=ask("Quero consultar a execução de treinos de ontem").local;
  assert.equal(previous.pendingExecution,"yesterday");
  assert.equal(ask("O João",previous).request.value,"joao");
  for(const q of ["todos","todos os atletas","quero ver de todos os altetas","Quero ver de todos os atletas","a equipe toda"]){
    const r=ask(q,previous).request;
    assert.equal(r.target,"all");
    assert.equal(r.period,"yesterday");
  }
  assert.equal(ask("João Silva",previous).request.value,"joao silva");
  assert.equal(ask("Sim",previous).request,undefined);
  assert.match(ask("Cancelar",previous).local.text,/cancelada/);
  assert.equal(ask("Como posso ajudar meu atleta?",previous),null);
  assert.equal(ask("Como registro a execução de treinos?"),null);
  assert.equal(ask("O João"),null);
  assert.equal(ask("Compare as execuções dos últimos 7 dias com os 7 dias anteriores.").local.pendingExecution,"compare7");
  assert.equal(ask("execuções da semana passada").local.pendingExecution,"lastWeek");
});

async function setup(t) {
  const db=new DatabaseSync(":memory:");
  t.after(()=>db.close());
  db.exec(`
  CREATE TABLE sessions(token_hash TEXT,user_id TEXT,expires_at TEXT);
  CREATE TABLE auth_rate_limits(key_hash TEXT PRIMARY KEY,window_start INTEGER,attempts INTEGER);
  CREATE TABLE users(id TEXT,name TEXT,role TEXT,email TEXT,gender TEXT);
  CREATE TABLE assessment_trainers(trainer_id TEXT,status TEXT);
  CREATE TABLE trainer_athletes(trainer_id TEXT,athlete_id TEXT,status TEXT);
  CREATE TABLE athlete_profiles(user_id TEXT,assistant_context_consent_at TEXT);
  CREATE TABLE workouts(id TEXT,trainer_id TEXT,athlete_id TEXT,workout_date TEXT,status TEXT,execution_outcome TEXT,modality TEXT,cancelled_at TEXT,replacement_id TEXT);
  CREATE TABLE device_activities(linked_workout_id TEXT,user_id TEXT);
  CREATE TABLE running_publication_sessions(id TEXT,publication_id TEXT,trainer_id TEXT,athlete_id TEXT,workout_date TEXT);
  CREATE TABLE running_publications(id TEXT,trainer_id TEXT,athlete_id TEXT,week_start TEXT,version INTEGER,published_at TEXT);
  CREATE TABLE running_session_reports(session_id TEXT,athlete_id TEXT,outcome TEXT);
  INSERT INTO users VALUES('coach','Treinador','treinador(a)',NULL,NULL);
  INSERT INTO assessment_trainers VALUES('coach','active');
  INSERT INTO workouts VALUES
  ('1','coach','a','2026-12-14','completed','completed','Corrida',NULL,NULL),
  ('2','coach','a','2026-12-14','completed','completed','Corrida',NULL,NULL),
  ('3','other','a','2026-12-14','completed','completed','Corrida',NULL,NULL),
  ('4','coach','a','2026-12-14','released',NULL,'Corrida',NULL,NULL),
  ('5','coach','a','2026-12-14','missed','missed','Corrida','cancelado',NULL),
  ('6','coach','a','2026-12-04','completed','completed','Corrida',NULL,NULL),
  ('7','coach','b','2026-12-13','missed','missed','Corrida',NULL,NULL),
  ('8','coach','a','2026-12-15','planned',NULL,'Corrida',NULL,NULL),
  ('9','coach','a','2026-12-14','completed','replaced','Corrida',NULL,NULL);
  INSERT INTO device_activities VALUES('2','a');
  INSERT INTO running_publications VALUES('old','coach','a','2026-12-14',1,'ok'),('new','coach','a','2026-12-14',2,'ok');
  INSERT INTO running_publication_sessions VALUES('s1','old','coach','a','2026-12-14'),('s2','new','coach','a','2026-12-14');
  INSERT INTO running_session_reports VALUES('s1','a','completed'),('s2','a','partial');
  `);
  for(const [id,name] of Object.entries({a:"João Silva",b:"Ana Santos",c:"Sem vínculo",d:"Inativo",e:"Revogado",f:"Antigo",g:"Bia"})){
    db.prepare("INSERT INTO users VALUES(?,?,'atleta',NULL,NULL)").run(id,name);
    db.prepare("INSERT INTO trainer_athletes VALUES(?,?,?)").run(id==="c"?"other":"coach",id,id==="d"?"inactive":"active");
    db.prepare("INSERT INTO athlete_profiles VALUES(?,?)").run(id,id==="e"?null:id==="f"?"old":"cf1:ok");
  }
  for(const id of ["coach","a"]) db.prepare("INSERT INTO sessions VALUES(?,?,'2100-01-01')").run(await sha256(id),id);
  const env={VITO_DB:{},VITO_AI:{},VITO_PROVIDER:"gemma",ASSISTANT_PERSONAL_CONTEXT_ENABLED:"true",DB:{
    prepare(sql){return {bind(...values){
      const args=sql.includes("?1")?[Object.fromEntries(values.map((v,i)=>["?"+(i+1),v]))]:values;
      return {all:()=>({results:db.prepare(sql).all(...args)}),first:()=>db.prepare(sql).get(...args)};
    }}}
  }};
  return {env,db};
}

test("A equipe inclui só vínculos ativos e autorizações válidas, inclusive depois de revogação",async t=>{
  const {env,db}=await setup(t);
  const run=(target,value,period=7)=>executionSummary(env,coach,{target,value,period},T);
  const one=await run("name","joao");
  assert.deepEqual(one.table.rows,[["João Silva","1","1","0","1","1"]]);
  const all=await run("all");
  assert.equal(all.table.rows.length,3);
  assert.deepEqual(all.table.rows[0],["Ana Santos","0","0","1","0","0"]);
  assert.deepEqual(all.table.rows[1],["Bia","—","—","—","—","—"]);
  assert.equal((await run("id","a","compare7")).table.rows.length,2);
  assert.equal((await run("id","c")).table,undefined);
  assert.equal((await run("name","Ninguém")).table,undefined);
  db.exec("UPDATE users SET name='João Lima' WHERE id='b'");
  assert.equal((await run("name","João")).askExecutionTarget,true);
  assert.equal((await run("name","João Silva")).table.rows.length,1);
  db.exec("UPDATE athlete_profiles SET assistant_context_consent_at=NULL WHERE user_id='a'");
  assert.equal((await run("id","a")).table,undefined);
  assert.equal((await run("all")).table.rows.length,2);
  db.exec("UPDATE assessment_trainers SET status='inactive'");
  assert.equal((await run("all")).table,undefined);
});

test("A API autenticada recusa consulta por aluno, sem confirmação e com escopos misturados",async t=>{
  const {env}=await setup(t);
  const call=async (id,fields={})=>onRequestPost({env,request:new Request("https://vetra.test/api/assistant/chat",{
    method:"POST",headers:{Origin:"https://vetra.test",Cookie:"__Host-vetra_session="+id},
    body:JSON.stringify({message:"Execuções de treino",includeContext:true,execution:{target:"all",period:7},...fields})
  })});
  assert.equal((await call("a")).status,403);
  assert.equal((await call("coach",{includeContext:false})).status,403);
  assert.equal((await call("coach",{athleteId:"a"})).status,403);
  assert.equal((await call("missing")).status,401);
  assert.equal((await (await call("coach")).json()).table.rows.length,3);
});
