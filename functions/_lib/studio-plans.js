import {panelToday,shiftPanelDate as shift} from "./panel.js"

const check=(ok,message="Confira os dados do planejamento.",status=400)=>{
  if(!ok) throw Object.assign(new Error(message),{status})
}
const json=JSON.stringify
const uid=()=>crypto.randomUUID()
const valid=d=>typeof d==="string" && /^20\d\d-\d\d-\d\d$/.test(d) && Number.isFinite(Date.parse(d)) && shift(d,0)===d
const day=d=>new Date(d+"T00:00Z").getUTCDay()||7
const pace=n=>Math.floor(n/60)+":"+String(n%60).padStart(2,"0")
const days=(a,b)=>Math.round((Date.parse(a)-Date.parse(b))/86400000)
const earlier=(a,b)=>a<b?a:b
function cutoff(start,mode,until,end){
  if(mode==="all")return end
  if(mode==="manual"){check(valid(until)&&until>=start,"Defina a última data de liberação.");return earlier(until,end)}
  if(mode==="month"){
    const next=new Date(start+"T00:00Z")
    next.setUTCMonth(next.getUTCMonth()+1,1)
    const first=next.toISOString().slice(0,10)
    const following=shift(first,31).slice(0,7)+"-01"
    return earlier(shift(first,Math.min(+start.slice(-2)-1,days(following,first))-1),end)
  }
  check(["7","15"].includes(mode))
  return earlier(shift(start,+mode-1),end)
}
function flatten(t,offset=0,depth=0){
  check(t && depth<=2,"Estrutura da metodologia inválida.")
  if(!["cycle","week"].includes(t.type))return [{t,offset}]
  check(t.items?.length,"Adicione sessões à metodologia.")
  return t.items.flatMap(i=>{
    const w=Number(i.week||1),d=Number(i.day||1)
    check(Number.isInteger(w)&&w>=1&&w<=104&&Number.isInteger(d)&&d>=1&&d<=7)
    return flatten(i.template,offset+(w-1)*7+d-1,depth+1)
  })
}
function prescribe(s,a,o={}){
  const km=Number(o.km??s.km??0),duration=Number(o.minutes??s.fixedMinutes??0)
  check(km>=0&&km<=1000&&Number.isInteger(duration)&&duration>=0&&duration<=1440)
  const zone=String(o.zone??s.zone??"").trim().toUpperCase()
  check(!zone||/^Z[1-5XY]$/.test(zone),"Zona inválida.")
  const band=a.zones?.find(z=>z.name===zone)
  const fast=band?.paceFastSecondsPerKm||null,slow=band?.paceSlowSecondsPerKm||null
  const target=fast&&slow&&zone!=="Z5"?Math.round((fast+slow)/2):null
  const minutes=duration || (km&&target?Math.max(1,Math.round(target*km/60)):null)
  check(!minutes||minutes<=1440)
  const issues=[]
  if(zone && !fast)issues.push("Avaliação ou zona ausente")
  if(zone && fast && !a.zonesReviewed)issues.push("Conferir zonas estimadas")
  if(zone && a.testDate && shift(a.testDate,42)<panelToday())issues.push("Avaliação desatualizada")
  const blocked=Boolean(zone&&!fast)
  const prescribed=zone&&fast?(zone==="Z5"?"< "+pace(fast):pace(fast)+"–"+pace(slow||fast))+"/km":""
  const prescription=[zone+" "+prescribed,s.intensity,s.warmup&&"Aquecimento: "+s.warmup,
    [s.repeat&&s.repeat+"×",s.blocks].filter(Boolean).join(" "),s.recovery&&"Recuperação: "+s.recovery,
    s.cooldown&&"Desaquecimento: "+s.cooldown,s.notes].filter(v=>String(v||"").trim()).join("\n")
  return {...s,zone,km:km||null,minutes,fixedMinutes:duration||null,fast,slow,pace:prescribed,assessmentId:a.assessmentId||null,
    testDate:a.testDate||null,prescription,issues,blocked}
}
const baseSelect=`SELECT s.data_json,w.status,w.cancelled_at,w.replacement_id,w.execution_outcome,
 w.recorded_distance_km,w.recorded_duration_minutes,w.execution_revision FROM studio_sessions s
 JOIN studio_plans p ON p.id=s.plan_id LEFT JOIN workouts w ON w.id=s.id
 WHERE p.assessment_id=? AND p.trainer_id=? AND EXISTS(
 SELECT 1 FROM trainer_athletes a WHERE a.athlete_id=s.athlete_id AND a.trainer_id=p.trainer_id AND a.status='active')`
