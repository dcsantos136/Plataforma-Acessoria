// A consulta do treinador é determinística. Nenhum nome ou indicador vai para o modelo.
import { enabled, gemma, authorized } from "./gemma.js";
import { panelToday, shiftPanelDate } from "./panel.js";

const fold = s => String(s).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/\s+/g," ").trim();
const date = d => d.split("-").reverse().join("/");
const message = (answer, ask = false) => ({answer, sources:[], answeredFromKnowledge:true, askExecutionTarget:ask});

function periods(key, today) {
  const monday = shiftPanelDate(today,-((new Date(today+"T12:00:00Z").getUTCDay()+6)%7));
  if (key === "week") return [[monday,today]];
  if (key === "lastWeek") return [[shiftPanelDate(monday,-7),shiftPanelDate(monday,-1)]];
  if (key === "yesterday") return [[shiftPanelDate(today,-1),shiftPanelDate(today,-1)]];
  if (key === "today") return [[today,today]];
  if (key === "month") return [[today.slice(0,8)+"01",today]];
  if (["compare7","compare28"].includes(key)) {
    const n = key === "compare7" ? 7 : 28;
    return [[shiftPanelDate(today,-2*n),shiftPanelDate(today,-n-1)],[shiftPanelDate(today,-n),shiftPanelDate(today,-1)]];
  }
  if ([7,14,28,30,60,90].includes(key)) return [[shiftPanelDate(today,1-key),today]];
  return null;
}

