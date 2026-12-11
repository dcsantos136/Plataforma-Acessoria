import { reply, parseJson, requireUser, sameOrigin } from "../../_lib/auth.js";
import { runningPlanPublishedNotification } from "../../_lib/notifications.js";
import { sendPushToUser } from "../../_lib/web-push.js";

const idOk = value => /^[0-9a-f-]{36}$/i.test(String(value || ""));
const dateOk = value => { if(!/^\d{4}-\d{2}-\d{2}$/.test(String(value||"")))return false;const d=new Date(value+"T00:00:00Z");return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===value; };
const pace = seconds => { const n=Math.round(seconds); return Math.floor(n/60)+":"+String(n%60).padStart(2,"0"); };
const zoneDefinitions = [
  ["Z1","Leve",60,76,"Baixa intensidade"],
  ["Z2","Base",76,87,"Baixa intensidade — base"],
  ["ZX","Zona cinzenta",87,93,"Transição — evitar"],
  ["Z3","Limiar",93,100,"Moderada / limiar"],
  ["ZY","Transição",100,102,"Transição"],
  ["Z4","Alta intensidade",102,115,"Alta intensidade"],
  ["Z5","Máxima",115,null,"Máxima / VO₂ máx."]
];
const makeZones = speed => zoneDefinitions.map(([name,label,minPercent,maxPercent,intensity])=>({
  name,label,intensity,minPercent,maxPercent,
  paceSlowSecondsPerKm:Math.round(3600/(speed*minPercent/100)),
  paceFastSecondsPerKm:maxPercent?Math.round(3600/(speed*maxPercent/100)):name==="Z5"?Math.round(3600/(speed*115/100)):null
}));
const formatMinutes = value => Number.isInteger(value)?String(value):Number(value.toFixed(1)).toString();
function prescribeSessions({frequency,total,loadType,availableDays,zones}){
  const count=Number(frequency),value=Number(total),kind=loadType==="distance"?"distance":"time",days=availableDays.map(String);
  if(!Number.isInteger(count)||count<1||count>7||days.length!==count||new Set(days).size!==count||days.some(day=>!["1","2","3","4","5","6","7"].includes(day))||!Number.isFinite(value)||value<=0||value>100000)return null;
  let types=count===3?["quality","easy","continuous"]:count===1?["quality"]:count===2?["easy","quality"]:Array.from({length:count},(_,i)=>i===0?"quality":"easy");
  let durations;
  if(count===3)durations=[Math.round(value*.3),Math.round(value*.3),value-Math.round(value*.3)-Math.round(value*.3)];
  else if(count===2)durations=[Math.round(value*.5),value-Math.round(value*.5)];
  else if(count===1)durations=[value];
  else{const quality=Math.round(value*.3),remaining=value-quality,base=Math.floor(remaining/(count-1));durations=[quality,...Array.from({length:count-1},(_,i)=>base+(i<remaining-base*(count-1)?1:0))];}
  const roundLoad=kind==="time"?Math.round:number=>Number(number.toFixed(2));
  const hardTotal=roundLoad(value*.2);
  const qualityIndex=types.indexOf("quality"),continuousIndex=types.indexOf("continuous");
  const qualityHard=count===3?roundLoad(hardTotal*.6):qualityIndex>=0?hardTotal:0;
  const continuousHard=continuousIndex>=0?hardTotal-qualityHard:0;
  const zoneByName=Object.fromEntries(zones.map(zone=>[zone.name,zone]));
  const band=(name)=>{const zone=zoneByName[name];if(!zone)return "ritmo individual a confirmar";if(name==="Z5")return "< "+pace(zone.paceFastSecondsPerKm)+"/km";return pace(zone.paceSlowSecondsPerKm)+"–"+pace(zone.paceFastSecondsPerKm)+"/km";};
  const easyBand=zones.length?band("Z2"):"ritmo leve e confortável a definir pelo treinador";
  const easyCombo=zones.length?pace(zoneByName.Z1?.paceSlowSecondsPerKm||0)+"–"+pace(zoneByName.Z2?.paceFastSecondsPerKm||0)+"/km":"ritmo leve a definir pelo treinador";
  const veryEasy=zones.length?band("Z1"):"recuperação muito leve";
  return types.map((type,index)=>{
    const duration=durations[index],sessionLoad=kind==="time"?duration:roundLoad(value*(count===3?[.3,.3,.4][index]:count===2?.5:count===1?1:index===0?.3:.7/(count-1))),hard=type==="quality"?qualityHard:type==="continuous"?continuousHard:0,easy=sessionLoad-hard;
    const loadSplit={easy,moderateHard:hard,ratio:easy+hard?Math.round(easy/(easy+hard)*100)+"/"+Math.round(hard/(easy+hard)*100):"100/0",unit:kind==="time"?"min":"km"};
    let blocks,intensityText,intensityType="text",zone=null;
    if(type==="quality"){
      const recovery=Math.min(easy,Number((hard*.5).toFixed(1))),warm=Math.min(easy-recovery,Math.round((count===3?value*.1:easy*.4))),cool=Number((easy-recovery-warm).toFixed(1)),workRep=Number((hard/6).toFixed(1)),recoveryRep=Number((recovery/6).toFixed(1));
      blocks="Aquecimento: "+formatMinutes(warm)+" min em "+(zones.length?"Z1/Z2 ("+easyCombo+")":"intensidade leve confortável")+"; bloco principal: 6 × ("+formatMinutes(workRep)+" min em "+(zones.length?"Z4 ("+band("Z4")+")":"intensidade forte controlada")+" + "+formatMinutes(recoveryRep)+" min em "+(zones.length?"Z1 ("+veryEasy+")":"recuperação muito leve")+"); desaquecimento: "+formatMinutes(cool)+" min em "+(zones.length?"Z1 ("+veryEasy+")":"intensidade leve")+".";
      intensityText=zones.length?"Tiros em Z4; aquecimento, recuperações e desaquecimento leves.":"Tiros controlados; o treinador define o ritmo com o atleta.";
    }else if(type==="continuous"){
      const start=Math.round(easy*.75),finish=Number((easy-start).toFixed(1));
      blocks="Parte inicial: "+formatMinutes(start)+" min em "+(zones.length?"Z2 ("+easyBand+")":"intensidade leve confortável")+"; bloco de limiar: "+formatMinutes(hard)+" min em "+(zones.length?"Z3 ("+band("Z3")+")":"ritmo moderado a definir")+"; desaquecimento: "+formatMinutes(finish)+" min em "+(zones.length?"Z1/Z2 ("+easyCombo+")":"intensidade leve")+".";
      intensityText=zones.length?"Trecho leve em Z2 e bloco controlado em Z3.":"Bloco moderado; treinador define o ritmo.";
    }else{
      blocks=formatMinutes(duration)+" min contínuos em Z2 ("+easyBand+"), em ritmo confortável para falar frases completas.";
      intensityType=zones.length?"zone":"text";zone=zones.length?"Z2":null;intensityText="Ritmo confortável, conversa em frases completas.";
    }
    const title=type==="quality"?"Treino intervalado · estímulo de velocidade":type==="continuous"?"Corrida leve contínua · bloco de limiar":"Rodagem leve de base";
    return{type,title,day:days[index],date:"",duration:kind==="time"?duration:(count===3?[30,30,40][index]:30),blocks,intensityType,zone,intensityText,notes:"Aquecimento, recuperações e desaquecimento contam como volume leve quando executados abaixo do teto da Z2.",loadSplit,suggested:true};
  });
}
async function linked(env, trainer, athlete) {
  return !!await env.DB.prepare("SELECT 1 FROM trainer_athletes WHERE trainer_id=? AND athlete_id=? AND status='active'").bind(trainer,athlete).first();
}
async function auth(request,env) { const result=await requireUser(request,env,"treinador(a)"); return result; }
export async function onRequestGet({request,env}) {
  const {user,error}=await auth(request,env); if(error)return error;
  const athleteId=new URL(request.url).searchParams.get("athleteId");
  if(!athleteId){
    const [athletes,pending]=await Promise.all([
      env.DB.prepare("SELECT u.id,u.name,COALESCE(ap.weekly_availability,'[]') weekly_availability FROM trainer_athletes ta JOIN users u ON u.id=ta.athlete_id LEFT JOIN athlete_profiles ap ON ap.user_id=u.id WHERE ta.trainer_id=? AND ta.status='active' ORDER BY u.name COLLATE NOCASE").bind(user.user_id).all(),
      env.DB.prepare("SELECT s.id,s.workout_date,s.title,u.id athlete_id,u.name athlete_name,p.version FROM running_publication_sessions s JOIN running_publications p ON p.id=s.publication_id JOIN users u ON u.id=s.athlete_id LEFT JOIN running_session_reports r ON r.session_id=s.id WHERE s.trainer_id=? AND r.id IS NULL AND s.workout_date<date('now') AND EXISTS (SELECT 1 FROM trainer_athletes ta WHERE ta.trainer_id=s.trainer_id AND ta.athlete_id=s.athlete_id AND ta.status='active') ORDER BY s.workout_date DESC LIMIT 100").bind(user.user_id).all()
    ]);
    return reply({athletes:athletes.results||[],pending:pending.results||[]});
  }
  if(!idOk(athleteId)||!await linked(env,user.user_id,athleteId))return reply({error:"Atleta não pertence à sua equipe."},403);
  const [assessments,drafts,publication]=await Promise.all([
    env.DB.prepare("SELECT * FROM running_assessments WHERE trainer_id=? AND athlete_id=? ORDER BY test_date DESC,created_at DESC LIMIT 10").bind(user.user_id,athleteId).all(),
    env.DB.prepare("SELECT id,assessment_id,payload_json,updated_at FROM running_week_drafts WHERE trainer_id=? AND athlete_id=? AND status='draft' ORDER BY updated_at DESC LIMIT 1").bind(user.user_id,athleteId).all(),
    env.DB.prepare("SELECT id,version,week_start,objective,snapshot_json,zone_status,published_at FROM running_publications WHERE trainer_id=? AND athlete_id=? ORDER BY version DESC LIMIT 1").bind(user.user_id,athleteId).first()
  ]);
  const publicationSessions=publication?await env.DB.prepare("SELECT id,workout_date,position,session_type,title,duration_minutes,blocks_text,intensity_text,notes FROM running_publication_sessions WHERE publication_id=? AND trainer_id=? AND athlete_id=? ORDER BY workout_date,position").bind(publication.id,user.user_id,athleteId).all():{results:[]};
  const athlete=await env.DB.prepare("SELECT COALESCE(weekly_availability,'[]') weekly_availability FROM athlete_profiles WHERE user_id=?").bind(athleteId).first();
  const publicationView=publication?{...publication,snapshot:JSON.parse(publication.snapshot_json||"{}"),sessions:publicationSessions.results||[]}:null;
  return reply({assessments:assessments.results||[],draft:drafts.results?.[0]?{...drafts.results[0],payload:JSON.parse(drafts.results[0].payload_json)}:null,publication:publicationView,availableDays:JSON.parse(athlete?.weekly_availability||"[]")});
}
export async function onRequestPost({request,env}) {
  if(!await sameOrigin(request,env))return reply({error:"Origem não autorizada."},403);
  const {user,error}=await auth(request,env);if(error)return error;
  const d=await parseJson(request); if(!d||typeof d!=="object")return reply({error:"Dados inválidos."},400);
  const athleteId=String(d.athleteId||""); if(!idOk(athleteId)||!await linked(env,user.user_id,athleteId))return reply({error:"Atleta não pertence à sua equipe."},403);
  if(d.action==="assessment"){
    const type=String(d.testType||"").trim().slice(0,80),date=String(d.testDate||""),distance=Number(d.distanceMeters),elapsed=Number(d.elapsedSeconds),hr=d.averageHeartRate===""||d.averageHeartRate==null?null:Number(d.averageHeartRate),is20=/20\s*(min|minutos|')/i.test(type);
    if(type.length<2||!dateOk(date)||date>new Date().toISOString().slice(0,10)||!Number.isInteger(distance)||distance<50||distance>1000000||!Number.isInteger(elapsed)||elapsed<1||elapsed>86400||(hr!==null&&(!Number.isInteger(hr)||hr<30||hr>250)))return reply({error:"Confira tipo, data, distância em metros, tempo em segundos e frequência cardíaca opcional."},400);
    if(is20&&elapsed!==1200)return reply({error:"Para aplicar o protocolo de 20 minutos, informe exatamente 20:00."},400);
    const id=crypto.randomUUID(),averagePace=Math.round(elapsed*1000/distance),thresholdSpeed=is20?Number(((distance/elapsed)*3.6*.95).toFixed(6)):null,zones=is20?makeZones(thresholdSpeed):[],zoneMethod=is20?"Estimativa Vetra · fórmula informada pelo treinador · teste 20 min · velocidade × 0,95":null;
    await env.DB.prepare("INSERT INTO running_assessments(id,trainer_id,athlete_id,test_type,test_date,distance_meters,elapsed_seconds,average_heart_rate,average_pace_seconds_per_km,threshold_speed_kmh,zone_method,zones_json) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)").bind(id,user.user_id,athleteId,type,date,distance,elapsed,hr,averagePace,thresholdSpeed,zoneMethod,JSON.stringify(zones)).run();
    return reply({assessment:{id,test_type:type,test_date:date,distance_meters:distance,elapsed_seconds:elapsed,average_heart_rate:hr,average_pace_seconds_per_km:averagePace,average_pace:pace(averagePace),threshold_speed_kmh:thresholdSpeed,zone_method:zoneMethod,zones,zone_status:is20?"estimated":"method_pending"}},201);
  }
  if(d.action==="suggestions"){
    const assessment=await env.DB.prepare("SELECT id,zones_json FROM running_assessments WHERE id=? AND trainer_id=? AND athlete_id=?").bind(d.assessmentId,user.user_id,athleteId).first();
    if(!assessment)return reply({error:"Avaliação não encontrada."},404);
    let zones=[];try{zones=JSON.parse(assessment.zones_json||"[]");}catch{}
    const availableDays=Array.isArray(d.availableDays)?d.availableDays.map(String):[];
    const suggested=prescribeSessions({frequency:d.frequency,total:d.totalWeeklyLoad,loadType:d.loadType,availableDays,zones});
    if(!suggested)return reply({error:"Informe frequência, dias disponíveis e volume válido para gerar as sessões."},400);
    const row=await env.DB.prepare("SELECT COALESCE(weekly_availability,'[]') weekly_availability FROM athlete_profiles WHERE user_id=?").bind(athleteId).first();
    let athleteDays=[];try{athleteDays=JSON.parse(row?.weekly_availability||"[]").map(String);}catch{}
    if(!athleteDays.length||availableDays.some(day=>!athleteDays.includes(day)))return reply({error:"Use somente os dias de treino informados pelo atleta."},400);
    return reply({sessions:suggested});
  }
  if(d.action==="save-zones"){
    if(!idOk(d.assessmentId)||!Array.isArray(d.zones)||d.zones.length!==zoneDefinitions.length)return reply({error:"Revise todas as zonas antes de salvar."},400);
    const assessment=await env.DB.prepare("SELECT id,threshold_speed_kmh FROM running_assessments WHERE id=? AND trainer_id=? AND athlete_id=?").bind(d.assessmentId,user.user_id,athleteId).first();
    if(!assessment||!Number(assessment.threshold_speed_kmh))return reply({error:"A avaliação não permite estimar zonas de ritmo."},400);
    const zones=d.zones.map((zone,index)=>{const def=zoneDefinitions[index],min=Number(zone.minPercent),max=zone.maxPercent==null||zone.maxPercent===""?null:Number(zone.maxPercent);if(zone.name!==def[0]||!Number.isFinite(min)||min<40||min>200||(max!==null&&(!Number.isFinite(max)||max<=min||max>250)))return null;const upper=max|| (def[0]==="Z5"?115:null);return{name:def[0],label:def[1],intensity:def[4],minPercent:min,maxPercent:max,paceSlowSecondsPerKm:Math.round(3600/(assessment.threshold_speed_kmh*min/100)),paceFastSecondsPerKm:upper?Math.round(3600/(assessment.threshold_speed_kmh*upper/100)):null};});
    if(zones.some(zone=>!zone))return reply({error:"Use percentuais entre 40% e 250%, com limite superior maior que o inferior."},400);
    const zoneMethod="Estimativa Vetra · fórmula informada pelo treinador · teste 20 min · velocidade × 0,95 · faixas revisadas";
    await env.DB.prepare("UPDATE running_assessments SET zone_method=?,zones_json=? WHERE id=? AND trainer_id=? AND athlete_id=?").bind(zoneMethod,JSON.stringify(zones),assessment.id,user.user_id,athleteId).run();
    return reply({saved:true,zones,zone_method:zoneMethod,zone_status:"estimated"});
  }
  if(d.action==="draft"){
    let payload; try{payload=JSON.stringify(d.payload);}catch{return reply({error:"Rascunho inválido."},400);}
    if(!d.payload||payload.length>30000||!idOk(d.assessmentId))return reply({error:"Rascunho ou avaliação inválidos."},400);
    const assessment=await env.DB.prepare("SELECT id FROM running_assessments WHERE id=? AND trainer_id=? AND athlete_id=?").bind(d.assessmentId,user.user_id,athleteId).first();if(!assessment)return reply({error:"Avaliação não encontrada."},404);
    const existing=idOk(d.draftId)?await env.DB.prepare("SELECT id FROM running_week_drafts WHERE id=? AND trainer_id=? AND athlete_id=? AND status='draft'").bind(d.draftId,user.user_id,athleteId).first():null;
    const id=existing?.id||crypto.randomUUID();
    if(existing)await env.DB.prepare("UPDATE running_week_drafts SET assessment_id=?,payload_json=?,review_confirmed_by=NULL,review_confirmed_at=NULL,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND trainer_id=? AND athlete_id=? AND status='draft'").bind(d.assessmentId,payload,id,user.user_id,athleteId).run();
    else await env.DB.prepare("INSERT INTO running_week_drafts(id,trainer_id,athlete_id,assessment_id,payload_json) VALUES(?,?,?,?,?)").bind(id,user.user_id,athleteId,d.assessmentId,payload).run();
    return reply({draftId:id,saved:true});
  }
  if(d.action==="review"){
    if(!idOk(d.draftId)||typeof d.confirmed!=="boolean"||d.confirmed&&d.zonesPendingAcknowledged!==true)return reply({error:"Confirmação de revisão inválida."},400);
    const draft=await env.DB.prepare("SELECT id FROM running_week_drafts WHERE id=? AND trainer_id=? AND athlete_id=? AND status='draft'").bind(d.draftId,user.user_id,athleteId).first();if(!draft)return reply({error:"Rascunho não encontrado."},404);
    const reviewedAt=d.confirmed?new Date().toISOString():null;
    await env.DB.prepare("UPDATE running_week_drafts SET review_confirmed_by=?,review_confirmed_at=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND trainer_id=? AND athlete_id=? AND status='draft'").bind(d.confirmed?user.user_id:null,reviewedAt,draft.id,user.user_id,athleteId).run();
    return reply({reviewed:d.confirmed,reviewedAt});
  }
  if(d.action==="publish"){
    const draft=await env.DB.prepare("SELECT * FROM running_week_drafts WHERE id=? AND trainer_id=? AND athlete_id=? AND status='draft'").bind(d.draftId,user.user_id,athleteId).first();
    if(!draft)return reply({error:"Rascunho não encontrado ou já publicado."},409);
    const assessment=await env.DB.prepare("SELECT * FROM running_assessments WHERE id=? AND trainer_id=? AND athlete_id=?").bind(draft.assessment_id,user.user_id,athleteId).first();if(!assessment)return reply({error:"Avaliação não encontrada."},404);
    if(draft.review_confirmed_by!==user.user_id||!draft.review_confirmed_at)return reply({error:"Revise e confirme o plano antes de publicar."},400);
    const p=JSON.parse(draft.payload_json),week=String(p.weekStart||""),days=Array.isArray(p.availableDays)?p.availableDays:[],sessions=Array.isArray(p.sessions)?p.sessions:[];
    const validDays=new Set(["1","2","3","4","5","6","7"]);
    const total=Number(p.totalWeeklyLoad),loadType=p.loadType==="distance"?"distance":"time";
    if(!dateOk(week)||new Date(week+"T00:00:00Z").getUTCDay()!==1||String(p.objective||"").trim().length<2||String(p.objective).length>500||!Number.isInteger(Number(p.frequency))||Number(p.frequency)<1||Number(p.frequency)>7||days.length!==Number(p.frequency)||new Set(days).size!==days.length||days.some(x=>!validDays.has(String(x)))||sessions.length!==Number(p.frequency)||sessions.length<1||sessions.length>7||!Number.isFinite(total)||total<=0||total>100000)return reply({error:"Complete objetivo, frequência, dias e volume semanal."},400);
    const availabilityRow=await env.DB.prepare("SELECT COALESCE(weekly_availability,'[]') weekly_availability FROM athlete_profiles WHERE user_id=?").bind(athleteId).first();
    let athleteDays=[];try{athleteDays=JSON.parse(availabilityRow?.weekly_availability||"[]").map(String);}catch{}
    if(!athleteDays.length||days.some(day=>!athleteDays.includes(String(day))))return reply({error:"Planeje somente os dias que o atleta informou como disponíveis. Peça que atualize a disponibilidade se necessário."},400);
    const zones=JSON.parse(assessment.zones_json||"[]"),zoneStatus=zones.length?"estimated":"method_pending";
    const byDay=new Set();
    for(const s of sessions){const day=String(s.day||"");const type=String(s.type||"");const duration=Number(s.duration);const date=new Date(week+"T00:00:00Z");date.setUTCDate(date.getUTCDate()+Number(day)-1);const expected=date.toISOString().slice(0,10);if(!validDays.has(day)||!days.includes(day)||byDay.has(day)||s.date!==expected||!Number.isInteger(duration)||duration<1||duration>1440||!(["easy","quality","continuous"].includes(type)))return reply({error:"Revise o dia, duração e tipo de cada sessão."},400);byDay.add(day);const intensityType=s.intensityType==="pace"?"pace":"text";if(intensityType==="pace"){if(!Number.isInteger(Number(s.paceFast))||!Number.isInteger(Number(s.paceSlow))||Number(s.paceFast)<1||Number(s.paceSlow)<=Number(s.paceFast))return reply({error:"Informe uma faixa de ritmo manual válida."},400);}else if(String(s.intensityText||"").trim().length<3||String(s.intensityText).length>600)return reply({error:"Cada sessão precisa de instrução manual de intensidade."},400);if(String(s.title||"").trim().length<2||String(s.title).length>100||String(s.blocks||"").length>3000||String(s.notes||"").length>1200)return reply({error:"Confira título, blocos e observações."},400);}
    const prior=await env.DB.prepare("SELECT COALESCE(MAX(version),0) version FROM running_publications WHERE trainer_id=? AND athlete_id=?").bind(user.user_id,athleteId).first(),version=Number(prior?.version||0)+1,pubId=crypto.randomUUID(),now=new Date().toISOString();
    const easy=loadType==="time"?Math.round(total*.8):Number((total*.8).toFixed(2)),hard=loadType==="time"?Math.round(total*.2):Number((total*.2).toFixed(2));
    const snapshot={assessment:{id:assessment.id,testType:assessment.test_type,testDate:assessment.test_date,distanceMeters:assessment.distance_meters,elapsedSeconds:assessment.elapsed_seconds,averageHeartRate:assessment.average_heart_rate,averagePaceSecondsPerKm:assessment.average_pace_seconds_per_km,thresholdSpeedKmh:assessment.threshold_speed_kmh},objective:String(p.objective).trim(),frequency:Number(p.frequency),availableDays:days,recentHistory:String(p.recentHistory||"").slice(0,1200),loadType,totalWeeklyLoad:total,loadSplit:{easy,moderateHard:hard,ratio:"80/20"},sessions,zoneStatus,zoneMethod:assessment.zone_method,zones,version};
    const statements=[env.DB.prepare("INSERT INTO running_publications(id,trainer_id,athlete_id,draft_id,assessment_id,version,week_start,objective,weekly_frequency,available_days_json,recent_running_history,snapshot_json,zone_status,zone_method,zones_json,review_confirmed_by,review_confirmed_at,published_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)").bind(pubId,user.user_id,athleteId,draft.id,assessment.id,version,week,String(p.objective).trim(),Number(p.frequency),JSON.stringify(days),String(p.recentHistory||"").slice(0,1200),JSON.stringify(snapshot),zoneStatus,assessment.zone_method,JSON.stringify(zones),user.user_id,now,now)];
    const publishedSessions=sessions.map((s,i)=>({...s,id:crypto.randomUUID(),position:i}));
    publishedSessions.forEach(s=>{const date=s.date,intensityType=s.intensityType==="pace"?"pace":"text";statements.push(env.DB.prepare("INSERT INTO running_publication_sessions(id,publication_id,trainer_id,athlete_id,workout_date,position,session_type,title,duration_minutes,blocks_text,intensity_type,intensity_text,pace_fast_seconds_per_km,pace_slow_seconds_per_km,notes) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)").bind(s.id,pubId,user.user_id,athleteId,date,s.position,s.type,String(s.title).trim(),Number(s.duration),String(s.blocks||""),intensityType,intensityType==="text"?String(s.intensityText).trim():"",intensityType==="pace"?Number(s.paceFast):null,intensityType==="pace"?Number(s.paceSlow):null,String(s.notes||"")));});
    const firstSession=[...publishedSessions].sort((a,b)=>a.date.localeCompare(b.date)||a.position-b.position)[0];
    statements.push(runningPlanPublishedNotification(env,{athleteId,trainerId:user.user_id,trainerName:user.name,sessionId:firstSession.id,sessionDate:firstSession.date,weekStart:week,sessionCount:publishedSessions.length}));
    statements.push(env.DB.prepare("UPDATE running_week_drafts SET status='published',published_at=?,updated_at=? WHERE id=? AND trainer_id=? AND athlete_id=? AND status='draft'").bind(now,now,draft.id,user.user_id,athleteId));
    try{await env.DB.batch(statements);}catch{return reply({error:"Não foi possível publicar. Confira se os dias não coincidem com outro planejamento."},409);}
    await sendPushToUser(env,athleteId,{title:"Treinos da semana disponíveis",body:"Seu treinador publicou a semana. Abra a Vetra para consultar.",url:"/app.html#running-week",tag:"running-week-"+week});
    return reply({published:true,publication:{id:pubId,version,weekStart:week,publishedAt:now,zoneStatus}},201);
  }
  return reply({error:"Ação inválida."},400);
}