async function load(db,state){
  const scope=[state.assessmentId,state.trainerId]
  const ids=new Set(state.athletes.map(a=>a.id))
  const groups=new Set(state.groups.map(g=>g.id))
  const {results}=await db.prepare("SELECT data_json,version FROM studio_plans WHERE assessment_id=? AND trainer_id=? ORDER BY created_at DESC").bind(...scope).all()
  const plans=results.map(r=>({...JSON.parse(r.data_json),version:r.version})).filter(p=>!p.groupId||groups.has(p.groupId))
  for(const p of plans)p.athleteIds=p.athleteIds.filter(id=>ids.has(id))
  const allowed=new Set(plans.filter(p=>p.athleteIds.length).map(p=>p.id))
  const rows=await db.prepare(baseSelect+" ORDER BY s.workout_date,s.id").bind(...scope).all()
  const sessions=rows.results.map(r=>{
    const s=JSON.parse(r.data_json)
    const status=r.cancelled_at||r.replacement_id?"cancelled":r.execution_outcome||r.status||(s.live?"cancelled":"reserved")
    return {...s,status,recordedKm:r.recorded_distance_km,recordedMinutes:r.recorded_duration_minutes,
      locked:!!r.execution_revision||!["released","reserved"].includes(status)}
  }).filter(s=>ids.has(s.athleteId)&&allowed.has(s.planId))
  return {plans:plans.filter(p=>allowed.has(p.id)),sessions}
}
export function studioMetrics(sessions,d={}){
  const today=panelToday()
  const rows=sessions.filter(s=>s.status!=="cancelled"&&(!d.groupId||s.groupId===d.groupId)&&(!d.from||s.date>=d.from)&&(!d.to||s.date<=d.to)&&(!d.athleteId||s.athleteId===d.athleteId))
  const released=rows.filter(s=>s.live),due=released.filter(s=>s.date<=today)
  const completed=due.filter(s=>s.status==="completed").length
  const km=due.filter(s=>Number.isFinite(s.recordedKm))
  return {planned:rows.length,released:released.length,completed,missed:due.filter(s=>s.status==="missed").length,
    unrecorded:due.filter(s=>s.date<today&&s.status==="released").length,km:km.length?+km.reduce((n,s)=>n+s.recordedKm,0).toFixed(3):null,
    completion:due.length?Math.round(100*completed/due.length):null,due:due.length}
}
async function conflicts(db,state,rows,existing){
  if(!rows.length)return
  const from=rows.reduce((d,s)=>earlier(d,s.date),rows[0].date),to=rows.reduce((d,s)=>d>s.date?d:s.date,rows[0].date)
  const ids=json([...new Set(rows.map(s=>s.athleteId))])
  const matches=await db.prepare(`WITH athletes AS(SELECT value FROM json_each(?))
    SELECT id,athlete_id,workout_date FROM workouts WHERE athlete_id IN athletes AND workout_date BETWEEN ? AND ?
      AND cancelled_at IS NULL AND replacement_id IS NULL AND status!='planned'
    UNION ALL SELECT s.id,s.athlete_id,s.workout_date FROM running_publication_sessions s JOIN running_publications p ON p.id=s.publication_id
      WHERE s.athlete_id IN athletes AND s.workout_date BETWEEN ? AND ? AND p.published_at IS NOT NULL
      AND p.version=(SELECT MAX(x.version) FROM running_publications x WHERE x.trainer_id=p.trainer_id AND x.athlete_id=p.athlete_id AND x.week_start=p.week_start AND x.published_at IS NOT NULL)`)
    .bind(ids,from,to,from,to).all()
  const editing=new Set(rows.map(s=>s.id))
  const used=new Set(matches.results.filter(r=>!editing.has(r.id)).map(r=>r.athlete_id+r.workout_date))
  const events=new Set()
  for(const s of [...existing.filter(s=>!editing.has(s.id)&&s.status!=="cancelled"),...rows]){
    if(!editing.has(s.id))used.add(s.athleteId+s.date)
    if(s.type==="test")events.add(s.athleteId+s.date)
  }
  const athletes=new Map(state.athletes.map(a=>[a.id,a]))
  for(const r of rows){
    const a=athletes.get(r.athleteId)
    if(!a.availability?.length)r.issues.push("Disponibilidade não informada")
    else if(!a.availability.map(String).includes(String(day(r.date))))r.issues.push("Dia indisponível")
    if(used.has(r.athleteId+r.date))r.issues.push("Outra sessão nessa data")
    used.add(r.athleteId+r.date)
    if([-1,1].some(n=>events.has(r.athleteId+shift(r.date,n))))r.issues.push("Avaliação próxima")
    const race=state.groups.find(g=>g.id===r.groupId)?.raceDate
    if(valid(race)&&Math.abs(days(race,r.date))<=1)r.issues.push("Competição próxima")
    r.issues=[...new Set(r.issues)]
  }
}
const values=`json_extract(value,'$.id'),json_extract(value,'$.planId'),json_extract(value,'$.athleteId'),
 json_extract(value,'$.date'),json_extract(value,'$.live'),json_extract(value,'$.sync'),json_extract(value,'$.version'),value`