export async function executionSummary(env,user,query,today=panelToday()) {
  if (user.role!=="treinador(a)" || !enabled(env)) return message("A consulta da equipe não está disponível para este perfil.");
  const ranges=periods(query?.period,today);
  if (!ranges) return message("Escolha hoje, ontem, esta semana ou os últimos 7, 14, 28, 30, 60 ou 90 dias.",true);
  const all=query.target==="all";
  const details=query.view==="sessions";
  const metrics=details || query.view==="metrics";
  const metric=["time","distance","pace"].includes(query.metric)?query.metric:"both";
  let id=null;
  if (!all) {
    if (!["name","id"].includes(query.target) || typeof query.value!=="string" || !query.value.trim() || query.value.length>120)
      return message("**Para qual atleta?**",true);
    const roster=await env.DB.prepare(`SELECT DISTINCT u.id,u.name,ap.assistant_context_consent_at AS stamp
      FROM trainer_athletes ta JOIN users u ON u.id=ta.athlete_id
      LEFT JOIN athlete_profiles ap ON ap.user_id=u.id
      WHERE ta.trainer_id=? AND ta.status='active' AND u.role='atleta'
      AND EXISTS (SELECT 1 FROM assessment_trainers m WHERE m.trainer_id=ta.trainer_id AND m.status='active')`)
      .bind(user.user_id).all();
    const key=fold(query.value);
    const matches=roster.results.filter(a=>query.target==="id" ? a.id===query.value :
      fold(a.name)===key || fold(a.name).startsWith(key+" "));
    if (matches.length>1) return message("Preciso do nome completo para identificar uma única pessoa. Você também pode escolher o atleta em **Dados** e pedir as execuções novamente.",true);
    if (!matches.length || !authorized(env,matches[0].stamp))
      return message("Não consegui identificar um único atleta autorizado. Confira o nome em **Dados** ou escolha outro atleta.",true);
    id=matches[0].id;
  }
  // A mesma consulta aplica vínculo, treinador e consentimento antes de contar as sessões.
  const sql=`WITH eligible AS (
    SELECT DISTINCT u.id,u.name FROM trainer_athletes ta JOIN users u ON u.id=ta.athlete_id
    JOIN athlete_profiles ap ON ap.user_id=u.id
    WHERE ta.trainer_id=?1 AND ta.status='active' AND u.role='atleta'
      AND (?2 IS NULL OR u.id=?2) AND length(ap.assistant_context_consent_at)>0
      AND (substr(ap.assistant_context_consent_at,1,4)='cf1:')=?3
      AND EXISTS (SELECT 1 FROM assessment_trainers m WHERE m.trainer_id=ta.trainer_id AND m.status='active')
  ), sessions AS (
    SELECT w.athlete_id AS owner,w.workout_date AS day, 'w:'||w.id AS session_id,
      w.recorded_duration_minutes AS minutes,w.recorded_distance_km AS km,
      COALESCE(w.execution_outcome,CASE WHEN w.status='released' THEN 'unrecorded' ELSE w.status END) AS outcome
    FROM workouts w JOIN eligible e ON e.id=w.athlete_id
    WHERE w.trainer_id=?1 AND w.workout_date BETWEEN ?4 AND ?5
      AND w.status IN ('released','completed','missed') AND w.cancelled_at IS NULL AND w.replacement_id IS NULL
      AND lower(trim(w.modality)) NOT IN ('descanso','descanso programado','rest')
      AND NOT EXISTS (SELECT 1 FROM device_activities d WHERE d.linked_workout_id=w.id AND d.user_id=w.athlete_id)
    UNION ALL
    SELECT s.athlete_id,s.workout_date,'r:'||s.id,NULL,NULL,COALESCE(r.outcome,'unrecorded')
    FROM running_publication_sessions s JOIN eligible e ON e.id=s.athlete_id
    JOIN running_publications p ON p.id=s.publication_id AND p.athlete_id=s.athlete_id AND p.trainer_id=s.trainer_id AND p.published_at IS NOT NULL
    LEFT JOIN running_session_reports r ON r.session_id=s.id AND r.athlete_id=s.athlete_id
    WHERE s.trainer_id=?1 AND s.workout_date BETWEEN ?4 AND ?5
      AND p.version=(SELECT MAX(v.version) FROM running_publications v WHERE v.trainer_id=p.trainer_id
        AND v.athlete_id=p.athlete_id AND v.week_start=p.week_start AND v.published_at IS NOT NULL)
  )
  SELECT e.id,e.name,CASE WHEN s.day<=?6 THEN 0 ELSE 1 END AS bucket,s.outcome,COUNT(s.day) AS n
    ${details?",s.day,s.session_id":""}
    ${metrics?`,SUM(CASE WHEN s.minutes>=0 THEN s.minutes END) AS minutes,
      SUM(CASE WHEN s.km>=0 THEN s.km END) AS km,
      COUNT(CASE WHEN s.minutes>=0 THEN 1 END) AS nt,
      COUNT(CASE WHEN s.km>=0 THEN 1 END) AS nd,
      SUM(CASE WHEN s.minutes>0 AND s.km>0 THEN s.minutes END) AS paired_time,
      SUM(CASE WHEN s.minutes>0 AND s.km>0 THEN s.km END) AS paired_distance,
      COUNT(CASE WHEN s.minutes>0 AND s.km>0 THEN 1 END) AS paired`:""}
  FROM eligible e LEFT JOIN sessions s ON s.owner=e.id
  GROUP BY e.id,e.name,bucket,s.outcome${details?",s.day,s.session_id":""}
  ORDER BY e.name COLLATE NOCASE,e.id,bucket${details?",s.day,s.session_id":""}`;
  const result=await env.DB.prepare(sql).bind(user.user_id,id,gemma(env)?1:0,ranges[0][0],ranges.at(-1)[1],ranges[0][1]).all();
  const labels=ranges.map(([start,end])=>start===end?date(start):date(start)+" a "+date(end));
  // A continuação guarda somente a seleção resolvida. Vínculo e autorização são verificados a cada pedido.
  const executionContext={...(all?{target:"all"}:{target:"id",value:id}),period:query.period,
    view:details?"sessions":metrics?"metrics":"summary",metric:metrics?metric:"both"};
  const meta={executionContext,analysisPeriod:labels.join(" e "),answeredFromKnowledge:true,
    sources:[{id:"execucoes",title:"Sessões publicadas e registros autorizados do treinador"}]};
  if(!result.results.length) return message("Nenhum atleta autorizado disponível para esta consulta.",true);
  if(metrics) return metricTable(result.results,ranges.length>1?labels:[],meta);
  const people=new Map();
  for(const row of result.results){
    if(!people.has(row.id)) people.set(row.id,{name:row.name,counts:ranges.map(()=>new Map())});
    if(row.n) people.get(row.id).counts[row.bucket].set(row.outcome,Number(row.n));
  }
  const rows=[];
  const keys=["completed","partial","missed","replaced","unrecorded"];
  for(const {name,counts} of people.values()) counts.forEach((counts,i)=>{
    rows.push([name,...(ranges.length>1?[labels[i]]:[]),...keys.map(k=>counts.size?String(counts.get(k)||0):"—")]);
  });
  return {
    answer:all?"**Execuções da equipe** · "+people.size+(people.size===1?" atleta autorizado":" atletas autorizados"):"**Execuções de treino**",
    table:{caption:"Execuções de treino",headers:["Atleta",...(ranges.length>1?["Período"]:[]),"Concluídos","Parciais","Não realizados","Substituídos","Sem registro"],rows,
      note:"O traço indica ausência de sessões elegíveis. Sem registro não significa falta. Treinos ligados a dispositivos ficam de fora."},
    ...meta
  };
}

