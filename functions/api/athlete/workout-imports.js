import { parseJson, reply, requireUser, sameOrigin, sha256 } from "../../_lib/auth.js";
import { notifyWorkoutActivity } from "../../_lib/notifications.js";
import { panelToday } from "../../_lib/panel.js";

export async function onRequestPost({ request, env }) {
  if (!await sameOrigin(request, env)) return reply({ error: "Origem não autorizada." }, 403);
  const { user, error } = await requireUser(request, env, "atleta");
  if (error) return error;

  const input = await parseJson(request) || {};
  const { workoutId, zeppActivityId } = input;
  let summary = input;
  if (zeppActivityId !== undefined) {
    if (typeof zeppActivityId !== "string" || !/^[0-9a-f-]{36}$/i.test(zeppActivityId)) {
      return reply({ error: "Selecione uma atividade Zepp válida." }, 400);
    }
    summary = await env.DB.prepare(`SELECT 'fit' AS format,z.started_at AS startedAt,z.sport,
      z.duration_seconds AS durationSeconds,z.distance_meters AS distanceMeters
      FROM zepp_activities z JOIN zepp_connections c ON c.id=z.connection_id
      WHERE z.id=? AND c.user_id=? AND z.started_at IS NOT NULL`).bind(zeppActivityId,user.user_id).first();
    if (!summary) return reply({ error: "Atividade Zepp indisponível." }, 404);
  }
  const { format, startedAt, sport, durationSeconds, distanceMeters = null } = summary;
  const source = zeppActivityId ? "zepp" : "file";
  if (typeof workoutId !== "string" || !/^[0-9a-f-]{36}$/i.test(workoutId) ||
      !["fit", "tcx"].includes(format) || !["running", "cycling", "swimming", "walking", "other"].includes(sport) ||
      typeof startedAt !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(startedAt) ||
      !Number.isFinite(durationSeconds) || durationSeconds <= 0 || durationSeconds > 86400 ||
      (distanceMeters !== null && (!Number.isFinite(distanceMeters) || distanceMeters < 0 || distanceMeters > 1e6))) {
    return reply({ error: "O resumo da atividade contém dados inválidos." }, 400);
  }

  const started = new Date(startedAt);
  if (!Number.isFinite(started.getTime()) || started.toISOString() !== startedAt || started > new Date()) {
    return reply({ error: "Confira a data em que a atividade foi iniciada." }, 400);
  }
  const athleteId = user.user_id;
  const db = env.DB;
  // FIT and TCX exports of the same session may differ in precision or the reported duration.
  const fingerprint = await sha256(String(Math.floor(started.getTime() / 1000)));
  const importId = crypto.randomUUID();
  const receipt = "file:" + importId;
  const minutes = Math.max(1, Math.round(durationSeconds / 60));
  const kilometers = distanceMeters === null ? null : distanceMeters / 1000;
  const statements = [
    db.prepare(`INSERT INTO workout_file_imports
      (id,athlete_id,workout_id,fingerprint,format,started_at,sport,duration_seconds,distance_meters,source)
      SELECT ?,athlete_id,id,?,?,?,?,?,?,? FROM workouts
      WHERE id=? AND athlete_id=? AND status='released' AND cancelled_at IS NULL AND workout_date=?
      AND (? IS NULL OR EXISTS (SELECT 1 FROM zepp_activities z JOIN zepp_connections c ON c.id=z.connection_id
        WHERE z.id=? AND c.user_id=workouts.athlete_id AND z.workout_id IS NULL))
      ON CONFLICT DO NOTHING`).bind(importId,fingerprint,format,startedAt,sport,durationSeconds,distanceMeters,source,
        workoutId,athleteId,panelToday(started),zeppActivityId ?? null,zeppActivityId ?? null),
    db.prepare(`UPDATE workouts SET status='completed',execution_outcome='completed',
      duration_minutes=?,distance_km=COALESCE(?,distance_km),
      recorded_duration_minutes=?,recorded_distance_km=?,execution_submission_hash=?,execution_revision=execution_revision+1
      WHERE id=? AND athlete_id=? AND EXISTS (SELECT 1 FROM workout_file_imports WHERE id=?)`)
      .bind(minutes,kilometers,minutes,kilometers,receipt,workoutId,athleteId,importId),
    db.prepare(`INSERT INTO workout_feedback
      (id,workout_id,athlete_id,body,revision,execution_result,execution_duration,execution_distance)
      SELECT ?,id,athlete_id,'',execution_revision,execution_outcome,recorded_duration_minutes,recorded_distance_km
      FROM workouts WHERE id=? AND athlete_id=? AND execution_submission_hash=?`)
      .bind(crypto.randomUUID(),workoutId,athleteId,receipt),
  ];
  if (zeppActivityId) statements.push(db.prepare(`UPDATE zepp_activities SET workout_id=?
    WHERE id=? AND EXISTS (SELECT 1 FROM workout_file_imports WHERE id=?)`).bind(workoutId,zeppActivityId,importId));
  const [inserted] = await db.batch(statements);
  const replayed = !inserted.meta?.changes;
  if (replayed) {
    const existing = await db.prepare(`SELECT i.id,i.workout_id,w.execution_submission_hash
      FROM workout_file_imports i JOIN workouts w ON w.id=i.workout_id WHERE i.athlete_id=? AND i.fingerprint=?`)
      .bind(athleteId,fingerprint).first();
    if (!existing) return reply({ error: "Escolha um treino seu, liberado e pendente, no mesmo dia da atividade." }, 409);
    if (existing.workout_id !== workoutId) return reply({ error: "Esta atividade já está associada a outro treino." }, 409);
    if (zeppActivityId) await db.prepare(`UPDATE zepp_activities SET workout_id=?
      WHERE id=? AND workout_id IS NULL AND connection_id IN (SELECT id FROM zepp_connections WHERE user_id=?)`)
      .bind(workoutId,zeppActivityId,athleteId).run();
    if (existing.execution_submission_hash !== "file:" + existing.id) return reply({ ok: true, replayed });
  }
  await notifyWorkoutActivity(env,workoutId,athleteId,"completed");
  return reply({ ok: true, replayed });
}
