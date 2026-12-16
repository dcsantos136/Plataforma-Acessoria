import { reply, parseJson, requireUser, sameOrigin } from "../../_lib/auth.js";
import { panelPeriods } from "../../_lib/panel.js";
import { sendGarminTraining } from "../../_lib/garmin-training.js";
import { notifyWorkoutPublished } from "../../_lib/notifications.js";
export async function onRequestGet({ request, env }) {
  const { user, error } = await requireUser(request, env, "treinador(a)"); if (error) return error;
  const url = new URL(request.url), start = /^\d{4}-\d{2}-\d{2}$/.test(url.searchParams.get("start")||"") ? url.searchParams.get("start") : new Date().toISOString().slice(0,10);
  const agenda = url.searchParams.get("view") === "agenda";
  const activeAthletes = agenda
    ? "AND EXISTS (SELECT 1 FROM trainer_athletes ta WHERE ta.trainer_id=w.trainer_id AND ta.athlete_id=w.athlete_id AND ta.status='active')"
    : "";
  const workouts = env.DB.prepare(
    "SELECT w.id,w.workout_date,w.modality,w.title,w.prescription,w.duration_minutes,w.distance_km,w.status,w.execution_outcome,w.cancelled_at,w.replacement_id,w.athlete_id,u.name AS athlete_name " +
    "FROM workouts w JOIN users u ON u.id=w.athlete_id " +
    "WHERE w.trainer_id=? AND w.workout_date>=? AND w.workout_date<date(?,'+7 day') " +
    activeAthletes + " ORDER BY w.workout_date,u.name,w.created_at"
  ).bind(user.user_id,start,start);
  if (!agenda) return reply({ workouts: (await workouts.all()).results || [], start });

  const [rows, roster] = await Promise.all([
    workouts.all(),
    env.DB.prepare(
      "SELECT u.id,u.name,COALESCE(ap.weekly_availability,'[]') AS weekly_availability FROM trainer_athletes ta JOIN users u ON u.id=ta.athlete_id LEFT JOIN athlete_profiles ap ON ap.user_id=u.id " +
      "WHERE ta.trainer_id=? AND ta.status='active' ORDER BY u.name COLLATE NOCASE,u.id"
    ).bind(user.user_id).all(),
  ]);
  const runningRows=await env.DB.prepare(
    "SELECT s.id,s.workout_date,'Corrida' AS modality,s.title,s.blocks_text AS prescription,s.duration_minutes,NULL AS distance_km,"+
    "CASE WHEN r.outcome='completed' THEN 'completed' WHEN r.outcome='missed' THEN 'missed' ELSE 'released' END AS status,"+
    "r.outcome AS execution_outcome,NULL AS cancelled_at,NULL AS replacement_id,s.athlete_id,u.name AS athlete_name,"+
    "s.blocks_text,s.intensity_text,s.notes,'running_planner' AS source,p.version AS publication_version "+
    "FROM running_publication_sessions s JOIN running_publications p ON p.id=s.publication_id AND p.published_at IS NOT NULL "+
    "JOIN users u ON u.id=s.athlete_id LEFT JOIN running_session_reports r ON r.session_id=s.id AND r.athlete_id=s.athlete_id "+
    "WHERE s.trainer_id=? AND s.workout_date>=? AND s.workout_date<date(?,'+7 day') "+
    "AND EXISTS (SELECT 1 FROM trainer_athletes ta WHERE ta.trainer_id=s.trainer_id AND ta.athlete_id=s.athlete_id AND ta.status='active') "+
    "ORDER BY s.workout_date,u.name,s.position"
  ).bind(user.user_id,start,start).all();
  const agendaWorkouts=[...(rows.results||[]),...(runningRows.results||[])].sort((a,b)=>a.workout_date.localeCompare(b.workout_date)||String(a.athlete_name||"").localeCompare(String(b.athlete_name||""))||String(a.title||"").localeCompare(String(b.title||"")));
  return reply({ workouts: agendaWorkouts, athletes: roster.results || [], start });
}
export async function onRequestPost({ request, env }) {
  if (!await sameOrigin(request, env)) return reply({ error: "Origem não autorizada." }, 403);
  const { user, error } = await requireUser(request, env, "treinador(a)"); if (error) return error;
  const d = await parseJson(request);
  const athleteId = String(d?.athleteId||""), date = String(d?.date||""), modality = String(d?.modality||"Corrida").slice(0,40), title = String(d?.title||"").trim().slice(0,120), prescription = String(d?.prescription||"").trim().slice(0,2000);
  if (!/^[0-9a-f-]{36}$/i.test(athleteId) || !/^\d{4}-\d{2}-\d{2}$/.test(date) || title.length < 2) return reply({ error: "Preencha atleta, data e nome do treino." }, 400);
  if (!Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0,10)!==date)
    return reply({error:"Data de treino inválida."},400);
  if (d.requestId !== undefined && (typeof d.requestId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(d.requestId)))
    return reply({error:"Identificador de envio inválido."},400);
  const duration = Number.isInteger(Number(d.duration)) && Number(d.duration)>0 ? Math.min(Number(d.duration),1440) : null;
  const distance = Number.isFinite(Number(d.distance)) && Number(d.distance)>0 ? Math.min(Number(d.distance),1000) : null;
  // O mesmo formulário pode ser reenviado se a resposta se perder na rede.
  const id = d.requestId || crypto.randomUUID();
  const values = [id,user.user_id,athleteId,date,modality,title,prescription,duration,distance];
  const created = await env.DB.prepare(`INSERT INTO workouts
    (id,trainer_id,athlete_id,workout_date,modality,title,prescription,duration_minutes,distance_km,status)
    SELECT ?,?,?,?,?,?,?,?,?,'released'
    WHERE EXISTS (SELECT 1 FROM trainer_athletes WHERE trainer_id=? AND athlete_id=? AND status='active')
    ON CONFLICT(id) DO NOTHING`).bind(...values,user.user_id,athleteId).run();
  const workout = { id, date, modality, title, status:"released" };
  if (!created.meta?.changes) {
    const active = await env.DB.prepare("SELECT 1 FROM trainer_athletes WHERE trainer_id=? AND athlete_id=? AND status='active'")
      .bind(user.user_id,athleteId).first();
    if (!active) return reply({error:"Atleta não pertence à sua equipe."},403);
    const previous = await env.DB.prepare(`SELECT 1 FROM workouts WHERE id=? AND trainer_id=? AND athlete_id=?
      AND workout_date=? AND modality=? AND title=? AND prescription=? AND duration_minutes IS ? AND distance_km IS ?
      AND status='released' AND cancelled_at IS NULL`).bind(...values).first();
    if (!previous) return reply({error:"Este envio já foi processado. Confira a agenda antes de criar outro treino."},409);
    return reply({workout},200);
  }
  // A sessão já está visível. Uma falha no aviso não deve gerar um segundo treino.
  try {
    await notifyWorkoutPublished(env,id,user.user_id);
  } catch {
    console.warn("[workouts] Não foi possível confirmar a notificação da publicação.");
    return reply({workout,notificationWarning:true},201);
  }
  return reply({workout},201);
}
export async function onRequestPatch({ request, env }) {
  if (!await sameOrigin(request, env)) return reply({ error:"Origem não autorizada." },403);
  const { user, error }=await requireUser(request,env,"treinador(a)"); if(error)return error;
  const d=await parseJson(request),id=String(d?.id||"");
  if (d?.action === "release-week") {
    const periods = panelPeriods(new URLSearchParams({ week: String(d.week || "") }));
    if (!periods || !Array.isArray(d.ids) || !d.ids.length ||
        !d.ids.every(item => typeof item === "string" && /^[0-9a-f-]{36}$/i.test(item)) ||
        (d.athleteId != null && (typeof d.athleteId !== "string" || d.athleteId.length > 80))) {
      return reply({ error: "Os treinos a publicar são inválidos." },400);
    }
    const candidates = await env.DB.prepare(`SELECT id FROM workouts WHERE trainer_id=? AND status='planned'
      AND workout_date BETWEEN ? AND ? AND id IN (SELECT value FROM json_each(?))
      AND (? IS NULL OR athlete_id=?)
      AND EXISTS (SELECT 1 FROM trainer_athletes ta WHERE ta.trainer_id=workouts.trainer_id AND ta.athlete_id=workouts.athlete_id AND ta.status='active')`)
      .bind(user.user_id,periods.week.start,periods.week.end,JSON.stringify(d.ids),d.athleteId ?? null,d.athleteId ?? null).all();
    const result = await env.DB.prepare(`UPDATE workouts SET status='released'
      WHERE trainer_id=? AND status='planned' AND workout_date BETWEEN ? AND ?
      AND id IN (SELECT value FROM json_each(?))
      AND (? IS NULL OR athlete_id=?)
      AND EXISTS (SELECT 1 FROM trainer_athletes ta WHERE ta.trainer_id=workouts.trainer_id AND ta.athlete_id=workouts.athlete_id AND ta.status='active')`)
      .bind(user.user_id,periods.week.start,periods.week.end,JSON.stringify(d.ids),d.athleteId ?? null,d.athleteId ?? null).run();
    if (result.meta?.changes) await Promise.all((candidates.results || []).map(workout => notifyWorkoutPublished(env,workout.id,user.user_id)));
    return reply({ ok: true, published: result.meta.changes });
  }
  if (d?.action === "send-garmin" && /^[0-9a-f-]{36}$/i.test(id)) {
    try { return reply(await sendGarminTraining(env,id,user.user_id)); }
    catch (failure) {
      return reply({error:failure.status ? failure.message : "A Garmin não confirmou o envio do treino."},failure.status || 502);
    }
  }
  if(!/^[0-9a-f-]{36}$/i.test(id)||d?.action!=="release")return reply({error:"Ação inválida."},400);
  const result=await env.DB.prepare("UPDATE workouts SET status='released' WHERE id=? AND trainer_id=? AND status='planned'").bind(id,user.user_id).run();
  if(!result.meta?.changes)return reply({error:"Treino não encontrado ou já liberado."},404);
  await notifyWorkoutPublished(env,id,user.user_id);
  return reply({ok:true});
}
