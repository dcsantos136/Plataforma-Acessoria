import { reply, requireUser, sameOrigin, parseJson, sha256 } from "../../_lib/auth.js";
import { notifyWorkoutActivity } from "../../_lib/notifications.js";

export async function onRequestGet({ request, env }) {
  const { user, error } = await requireUser(request, env, "atleta");
  if (error) return error;

  const url = new URL(request.url);
  const view = url.searchParams.get("view") || "upcoming";
  const today = new Date().toISOString().slice(0, 10);
  const start = /^\d{4}-\d{2}-\d{2}$/.test(url.searchParams.get("start") || "")
    ? url.searchParams.get("start")
    : today;

  let rows;
  if (view === "matchable") {
    const activityDate = /^\d{4}-\d{2}-\d{2}$/.test(url.searchParams.get("date") || "") ? url.searchParams.get("date") : "";
    if (!activityDate) return reply({ error: "Informe o dia da atividade." }, 400);
    const availability = url.searchParams.get("source") === "file"
      ? "w.status='released'"
      : "w.status IN ('released','completed') AND NOT EXISTS (SELECT 1 FROM workout_file_imports i WHERE i.workout_id=w.id)";
    rows = await env.DB.prepare(`SELECT w.id,w.workout_date,w.title,w.modality,w.status FROM workouts w
      WHERE w.athlete_id=? AND ${availability} AND w.cancelled_at IS NULL AND w.workout_date=?
      ORDER BY w.created_at DESC LIMIT 30`).bind(user.user_id, activityDate).all();
  } else if (view === "history") {
    rows = await env.DB.prepare("SELECT w.id,w.workout_date,w.modality,w.title,w.prescription,w.duration_minutes,w.distance_km,w.status,w.execution_outcome,w.cancelled_at,w.replacement_id,u.name AS trainer_name FROM workouts w JOIN users u ON u.id=w.trainer_id WHERE w.athlete_id=? AND w.status IN ('completed','missed') ORDER BY w.workout_date DESC,w.created_at DESC LIMIT 100").bind(user.user_id).all();
  } else if (view === "calendar") {
    rows = await env.DB.prepare("SELECT w.id,w.workout_date,w.modality,w.title,w.prescription,w.duration_minutes,w.distance_km,w.status,w.execution_outcome,w.cancelled_at,w.replacement_id,u.name AS trainer_name FROM workouts w JOIN users u ON u.id=w.trainer_id WHERE w.athlete_id=? AND w.workout_date>=? AND w.workout_date<date(?,'+7 day') AND w.status IN ('released','completed','missed') ORDER BY w.workout_date,w.created_at").bind(user.user_id, start, start).all();
  } else {
    rows = await env.DB.prepare("SELECT w.id,w.workout_date,w.modality,w.title,w.prescription,w.duration_minutes,w.distance_km,w.status,w.execution_outcome,w.cancelled_at,w.replacement_id,u.name AS trainer_name FROM workouts w JOIN users u ON u.id=w.trainer_id WHERE w.athlete_id=? AND w.status='released' AND w.cancelled_at IS NULL AND w.workout_date>=? ORDER BY w.workout_date,w.created_at LIMIT 100").bind(user.user_id, today).all();
  }

  return reply({ workouts: rows.results || [], view, start });
}

