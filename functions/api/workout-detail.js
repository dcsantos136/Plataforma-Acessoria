import { reply, requireUser } from "../_lib/auth.js";
import { panelToday } from "../_lib/panel.js";

export async function onRequestGet({ request, env }) {
  const { user, error } = await requireUser(request, env);
  if (error) return error;
  const id = new URL(request.url).searchParams.get("id");
  if (!id || id.length > 80) return reply({ error: "Treino não encontrado." }, 404);
  const trainer = user.role === "treinador(a)";
  if (!trainer && user.role !== "atleta") return reply({ error: "Acesso não autorizado." }, 403);
  const scope = trainer ? `w.trainer_id=? AND EXISTS (
    SELECT 1 FROM trainer_athletes ta
    WHERE ta.trainer_id=w.trainer_id AND ta.athlete_id=w.athlete_id AND ta.status='active'
  )` : "w.athlete_id=? AND w.status IN ('released','completed','missed')";
  const workout = await env.DB.prepare(`SELECT w.id,w.trainer_id,w.athlete_id,w.cancelled_at,w.replacement_id,w.title,w.workout_date,w.modality,w.prescription,w.status,w.execution_outcome,w.execution_revision, w.execution_submission_hash IS NOT NULL AS can_correct,
    a.name AS athlete_name,t.name AS trainer_name,
    CASE WHEN ap.health_data_consent_at IS NOT NULL THEN ap.training_group END AS training_group,
    CASE WHEN w.status IN ('planned','released') THEN w.duration_minutes ELSE w.prescribed_duration_minutes END AS prescribed_duration,
    CASE WHEN w.status IN ('planned','released') THEN w.distance_km ELSE w.prescribed_distance_km END AS prescribed_distance,
    COALESCE(w.recorded_duration_minutes,ROUND(d.duration_seconds / 60.0,1)) AS recorded_duration,
    COALESCE(w.recorded_distance_km,ROUND(d.distance_meters / 1000.0,3)) AS recorded_distance,
    CASE WHEN gl.workout_id IS NOT NULL THEN 'garmin' ELSE d.provider END AS activity_provider,
    gt.sent_at AS garmin_sent_at, file.format AS import_format, file.source AS import_source,
    f.id AS feedback_id,f.body AS athlete_comment,COALESCE(f.execution_effort,f.effort) AS effort,
    r.body AS coach_reply
    FROM workouts w JOIN users a ON a.id=w.athlete_id JOIN users t ON t.id=w.trainer_id
    LEFT JOIN garmin_workout_links gl ON gl.workout_id=w.id
    LEFT JOIN garmin_training_exports gt ON gt.workout_id=w.id
    LEFT JOIN athlete_profiles ap ON ap.user_id=w.athlete_id
    LEFT JOIN device_activities d ON d.id=(SELECT item.id FROM device_activities item
      WHERE item.linked_workout_id=w.id AND item.user_id=w.athlete_id
      ORDER BY item.imported_at DESC,item.id DESC LIMIT 1)
    LEFT JOIN workout_file_imports file ON file.workout_id=w.id AND file.athlete_id=w.athlete_id
    LEFT JOIN workout_feedback f ON f.id=(SELECT record.id FROM workout_feedback record
      WHERE record.workout_id=w.id AND record.athlete_id=w.athlete_id
      ORDER BY COALESCE(record.revision,0) DESC,record.created_at DESC,record.id DESC LIMIT 1)
    LEFT JOIN workout_coach_replies r ON r.feedback_id=f.id AND r.trainer_id=w.trainer_id
    WHERE w.id=? AND ${scope}`).bind(id,user.user_id).first();
  if (!workout) return reply({ error: "Treino não encontrado." }, 404);
  const { results: previousRevisions } = await env.DB.prepare(`SELECT f.revision,f.created_at,f.body AS athlete_comment,
    COALESCE(f.execution_effort,f.effort) AS effort,f.execution_result,f.execution_duration,f.execution_distance,r.body AS coach_reply
    FROM workout_feedback f LEFT JOIN workout_coach_replies r ON r.feedback_id=f.id AND r.trainer_id=?
    WHERE f.workout_id=? AND f.athlete_id=? AND f.id IS NOT ? ORDER BY COALESCE(f.revision,0) DESC,f.created_at DESC,f.id DESC LIMIT 20`)
    .bind(workout.trainer_id,workout.id,workout.athlete_id,workout.feedback_id).all();
  const canChange = trainer && workout.status === "released" && !workout.cancelled_at;
  const { results: replacements } = canChange ? await env.DB.prepare(`SELECT id,title,workout_date FROM workouts
    WHERE trainer_id=? AND athlete_id=? AND status='planned' AND cancelled_at IS NULL ORDER BY workout_date,id LIMIT 30`)
    .bind(workout.trainer_id,workout.athlete_id).all() : { results:[] };
  delete workout.athlete_id;
  delete workout.trainer_id;
  return reply({ workout, previousRevisions, replacements, today: panelToday() });
}
