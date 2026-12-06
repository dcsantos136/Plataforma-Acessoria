import { reply, parseJson, requireUser, sameOrigin } from "../../_lib/auth.js";
export async function onRequestGet({request,env}){
  const {user,error}=await requireUser(request,env,"atleta");if(error)return error;
  const url=new URL(request.url),requestedWeek=url.searchParams.get("week"),monday=new Date();monday.setUTCHours(0,0,0,0);monday.setUTCDate(monday.getUTCDate()-((monday.getUTCDay()+6)%7));
  const week=requestedWeek||monday.toISOString().slice(0,10);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(week))return reply({error:"Semana inválida."},400);
  const link=await env.DB.prepare("SELECT 1 FROM trainer_athletes WHERE athlete_id=? AND status='active' LIMIT 1").bind(user.user_id).first();if(!link)return reply({publication:null,sessions:[]});
  const publicationSql=requestedWeek
    ? "SELECT id,version,week_start,objective,weekly_frequency,available_days_json,snapshot_json,zone_status,published_at FROM running_publications WHERE athlete_id=? AND week_start=? AND EXISTS (SELECT 1 FROM trainer_athletes ta WHERE ta.trainer_id=running_publications.trainer_id AND ta.athlete_id=running_publications.athlete_id AND ta.status='active') ORDER BY version DESC LIMIT 1"
    : "SELECT id,version,week_start,objective,weekly_frequency,available_days_json,snapshot_json,zone_status,published_at FROM running_publications WHERE athlete_id=? AND week_start>=? AND EXISTS (SELECT 1 FROM trainer_athletes ta WHERE ta.trainer_id=running_publications.trainer_id AND ta.athlete_id=running_publications.athlete_id AND ta.status='active') ORDER BY week_start ASC,version DESC LIMIT 1";
  const pub=await env.DB.prepare(publicationSql).bind(user.user_id,week).first();
  if(!pub)return reply({publication:null,sessions:[]});
  const sessions=await env.DB.prepare("SELECT s.id,s.workout_date,s.position,s.session_type,s.title,s.duration_minutes,s.blocks_text,s.intensity_type,s.intensity_text,s.pace_fast_seconds_per_km,s.pace_slow_seconds_per_km,s.notes,r.outcome,r.effort,r.comment,r.updated_at report_updated_at FROM running_publication_sessions s LEFT JOIN running_session_reports r ON r.session_id=s.id AND r.athlete_id=? WHERE s.publication_id=? AND s.athlete_id=? ORDER BY s.workout_date,s.position").bind(user.user_id,pub.id,user.user_id).all();
  return reply({publication:{...pub,availableDays:JSON.parse(pub.available_days_json),snapshot:JSON.parse(pub.snapshot_json)},sessions:sessions.results||[]});
}
export async function onRequestPost({request,env}){
  if(!await sameOrigin(request,env))return reply({error:"Origem não autorizada."},403);
  const {user,error}=await requireUser(request,env,"atleta");if(error)return error;
  const d=await parseJson(request),sessionId=String(d?.sessionId||""),outcome=String(d?.outcome||""),effort=d?.effort===""||d?.effort==null?null:Number(d.effort),comment=String(d?.comment||"").trim();
  if(!/^[0-9a-f-]{36}$/i.test(sessionId)||!(["completed","replaced","missed"].includes(outcome))||(effort!==null&&(!Number.isInteger(effort)||effort<0||effort>10))||comment.length>1200)return reply({error:"Informe uma situação válida e revise percepção e comentário."},400);
  const own=await env.DB.prepare("SELECT s.id FROM running_publication_sessions s JOIN running_publications p ON p.id=s.publication_id WHERE s.id=? AND s.athlete_id=? AND p.athlete_id=? AND p.published_at IS NOT NULL AND EXISTS (SELECT 1 FROM trainer_athletes ta WHERE ta.trainer_id=p.trainer_id AND ta.athlete_id=p.athlete_id AND ta.status='active')").bind(sessionId,user.user_id,user.user_id).first();if(!own)return reply({error:"Sessão publicada não encontrada para este atleta."},404);
  await env.DB.prepare("INSERT INTO running_session_reports(id,session_id,athlete_id,outcome,effort,comment) VALUES(?,?,?,?,?,?) ON CONFLICT(session_id) DO UPDATE SET outcome=excluded.outcome,effort=excluded.effort,comment=excluded.comment,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE running_session_reports.athlete_id=excluded.athlete_id").bind(crypto.randomUUID(),sessionId,user.user_id,outcome,effort,comment).run();
  return reply({saved:true});
}
