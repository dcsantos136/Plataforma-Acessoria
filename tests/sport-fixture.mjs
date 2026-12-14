import {DatabaseSync} from "node:sqlite";
import {readFileSync,readdirSync} from "node:fs";
import {sha256} from "../functions/_lib/auth.js";
import {panelToday,shiftPanelDate} from "../functions/_lib/panel.js";
export async function fixture(){
 const db=new DatabaseSync(":memory:");
 db.exec("PRAGMA foreign_keys=ON");
 const root=new URL("../",import.meta.url);
 for(const path of ["api/migrations/0001_create_users.sql",...readdirSync(new URL("migrations/",root)).filter(x=>x.endsWith(".sql")).sort().map(x=>"migrations/"+x)])db.exec(readFileSync(new URL(path,root),"utf8"));
 for(const [id,name] of [["ana","Ana Lima"],["rui","Rui Souza"],["bia","Bia Silva"],["coach","Treinador"]]){
  db.prepare("INSERT INTO users(id,name,email,email_normalized,role,password_salt,password_hash,terms_accepted_at) VALUES(?,?,?,?,?,'','','')").run(id,name,id+"@example.test",id+"@example.test",id==="coach"?"treinador(a)":"atleta");
  db.prepare("INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,'2099-01-01')").run(await sha256(id),id);
  if(id!=="coach")db.prepare("INSERT INTO sport_profiles(owner,handle,bio,sport,city,listed) VALUES(?,?,?,'Corrida','São Paulo, SP',1)").run(id,id+".teste","Corro cedo, de preferência no parque. Próxima meta: meus primeiros 21 km.");
 }
 db.exec("INSERT INTO trainer_athletes(trainer_id,athlete_id,is_primary) VALUES('coach','ana',1); INSERT INTO wearable_connections(user_id,provider,provider_account_id,access_token_enc,refresh_token_enc,token_expires_at) VALUES('ana','strava','fixture','','',9999999999)");
 for(let i=0;i<18;i++){
  const day=shiftPanelDate(panelToday(),-i-1),m=i===0?8200:i%2?10000:5000;
  db.prepare("INSERT INTO workouts(id,trainer_id,athlete_id,workout_date,title,modality,status,execution_outcome,recorded_duration_minutes,recorded_distance_km,prescription) VALUES(?,'coach','ana',?,?,'Corrida','completed','completed',?,?,?)").run("w"+i,day,i?"Corrida leve":"Volta pelo parque",Math.round(m/166),m/1000,"BLOCO PRIVADO");
  db.prepare("INSERT INTO device_activities(id,user_id,provider,provider_activity_id,title,sport_type,started_at,duration_seconds,distance_meters,linked_workout_id,average_heart_rate) VALUES(?,'ana','strava',?,'Privado','Run',?,?,?,?,145)").run("d"+i,"s"+i,day+"T09:30:00Z",Math.round(m*.36)+i*3,m,"w"+i);
 }
 db.exec("UPDATE sport_profiles SET favorites='[2,10,8]' WHERE owner='ana'");
 const DB={prepare(sql){return {bind(...args){
  const s=db.prepare(sql.replace(/\?(\d+)/g,":v$1"));
  const pars=sql.includes("?1")?[Object.fromEntries(args.map((a,i)=>["v"+(i+1),a]))]:args;
  return {first:()=>s.get(...pars),all:()=>({results:s.all(...pars)}),run:()=>({meta:s.run(...pars)})};
 }};},batch(stmts){db.exec("BEGIN");try{const results=stmts.map(s=>s.run());db.exec("COMMIT");return results;}catch(e){db.exec("ROLLBACK");throw e;}}};
 return {db,env:{DB,STRAVA_CLIENT_ID:"fixture",STRAVA_CLIENT_SECRET:"fixture",WEARABLES_ENCRYPTION_KEY:"fixture"}};
}