export async function onRequestPatch({ request, env }) {
  if (!await sameOrigin(request, env)) return reply({ error: "Origem não autorizada." }, 403);
  const { user, error } = await requireUser(request, env, "atleta");
  if (error) return error;

  const data = await parseJson(request);
  const id = String(data?.id || "");
  const revision = data?.revision;
  const correcting = data?.action === "correct";
  if (!/^[0-9a-f-]{36}$/i.test(id) || (!correcting && data?.action !== "complete") ||
      (correcting && (!Number.isSafeInteger(revision) || revision < 0))) {
    return reply({ error: "Não foi possível identificar o treino." }, 400);
  }

  const outcome = data.outcome ?? "completed";
  if (!["completed","partial","missed"].includes(outcome)) return reply({ error: "Escolha um resultado válido." }, 400);
  const duration = outcome === "missed" || data.durationMinutes === "" || data.durationMinutes == null ? null : Number(data.durationMinutes);
  const distance = outcome === "missed" || data.distanceKm === "" || data.distanceKm == null ? null : Number(data.distanceKm);
  if (duration !== null && (!Number.isInteger(duration) || duration < 1 || duration > 1440)) {
    return reply({ error: "Informe uma duração entre 1 e 1.440 minutos." }, 400);
  }
  if (distance !== null && (!Number.isFinite(distance) || distance < 0 || distance > 1000)) {
    return reply({ error: "Informe uma distância entre 0 e 1.000 km." }, 400);
  }

  const effort = data.effort === "" || data.effort == null ? null : Number(data.effort);
  if (effort !== null && (!Number.isInteger(effort) || effort < 0 || effort > 10 ||
      (typeof data.effort !== "number" && !/^\d{1,2}$/.test(data.effort)))) {
    return reply({ error: "Informe um esforço inteiro de 0 a 10." }, 400);
  }
  if (data.comment != null && (typeof data.comment !== "string" || data.comment.length > 1200)) {
    return reply({ error: "O comentário pode ter até 1.200 caracteres." }, 400);
  }
  const comment = (data.comment || "").trim();
  const submissionId = data.submissionId ?? crypto.randomUUID();
  if (typeof submissionId !== "string" || !/^[0-9a-f-]{36}$/i.test(submissionId)) {
    return reply({ error: "Não foi possível identificar o envio do registro." }, 400);
  }
  const receipt = await sha256(JSON.stringify([submissionId,id,user.user_id,outcome,duration,distance,effort,comment,correcting ? revision : null]));
  const dataAccess = env.DB;
  const scope = correcting ? "status IN ('completed','missed') AND execution_submission_hash IS NOT NULL AND execution_revision=?" : "status='released'";
  const bindings = [outcome === "missed" ? "missed" : "completed",outcome,duration,distance,duration,distance,receipt,id,user.user_id];
  if (correcting) bindings.push(revision);
  const update = dataAccess.prepare(`UPDATE workouts SET status=?,execution_outcome=?,duration_minutes=COALESCE(?,duration_minutes),
    distance_km=COALESCE(?,distance_km),recorded_duration_minutes=?,recorded_distance_km=?,execution_submission_hash=?,
    execution_revision=execution_revision+1 WHERE id=? AND athlete_id=? AND cancelled_at IS NULL AND ${scope}`).bind(...bindings);
  const report = dataAccess.prepare(`INSERT INTO workout_feedback (id,workout_id,athlete_id,body,effort,execution_effort,
    revision,execution_result,execution_duration,execution_distance)
    SELECT ?,w.id,w.athlete_id,?,NULL,?,w.execution_revision,w.execution_outcome,w.recorded_duration_minutes,w.recorded_distance_km
    FROM workouts w WHERE w.id=? AND w.athlete_id=? AND w.execution_submission_hash=?
    AND NOT EXISTS (SELECT 1 FROM workout_feedback f WHERE f.workout_id=w.id AND f.revision=w.execution_revision)`)
    .bind(crypto.randomUUID(),comment,effort,id,user.user_id,receipt);
  const [result] = await dataAccess.batch([update,report]);
  const replayed = !result.meta?.changes;
  if (replayed) {
    const existing = await dataAccess.prepare("SELECT execution_submission_hash FROM workouts WHERE id=? AND athlete_id=?")
      .bind(id,user.user_id).first();
    if (!data.submissionId || existing?.execution_submission_hash !== receipt) {
      if (correcting && existing?.execution_submission_hash) {
        return reply({ error: "O registro mudou. Reabra os detalhes do treino para consultar a versão atual." }, 409);
      }
      return reply({ error: "Treino não encontrado ou já registrado." }, 404);
    }
  }
  await notifyWorkoutActivity(env,id,user.user_id,outcome,!!comment,correcting);
  return reply({ ok: true, replayed });
}
