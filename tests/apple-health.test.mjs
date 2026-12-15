import test from "node:test";
import assert from "node:assert/strict";
import {normalizeRun} from "../functions/_lib/normalized-run.js";
const run={type:"outdoorRunning",startedAt:new Date(Date.now()-3600000).toISOString(),distanceMeters:5000,durationSeconds:1500};
test("PoC Apple • JSON de corrida com unidades, ausências, recuperação e rejeição de extras",async()=>{
 const r=await normalizeRun(JSON.parse(JSON.stringify(run)));
 assert.equal(r.paceSecondsKm,300);
 assert.equal(r.cadenceSpm,null);
 assert.equal((await normalizeRun({...run,type:"indoorRunning",distanceMeters:null})).paceSecondsKm,null);
 assert.equal((await normalizeRun({...run,activeCalories:0})).activeCalories,0);
 assert.equal((await normalizeRun({...run,distanceMeters:5010})).key,r.key);
 for(const extra of [{type:"walking"},{weight:60},{latitude:0},{userId:"other"},{distanceMeters:-1},{durationSeconds:"15"},{startedAt:"2024-02-31T00:00:00Z"}])
   await assert.rejects(normalizeRun({...run,...extra}));
});

import {createServer} from "node:http";
import {DatabaseSync} from "node:sqlite";
import {readFileSync,readdirSync} from "node:fs";
import {sha256} from "../functions/_lib/auth.js";
import {onRequest} from "../functions/api/integrations/apple-health/[action].js";
test("Apple • pareamento, repetição, vínculos, associação, revogação e exclusão",async t=>{
 const db=new DatabaseSync(":memory:");
 t.after(()=>db.close());
 for(const file of ["api/migrations/0001_create_users.sql",...readdirSync("migrations").filter(n=>n.endsWith(".sql")).sort().map(n=>"migrations/"+n)])db.exec(readFileSync(file,"utf8"));
 for(const id of ["a","b","c","d"]){
  db.prepare("INSERT INTO users(id,name,email,email_normalized,role,password_salt,password_hash,terms_accepted_at) VALUES(?,?,?,?,?,'','','')").run(id,id+id,id+"@test.dev",id+"@test.dev",id<"c"?"atleta":"treinador(a)");
  db.prepare("INSERT INTO sessions(token_hash,user_id,expires_at) VALUES (?,?,'2099-01-01')").run(await sha256(id),id);
 }
 db.exec("INSERT INTO trainer_athletes(trainer_id,athlete_id) VALUES('c','a'),('d','b')");
 const env={APPLE_HEALTH_PILOT:"true",APP_BASE_URL:"https://dev.test",DB:{
  prepare:sql=>({bind:(...p)=>({first:()=>db.prepare(sql).get(...p),run:()=>({meta:db.prepare(sql).run(...p)}),all:()=>({results:db.prepare(sql).all(...p)})})}),
  batch:stmts=>{db.exec("BEGIN");try{const r=stmts.map(s=>s.run());db.exec("COMMIT");return r;}catch(e){db.exec("ROLLBACK");throw e;}}
 }};
 const call=(action,body,actor="a",token="",query="")=>onRequest({env,params:{action},request:new Request(env.APP_BASE_URL+"/api/integrations/apple-health/"+action+query,{method:body?"POST":"GET",headers:{cookie:"__Host-vetra_session="+actor,origin:env.APP_BASE_URL,authorization:"Bearer "+token,"content-type":"application/json"},body:JSON.stringify(body)})});
 db.exec("DROP TABLE wearable_runs; DROP TABLE wearable_links; DROP TABLE wearable_sync_logs");
 assert.equal((await call("status")).status,200);
 const consent={consent:true,share:true};
 assert.equal((await call("connect",consent,"c")).status,403);
 env.APPLE_HEALTH_PILOT="false";
 assert.equal((await call("connect",consent)).status,404);
 env.APPLE_HEALTH_PILOT="true";
 assert.equal((await call("connect",{consent:false,share:false})).status,400);
 const {code}=await (await call("connect",consent)).json();
 const {token}=await (await call("pair",{code})).json();
 assert.ok(token);
 assert.notEqual(db.prepare("SELECT token_hash FROM wearable_links").get().token_hash,token);
 assert.equal((await call("roster",undefined,"a")).status,403);
 assert.equal((await (await call("roster",undefined,"c")).json()).athletes.length,1);
 assert.equal((await call("pair",{code})).status,401);
 const server=createServer(async(req,res)=>{
   const request=new Request("http://127.0.0.1"+req.url,{method:"POST",headers:req.headers,body:req,duplex:"half"});
   const response=await onRequest({request,params:{action:"sync"},env});
   res.writeHead(response.status);res.end(await response.text());
 });
 await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
 t.after(()=>server.close());
 const httpSync=body=>fetch("http://127.0.0.1:"+server.address().port+"/api/integrations/apple-health/sync",{method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+token},body:JSON.stringify(body)});
 const batch={activities:[run,{type:"indoorRunning",startedAt:new Date(Date.now()-7200000).toISOString()}]};
 const sync=body=>call("sync",body,"b",token);
 assert.equal((await sync({activities:Array(26).fill(run)})).status,400);
 assert.equal((await sync({activities:[run,{...run,sleep:8}]})).status,422);
 assert.equal((await sync({...batch,userId:"b"})).status,400);
 assert.equal((await (await httpSync(batch)).json()).imported,2);
 assert.equal((await (await sync(batch)).json()).imported,0);
 assert.equal((await (await call("status",undefined,"b")).json()).total,0);
 const coach=actor=>call("status",undefined,actor,"","?athlete=a");
 assert.equal((await coach("d")).status,403);
 const day=new Date(Date.parse(run.startedAt)-10800000).toISOString().slice(0,10);
 db.prepare("INSERT INTO workouts(id,trainer_id,athlete_id,workout_date,title,status,distance_km) VALUES('x','c','a',?,'Run','released',5)").run(day);
 const {activities}=await (await coach("c")).json();
 assert.equal(activities[0].suggested,true);
 db.prepare("INSERT INTO device_activities(id,user_id,provider,provider_activity_id,title,started_at,distance_meters) VALUES('a1','a','strava','z','Run',?,5000)").run(run.startedAt);
 const cross=await (await call("status")).json();
 assert.equal(cross.activities[0].duplicate,true);
 assert.equal(cross.activities[0].suggested,false);
 assert.equal(Object.values(cross.weeks).reduce((s,w)=>s+w.count,0),1);
 const match={id:activities[0].id,target:"workout:x"};
 assert.equal((await call("match",match,"b")).status,404);
 assert.equal((await call("match",match)).status,200);
 assert.equal((await call("match",match)).status,409);
 assert.equal(db.prepare("SELECT status FROM workouts").get().status,"released");
 db.exec("UPDATE trainer_athletes SET status='inactive'");
 assert.equal((await coach("c")).status,403);
 const rotation=await (await call("rotate",consent)).json();
 assert.equal((await sync(batch)).status,401);
 db.exec("UPDATE wearable_links SET pair_end=1");
 assert.equal((await call("pair",{code:rotation.code})).status,401);
 const again=await (await call("connect",{...consent,share:false})).json();
 const next=await (await call("pair",{code:again.code})).json();
 assert.ok(next.token);
 db.exec("UPDATE trainer_athletes SET status='active'");
 assert.equal((await coach("c")).status,403);
 db.exec("UPDATE wearable_links SET token_end=1");
 assert.equal((await call("sync",batch,"a",next.token)).status,401);
 db.exec("UPDATE wearable_links SET token_end=unixepoch()+3600");
 await call("disconnect",{confirm:true});
 assert.equal((await call("sync",batch,"a",next.token)).status,401);
 assert.equal((await (await call("status")).json()).total,2);
 await call("delete",{confirm:true});
 assert.equal(db.prepare("SELECT count(*) n FROM wearable_runs").get().n,0);
 let response;
 for(let i=0;i<9;i++) response=await call("pair",{code:"invalid"});
 assert.equal(response.status,429);
});
