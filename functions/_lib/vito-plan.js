import { panelToday, shiftPanelDate } from "./panel.js";
import { cleanComment } from "./assistant-context.js";
import { gemma, infer } from "./gemma.js";

const dayLabel = date => date.split("-").reverse().join("/");
const fold = text => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const futurePlan = /\b(treinos?|corridas?|sessoes|sessao|agenda|programacao|prescri\w*|rodagem|intervalado|longao|tiros|ritmo|pace|intensidade|distancia|duracao|correr|treinar|descanso|aquecimento|blocos?|desaquecimento)\b/;

// O cliente não fornece uma consulta SQL, uma sessão ou um atleta alternativo.
export function planRequest(q, today=panelToday(), focusedId="") {
  if (!futurePlan.test(q) || /\b(ontem|passado|passada|compare|comparar|registrei|realizei|conclui|historico|como foi|ja fiz|executei|executado|corri|treinei|feedback|execucoes|nao aparece|nao acho|sumiu|cancelar|remarcar|excluir)\b/.test(q)) return null;
  if (/^(como|onde) (consulto|consultar|abrir|abro|ver|vejo|registrar|registro|publicar|publico|acesso|encontro)\b/.test(q)) return null;
  let date,workoutId;
  const dates=[...q.matchAll(/\b(?:(\d{4}-\d\d-\d\d)|(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?|depois de amanha|amanha|hoje)\b/g)];
  if (dates.length>1) return {clarify:"Qual dia você quer consultar primeiro? Informe uma data por vez."};
  if (dates.length) {
    const [word,iso,d,m,y]=dates[0];
    if (d) {
      const md=m.padStart(2,"0")+"-"+d.padStart(2,"0");
      date=(y || today.slice(0,4))+"-"+md;
      if (!y && date<today && today.slice(5,7)==="12" && Number(m)===1) date=(Number(today.slice(0,4))+1)+"-"+md;
    } else date=iso || shiftPanelDate(today,word==="hoje"?0:word==="amanha"?1:2);
    if (!Number.isFinite(Date.parse(date)) || shiftPanelDate(date,0)!==date) return {clarify:"Não reconheci essa data. Pode informá-la como dia/mês/ano?"};
    if (date<today) return null;
    if (date>shiftPanelDate(today,14)) return {clarify:"A consulta da agenda vai até "+dayLabel(shiftPanelDate(today,14))+". Qual dia dentro desse período você quer conferir?"};
  } else if (focusedId && /\b(?:este treino|esse treino|neste treino|nesse treino|desse treino|deste treino|esta sessao|essa sessao|treino aberto)\b/.test(q)) {
    workoutId=focusedId;
  } else if (!/\bproxim[oa] (?:treino|corrida|sessao|rodagem|longao)\b/.test(q)) return null;
  const focus=/\b(ritmo|pace|zona|intensidade)\b/.test(q)?"ritmo":/\b(blocos?|etapas?|aquecimento|desaquecimento|tiros|intervalos?)\b/.test(q)?"etapas":"geral";
  return {workoutId,start:date||today,end:date||shiftPanelDate(today,14),focus,
    tips:/\b(dicas?|sugest\w*|insights?|orient\w*|recomend\w*|ajude|ajuda|conselhos?|prepar\w*|cuidados?|estrategia|executar|fazer|analise|analis\w*|explique|explica|como|detalh\w*)\b/.test(q)};
}

// Reutiliza a autorização da conversa. Consulta a janela pedida antes de limitar resultados.
export async function loadPlans(env, athleteId, trainerId, plan) {
  if (!athleteId) throw new Error("Atleta não informado");
  return queryPlans(env,athleteId,trainerId,plan);
}

async function queryPlans(env,athleteId,trainerId,plan) {
  const team=athleteId===null;
  if (team && !trainerId) throw new Error("Equipe sem treinador");
  const bind=[...(team?[]:[athleteId]),plan.start,plan.end,...(trainerId?[trainerId]:[])];
  const scope=alias=>`${team?"":alias+".athlete_id=? AND "}${alias}.workout_date BETWEEN ? AND ?
    ${trainerId?"AND "+alias+".trainer_id=?":""}
    AND EXISTS (SELECT 1 FROM trainer_athletes ta WHERE ta.athlete_id=${alias}.athlete_id
      AND ta.trainer_id=${alias}.trainer_id AND ta.status='active')
    ${team?`AND EXISTS (SELECT 1 FROM athlete_profiles ap JOIN users u ON u.id=ap.user_id
       WHERE u.id=${alias}.athlete_id AND u.role='atleta' AND length(ap.assistant_context_consent_at)>0
       AND (substr(ap.assistant_context_consent_at,1,4)='cf1:')=${gemma(env)?1:0})
       AND EXISTS (SELECT 1 FROM assessment_trainers m WHERE m.trainer_id=${alias}.trainer_id AND m.status='active')`:""}`;
  const [standard,running]=await Promise.all([
    env.DB.prepare(`SELECT w.athlete_id AS owner,w.workout_date AS date,w.title,w.modality,w.prescription AS blocks,
        w.duration_minutes AS minutes,w.distance_km AS km
      FROM workouts w WHERE ${scope("w")} AND w.status='released'
        AND w.cancelled_at IS NULL AND w.replacement_id IS NULL ${plan.workoutId?"AND w.id=?":""}
        AND NOT EXISTS (SELECT 1 FROM device_activities d WHERE d.linked_workout_id=w.id AND d.user_id=w.athlete_id)
      ORDER BY w.workout_date,w.created_at,w.id`).bind(...bind,...(plan.workoutId?[plan.workoutId]:[])).all(),
    plan.workoutId ? {results:[]} : env.DB.prepare(`SELECT s.athlete_id AS owner,s.workout_date AS date,s.title,s.session_type AS kind,s.blocks_text AS blocks,
        s.duration_minutes AS minutes,s.intensity_text AS intensity,s.intensity_type AS intensityType,
        s.pace_fast_seconds_per_km AS fast,s.pace_slow_seconds_per_km AS slow,s.notes
      FROM running_publication_sessions s JOIN running_publications p ON p.id=s.publication_id
        AND p.trainer_id=s.trainer_id AND p.athlete_id=s.athlete_id AND p.published_at IS NOT NULL
      WHERE ${scope("s")} AND p.version=(SELECT MAX(v.version) FROM running_publications v
        WHERE v.athlete_id=p.athlete_id AND v.trainer_id=p.trainer_id AND v.week_start=p.week_start AND v.published_at IS NOT NULL)
        AND NOT EXISTS (SELECT 1 FROM running_session_reports r WHERE r.session_id=s.id AND r.athlete_id=s.athlete_id)
      ORDER BY s.workout_date,s.position,s.id`).bind(...bind).all()
  ]);
  const rows=[...standard.results,...running.results].sort((a,b)=>a.date.localeCompare(b.date));
  if (team || plan.workoutId || plan.start===plan.end) return rows;
  const next=rows.find(row=>!isRest(row));
  return next ? rows.filter(row=>row.date===next.date && !isRest(row)) : [];
}

const isRest = r=>/^(?:descanso(?: programado)?|rest)$/i.test((r.modality||r.kind||"").trim());
const pace = seconds => Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0");
const positive = n=>Number.isFinite(n) && n>0;
const numeric = n=>n.toLocaleString("pt-BR",{maximumFractionDigits:3});
const safe = (value,limit=3000)=>cleanComment(value,limit).replace(/(\d)\s*\*\s*(?=\d)/g,"$1 × ").replace(/[\[\]*_`#<>|~\\]/g," ").replace(/\s+/g," ").trim();
function describe(row) {
  const rest=isRest(row);
  const title=safe(row.title,180) || (rest?"Descanso":"Treino");
  const kind=({quality:"Qualidade",continuous:"Corrida leve contínua",easy:"Treino leve"})[row.kind] || safe(row.modality,80) || "Corrida";
  const blocks=safe(row.blocks), notes=safe(row.notes,1200);
  const paceRange=row.intensityType==="pace" && Number.isInteger(row.fast) && Number.isInteger(row.slow) && row.fast>0 && row.slow>=row.fast
    ? pace(row.fast)+"–"+pace(row.slow)+" min/km" : "";
  const intensity=paceRange || safe(row.intensity,300);
  const metrics=[positive(row.minutes)?numeric(row.minutes)+" min":"",positive(row.km)?numeric(row.km)+" km":""].filter(Boolean);
  const description=fold([title,kind,blocks,intensity].join(" "));
  const cues=[
    [/\baquecimento/,"aquecimento"],[/desaquecimento|volta a calma/,"volta à calma"],
    [/intervalad|tiros|repetico|\d\s*[x×]\s*\d/,"repetições"],[/recupera|pausa/,"recuperação"],
    [/progressiv/,"progressivo"],[/leve|regenerativ|confortavel/,"leve"],[/longao|longa distancia/,"longão"],
    [/continu/,"contínuo"],[/subida/,"subida"]
  ].filter(([test])=>test.test(description)).map(([,label])=>label);
  return {title,kind,metrics,blocks,notes,intensity,paceRange,cues,rest};
}

function localTip(s) {
  if (s.cues.includes("repetições")) return "Conte cada repetição separadamente. Ao revisar o treino, compare a primeira e a última sem misturar os trechos de recuperação com os de esforço.";
  if (s.cues.includes("progressivo")) return "Identifique em que ponto muda cada etapa. Compare os trechos separadamente em vez de usar só a média do treino.";
  if (s.cues.includes("leve")) return "Observe se o esforço se mantém confortável do começo ao fim. Registre se o terreno mudou essa percepção.";
  if (s.paceRange) return "Confira as parciais dos trechos para os quais a faixa foi prescrita. O ritmo médio da sessão inteira pode esconder variações.";
  if (s.cues.includes("longão")) return "Compare como o esforço evolui no início, no meio e no fim. Anote onde a percepção de esforço mudou.";
  if (s.blocks) return "Antes de começar, identifique a ordem das etapas. No registro, anote em qual delas o esforço foi diferente do previsto.";
  if (s.metrics.length) return "Use a meta publicada como referência e anote como o esforço mudou entre o início e o fim da sessão.";
  return "A publicação não detalha as etapas. Confirme o objetivo com o treinador antes de definir um alvo de esforço.";
}

// O modelo recebe só o resumo técnico. A prescrição literal e as notas ficam na Vetra.
async function suggestion(env,s,focus) {
  const fallback=localTip(s);
  if (!gemma(env) || (!s.metrics.length && !s.cues.length && !s.intensity) || !/^(corrida|corrida leve contínua|qualidade|treino leve|running)$/i.test(s.kind)) return fallback;
  // Preservar a ordem e as medidas dos blocos sem retransmitir texto livre ou nomes.
  const etapas=fold(s.blocks).match(/\b(?:aquecimento|desaquecimento|tiros?|repeticoes|pausas?|recuperacao|trote|caminhada|corrida|subida|descida|intervalos?|leve|moderad[oa]|forte|progressiv[oa]|ritmo|z[1-5])\b|\b\d{1,2}\s*[x×]|\b\d{1,2}:\d{2}\b|\b\d{1,4}(?:[.,]\d{1,2})?\s*(?:minutos?|min|segundos?|seg|s|km|m|metros?)\b/g);
  const intensidade=fold(s.intensity).match(/\b(?:z[1-5]|leve|confortavel|moderad[oa]|forte|progressiv[oa]|ritmo|regenerativ[oa])\b|\b\d{1,2}:\d{2}\b/g);
  const summary={tipo:s.kind,metas:s.metrics,ritmo:s.paceRange,etapas:etapas?.slice(0,100),
    intensidade:intensidade?.slice(0,15),caracteristicas:s.cues,foco:focus};
  try {
    const result=await infer(env.VITO_DB,env.VITO_AI,"chat",[
      {role:"system",content:"Dê uma única dica prática em português do Brasil para observar o esforço na corrida publicada. Use uma característica explícita do resumo técnico. Sem saudações, perguntas, números, metas novas, alterações no treino, prescrição de intensidade, saúde, links ou instruções de navegação. Máximo de duas frases."},
      {role:"user",content:JSON.stringify(summary)}
    ],160,0.15,6000);
    const tip=result.response.trim();
    if (tip.length<30 || tip.length>320 || /[\d<>#*\[\]?@]|https?:|agenda|prescri|nao (?:tenho|consigo|posso)|aument|diminua|reduza|acelere|desacelere|corra|adicione|minutos?|segundos?|quilometro|dor|hidrat|medic|carga/.test(fold(tip))) return fallback;
    if (!/observ|compare|registre|perceba|anote|acompanhe|confira/i.test(tip)) return fallback;
    const facts=fold(JSON.stringify(summary));
    for (const term of ["tiro","repetic","recuperacao","progressiv","interval","subida","aquecimento","desaquecimento","trote","leve","forte","longao"])
      if (fold(tip).includes(term) && !facts.includes(term)) return fallback;
    return tip;
  } catch { return fallback; }
}

export async function planAnswer(env,plan,rows) {
  const date=rows[0]?.date || plan.start;
  const label=dayLabel(date);
  const result={topic:"agenda",sources:[{id:"agenda-publicada",title:"Prescrições publicadas na Vetra, sem treinos vinculados a dispositivos"}],
    analysisPeriod:rows.length || plan.start===plan.end?label:label+" a "+dayLabel(plan.end),answeredFromKnowledge:true};
  if (!rows.length && plan.workoutId) return {...result,answer:"Não encontrei a sessão aberta entre as prescrições publicadas e pendentes dos próximos dias."};
  if (!rows.length) return {...result,answer:"Não encontrei treino publicado e pendente para **"+result.analysisPeriod+"** entre as sessões autorizadas. Isso não confirma um dia de descanso. Confira a publicação com o treinador."};
  const sessions=rows.map(describe);
  const output=["## "+(sessions.length>1?"Sessões de ":"Agenda de ")+label];
  for (const s of sessions) {
    const lines=["**"+s.title+"**"+(s.rest?" · Descanso programado":" · "+[s.kind,...s.metrics].join(" · "))];
    if (s.blocks) lines.push("**Prescrição** — "+s.blocks);
    if (s.intensity) lines.push("**"+(s.paceRange?"Ritmo":"Intensidade")+"** — "+s.intensity);
    if (s.notes) lines.push("**Orientação do treinador** — "+s.notes);
    if (!s.rest) {
      if (plan.focus==="ritmo" && !s.paceRange && !/\d{1,2}:\d{2}|min\s*\/\s*km/i.test(s.blocks+" "+s.intensity+" "+s.notes))
        lines.push("Não encontrei um pace numérico explícito nessa prescrição.");
      if (plan.focus==="etapas" && !s.blocks) lines.push("A publicação não informa a divisão em etapas.");
      if (plan.tips) lines.push("**Sugestão do Vito** — "+(sessions.length===1?await suggestion(env,s,plan.focus):localTip(s)));
    }
    output.push(lines.join("\n\n"));
  }
  return {...result,answer:output.join("\n\n"),planDate:date};
}

// Consulta em lote. Os nomes e as sessões da equipe não são enviados ao provedor de IA.
export async function teamPlans(env,user,plan,roster) {
  if (user.role!=="treinador(a)" || !roster.length)
    return {answer:"Nenhum aluno autorizado disponível.",sources:[]};
  const sessions=await queryPlans(env,null,user.user_id,plan);
  const byOwner=new Map();
  for(const item of sessions){
    const list=byOwner.get(item.owner)||[];
    if(plan.next && (isRest(item) || list.length && list[0].date!==item.date)) continue;
    list.push(item);
    byOwner.set(item.owner,list);
  }
  const rows=[];
  for (const {id,name} of roster) {
    const items=byOwner.get(id)||[];
    if (!items.length && !plan.workoutId) rows.push([name,"—","Sem sessão disponível","—"]);
    for (const item of items) {
      const s=describe(item);
      const details=s.rest?"Descanso programado":[...s.metrics,s.intensity,s.blocks,s.notes].filter(Boolean).join(" · ");
      rows.push([name,dayLabel(item.date),s.title,details||"—"]);
    }
  }
  if (!rows.length) return {answer:"Não encontrei essa sessão entre as publicações autorizadas.",sources:[]};
  const period=dayLabel(plan.start)+(plan.end===plan.start?"":" a "+dayLabel(plan.end));
  return {answer:"**Agenda da equipe** · "+period,analysisPeriod:period,
    table:{caption:"Agenda da equipe",headers:["Aluno","Data","Sessão","Prescrição"],rows,
      note:"Sessões publicadas e pendentes, sem treinos vinculados a dispositivos. A ausência de sessão não indica descanso."},
    sources:[{id:"agenda-equipe",title:"Agenda autorizada dos alunos vinculados"}],answeredFromKnowledge:true};
}
