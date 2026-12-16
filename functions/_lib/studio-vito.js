import {panelToday,shiftPanelDate as shift} from "./panel.js"
import {studioMetrics} from "./studio-plans.js"
import {authorized,gemma} from "./gemma.js"

const cache=new Map()
const date=d=>typeof d==="string" && /^20\d\d-\d\d-\d\d$/.test(d) && Number.isFinite(Date.parse(d)) && shift(d,0)===d
function fail(message,status=403){throw Object.assign(new Error(message),{status})}

// Only metrics are cached, never names, conversations or prescriptions.
// Resolve current permissions and linked activities before every cache lookup.
const scope=`WITH roster AS (
 SELECT m.athlete_id id,ap.assistant_context_consent_at stamp,m.id membership
 FROM studio_groups g
 JOIN assessment_trainers t ON t.assessment_id=g.assessment_id AND t.trainer_id=g.trainer_id AND t.status='active'
 JOIN studio_memberships m ON m.group_id=g.id AND m.left_at IS NULL
 JOIN trainer_athletes l ON l.trainer_id=g.trainer_id AND l.athlete_id=m.athlete_id AND l.status='active'
 JOIN users u ON u.id=m.athlete_id AND u.role='atleta'
 JOIN athlete_profiles ap ON ap.user_id=u.id AND substr(ap.assistant_context_consent_at,1,4)='cf1:'
 WHERE g.assessment_id=? AND g.trainer_id=? AND g.id=? AND coalesce(json_extract(g.data_json,'$.archived'),0)=0
 AND (? IS NULL OR m.athlete_id=?)
), eligible AS (
 SELECT s.id sid,s.athlete_id,s.workout_date
 FROM studio_sessions s JOIN studio_plans p ON p.id=s.plan_id
 WHERE p.assessment_id=? AND p.trainer_id=? AND p.group_id=? AND s.workout_date BETWEEN ? AND ?
 AND NOT EXISTS (SELECT 1 FROM device_activities d WHERE d.user_id=s.athlete_id AND d.linked_workout_id=s.id)
)
SELECT r.*,e.sid,e.workout_date FROM roster r LEFT JOIN eligible e ON e.athlete_id=r.id`

export async function studioVito(env,user,state,data,result){
  const {assessmentId,trainerId}=state
  const {groupId,from,to}=data, athleteId=data.athleteId||null
  if(user.role!=="treinador(a)" || user.user_id!==trainerId ||
     !state.groups.some(g=>g.id===groupId && g.trainerId===trainerId && !g.archived))fail("Selecione uma turma ativa da sua carteira.")
  if(!gemma(env)||env.ASSISTANT_PERSONAL_CONTEXT_ENABLED!=="true")fail("A consulta de dados pelo Vito está desativada.")
  if(!date(from)||!date(to)||to<from||(athleteId&&typeof athleteId!=="string"))fail("Confira o atleta e o período.",400)
  const today=panelToday()
  const start=from<shift(today,-89)?shift(today,-89):from
  const end=to>shift(today,14)?shift(today,14):to
  if(start>end)fail("Escolha um período nos últimos 90 dias ou nos próximos 14 dias.",400)
  const keys=[assessmentId,trainerId,groupId]
  const links=await env.DB.prepare(scope).bind(...keys,athleteId,athleteId,...keys,start,end).all()
  const roster=new Map(),eligible=new Map()
  for(const x of links.results){
    if(!authorized(env,x.stamp))continue
    roster.set(x.id,[x.membership,x.stamp])
    if(x.sid)eligible.set(x.sid,x)
  }
  const people=state.athletes.filter(a=>roster.has(a.id))
  if(!people.length)fail("Nenhum atleta selecionado possui vínculo ativo e autorização para esta análise.")
  const byId=new Map(people.map(a=>[a.id,[]]))
  const sessions=[]
  for(const s of result.sessions){
    const link=eligible.get(s.id)
    if(!link||link.id!==s.athleteId||link.workout_date!==s.date||!byId.has(link.id)||s.groupId!==groupId||s.status==="cancelled")continue
    const record={date:s.date,live:s.live,status:s.status,recordedKm:s.recordedKm,conflict:!!s.issues?.length}
    byId.get(link.id).push(record)
    sessions.push(record)
  }
  const input=[...keys,athleteId,start,end,today,[...roster],[...byId]]
  const key=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(input))))).join(".")
  const now=Date.now()
  for(const [k,v] of cache)if(v.until<=now)cache.delete(k)
  let entry=cache.get(key)
  if(!entry){
    const {due,...metrics}=studioMetrics(sessions)
    const stats=people.map(a=>{
      const records=byId.get(a.id)
      const {missed,unrecorded,km,completed}=studioMetrics(records)
      return {missed,unrecorded,km,completed,conflicts:records.filter(s=>s.conflict).length}
    })
    entry={metrics,stats,until:now+60000}
    if(cache.size>=32)cache.delete(cache.keys().next().value)
    cache.set(key,entry)
  }
  const rows=people.map((a,i)=>({...entry.stats[i],name:a.name,assessment:
    !date(a.testDate)?"Sem avaliação":shift(a.testDate,42)<today?"Desatualizada":!a.zones?.length?"Sem zonas":"Atualizada"}))
  const metrics={...entry.metrics}
  const format=d=>d.split("-").reverse().join("/")
  const intro=metrics.planned?`Há ${metrics.missed} treino(s) marcado(s) como não realizado(s) e ${metrics.unrecorded} sem registro após a data prevista.`:"Não encontrei sessões elegíveis nesse período."
  const summary=`De ${format(start)} a ${format(end)}. ${intro} Considerei somente atletas ativos com autorização e sessões do Studio sem vínculo com dispositivos. Avaliações refletem a situação atual.`
  return {metrics,rows,summary}
}
