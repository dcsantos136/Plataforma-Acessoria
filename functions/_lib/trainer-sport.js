import {performanceRows} from "./athlete-performance.js";
import {history,stats} from "./sport.js";
import {shiftPanelDate} from "./panel.js";


// A carteira autoriza as sessões da prescrição, nunca o histórico social completo.
export async function trainerSport(env,profile,trainer,viewer,params,today){
 const owner=profile.id;
 const social=await env.DB.prepare("SELECT handle,private,policy,bio,city,sport,favorites FROM sport_profiles WHERE owner=?").bind(owner).first();
 const policy=JSON.parse(social?.policy||"{}");
 const visible=field=>social?.private===0&&policy[field]===0;
 const data={name:profile.name,team:profile.training_group,goal:profile.training_goal,
  photo:Boolean(profile.has_photo&&viewer===trainer),coach:profile.trainer_name,watch:profile.watch_model,
  handle:visible("personal")?social.handle:null,bio:visible("personal")?social.bio:null,
  sport:visible("personal")?social.sport:null,city:visible("city")?social.city:null};
 const sessions=await performanceRows(env,{user_id:trainer},"1900-01-01",today,true,owner);
 const rows=sessions.filter(r=>["completed","partial","substituted"].includes(r.outcome)).map(r=>({
  key:r.source+":"+r.id,date:r.date,title:r.title,provider:r.source==="running_planner"?"Calculadora":"Vetra",
  kind:new Map([["corrida",0],["ciclismo",1],["musculação",2],["caminhada",3],["natação",4],["funcional",5]]).get(r.modality?.trim().toLowerCase())??6,
  m:r.actualDistanceKm==null?null:r.actualDistanceKm*1000,s:r.actualDurationMinutes==null?null:r.actualDurationMinutes*60,
  detail:{blocks:r.prescription,planned:r.prescribedDurationMinutes,km:r.prescribedDistanceKm,effort:r.effort}
 })).sort((a,b)=>b.date.localeCompare(a.date)||b.key.localeCompare(a.key));
 const cursor=params.get("cursor");
 const start=cursor?rows.findIndex(r=>r.key===cursor)+1:0;
 data.count=rows.length;
 data.feed=rows.slice(start,start+6).map(({key,...r})=>({...r,id:key}));
 if(start+6<rows.length)data.cursor=rows[start+5].key;
 const period=params.get("period")||"30";
 const from=["7","30","90"].includes(period)?shiftPanelDate(today,1-Number(period)):period==="year"?today.slice(0,4)+"-01-01":params.get("from")||"";
 const to=params.get("to")||today;
 data.stats=stats(rows.filter(r=>r.date>=from&&r.date<=to));
 data.stats.records={};
 if(visible("badges")){
  const {score}=await history(env,owner);
  const {xp,level,rank,remaining,badges}=score;
  data.score={xp,level,rank,remaining,badges};
  data.favorites=JSON.parse(social.favorites).filter(i=>badges.includes(i));
 }
 return data;
}