// Os relatórios do planejador registram o resultado, sem tempo ou distância realizados.
// Mantê-los no denominador evita apresentar uma soma parcial como medição completa.
const number = n=>n.toLocaleString("pt-BR",{maximumFractionDigits:3});
function measurementCells(r,metric) {
  const covered=n=>n<r.n?" ("+n+" de "+r.n+")":"";
  const time=r.nt?number(r.minutes)+" min"+covered(r.nt):"—";
  const distance=r.nd?number(r.km)+" km"+covered(r.nd):"—";
  if (metric==="time") return [time];
  if (metric==="distance") return [distance];
  if (metric==="pace") {
    const seconds=Math.round(r.paired_time*60/r.paired_distance);
    return [r.paired?Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0")+" min/km"+covered(r.paired):"—"];
  }
  return [time,distance];
}

function metricTable(records,labels,meta) {
  const {view,metric,target}=meta.executionContext;
  const detail=view==="sessions";
  const columns={time:["Tempo"],distance:["Distância"],both:["Tempo","Distância"],pace:["Pace médio"]}[metric];
  const headers=["Atleta",...(detail?["Data","Execução"]:labels.length?["Período","Execuções"]:["Execuções"]),...columns];
  const rows=[],totals=new Map();
  for (const r of records) {
    if (!totals.has(r.id)) totals.set(r.id,Array.from({length:labels.length||1},()=>({name:r.name,n:0})));
    if (!r.n || !["completed","partial"].includes(r.outcome)) continue;
    if (detail) rows.push([r.name,date(r.day),r.outcome==="partial"?"Parcial":"Concluído",...measurementCells(r,metric)]);
    else {
      const t=totals.get(r.id)[r.bucket];
      for(const key of ["n","minutes","km","nt","nd","paired_time","paired_distance","paired"])
        t[key]=(t[key]||0)+Number(r[key]||0);
    }
  }
  if (!detail) for (const buckets of totals.values()) buckets.forEach((t,i)=>{
    rows.push([t.name,...(labels.length?[labels[i]]:[]),String(t.n),...measurementCells(t,metric)]);
  });
  const title=detail?"Detalhes por treino":metric==="pace"?"Pace médio":columns.join(" e ").replace("e Distância","e distância");
  const note="Somente execuções concluídas ou parciais, sem treinos vinculados a dispositivos. O traço indica ausência de medição. "+
    (metric==="pace"?"O pace usa tempo total e distância total das mesmas sessões com ambas as medidas positivas. ":"")+
    (detail?"A data é a da sessão publicada.":"Entre parênteses, quantas execuções têm medição.");
  if (!rows.length) return {...meta,answer:"Não há execuções concluídas ou parciais nesse período para detalhar."};
  return {...meta,answer:"**"+title+(target==="all"?" da equipe":"")+"** · "+meta.analysisPeriod,
    table:{caption:"Execuções de treino",headers,rows,note}};
}
