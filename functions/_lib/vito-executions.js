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
  let id=null;
  if (!all) {
    if (!["name","id"].includes(query.target) || typeof query.value!=="string" || !query.value.trim() || query.value.length>120)
      return message("Para qual atleta? Informe o nome ou diga **todos os atletas**.",true);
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
    SELECT w.athlete_id AS owner,w.workout_date AS day,
      COALESCE(w.execution_outcome,CASE WHEN w.status='released' THEN 'unrecorded' ELSE w.status END) AS outcome
    FROM workouts w JOIN eligible e ON e.id=w.athlete_id
    WHERE w.trainer_id=?1 AND w.workout_date BETWEEN ?4 AND ?5
      AND w.status IN ('released','completed','missed') AND w.cancelled_at IS NULL AND w.replacement_id IS NULL
      AND lower(trim(w.modality)) NOT IN ('descanso','descanso programado','rest')
      AND NOT EXISTS (SELECT 1 FROM device_activities d WHERE d.linked_workout_id=w.id AND d.user_id=w.athlete_id)
    UNION ALL
    SELECT s.athlete_id,s.workout_date,COALESCE(r.outcome,'unrecorded')
    FROM running_publication_sessions s JOIN eligible e ON e.id=s.athlete_id
    JOIN running_publications p ON p.id=s.publication_id AND p.published_at IS NOT NULL
    LEFT JOIN running_session_reports r ON r.session_id=s.id AND r.athlete_id=s.athlete_id
    WHERE s.trainer_id=?1 AND s.workout_date BETWEEN ?4 AND ?5
      AND p.version=(SELECT MAX(v.version) FROM running_publications v WHERE v.trainer_id=p.trainer_id
        AND v.athlete_id=p.athlete_id AND v.week_start=p.week_start AND v.published_at IS NOT NULL)
  )
  SELECT e.id,e.name,CASE WHEN s.day<=?6 THEN 0 ELSE 1 END AS bucket,s.outcome,COUNT(s.day) AS n
  FROM eligible e LEFT JOIN sessions s ON s.owner=e.id
  GROUP BY e.id,e.name,bucket,s.outcome ORDER BY e.name COLLATE NOCASE,e.id,bucket`;
  const result=await env.DB.prepare(sql).bind(user.user_id,id,gemma(env)?1:0,ranges[0][0],ranges.at(-1)[1],ranges[0][1]).all();
  const people=new Map();
  for(const row of result.results){
    if(!people.has(row.id)) people.set(row.id,{name:row.name,counts:ranges.map(()=>new Map())});
    if(row.n) people.get(row.id).counts[row.bucket].set(row.outcome,Number(row.n));
  }
  if(!people.size) return message("Nenhum atleta autorizado disponível para esta consulta.",true);
  const rows=[];
  const labels=ranges.map(([start,end])=>start===end?date(start):date(start)+" a "+date(end));
  const keys=["completed","partial","missed","replaced","unrecorded"];
  for(const {name,counts} of people.values()) counts.forEach((counts,i)=>{
    rows.push([name,...(ranges.length>1?[labels[i]]:[]),...keys.map(k=>counts.size?String(counts.get(k)||0):"—")]);
  });
  return {
    answer:all?"**Execuções da equipe** · "+people.size+(people.size===1?" atleta autorizado":" atletas autorizados"):"**Execuções de treino**",
    table:{caption:"Execuções de treino",headers:["Atleta",...(ranges.length>1?["Período"]:[]),"Concluídos","Parciais","Não realizados","Substituídos","Sem registro"],rows,
      note:"O traço indica ausência de sessões elegíveis. Sem registro não significa falta. Treinos ligados a dispositivos ficam de fora."},
    analysisPeriod:labels.join(" e "),answeredFromKnowledge:true,
    sources:[{id:"execucoes",title:"Sessões publicadas e registros autorizados do treinador"}]
  };
}
