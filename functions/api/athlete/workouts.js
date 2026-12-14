import { reply, requireUser, sameOrigin, parseJson, sha256 } from "../../_lib/auth.js";
import { notifyWorkoutActivity } from "../../_lib/notifications.js";

function evolution(rows, day) {
  function period(offset, length) {
    const from = day(offset), to = day(offset + length - 1);
    const sessions = rows.filter(row => row.workout_date >= from && row.workout_date <= to);
    const count = outcome => sessions.filter(row => row.outcome === outcome).length;
    const completed = count("completed"), partial = count("partial"), missed = count("missed");
    const total = sessions.length, unknown = total - completed - partial - missed;
    const score = total > unknown ? Math.round(100 * completed / total) : null;
    return { from, to, total, completed, partial, missed, unknown, score };
  }

  const current = period(-28, 28);
  const previous = period(-56, 28);
  const weeks = [-28, -21, -14, -7].map(offset => period(offset, 7));
  const comparable = current.score !== null && previous.score !== null &&
    !current.unknown && !previous.unknown && weeks.every((week, index) =>
      week.total > 0 && period(-56 + index * 7, 7).total > 0);
  const active = rows.filter(row => row.workout_date >= current.from &&
    (row.outcome === "completed" || row.outcome === "partial"));
  function measure(key) {
    const values = active.map(row => row[key]).filter(Number.isFinite);
    const count = values.length;
    const sum = values.reduce((total, value) => total + value, 0);
    return { count, value: count ? (key === "effort" ? sum / count : sum) : null };
  }
  return { current, weeks, change: comparable ? current.score - previous.score : null,
    minutes: measure("minutes"), km: measure("km"), effort: measure("effort") };
}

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
  if (view === "evolution") {
    const end = new Date(start + "T00:00:00Z");
    if (!Number.isFinite(end.getTime()) || end.toISOString().slice(0, 10) !== start) {
      return reply({ error: "Data inválida." }, 400);
    }
    const day = offset => new Date(end.getTime() + offset * 86400000).toISOString().slice(0, 10);
    const { results } = await env.DB.prepare(`SELECT w.id,w.workout_date,w.title,w.modality,
      COALESCE(w.execution_outcome, NULLIF(w.status,'released')) AS outcome,
      COALESCE(w.recorded_duration_minutes, d.duration_seconds / 60.0) AS minutes,
      COALESCE(w.recorded_distance_km, d.distance_meters / 1000.0) AS km,
      COALESCE(f.execution_effort, f.effort) AS effort
      FROM workouts w
      LEFT JOIN device_activities d ON d.id=(SELECT item.id FROM device_activities item
        WHERE item.linked_workout_id=w.id AND item.user_id=w.athlete_id
        ORDER BY item.imported_at DESC,item.id DESC LIMIT 1)
      LEFT JOIN workout_feedback f ON f.id=(SELECT record.id FROM workout_feedback record
        WHERE record.workout_id=w.id AND record.athlete_id=w.athlete_id
        ORDER BY COALESCE(record.revision,0) DESC,record.created_at DESC,record.id DESC LIMIT 1)
      WHERE w.athlete_id=? AND w.workout_date>=? AND w.workout_date<?
        AND w.status IN ('released','completed','missed')
        AND w.cancelled_at IS NULL AND w.replacement_id IS NULL
        AND lower(trim(w.modality)) NOT IN ('descanso','descanso programado','rest')
        AND lower(trim(w.title)) NOT IN ('descanso','descanso programado','rest')`)
      .bind(user.user_id, day(-56), start).all();
    const summary = evolution(results, day);
    const records = results.filter(row => row.workout_date >= summary.current.from && row.workout_date <= summary.current.to)
      .sort((a, b) => a.workout_date.localeCompare(b.workout_date) || a.title.localeCompare(b.title));
    return reply({ ...summary, athleteName: user.name, records });
  }
  if (view === "matchable") {
    const activityDate = /^\d{4}-\d{2}-\d{2}$/.test(url.searchParams.get("date") || "") ? url.searchParams.get("date") : "";
    if (!activityDate) return reply({ error: "Informe o dia da atividade." }, 400);
    const availability = url.searchParams.get("source") === "file"
      ? "w.status='released'"
      : "w.status IN ('released','completed') AND NOT EXISTS (SELECT 1 FROM workout_file_imports i WHERE i.workout_id=w.id)";
    rows = await env.DB.prepare(`SELECT w.id,w.workout_date,w.title,w.modality,w.status,t.name AS trainer_name FROM workouts w
      JOIN users t ON t.id=w.trainer_id
      WHERE w.athlete_id=? AND ${availability} AND w.cancelled_at IS NULL AND w.workout_date=?
      ORDER BY w.created_at DESC LIMIT 30`).bind(user.user_id, activityDate).all();
  } else if (view === "history") {
    rows = await env.DB.prepare("SELECT w.id,w.workout_date,w.modality,w.title,w.prescription,w.duration_minutes,w.distance_km,w.status,w.execution_outcome,w.cancelled_at,w.replacement_id,u.name AS trainer_name FROM workouts w JOIN users u ON u.id=w.trainer_id WHERE w.athlete_id=? AND w.status IN ('completed','missed') ORDER BY w.workout_date DESC,w.created_at DESC LIMIT 100").bind(user.user_id).all();
  } else if (view === "calendar") {
    rows = await env.DB.prepare("SELECT w.id,w.workout_date,w.modality,w.title,w.prescription,w.duration_minutes,w.distance_km,w.status,w.execution_outcome,w.cancelled_at,w.replacement_id,u.name AS trainer_name FROM workouts w JOIN users u ON u.id=w.trainer_id WHERE w.athlete_id=? AND w.workout_date>=? AND w.workout_date<date(?,'+7 day') AND w.status IN ('released','completed','missed') ORDER BY w.workout_date,w.created_at").bind(user.user_id, start, start).all();
  } else {
    rows = await env.DB.prepare("SELECT w.id,w.workout_date,w.modality,w.title,w.prescription,w.duration_minutes,w.distance_km,w.status,w.execution_outcome,w.cancelled_at,w.replacement_id,u.name AS trainer_name FROM workouts w JOIN users u ON u.id=w.trainer_id WHERE w.athlete_id=? AND w.status='released' AND w.cancelled_at IS NULL AND w.workout_date>=? ORDER BY w.workout_date,w.created_at LIMIT 100").bind(user.user_id, today).all();
  }

  if (view === "calendar" || view === "upcoming") {
    const dateFilter=view==="calendar"?"s.workout_date>=? AND s.workout_date<date(?,'+7 day')":"s.workout_date>=? AND r.session_id IS NULL";
    const params=view==="calendar"?[user.user_id,start,start]:[user.user_id,today];
    const runningRows=await env.DB.prepare(
      "SELECT s.id,s.workout_date,'Corrida' AS modality,s.title,s.blocks_text AS prescription,s.duration_minutes,NULL AS distance_km,"+
      "CASE WHEN r.outcome='completed' THEN 'completed' WHEN r.outcome='missed' THEN 'missed' ELSE 'released' END AS status,"+
      "r.outcome AS execution_outcome,r.effort AS running_effort,r.comment AS running_comment,NULL AS cancelled_at,NULL AS replacement_id,s.athlete_id,t.name AS trainer_name,"+
      "s.blocks_text,s.intensity_text,s.notes,'running_planner' AS source,p.version AS publication_version "+
      "FROM running_publication_sessions s JOIN running_publications p ON p.id=s.publication_id AND p.published_at IS NOT NULL "+
      "JOIN users t ON t.id=s.trainer_id LEFT JOIN running_session_reports r ON r.session_id=s.id AND r.athlete_id=s.athlete_id "+
      "WHERE s.athlete_id=? AND "+dateFilter+" AND EXISTS (SELECT 1 FROM trainer_athletes ta WHERE ta.trainer_id=s.trainer_id AND ta.athlete_id=s.athlete_id AND ta.status='active') "+
      "ORDER BY s.workout_date,s.position"
    ).bind(...params).all();
    rows.results=[...(rows.results||[]),...(runningRows.results||[])].sort((a,b)=>a.workout_date.localeCompare(b.workout_date)||String(a.title||"").localeCompare(String(b.title||"")));
  }

  const coaches=await env.DB.prepare(`SELECT u.name FROM trainer_athletes ta JOIN users u ON u.id=ta.trainer_id
    WHERE ta.athlete_id=? AND ta.status='active' ORDER BY ta.is_primary DESC,u.name COLLATE NOCASE,u.id`).bind(user.user_id).all();
  const trainerNames=(coaches.results||[]).map(coach=>coach.name);
  return reply({ workouts: rows.results || [], view, start, trainerName:trainerNames[0]||null, trainerNames });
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
  let duration = outcome === "missed" || data.durationMinutes === "" || data.durationMinutes == null ? null : Number(data.durationMinutes);
  let distance = outcome === "missed" || data.distanceKm === "" || data.distanceKm == null ? null : Number(data.distanceKm);
  const garminActivityId = data.garminActivityId;
  let garminActivity;
  if (garminActivityId != null && garminActivityId !== "") {
    if (correcting || outcome !== "completed" || typeof garminActivityId !== "string" || garminActivityId.length > 256) {
      return reply({ error: "Selecione uma atividade Garmin válida para concluir o treino." }, 400);
    }
    garminActivity = await env.DB.prepare(`SELECT a.account,a.started_at,a.duration_seconds,a.distance_meters
      FROM garmin_activities a JOIN garmin_connections c ON c.account=a.account
      JOIN workouts w ON w.athlete_id=c.user_id AND w.id=?
      WHERE c.user_id=? AND c.expired=0 AND a.id=? AND date(a.started_at,'-03:00')=w.workout_date`)
      .bind(id,user.user_id,garminActivityId).first();
    if (!garminActivity) return reply({ error: "Atividade Garmin indisponível para este treino." }, 404);
    duration = garminActivity.duration_seconds > 0 ? Math.max(1, Math.round(garminActivity.duration_seconds / 60)) : null;
    distance = garminActivity.distance_meters == null ? null : garminActivity.distance_meters / 1000;
  }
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
  const receipt = await sha256(JSON.stringify([submissionId,id,user.user_id,outcome,duration,distance,effort,comment,correcting ? revision : null, ...(garminActivity ? [garminActivity.account,garminActivityId] : [])]));
  const dataAccess = env.DB;
  const scope = correcting ? "status IN ('completed','missed') AND execution_submission_hash IS NOT NULL AND execution_revision=?" : "status='released'";
  const bindings = [outcome === "missed" ? "missed" : "completed",outcome,duration,distance,duration,distance,receipt,id,user.user_id];
  if (correcting) bindings.push(revision);
  const garminScope = garminActivity ? ` AND EXISTS (
    SELECT 1 FROM garmin_activities a JOIN garmin_connections c ON c.account=a.account
    WHERE a.account=? AND a.id=? AND c.user_id=workouts.athlete_id AND c.expired=0
      AND a.started_at=? AND date(a.started_at,'-03:00')=workouts.workout_date
      AND a.duration_seconds IS ? AND a.distance_meters IS ?
      AND NOT EXISTS (SELECT 1 FROM garmin_workout_links l WHERE l.account=a.account AND l.activity_id=a.id)
  )` : "";
  if (garminActivity) bindings.push(garminActivity.account,garminActivityId,garminActivity.started_at,
    garminActivity.duration_seconds,garminActivity.distance_meters);
  const update = dataAccess.prepare(`UPDATE workouts SET status=?,execution_outcome=?,duration_minutes=COALESCE(?,duration_minutes),
    distance_km=COALESCE(?,distance_km),recorded_duration_minutes=?,recorded_distance_km=?,execution_submission_hash=?,
    execution_revision=execution_revision+1 WHERE id=? AND athlete_id=? AND cancelled_at IS NULL AND ${scope}${garminScope}`).bind(...bindings);
  const report = dataAccess.prepare(`INSERT INTO workout_feedback (id,workout_id,athlete_id,body,effort,execution_effort,
    revision,execution_result,execution_duration,execution_distance)
    SELECT ?,w.id,w.athlete_id,?,NULL,?,w.execution_revision,w.execution_outcome,w.recorded_duration_minutes,w.recorded_distance_km
    FROM workouts w WHERE w.id=? AND w.athlete_id=? AND w.execution_submission_hash=?
    AND NOT EXISTS (SELECT 1 FROM workout_feedback f WHERE f.workout_id=w.id AND f.revision=w.execution_revision)`)
    .bind(crypto.randomUUID(),comment,effort,id,user.user_id,receipt);
  const statements = [update,report];
  if (garminActivity) {
    statements.push(dataAccess.prepare(`INSERT INTO garmin_workout_links(account,activity_id,workout_id)
      SELECT ?,?,id FROM workouts WHERE id=? AND athlete_id=? AND execution_submission_hash=?
      ON CONFLICT(account,activity_id) DO NOTHING`)
      .bind(garminActivity.account,garminActivityId,id,user.user_id,receipt));
  }
  const [result] = await dataAccess.batch(statements);
  const replayed = !result.meta?.changes;
  if (replayed) {
    const existing = await dataAccess.prepare("SELECT execution_submission_hash FROM workouts WHERE id=? AND athlete_id=?")
      .bind(id,user.user_id).first();
    if (!data.submissionId || existing?.execution_submission_hash !== receipt) {
      if (correcting && existing?.execution_submission_hash) {
        return reply({ error: "O registro mudou. Reabra os detalhes do treino para consultar a versão atual." }, 409);
      }
      if (garminActivity) return reply({ error: "O treino ou a atividade Garmin já foi usado ou mudou. Atualize a lista e tente novamente." }, 409);
      return reply({ error: "Treino não encontrado ou já registrado." }, 404);
    }
  }
  await notifyWorkoutActivity(env,id,user.user_id,outcome,!!comment,correcting);
  return reply({ ok: true, replayed });
}
