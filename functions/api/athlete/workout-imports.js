import { parseJson, reply, requireUser, sameOrigin, sha256 } from "../../_lib/auth.js";
import { notifyWorkoutActivity } from "../../_lib/notifications.js";
import { panelToday } from "../../_lib/panel.js";

export async function onRequestPost({ request, env }) {
  if (!await sameOrigin(request, env)) return reply({ error: "Origem não autorizada." }, 403);
  const { user, error } = await requireUser(request, env, "atleta");
  if (error) return error;

  const { workoutId, format, startedAt, sport, durationSeconds, distanceMeters = null } = await parseJson(request) || {};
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
  const [inserted] = await db.batch([
    db.prepare(`INSERT INTO workout_file_imports
      (id,athlete_id,workout_id,fingerprint,format,started_at,sport,duration_seconds,distance_meters)
      SELECT ?,athlete_id,id,?,?,?,?,?,? FROM workouts
      WHERE id=? AND athlete_id=? AND status='released' AND cancelled_at IS NULL AND workout_date=?
      ON CONFLICT DO NOTHING`).bind(importId,fingerprint,format,startedAt,sport,durationSeconds,distanceMeters,
        workoutId,athleteId,panelToday(started)),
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
  ]);
  const replayed = !inserted.meta?.changes;
  if (replayed) {
    const existing = await db.prepare(`SELECT i.id,i.workout_id,w.execution_submission_hash
      FROM workout_file_imports i JOIN workouts w ON w.id=i.workout_id WHERE i.athlete_id=? AND i.fingerprint=?`)
      .bind(athleteId,fingerprint).first();
    if (!existing) return reply({ error: "Escolha um treino seu, liberado e pendente, no mesmo dia da atividade." }, 409);
    if (existing.workout_id !== workoutId) return reply({ error: "Esta atividade já está associada a outro treino." }, 409);
    if (existing.execution_submission_hash !== "file:" + existing.id) return reply({ ok: true, replayed });
  }
  await notifyWorkoutActivity(env,workoutId,athleteId,"completed");
  return reply({ ok: true, replayed });
}
