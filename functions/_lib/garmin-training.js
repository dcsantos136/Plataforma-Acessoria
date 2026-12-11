import { accessToken, configured } from "./garmin.js";
import { notifyWorkoutActivity } from "./notifications.js";

const sports = new Map([
  ["Corrida", "RUNNING"], ["Ciclismo", "CYCLING"], ["Musculação", "STRENGTH_TRAINING"],
]);
const error = (message, status) => Object.assign(new Error(message), { status });

function workoutPayload(workout, reference) {
  const sport = sports.get(workout.modality);
  if (!sport) throw error("O envio Garmin está disponível para corrida, ciclismo e musculação.", 422);
  const duration = workout.duration_minutes * 60;
  const distance = workout.distance_km * 1000;
  const useDistance = sport !== "STRENGTH_TRAINING" && distance > 0;
  const step = {
    type: "WorkoutStep", stepOrder: 1, intensity: "ACTIVE", targetType: "OPEN",
    durationType: useDistance ? "DISTANCE" : duration > 0 ? "TIME" : "OPEN",
  };
  if (useDistance || duration > 0) step.durationValue = useDistance ? distance : duration;
  return {
    workoutName: `[VT-${reference}] ${workout.title}`.slice(0, 64),
    description: (workout.prescription || "").slice(0, 1024),
    sport, workoutProvider: "Vetra", workoutSourceId: "Vetra",
    segments: [{ segmentOrder: 1, sport, steps: [step] }],
  };
}

