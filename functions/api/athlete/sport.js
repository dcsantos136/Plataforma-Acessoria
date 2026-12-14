import {getSession,reply,parseJson,sameOrigin,rateLimit} from "../../_lib/auth.js";
import {history,stats,rules,calculate} from "../../_lib/sport.js";
import {shiftPanelDate} from "../../_lib/panel.js";
import {getProfilePhoto} from "../../_lib/s3.js";

const fields=["feed","stats","badges","heart","map","city","network","personal","photo"];
const normalize=v=>String(v||"").trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/^@/,"");
const valid=s=>/^[a-z0-9][a-z0-9._]{1,28}[a-z0-9]$/.test(s)&&!s.includes("..")&&!/^(admin|app|api|login|vetra|suporte|vito|profile|settings|root|help|oficial|u|moderador|support)$/.test(s);
const fail=(error="Perfil indisponível ou acesso restrito.",status=403)=>reply({error},status);
const ok=()=>reply({ok:true});
const blocked="NOT EXISTS(SELECT 1 FROM sport_edges b WHERE b.state='blocked' AND ((b.actor=?1 AND b.target=p.owner) OR (b.target=?1 AND b.actor=p.owner)))";
const notices={following:"Novo seguidor",pending:"Pedido de acesso",like:"Curtida na sua atividade",cheer:"Celebração de conquista",comment:"Comentário na atividade",badge:"Nova medalha",level:"Novo nível",record:"Novo recorde pessoal"};
export async function inbox(env,id,unread=false){
 const rows=await env.DB.prepare(`SELECT i.id,i.kind,i.item,i.created AS created_at,i.seen,p.handle FROM sport_inbox i
 LEFT JOIN sport_profiles p ON p.owner=i.actor WHERE i.recipient=?1 AND (?2=0 OR i.seen=0) AND ${blocked}
 ORDER BY i.created DESC LIMIT 100`).bind(id,+unread).all();
 return rows.results.map(r=>({id:"sport:"+r.id,title:notices[r.kind],body:"Abrir no perfil esportivo",read_at:r.seen? r.created_at:null,created_at:r.created_at,
  route:["pending","following"].includes(r.kind)?"profile?network=1":"profile?"+(r.item.startsWith("m")&&/^m\d+$/.test(r.item)?"tab=2&medal="+r.item.slice(1):r.kind==="level"?"tab=2":"item="+encodeURIComponent(r.item))}));
}
async function run({request,env},write){
 const session=await getSession(request,env),params=new URL(request.url).searchParams;
 const me=session?.role==="atleta"?session.user_id:"";
 if(write&&(!me||!await sameOrigin(request,env)))return fail();
 const d=write?await parseJson(request):Object.fromEntries(params);
 if(!d||typeof d!=="object")return fail();
 const action=String(d.action||""),handle=normalize(d.handle),item=String(d.item||"");
 if(write&&!await rateLimit(env,request,"sport:"+me,60,60))return fail("Muitas ações. Aguarde um minuto.",429);
 const db=env.DB,q=(sql,...args)=>db.prepare(sql).bind(...args);
 const list=async(...args)=>(await q(...args).all()).results;
 if(!write&&action==="search"&&me){
  const term=String(d.term||"").trim().slice(0,50);
  return reply({people:term.length<2?[]:await list(`SELECT p.handle,CASE WHEN p.private=0 AND json_extract(policy,'$.personal')=0 THEN u.name END name
   FROM sport_profiles p JOIN users u ON u.id=p.owner WHERE p.owner<>?1 AND p.listed=1 AND ${blocked} AND
   (instr(p.handle,lower(?2)) OR (p.private=0 AND json_extract(policy,'$.personal')=0 AND instr(lower(u.name),lower(?2)))) LIMIT 30`,me,term)});
 }
 if(!write&&action==="available"&&me)return reply({available:valid(handle)&&!await q("SELECT 1 FROM sport_profiles WHERE handle=? AND owner<>? UNION ALL SELECT 1 FROM sport_retired WHERE handle=?",handle,me,handle).first()});
 if(write&&action==="save"){
  if(!valid(handle)||typeof d.bio!=="string"||d.bio.length>240||String(d.city||"").length>60||String(d.sport||"").length>40)return fail("Revise o identificador (3 a 30 caracteres), esporte, cidade e biografia.",400);
  try{
   await q(`INSERT INTO sport_profiles(owner,handle,bio,city,sport) VALUES(?,?,?,?,?) ON CONFLICT(owner) DO UPDATE SET handle=excluded.handle,bio=excluded.bio,city=excluded.city,sport=excluded.sport,revision=revision+1`,me,handle,d.bio.trim(),String(d.city||""),String(d.sport||"")).run();
  }catch(err){if(/unique|reserved/i.test(err.message))return fail("Identificador em uso.",409);throw err;}
  return ok();
 }
 if(write&&action==="privacy"){
  if(!fields.every(k=>[0,1,2].includes(d.policy?.[k])))return fail("Visibilidade inválida.",400);
  await q(`INSERT INTO sport_profiles(owner,policy,listed,private,alerts) VALUES(?,?,?,?,?) ON CONFLICT(owner) DO UPDATE SET policy=excluded.policy,listed=excluded.listed,private=excluded.private,alerts=excluded.alerts,revision=revision+1`,
   me,JSON.stringify(Object.fromEntries(fields.map(k=>[k,d.policy[k]]))),+(d.listed===true),+(d.private!==false),+(d.alerts!==false)).run();
  return ok();
 }
 if(!handle&&!me)return fail();
 if(d.handle&&!handle)return fail();
 if(!handle&&action==="public")return fail();
 const p=await db.prepare(`SELECT u.id owner,u.name,ap.created_at joined,ap.training_goal goal,ap.primary_modality modality,
  (SELECT cp.organization FROM trainer_athletes ta JOIN coach_profiles cp ON cp.user_id=ta.trainer_id WHERE ta.athlete_id=u.id AND ta.status='active' ORDER BY ta.is_primary DESC LIMIT 1) team,
  s.handle,s.bio,s.city,s.sport,s.policy,s.private,s.listed,s.alerts,s.favorites
  FROM users u LEFT JOIN sport_profiles s ON s.owner=u.id LEFT JOIN athlete_profiles ap ON ap.user_id=u.id WHERE u.role='atleta' AND ${handle?"s.handle=?":"u.id=?"}`).bind(handle||me).first();
 if(!p)return fail();
 const owner=p.owner,mine=owner===me&&d.action!=="public",policy=JSON.parse(p.policy||"{}");
 const edge=async(a,b)=>(await q("SELECT state FROM sport_edges WHERE actor=? AND target=?",a,b).first())?.state;
 const out=await edge(me,owner),incoming=await edge(owner,me);
 if(write&&action==="unblock"&&out==="blocked"){await q("DELETE FROM sport_edges WHERE actor=? AND target=? AND state='blocked'",me,owner).run();return ok();}
 if(out==="blocked"||incoming==="blocked")return fail("Perfil bloqueado ou indisponível.");
 const follower=out==="following"&&action!=="public",hidden=!mine&&p.private!==0&&!follower;
 const allow=k=>mine||(!hidden&&(policy[k]===0||policy[k]===1&&follower));
 const notify=async(kind,key)=>{
  if(p.alerts===0||me===owner&&!["badge","level","record"].includes(kind))return;
  await q("INSERT OR IGNORE INTO sport_inbox(id,recipient,actor,kind,item) VALUES(?,?,?,?,?)",crypto.randomUUID(),owner,me,kind,key).run();
 };
 if(write&&me!==owner){
  if(action==="block"){
   await db.batch([q("INSERT OR REPLACE INTO sport_edges VALUES(?,?,'blocked')",me,owner),q("DELETE FROM sport_edges WHERE actor=? AND target=? AND state!='blocked'",owner,me),
    q("DELETE FROM sport_inbox WHERE (recipient=? AND actor=?) OR (actor=? AND recipient=?)",me,owner,me,owner)]);
   return ok();
  }
  if(action==="follow"){
   if(!await q("SELECT 1 FROM sport_profiles WHERE owner=? AND handle IS NOT NULL",me).first())return fail("Defina seu @ antes de seguir.");
   const state=p.private?"pending":"following";
   if((await q("INSERT OR IGNORE INTO sport_edges VALUES(?,?,?)",me,owner,state).run()).meta.changes)await notify(state,"network");
   return ok();
  }
  if(["remove","unfollow","accept"].includes(action)){
   const [a,b]=action==="unfollow"?[me,owner]:[owner,me];
   if(action==="accept")await q("UPDATE sport_edges SET state='following' WHERE actor=? AND target=? AND state='pending'",a,b).run();
   else await q("DELETE FROM sport_edges WHERE actor=? AND target=? AND state!='blocked'",a,b).run();
   await q("DELETE FROM sport_inbox WHERE actor=? AND recipient=? AND item='network'",a,b).run();
   return ok();
  }
 }
 if(!write&&action==="network"&&allow("network")){
  const relations=await list(`SELECT p.handle,e.state,e.actor=?2 outgoing FROM sport_edges e JOIN sport_profiles p ON p.owner=CASE WHEN e.actor=?2 THEN e.target ELSE e.actor END
   WHERE (e.actor=?2 OR e.target=?2) AND (e.state='following' AND ${blocked} OR (?3 AND (e.state='pending' OR e.actor=?2 AND e.state='blocked'))) AND p.handle IS NOT NULL ORDER BY p.handle`,me,owner,+mine);
  return reply({relations});
 }
 if(!write&&action==="photo"&&allow("photo")){
  const obj=await q("SELECT profile_photo_key FROM users WHERE id=?",owner).first();
  if(!obj?.profile_photo_key)return fail();
  const file=await getProfilePhoto(env,owner);
  if(!file.ok)return fail();
  const bytes=new Uint8Array(await file.arrayBuffer());
  if(!/^RIFF....WEBPVP8[ L]/s.test(String.fromCharCode(...bytes.slice(0,16)))||new DataView(bytes.buffer).getUint32(16,true)+21<bytes.length)return fail();
  return new Response(bytes,{headers:{"content-type":"image/webp","cache-control":"private,no-store","x-content-type-options":"nosniff"}});
 }
 const base={mine,handle:p.handle,hidden,relation:out,member:Boolean(me),name:allow("personal")?p.name:null,
  photo:allow("photo"),bio:allow("personal")?p.bio:null,sport:allow("personal")?p.sport||p.modality:null,
  city:allow("city")?p.city:null,joined:allow("personal")?p.joined:null,team:allow("personal")?p.team:null,goal:allow("personal")?p.goal:null};
 if(mine)Object.assign(base,{policy,listed:!!p.listed,private:p.private!==0,alerts:p.alerts!==0});
 if(hidden&&!write)return action==="photo"||action==="thread"||action==="network"?fail():reply(base);
 if(!write&&allow("network")){
  base.network=await q(`SELECT count(CASE WHEN e.target=?2 THEN 1 END) followers,count(CASE WHEN e.actor=?2 THEN 1 END) following FROM sport_edges e JOIN sport_profiles p ON p.owner=CASE WHEN e.actor=?2 THEN e.target ELSE e.actor END WHERE e.state='following' AND (e.actor=?2 OR e.target=?2) AND ${blocked}`,me,owner).first();
 }
 if(!write&&["photo","network"].includes(action))return fail();
 if(!mine&&!allow("feed")&&!allow("stats")&&!allow("badges")&&!write)return reply(base);
 const {rows,score,review,today}=await history(env,owner);
 const active=rows.find(x=>x.id===item),medal=/^m(?:[0-9]|1[0-3])$/.test(item)&&score.badges.includes(+item.slice(1));
 const canItem=Boolean(active&&allow("feed")||medal&&allow("badges"));
 const comments=async()=>list(`SELECT e.id,e.body,p.handle,e.actor=?1 own,e.created FROM sport_events e JOIN sport_profiles p ON p.owner=e.actor WHERE e.owner=?2 AND e.item=?3 AND e.kind='comment' AND ${blocked} AND NOT EXISTS(SELECT 1 FROM sport_edges b WHERE b.state='blocked' AND ((b.actor=e.actor AND b.target=?2) OR (b.target=e.actor AND b.actor=?2))) ORDER BY e.created DESC LIMIT 100`,me,owner,item);
 if(!write&&action==="thread")return active&&allow("feed")&&me?reply({comments:await comments()}):fail();
 if(write){
  if(mine&&action==="sync"){
   const previous=await q("SELECT * FROM sport_progress WHERE owner=?",me).first();
   const credits=JSON.stringify(score.credits),badges=JSON.stringify(score.badges);
   if(previous?.credits===credits&&previous.badges===badges)return ok();
   const result=previous?await q("UPDATE sport_progress SET credits=?,badges=?,version=?,updated=CURRENT_TIMESTAMP WHERE owner=? AND credits=? AND badges=?",credits,badges,rules.version,me,previous.credits,previous.badges).run():
    await q("INSERT OR IGNORE INTO sport_progress(owner,credits,badges,version) VALUES(?,?,?,?)",me,credits,badges,rules.version).run();
   if(!previous||!result.meta.changes)return ok();
   const earned=score.badges.filter(i=>!JSON.parse(previous.badges).includes(i));
   const promoted=score.level>1+Math.floor(Object.values(JSON.parse(previous.credits)).reduce((n,e)=>n+e.points,0)/rules.step);
   for(const i of earned)await notify("badge","m"+i);
   for(const r of rows.filter(r=>r.record&&!JSON.stringify(previous.credits).includes(r.id)).slice(0,1))await notify("record",r.id);
   if(promoted)await notify("level",String(score.level));
   return reply({promoted,earned});
  }
  if(mine&&action==="review"&&review.some(r=>r.id===item)&&["separate","duplicate"].includes(d.decision)){
   await q("INSERT OR IGNORE INTO sport_review VALUES(?,?,?)",owner,item,d.decision).run();return ok();
  }
  if(mine&&action==="favorites"){
   const f=d.favorites;
   if(!Array.isArray(f)||f.length>3||new Set(f).size!==f.length||!f.every(i=>score.badges.includes(i)))return fail("Selecione até três medalhas conquistadas.",400);
   await q("INSERT INTO sport_profiles(owner,favorites) VALUES(?,?) ON CONFLICT(owner) DO UPDATE SET favorites=excluded.favorites",me,JSON.stringify(f)).run();
   return ok();
  }
  const comment=typeof d.comment==="string"?d.comment:"";
  if(action==="report"&&(!mine||comment)&&(!item||canItem)&&(!comment||(await comments()).some(c=>c.id===comment&&!c.own))&&Number.isInteger(d.reason)&&d.reason>=0&&d.reason<6){
   await q("INSERT OR IGNORE INTO sport_reports(actor,owner,item,reason) VALUES(?,?,?,?)",me,owner,comment||item||"profile",String(d.reason)).run();return ok();
  }
  if(!canItem||!await q("SELECT 1 FROM sport_profiles WHERE owner=? AND handle IS NOT NULL",me).first())return fail("Defina seu @ no perfil antes de interagir.");
  if(action==="like"&&active||action==="cheer"&&medal&&!mine){
   if(d.on===true){
    if((await q("INSERT OR IGNORE INTO sport_events(id,owner,item,actor,kind) VALUES(?,?,?,?,?)",crypto.randomUUID(),owner,item,me,action).run()).meta.changes)await notify(action,item);
   }else await q("DELETE FROM sport_events WHERE owner=? AND item=? AND actor=? AND kind=?",owner,item,me,action).run();
   return ok();
  }
  if(active&&action==="delete"){
   await q("DELETE FROM sport_events WHERE id=? AND owner=? AND item=? AND kind='comment' AND (actor=? OR owner=?)",comment,owner,item,me,me).run();return ok();
  }
  if(active&&action==="comment"){
   const body=typeof d.body==="string"?d.body.trim():"";
   if(!body||body.length>500||/[<>]/.test(body))return fail("Use texto simples de até 500 caracteres.",400);
   if(comment){
    if(!(await q("UPDATE sport_events SET body=? WHERE id=? AND actor=? AND owner=? AND item=? AND kind='comment'",body,comment,me,owner,item).run()).meta.changes)return fail();
   }else{
    await q("INSERT INTO sport_events(id,owner,item,actor,kind,body) VALUES(?,?,?,?,'comment',?)",crypto.randomUUID(),owner,item,me,body).run();
    await notify("comment",item);
   }return ok();
  }
  return fail();
 }
 const project=r=>({id:r.id,date:r.date,kind:r.kind,m:r.m,s:r.s,hr:allow("heart")?r.hr:null,
  ...(allow("badges")?{xp:r.xp,record:r.record}:{}),...(mine?{detail:r.detail,stamp:r.stamp,title:r.title,provider:r.provider,kcal:r.kcal}:{})});
 if(allow("feed")){
  base.count=rows.length;
  const first=d.cursor?rows.findIndex(r=>r.id===d.cursor)+1:0;
  base.feed=(item?rows.filter(r=>r.id===item):rows.slice(first,first+6)).map(project);
  if(!item&&first+6<rows.length)base.cursor=base.feed.at(-1).id;
 }
 if(allow("stats")){
  const from=["7","30","90"].includes(d.period)?shiftPanelDate(today,1-Number(d.period)):d.period==="year"?today.slice(0,4)+"-01-01":d.from||"";
  const filtered=rows.filter(r=>r.date>=from&&r.date<=(d.to||today));
  base.stats=stats(filtered);
  const best=calculate(filtered.filter(r=>r.eligible).reverse().map(r=>({...r}))).records;
  base.stats.records=Object.fromEntries(Object.entries(best).map(([k,r])=>[k,{s:r.s,date:r.date}]));
 }
 if(allow("badges")){
  const {credits,records,...visible}=score;
  base.score=visible;base.favorites=JSON.parse(p.favorites||"[]").filter(i=>score.badges.includes(i));
  if(!mine)delete visible.progress;
 }
 if(mine){
  base.review=review;
  base.rules=rules;
  if(action==="ledger")base.ledger=await list("SELECT event,points,created FROM sport_ledger WHERE owner=? ORDER BY id DESC LIMIT 100",me);
 }
 if(me&&action!=="public"){
  const keys=[...(base.feed||[]).map(r=>r.id),...(base.score?.badges||[]).map(i=>"m"+i)];
  base.events=await list(`SELECT e.item,e.kind,count(*) n,max(e.actor=?1) own FROM sport_events e JOIN sport_profiles p ON p.owner=e.actor
   WHERE e.owner=?2 AND e.item IN (SELECT value FROM json_each(?3)) AND ${blocked}
   AND NOT EXISTS(SELECT 1 FROM sport_edges b WHERE b.state='blocked' AND ((b.actor=e.actor AND b.target=?2) OR (b.target=e.actor AND b.actor=?2)))
   GROUP BY e.item,e.kind`,me,owner,JSON.stringify(keys));
 }
 return reply(base);
}
export const onRequestGet=ctx=>run(ctx,false);
export const onRequestPost=ctx=>run(ctx,true);