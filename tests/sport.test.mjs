import test from "node:test";
import assert from "node:assert/strict";
import {fixture} from "./sport-fixture.mjs";
import {onRequestGet,onRequestPost,inbox} from "../functions/api/athlete/sport.js";
import {calculate,stats,history} from "../functions/_lib/sport.js";
import {panelToday,shiftPanelDate} from "../functions/_lib/panel.js";
const origin="https://vetra.test";
async function setup(t){
 const {db,env}=await fixture();
 t.after(()=>db.close());
 async function call(who,body={},status=200){
  const get=typeof body==="string";
  const request=new Request(origin+"/api/athlete/sport?"+(get?body:""),{method:get?"GET":"POST",headers:{origin,cookie:"__Host-vetra_session="+who},body:get?undefined:JSON.stringify(body)});
  const response=await (get?onRequestGet:onRequestPost)({request,env});
  const result=await response.json();
  assert.equal(response.status,status,result.error);return result;
 }
 return {db,env,call};
}
test("XP semanal, bônus único, limiar, ritmo ponderado e medidas ausentes",()=>{
 const rows=Array.from({length:14},(_,i)=>({id:String(i),date:"2026-12-"+(14+i%7),kind:0,m:1000,s:300}));
 const score=calculate(rows,[{day:"2026-12-15",kind:"goal"},{day:"2026-12-16",kind:"challenge"}]);
 assert.equal(score.xp,70);
 assert.equal(stats([{kind:0,m:1000,s:300,date:"2026-12-10"},{kind:0,m:3000,s:1200,date:"2026-12-11"}]).pace,375);
 assert.equal(stats([]).m,null);
 assert.equal(calculate(Array.from({length:136},(_,i)=>({date:shiftPanelDate("2020-01-01",7*i),id:i}))).level,14);
});
test("sincronização repetida, cursor, correção, estorno e medalhas",async t=>{
 const {call,db,env}=await setup(t);
 const a=await call("ana","");
 assert.equal(a.count,18);assert.equal(a.feed.length,6);assert.ok(a.score.badges.includes(10));
 assert.notEqual((await call("ana","cursor="+a.cursor)).feed[0].id,a.feed[0].id);
 await call("ana",{action:"favorites",favorites:[0,1,2,8]},400);
 await call("ana",{action:"favorites",favorites:[10,1,0]});
 for(let i=0;i<2;i++)await call("ana",{action:"sync"});
 const sum=()=>db.prepare("SELECT sum(points) n FROM sport_ledger").get().n;
 assert.equal(sum(),a.score.xp);
 db.exec("UPDATE workouts SET cancelled_at='yes'");
 await call("ana",{action:"sync"});assert.equal(sum(),0);
 assert.equal((await history(env,"ana")).score.badges.length,0);
 assert.equal((await call("ana","")).favorites.length,0);
});
test("visibilidade, relações, comentários, avisos, moderação e bloqueio",async t=>{
 const {call,env}=await setup(t);
 const handle="ana.teste",path="handle="+handle;
 await call("coach",{action:"follow",handle},403);
 await call("ana",{action:"follow",handle},403);
 assert.equal((await call("",path)).hidden,true);
 await call("rui",{action:"save",handle:"ÁNA.TESTE",bio:""},409);
 await call("rui",{action:"save",handle:"admin",bio:""},400);
 const policy={feed:1,stats:2,badges:1,map:2,heart:2,personal:2,city:2,network:1,photo:2};
 await call("ana",{action:"privacy",policy,private:true,alerts:true});
 await call("rui",{action:"follow",handle});
 assert.equal((await call("rui",path)).hidden,true);
 await call("ana",{action:"accept",handle:"rui.teste"});
 const p=await call("rui",path),item=p.feed[0].id;
 assert.equal(p.feed[0].hr,null);assert.ok(!JSON.stringify(p).includes("PRIVADO"));assert.ok(!p.stats);
 for(let i=0;i<2;i++)await call("rui",{action:"like",handle,item,on:true});
 assert.equal((await inbox(env,"ana")).filter(r=>r.title.includes("Curtida")).length,1);
 await call("rui",{action:"comment",handle,item,body:"<script>"},400);
 await call("rui",{action:"comment",handle,item,body:"Muito bem!"});
 const thread=path+"&action=thread&item="+item,comment=(await call("ana",thread)).comments[0].id;
 await call("ana",{action:"comment",item,body:"alterar",comment},403);
 await call("ana",{action:"delete",item,comment});
 assert.equal((await call("rui",thread)).comments.length,0);
 await call("rui",{action:"cheer",handle,item:"m0",on:true});
 await call("ana",{action:"block",handle:"rui.teste"});
 await call("rui",path,403);
 await call("rui",{action:"follow",handle},403);
 assert.equal((await inbox(env,"ana")).length,0);
});
test("reconciliação, exposição pública e revogação imediata",async t=>{
 const {call,db}=await setup(t);
 db.exec("INSERT INTO device_activities(id,user_id,provider,provider_activity_id,title,sport_type,started_at,duration_seconds,distance_meters) SELECT 'dupe',user_id,provider,'clone',title,sport_type,started_at,duration_seconds,distance_meters FROM device_activities WHERE id='d0'");
 const before=await call("ana","");
 assert.equal(before.review.length,1);assert.equal(before.count,18);
 await call("ana",{action:"review",item:before.review[0].id,decision:"duplicate"});
 const policy={feed:0,stats:2,badges:2,map:2,heart:2,personal:2,city:2,network:2,photo:2};
 await call("ana",{action:"privacy",policy,private:false});
 const guest=await call("","handle=ana.teste");
 assert.equal(guest.count,18);assert.equal(guest.name,null);assert.ok(!guest.score);
 assert.doesNotMatch(JSON.stringify(guest),/PRIVADO|Volta pelo parque|Lima|145 bpm|São Paulo/);
 assert.equal(guest.feed[0].hr,null);
 await call("ana",{action:"privacy",policy,private:true});
 assert.ok(!(await call("","handle=ana.teste")).feed);
 await call("","action=photo&handle=ana.teste",403);
});
test("promoção, medalha, preferência de avisos e busca protegida",async t=>{
 const {call,db,env}=await setup(t);
 db.exec("UPDATE workouts SET cancelled_at='yes'");
 await call("ana",{action:"sync"});
 db.exec("UPDATE workouts SET cancelled_at=NULL");
 const r=await call("ana",{action:"sync"});
 assert.ok(r.promoted&&r.earned.includes(0));
 assert.ok((await inbox(env,"ana")).some(n=>n.title==="Novo nível"));
 assert.equal((await call("rui","action=search&term=Lima")).people.length,0);
 assert.equal((await call("rui","action=search&term=ana")).people.length,1);
 await call("ana",{action:"block",handle:"rui.teste"});
 assert.equal((await call("rui","action=search&term=ana")).people.length,0);
});
test("identificador antigo reservado e acesso anônimo sem dados privados",async t=>{
 const {call}=await setup(t);
 await call("ana",{action:"save",handle:"ana.nova",bio:""});
 await call("rui",{action:"save",handle:"ana.teste",bio:""},409);
 await call("","handle=ana.teste",403);
 const a=await call("","handle=ana.nova");
 assert.equal(a.hidden,true);assert.equal(a.name,null);
 await call("",{action:"sync"},403);
});
test("histórico extenso respeita teto por semana e a correção não duplica o saldo",()=>{
 const events=Array.from({length:5000},(_,i)=>({id:i,date:shiftPanelDate("2019-01-07",Math.floor(i/2)),kind:0,m:5000,s:1500}));
 const score=calculate(events);
 assert.equal(score.xp,357*50+10);
 assert.equal(calculate(events.reverse()).xp,score.xp);
});
import {onRequestGet as trainerRead} from "../functions/api/trainer/athlete-profile.js";
test("perfil do treinador isola carteira, visibilidade, períodos, paginação e revogação",async t=>{
 const {call,env,db}=await setup(t);
 const read=async(id="ana",extra="",actor="coach",status=200)=>{
  const response=await trainerRead({env,request:new Request(origin+"/api/trainer/athlete-profile?section=sport&id="+id+extra,{headers:{cookie:"__Host-vetra_session="+actor}})});
  assert.equal(response.status,status);return response.json();
 };
 await read("rui","","coach",404);
 await read("ana","","ana",403);
 await read("ana","&assessmentId=other","coach",404);
 const a=await read();
 assert.equal(a.count,18);assert.equal(a.feed.length,6);
 assert.equal(a.score,undefined);assert.equal(a.bio,null);assert.equal(a.handle,null);
 assert.equal((await read("ana","&period=7")).stats.count,6);
 assert.notEqual((await read("ana","&cursor="+encodeURIComponent(a.cursor))).feed[0].id,a.feed[0].id);
 assert.ok(!JSON.stringify(a).includes("average_heart_rate"));
 const policy={feed:2,stats:2,badges:0,map:2,heart:2,personal:0,city:2,network:2,photo:2};
 await call("ana",{action:"privacy",policy,private:false});
 const visible=await read();
 assert.equal(visible.score.xp,140);assert.equal(visible.handle,"ana.teste");
 assert.equal(visible.city,null);assert.equal(visible.score.credits,undefined);
 db.exec("UPDATE trainer_athletes SET status='inactive' WHERE athlete_id='ana'");
 await read("ana","","coach",404);
});