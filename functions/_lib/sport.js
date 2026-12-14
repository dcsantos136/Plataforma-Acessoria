import {panelToday,shiftPanelDate as shift} from "./panel.js";
import {configured as garmin} from "./garmin.js";
import {polarConfigured as polar} from "./polar.js";
import {zeppConfigured as zepp} from "./zepp.js";
import {sha256} from "./auth.js";
import {performanceRows} from "./athlete-performance.js";

export const rules={version:1,day:10,days:5,bonus:20,cap:70,step:100,
 ranks:[[51,"Lenda Vetra"],[36,"Elite"],[21,"Competidor"],[11,"Atleta"],[6,"Explorador"],[1,"Iniciante"]]};
const monday=d=>shift(d,-((new Date(d+"T12:00Z").getUTCDay()+6)%7));
const sport=s=>["corrida|run","cicl|bike|ride|cycling","muscul|strength|weight","caminh|walk","nat[aç]|swim","funcional"].findIndex(x=>new RegExp(x,"i").test(s));
const total=(a,k)=>a.some(x=>x[k]!=null)?a.reduce((n,x)=>n+(x[k]??0),0):null;
export function stats(rows){
 const runs=rows.filter(x=>x.kind===0&&x.m>0&&x.s>0);
 const months={},types=Array(7).fill(0);
 for(const r of rows){
  types[r.kind]++;
  const month=months[r.date.slice(0,7)]??={count:0,m:null};
  month.count++;
  if(r.m!=null)month.m+=r.m;
 }
 return {count:rows.length,m:total(rows,"m"),s:total(rows,"s"),pace:runs.length?1000*total(runs,"s")/total(runs,"m"):null,
  days:new Set(rows.map(r=>r.date)).size,weeks:new Set(rows.map(r=>monday(r.date))).size,months,types};
}
export function calculate(rows,awards=[],full=false){
 const weeks=new Map(),credits={},records={},badges=[],distances=[5000,10000,21097.5,42195];
 let xp=0,km=0,best=0,improved=false;
 for(const r of rows){
  const week=monday(r.date),days=weeks.get(week)||0;
  r.xp=0;
  if(!credits[r.date]&&days<rules.days){
   credits[r.date]={source:r.id,points:rules.day};weeks.set(week,days+1);xp+=rules.day;r.xp=rules.day;
  }
  if(r.kind!==0||!r.m)continue;
  km+=r.m/1000;best=Math.max(best,r.m);
  if(r.valid&&r.s>0&&distances.includes(r.m)){
   const prev=records[r.m];
   if(!prev||r.s<prev.s){
    if(prev){improved=true;r.record=true;}
    records[r.m]={date:r.date,s:r.s,id:r.id};
   }
  }
 }
 for(const a of awards){
  if(!["goal","challenge"].includes(a.kind))continue;
  const key="bonus:"+monday(a.day);
  if(!credits[key]){credits[key]={source:a.kind,points:rules.bonus};xp+=rules.bonus;}
 }
 const has=k=>awards.some(a=>a.kind===k);
 const progress=[+!!rows.length,...distances.map(n=>best/n),...[100,500,1000].map(n=>km/n),+full,+has("cycle"),+improved,+has("challenge"),+has("monthly"),+has("goal")];
 progress.forEach((v,i)=>{if(v>=1)badges.push(i);});
 const level=1+Math.floor(xp/rules.step);
 return {xp,level,rank:rules.ranks.find(([n])=>level>=n)[1],remaining:rules.step-xp%rules.step,credits,records,badges,progress:progress.map(v=>Math.min(100,Math.floor(v*1000)/10))};
}
const sources=`SELECT 'Strava' provider, c.provider_account_id account,d.provider_activity_id native,d.started_at stamp,d.sport_type sport,d.duration_seconds s,d.distance_meters m,d.linked_workout_id link,d.average_heart_rate hr,d.calories kcal
 FROM device_activities d JOIN wearable_connections c ON c.user_id=d.user_id AND c.provider=d.provider WHERE d.user_id=?1 AND c.expired=0
 UNION ALL SELECT 'Garmin',g.account,g.id,g.started_at,NULL,g.duration_seconds,g.distance_meters,l.workout_id,NULL,NULL FROM garmin_activities g JOIN garmin_connections c ON c.account=g.account LEFT JOIN garmin_workout_links l ON l.account=g.account AND l.activity_id=g.id WHERE c.user_id=?1 AND c.expired=0
 UNION ALL SELECT 'Polar',p.account,p.id,p.started_at,NULL,p.duration_seconds,p.distance_meters,NULL,NULL,NULL FROM polar_activities p JOIN polar_connections c ON c.account=p.account WHERE c.user_id=?1 AND c.expired=0
 UNION ALL SELECT 'Zepp',z.connection_id,z.summary_id,z.started_at,z.sport,z.duration_seconds,z.distance_meters,z.workout_id,NULL,NULL FROM zepp_activities z JOIN zepp_connections c ON z.connection_id=c.id WHERE c.user_id=?1 AND c.expired=0
 UNION ALL SELECT 'Arquivo',athlete_id,id,started_at,sport,duration_seconds,distance_meters,workout_id,NULL,NULL FROM workout_file_imports WHERE athlete_id=?1`;
