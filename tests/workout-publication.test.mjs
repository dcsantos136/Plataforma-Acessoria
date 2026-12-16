import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {sha256} from "../functions/_lib/auth.js";

import {onRequestPost as create} from "../functions/api/trainer/workouts.js";
import {onRequestGet as read} from "../functions/api/athlete/workouts.js";
import {onRequestGet as overview} from "../functions/api/athlete/overview.js";

const origin="https://vetra.test";
const workoutDate=new Date(Date.now()+86400000).toISOString().slice(0,10);
async function setup(t) {
  const db=new DatabaseSync(":memory:");
  t.after(()=>db.close());
  const athlete=crypto.randomUUID(),other=crypto.randomUUID(),coach=crypto.randomUUID();
  db.exec(`
    CREATE TABLE sessions(token_hash TEXT,user_id TEXT,expires_at TEXT);
    CREATE TABLE users(id TEXT PRIMARY KEY,name TEXT,role TEXT,email TEXT,gender TEXT);
    CREATE TABLE trainer_athletes(trainer_id TEXT,athlete_id TEXT,status TEXT,is_primary INTEGER);
    CREATE TABLE workouts(id TEXT PRIMARY KEY,trainer_id TEXT,athlete_id TEXT,workout_date TEXT,
      title TEXT,modality TEXT,prescription TEXT,status TEXT,duration_minutes INTEGER,distance_km REAL,
      execution_outcome TEXT,cancelled_at TEXT,replacement_id TEXT,created_at TEXT DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE notifications(id TEXT,recipient_user_id TEXT,actor_user_id TEXT,type TEXT,title TEXT,body TEXT,
      resource_type TEXT,resource_id TEXT,context_date TEXT,created_at TEXT,read_at TEXT,UNIQUE(recipient_user_id,type,resource_id));
    CREATE TABLE running_publications(id TEXT,version INTEGER,published_at TEXT);
    CREATE TABLE running_publication_sessions(id TEXT,publication_id TEXT,workout_date TEXT,title TEXT,
      blocks_text TEXT,duration_minutes INTEGER,intensity_text TEXT,notes TEXT,trainer_id TEXT,athlete_id TEXT,position INTEGER);
    CREATE TABLE running_session_reports(session_id TEXT,athlete_id TEXT,outcome TEXT);
  `);
  for(const id of [coach,athlete,other]){
    db.prepare("INSERT INTO users(id,name,role) VALUES(?,?,?)").run(id,"Teste",id===coach?"treinador(a)":"atleta");
    db.prepare("INSERT INTO sessions VALUES(?,?,'2100-01-01')").run(await sha256(id),id);
  }
  db.prepare("INSERT INTO trainer_athletes VALUES(?,?,'active',1),(?,?,'inactive',0)").run(coach,athlete,coach,other);
  const env={DB:{prepare(sql){return {bind(...args){
    const stmt=db.prepare(sql);
    return {first:()=>stmt.get(...args),all:()=>({results:stmt.all(...args)}),run:()=>({meta:stmt.run(...args)})};
  }}}}};
  const post=(body={},id=coach,from=origin)=>create({env,request:new Request(origin+"/api/trainer/workouts",{
    method:"POST",headers:{Origin:from,Cookie:"__Host-vetra_session="+id,"Content-Type":"application/json"},
    body:JSON.stringify({athleteId:athlete,title:"Rodagem",date:workoutDate,...body})
  })});
  const get=async(view,id=athlete)=> (await (view==="overview"?overview:read)({env,request:new Request(
    origin+"/api/athlete/"+(view==="overview"?"overview":"workouts?view="+view+"&start="+workoutDate),
    {headers:{Cookie:"__Host-vetra_session="+id}})})).json();
  return {post,get,db,coach,athlete,other};
}

test("Salvar já publica, mantém rascunhos antigos e avisa apenas o aluno correto",async t=>{
  const {post,get,db,coach,athlete,other}=await setup(t);
  db.prepare("INSERT INTO workouts(id,trainer_id,athlete_id,workout_date,status) VALUES('old',?,?,?,'planned')").run(coach,athlete,workoutDate);
  const r=await post({duration:30,distance:5,prescription:"Ritmo leve"});
  assert.equal(r.status,201);
  const {workout}=await r.json();
  assert.equal(workout.status,"released");
  assert.equal(db.prepare("SELECT status FROM workouts WHERE id='old'").get().status,"planned");
  for(const view of ["calendar","upcoming"]){
    const {workouts}=await get(view);
    assert.deepEqual(workouts.map(w=>w.id),[workout.id]);
    assert.equal(workouts[0].prescription,"Ritmo leve");
    assert.equal(workouts[0].distance_km,5);
    assert.equal(workouts[0].duration_minutes,30);
    assert.deepEqual((await get(view,other)).workouts,[]);
  }
  assert.equal((await get("overview")).nextWorkout.id,workout.id);
  const alerts=db.prepare("SELECT * FROM notifications").all();
  assert.equal(alerts.length,1);
  assert.equal(alerts[0].recipient_user_id,athlete);
  assert.equal(alerts[0].type,"workout_published");
  assert.equal(alerts[0].resource_id,workout.id);
});

test("Repetir o mesmo envio não duplica a sessão nem o aviso",async t=>{
  const {post,db}=await setup(t);
  const requestId=crypto.randomUUID();
  const results=await Promise.all([post({requestId}),post({requestId})]);
  assert.deepEqual(results.map(r=>r.status).sort(),[200,201]);
  assert.equal((await post({requestId,title:"Outro treino"})).status,409);
  for(const table of ["workouts","notifications"]) assert.equal(db.prepare("SELECT COUNT(*) n FROM "+table).get().n,1);
});

test("Origem, sessão, perfil, data e vínculo ativo são obrigatórios",async t=>{
  const {post,db,coach,athlete,other}=await setup(t);
  assert.equal((await post({},coach,"https://outra.test")).status,403);
  assert.equal((await post({},"sem-sessao")).status,401);
  assert.equal((await post({},athlete)).status,403);
  assert.equal((await post({date:"2026-02-31"})).status,400);
  assert.equal((await post({athleteId:other})).status,403);
  assert.equal((await post({athleteId:crypto.randomUUID()})).status,403);
  assert.equal((await post({requestId:"inválido"})).status,400);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM workouts").get().n,0);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM notifications").get().n,0);
});

test("Falha na notificação não apaga a publicação nem incentiva um segundo envio",async t=>{
  const {post,get,db}=await setup(t);
  db.exec("DROP TABLE notifications");
  const r=await post();
  assert.equal(r.status,201);
  assert.equal((await r.json()).notificationWarning,true);
  assert.equal((await get("calendar")).workouts.length,1);
});