async function trainingRequest(access, path, body) {
  const response = await fetch("https://apis.garmin.com/" + path, {
    method: body ? "POST" : "GET", redirect: "manual", signal: AbortSignal.timeout(8000),
    headers: { authorization: "Bearer " + access, "content-type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!response.ok) {
    const needsConsent = [401, 403, 412].includes(response.status);
    throw Object.assign(error(needsConsent
      ? "Peça ao aluno para autorizar o compartilhamento de treinos no Garmin Connect."
      : response.status === 429 ? "A Garmin limitou os envios. Tente novamente mais tarde."
      : "A Garmin não confirmou o envio do treino.", needsConsent ? 409 : 502),
    { rejected: response.status >= 400 && response.status < 500 });
  }
  if (response.status === 204) return null;
  return response.json().catch(() => null);
}

export async function sendGarminTraining(env, workoutId, trainerId) {
  if (!configured(env)) throw error("A integração Garmin está indisponível.", 503);
  const workout = await env.DB.prepare(`SELECT w.*,c.account,c.access_enc,c.refresh_enc,c.expires
    FROM workouts w JOIN garmin_connections c ON c.user_id=w.athlete_id AND c.expired=0
    JOIN trainer_athletes link ON link.trainer_id=w.trainer_id AND link.athlete_id=w.athlete_id AND link.status='active'
    WHERE w.id=? AND w.trainer_id=? AND w.status='released' AND w.cancelled_at IS NULL`)
    .bind(workoutId, trainerId).first();
  if (!workout) throw error("O treino precisa estar liberado e o aluno precisa conectar o Garmin.", 409);

  const reference = crypto.randomUUID().replaceAll("-", "").slice(0, 12);
  const payload = workoutPayload(workout, reference);
  const access = await accessToken(env, workout);
  const claim = await env.DB.prepare(`INSERT INTO garmin_training_exports(workout_id,account,reference)
    VALUES (?,?,?) ON CONFLICT(workout_id) DO UPDATE SET sending=1
    WHERE account=excluded.account AND sending=0 AND sent_at IS NULL
    RETURNING garmin_workout_id`).bind(workoutId, workout.account, reference).first();
  if (!claim) {
    const existing = await env.DB.prepare("SELECT account,sent_at FROM garmin_training_exports WHERE workout_id=?")
      .bind(workoutId).first();
    if (existing?.account === workout.account && existing.sent_at) return { sent: true };
    throw error("Já existe um envio em processamento ou pendente de verificação.", 409);
  }

  let remoteId = claim.garmin_workout_id == null ? null : Number(claim.garmin_workout_id);
  try {
    if (remoteId === null) {
      const created = await trainingRequest(access, "workoutportal/workout/v2", payload);
      remoteId = Number(created?.workoutId);
      if (!Number.isSafeInteger(remoteId) || remoteId <= 0) {
        throw error("A Garmin não retornou o identificador do treino. Confira o envio no Garmin Connect.", 502);
      }
      await env.DB.prepare("UPDATE garmin_training_exports SET garmin_workout_id=? WHERE workout_id=?")
        .bind(String(remoteId), workoutId).run();
    } else {
      const schedules = await trainingRequest(access, "training-api/schedule?startDate=" + workout.workout_date + "&endDate=" + workout.workout_date);
      if (!Array.isArray(schedules)) throw error("Não foi possível confirmar a agenda Garmin.", 502);
      if (schedules.some(item => Number(item.workoutId) === remoteId && item.date === workout.workout_date)) {
        await markSent(env, workoutId);
        return { sent: true };
      }
    }
    await trainingRequest(access, "training-api/schedule/", { workoutId: remoteId, date: workout.workout_date });
    await markSent(env, workoutId);
    return { sent: true };
  } catch (failure) {
    if (Number.isSafeInteger(remoteId) && remoteId > 0) {
      await env.DB.prepare("UPDATE garmin_training_exports SET sending=0 WHERE workout_id=? AND garmin_workout_id=?")
        .bind(workoutId, String(remoteId)).run();
    } else if (failure.rejected) {
      await env.DB.prepare("DELETE FROM garmin_training_exports WHERE workout_id=? AND garmin_workout_id IS NULL")
        .bind(workoutId).run();
    }
    throw failure;
  }
}

async function markSent(env, workoutId) {
  await env.DB.prepare("UPDATE garmin_training_exports SET sending=0,sent_at=? WHERE workout_id=?")
    .bind(new Date().toISOString(), workoutId).run();
}

export async function completeGarminTraining(env, activity) {
  if (activity.manual !== false || activity.isWebUpload === true || !(activity.durationInSeconds > 0)) return;
  const reference = typeof activity.activityName === "string" && activity.activityName.match(/^\[VT-([0-9a-f]{12})\](?: |$)/i)?.[1]?.toLowerCase();
  if (!reference) return;
  const dispatch = await env.DB.prepare(`SELECT w.id,w.athlete_id FROM garmin_training_exports e
    JOIN workouts w ON w.id=e.workout_id JOIN garmin_connections c ON c.user_id=w.athlete_id AND c.account=e.account
    WHERE e.reference=? AND e.account=? AND e.sent_at IS NOT NULL AND c.expired=0
    AND w.cancelled_at IS NULL AND w.replacement_id IS NULL`).bind(reference, activity.userId).first();
  if (!dispatch) return;
  const { id, athlete_id: athleteId } = dispatch;
  const receipt = "garmin:" + reference;
  const minutes = Math.max(1, Math.round(activity.durationInSeconds / 60));
  const km = activity.distanceInMeters == null ? null : activity.distanceInMeters / 1000;
  const result = await env.DB.batch([
    env.DB.prepare(`UPDATE workouts SET status='completed',execution_outcome='completed',
      duration_minutes=?,distance_km=COALESCE(?,distance_km),recorded_duration_minutes=?,recorded_distance_km=?,
      execution_submission_hash=?,execution_revision=execution_revision+1
      WHERE id=? AND athlete_id=? AND status='released' AND cancelled_at IS NULL AND replacement_id IS NULL
      AND EXISTS (SELECT 1 FROM garmin_connections WHERE user_id=? AND account=? AND expired=0)
      AND NOT EXISTS (SELECT 1 FROM garmin_workout_links WHERE account=? AND activity_id=?)`)
      .bind(minutes,km,minutes,km,receipt,id,athleteId,athleteId,activity.userId,activity.userId,activity.summaryId),
    env.DB.prepare(`INSERT INTO garmin_workout_links(account,activity_id,workout_id)
      SELECT ?,?,id FROM workouts WHERE id=? AND athlete_id=? AND execution_submission_hash=?
      AND NOT EXISTS (SELECT 1 FROM garmin_workout_links WHERE workout_id=? OR (account=? AND activity_id=?))`)
      .bind(activity.userId,activity.summaryId,id,athleteId,receipt,id,activity.userId,activity.summaryId),
    env.DB.prepare(`INSERT INTO workout_feedback
      (id,workout_id,athlete_id,body,revision,execution_result,execution_duration,execution_distance)
      SELECT ?,id,athlete_id,'',execution_revision,execution_outcome,recorded_duration_minutes,recorded_distance_km
      FROM workouts w WHERE id=? AND athlete_id=? AND execution_submission_hash=?
      AND NOT EXISTS (SELECT 1 FROM workout_feedback f WHERE f.workout_id=w.id AND f.revision=w.execution_revision)`)
      .bind(crypto.randomUUID(),id,athleteId,receipt),
  ]);
  if (result[0]?.meta?.changes) await notifyWorkoutActivity(env,id,athleteId,"completed");
}