export async function history(env,owner){
 const today=panelToday();
 const all=async sql=>(await env.DB.prepare(sql).bind(owner).all()).results;
 const [plans,devices,decisions,awards]=await Promise.all([
  performanceRows(env,{user_id:owner},"1900-01-01",today),all(sources),all("SELECT * FROM sport_review WHERE owner=?"),all("SELECT day,kind FROM sport_awards WHERE owner=? ORDER BY day,kind")]);
 const available={Garmin:garmin(env),Polar:polar(env),Zepp:zepp(env),Strava:Boolean(env.STRAVA_CLIENT_ID&&env.STRAVA_CLIENT_SECRET&&env.WEARABLES_ENCRYPTION_KEY),Arquivo:true};
 const rows=[],review=[],byPlan=new Map(),agenda=new Map();
 for(const p of plans){
  const key=monday(p.date);
  if(shift(key,6)<today)agenda.set(key,(agenda.get(key)??true)&&p.outcome==="completed");
  if(!["completed","partial","substituted"].includes(p.outcome))continue;
  const r={source:p.source+":"+p.id,provider:"Vetra",date:p.date,title:p.title,kind:sport(p.modality),
    m:p.actualDistanceKm==null?null:p.actualDistanceKm*1000,s:p.actualDurationMinutes==null?null:p.actualDurationMinutes*60,
    eligible:p.outcome==="completed",detail:{blocks:p.prescription,effort:p.effort,feedback:p.coachFeedback,note:p.athleteComment,planned:p.prescribedDurationMinutes,km:p.prescribedDistanceKm}};
  rows.push(r);byPlan.set(p.id,r);
 }
 for(const d of devices.sort((a,b)=>Number(!a.link)-Number(!b.link)||String(a.stamp).localeCompare(String(b.stamp)))){
  if(!available[d.provider]||!d.stamp||!Number.isFinite(Date.parse(d.stamp))||Date.parse(d.stamp)>Date.now())continue;
  const date=panelToday(new Date(d.stamp)),kind=sport(d.sport);
  let r=byPlan.get(d.link);
  if(d.link&&!r)continue;
  if(!r){
   const source=JSON.stringify([d.provider,d.account,d.native]),id=await sha256(owner+source);
   const decision=decisions.find(x=>x.item===id)?.decision;
   if(decision==="duplicate")continue;
   if(!decision&&rows.some(x=>x.date===date&&(x.kind===kind||kind<0||x.kind<0)&&
     (!x.stamp||Math.abs(Date.parse(x.stamp)-Date.parse(d.stamp))<600000)&&
     (x.s==null||d.s==null||Math.abs(x.s-d.s)<180||x.m!=null&&d.m!=null&&Math.abs(x.m-d.m)<150))){
    review.push({id,date,provider:d.provider,m:d.m,s:d.s});continue;
   }
   r={source,date,kind,eligible:true};rows.push(r);
  }
  if(!r.stamp)Object.assign(r,{date,provider:d.provider,stamp:d.stamp,m:d.m??r.m??null,s:d.s??r.s??null,hr:d.hr,kcal:d.kcal,valid:d.m!=null&&d.s!=null});
 }
 for(const r of rows){r.id=await sha256(owner+r.source);delete r.source;if(r.kind<0)r.kind=6;}
 rows.sort((a,b)=>a.date.localeCompare(b.date)||String(a.stamp||"").localeCompare(String(b.stamp||""))||a.id.localeCompare(b.id));
 const score=calculate(rows.filter(r=>r.eligible),awards.filter(a=>a.day<=today),[...agenda.values()].some(Boolean));
 return {rows:rows.reverse(),review,score,today};
}