function writeSessions(db,rows,update=false){
  const statements=[]
  for(let i=0;i<rows.length;i+=100){
    const page=rows.slice(i,i+100)
    statements.push(db.prepare(`INSERT INTO studio_sessions(id,plan_id,athlete_id,workout_date,live,sync,version,data_json)
      SELECT ${values} FROM json_each(?) WHERE 1 ${update?`ON CONFLICT(id) DO UPDATE SET workout_date=excluded.workout_date,
       live=excluded.live,sync=excluded.sync,version=excluded.version,data_json=excluded.data_json`:""}`).bind(json(page)))
  }
  return statements
}
async function write(db,queries){
  try{await db.batch(queries)}catch(e){
    if(/constraint|studio_conflict|studio_access|studio_history|unique/i.test(String(e)))
      check(false,"Dados alterados. Atualize a turma antes de confirmar.",409)
    throw e
  }
}
const out=(plans,sessions,d)=>({plans,sessions,metrics:studioMetrics(sessions,d)})
export async function studioPlans(env,user,state,d={action:"list"}){
  const db=env.DB,owner=user.user_id,scope=state.assessmentId,today=panelToday()
  check(user.role==="treinador(a)"&&state.trainerId===owner&&scope,"Acesso negado.",403)
  const {plans,sessions}=await load(db,state)
  if(!d.action||d.action==="list")return out(plans,sessions,d)
  const people=new Map(state.athletes.map(a=>[a.id,a]))
  const active=s=>!s.locked&&s.date>=today&&(!s.groupId||state.groups.some(g=>g.id===s.groupId&&!g.archived&&g.athleteIds.includes(s.athleteId)))
  if(["entry-preview","preview","publish"].includes(d.action)){
    const key=String(d.key||"")
    if(d.action==="publish"){
      check(key.length>=8&&key.length<=100&&d.confirmed===true,"Confirme a publicação.")
      const found=await db.prepare("SELECT id FROM studio_plans WHERE assessment_id=? AND trainer_id=? AND request_key=?").bind(scope,owner,key).first()
      if(found)return out(plans.filter(p=>p.id===found.id),sessions.filter(s=>s.planId===found.id),d)
    }
    const t=state.templates.find(t=>t.id===d.templateId&&!t.archived)
    const group=d.groupId&&state.groups.find(g=>g.id===d.groupId&&!g.archived)
    check(!group?.readOnly,"Turma de outro treinador.",403)
    check(!d.templateVersion||t?.version===d.templateVersion,"Modelo alterado. Atualize e revise novamente.",409)
    check(t&&(!d.groupId||group),"Turma ou metodologia indisponível.",404)
    const ids=[...new Set(Array.isArray(d.athleteIds)?d.athleteIds:[])]
    check(ids.length>0&&ids.length<=500&&(group||ids.length===1)&&ids.every(id=>people.has(id)&&(!group||group.athleteIds.includes(id)||d.action==="entry-preview")),"Selecione somente atletas ativos da turma.",403)
    const start=d.start,skip=Number(d.weekOffset||0)*7
    check(valid(start)&&Number.isInteger(skip)&&skip>=0,"Revise o início do ciclo.")
    const items=flatten(t).filter(i=>i.offset>=skip)
    check(items.length&&items.length*ids.length<=30000,"Confira a semana inicial ou reduza o lote.")
    const mode=String(d.mode||"15")
    const last=Math.max(...items.map(i=>i.offset))-skip
    const end=shift(start,last)
    const until=cutoff(start,mode,d.until,end)
    const plan={id:uid(),groupId:group?.id||null,templateId:t.id,templateVersion:t.version,name:t.name,
      athleteIds:ids,version:1,start,end,until,mode,automatic:d.automatic===true&&["7","15","month"].includes(mode),sync:d.sync===true}
    const rows=ids.flatMap(athleteId=>items.map(({t:x,offset},i)=>{
      const o=d.overrides?.[athleteId]||{}
      const date=shift(start,offset-skip)
      const s=prescribe({id:uid(),planId:plan.id,groupId:plan.groupId,athleteId,templateId:x.id,templateVersion:x.version,
        title:x.name,modality:x.type==="test"?"Avaliação":x.modality||"Corrida",type:x.type,date,slot:i,
        live:date<=until,sync:plan.sync,version:1,status:date<=until?"released":"reserved",zone:x.zone,km:x.km,fixedMinutes:x.minutes,
        blocks:x.blocks,warmup:x.warmup,repeat:x.repeat,recovery:x.recovery,cooldown:x.cooldown,notes:x.notes,intensity:x.intensity,
        exception:Boolean(o.zone||o.km||o.minutes)},people.get(athleteId),o)
      if(date<today){s.blocked=true;s.issues.push("Data passada")}
      return s
    }))
    await conflicts(db,state,rows,sessions)
    const stable=rows.map(({id,planId,...session})=>session)
    const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(json(stable)))
    const review=Array.from(new Uint8Array(digest)).join("-")
    if(d.action!=="publish")return {...out([plan],rows,d),review}
    if(d.review!==undefined)check(d.review===review,"A prévia mudou. Volte ao calendário e revise novamente.",409)
    validate(rows,d)
    await write(db,[db.prepare(`INSERT INTO studio_plans(id,trainer_id,assessment_id,group_id,template_id,template_version,request_key,data_json)
      VALUES(?,?,?,?,?,?,?,?)`).bind(plan.id,owner,scope,plan.groupId,t.id,t.version,key,json(plan)),...writeSessions(db,rows)])
    return out([plan],rows,d)
  }
  const queries=[]
  let rows=[]
  if(d.action==="release"){
    const p=plans.find(p=>p.id===d.planId)
    check(p&&valid(d.until)&&d.until>=p.until,"Revise o plano e a data final.")
    p.until=earlier(d.until,p.end)
    rows=sessions.filter(s=>s.planId===p.id&&!s.live&&s.date<=p.until&&active(s)).map(s=>({...s,live:true,status:"released",version:s.version+1}))
    await conflicts(db,state,rows,sessions)
    if(d.confirmed && rows.length)queries.push(schedule(db,p))
  }else if(d.action==="zones"){
    check(Array.isArray(d.athleteIds))
    for(const s of sessions.filter(s=>d.athleteIds.includes(s.athleteId)&&active(s)&&s.zone&&!s.exception&&s.date>today&&(!d.groupId||d.groupId===s.groupId))){
      const next=prescribe({...s,previousPace:s.pace,version:s.version+1},people.get(s.athleteId))
      if(next.pace!==s.pace||next.assessmentId!==s.assessmentId)rows.push(next)
    }
  }else if(d.action==="edit"){
    const target=sessions.find(s=>s.id===d.id)
    check(target&&active(target)&&target.version===Number(d.version),"Sessão já alterada ou encerrada.",409)
    const date=d.date||target.date
    check(valid(date)&&date>=today)
    const delta=days(date,target.date)
    const targets=sessions.filter(s=>s.planId===target.planId&&active(s)&&(
      d.scope==="future"?s.date>=target.date:
      s.slot===target.slot&&(d.scope==="group"|| (d.scope==="selected"?Array.isArray(d.athleteIds)&&d.athleteIds.includes(s.athleteId):s.id===target.id))))
    check(targets.length,"Selecione os atletas da alteração.")
    rows=targets.map(s=>{
      const next=shift(s.date,delta)
      const change={...s,date:next,exception:true,version:s.version+1,title:String(d.title||s.title).slice(0,120)}
      if(d.duplicate)Object.assign(change,{id:uid(),slot:uid(),version:1,live:false,status:"reserved",locked:false})
      if(d.km!=null||d.minutes!=null||d.zone!=null)
        return prescribe(change,people.get(s.athleteId),d)
      return {...change,issues:[]}
    })
    await conflicts(db,state,rows,sessions)
    if(d.duplicate)for(const s of rows)if(s.date>plans.find(p=>p.id===s.planId).end)check(false,"Duplique dentro do ciclo.")
  }else check(false,"Operação desconhecida.")
  if(d.confirmed===true&&rows.length){
    validate(rows,d)
    await write(db,[...queries,...writeSessions(db,rows,!d.duplicate)])
  }
  return out(plans,rows,d)
}
function validate(rows,d){
  check(!rows.some(r=>r.blocked),"Resolva as pendências antes de publicar.",409)
  check(d.acceptConflicts===true||!rows.some(r=>r.issues.length),"Revise e confirme as exceções.",409)
}
function schedule(db,p){
  return db.prepare("UPDATE studio_plans SET data_json=json_set(data_json,'$.until',?),version=version+1 WHERE id=? AND version=?").bind(p.until,p.id,p.version)
}
export async function releaseDue(env){
  const today=panelToday(),db=env.DB
  const {results}=await db.prepare(`SELECT p.id,p.version,p.data_json FROM studio_plans p LEFT JOIN studio_groups g ON g.id=p.group_id
    WHERE json_extract(p.data_json,'$.automatic')=1 AND json_extract(p.data_json,'$.until')<?
    AND json_extract(p.data_json,'$.end')>json_extract(p.data_json,'$.until')
    AND (p.group_id IS NULL OR coalesce(json_extract(g.data_json,'$.archived'),0)=0) LIMIT 100`).bind(today).all()
  let released=0,failed=0
  for(const r of results){
    const p={...JSON.parse(r.data_json),version:r.version}
    const rows=await db.prepare("SELECT data_json FROM studio_sessions WHERE plan_id=? AND live=0 AND workout_date>=?").bind(p.id,today).all()
    p.until=cutoff(shift(p.until,1),p.mode,null,p.end)
    const selected=rows.results.map(x=>JSON.parse(x.data_json)).filter(s=>s.date<=p.until).map(s=>({...s,version:s.version+1,live:true,status:"released"}))
    try{await write(db,[schedule(db,p),...writeSessions(db,selected,true)]);released+=selected.length}catch{failed++}
  }
  return {released,failed}
}
