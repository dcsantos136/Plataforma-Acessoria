import { sendPushToUser } from "./web-push.js";
const notificationId = () => crypto.randomUUID();

export function runningPlanPublishedNotification(env, { athleteId, trainerId, trainerName, sessionId, sessionDate, weekStart, sessionCount }) {
  const title = "Treinos da semana disponíveis";
  const body = (trainerName || "Seu treinador") + " publicou " + sessionCount +
    (sessionCount === 1 ? " treino de corrida" : " treinos de corrida") +
    " para a semana de " + String(weekStart).split("-").reverse().join("/") + ". Abra o calendário para consultar e registrar suas sessões.";
  return env.DB.prepare(`INSERT INTO notifications
    (id,recipient_user_id,actor_user_id,type,title,body,resource_type,resource_id,context_date,created_at)
    VALUES (?,?,?,'workout_published',?,?,'workout',?,?,?)
    ON CONFLICT(recipient_user_id,type,resource_id) DO UPDATE SET
      actor_user_id=excluded.actor_user_id,title=excluded.title,body=excluded.body,
      context_date=excluded.context_date,created_at=excluded.created_at,read_at=NULL
    WHERE notifications.body IS NOT excluded.body OR notifications.title IS NOT excluded.title`)
    .bind(notificationId(),athleteId,trainerId,title,body,sessionId,sessionDate,new Date().toISOString());
}

export async function notifyWorkoutPublished(env, workoutId, trainerId) {
  const workout = await env.DB.prepare(`SELECT w.id,w.athlete_id,w.workout_date,w.title,t.name AS trainer_name
    FROM workouts w JOIN users t ON t.id=w.trainer_id
    WHERE w.id=? AND w.trainer_id=? AND w.status='released' AND w.cancelled_at IS NULL`).bind(workoutId,trainerId).first();
  if (!workout) return;
  const now = new Date().toISOString();
  await env.DB.prepare(`INSERT INTO notifications
    (id,recipient_user_id,actor_user_id,type,title,body,resource_type,resource_id,context_date,created_at)
    VALUES (?,?,?,?,? ,?,'workout',?,?,?)
    ON CONFLICT(recipient_user_id,type,resource_id) DO UPDATE SET
      actor_user_id=excluded.actor_user_id,title=excluded.title,body=excluded.body,
      context_date=excluded.context_date,created_at=excluded.created_at,read_at=NULL
    WHERE notifications.body IS NOT excluded.body`)
    .bind(notificationId(),workout.athlete_id,trainerId,"workout_published","Novo treino publicado",
      workout.trainer_name+" publicou “"+workout.title+"” para você.",workout.id,workout.workout_date,now).run();
  await sendPushToUser(env,workout.athlete_id,{title:"Novo treino publicado",body:"Seu treinador publicou um treino. Abra a Vetra para consultar.",url:"/app.html#workouts"});
}

export async function notifyWorkoutActivity(env, workoutId, athleteId, outcome, feedbackSent = false, corrected = false) {
  const workout = await env.DB.prepare(`SELECT w.id,w.trainer_id,w.workout_date,w.title,w.execution_outcome,w.execution_revision,a.name AS athlete_name
    FROM workouts w JOIN users a ON a.id=w.athlete_id WHERE w.id=? AND w.athlete_id=?`)
    .bind(workoutId,athleteId).first();
  if (!workout) return;
  const recordedOutcome=workout.execution_outcome||outcome;
  const result = recordedOutcome === "missed" ? "marcou o treino como não realizado" :
    recordedOutcome === "partial" ? "registrou o treino como parcial" : "concluiu o treino";
  const body = corrected ? workout.athlete_name+" corrigiu o registro de “"+workout.title+"”." : workout.athlete_name+" "+(feedbackSent ? result+" e enviou um comentário." : result+".");
  const now = new Date().toISOString();
  await env.DB.prepare(`INSERT INTO notifications
    (id,recipient_user_id,actor_user_id,type,title,body,resource_type,resource_id,context_date,created_at)
    VALUES (?,?,?,'workout_activity',?,?,'workout',?,?,?)
    ON CONFLICT(recipient_user_id,type,resource_id) DO UPDATE SET
      actor_user_id=excluded.actor_user_id,title=excluded.title,body=excluded.body,
      context_date=excluded.context_date,created_at=excluded.created_at,read_at=NULL
    WHERE notifications.body IS NOT excluded.body OR notifications.title IS NOT excluded.title`)
    .bind(notificationId(),workout.trainer_id,athleteId,corrected ? "Registro corrigido · revisão " + workout.execution_revision : "Atualização de treino",body,
      workout.id,workout.workout_date,now).run();
  await sendPushToUser(env,workout.trainer_id,{title:"Execução de treino atualizada",body:"Um atleta registrou ou atualizou uma sessão. Abra a Vetra para acompanhar.",url:"/app.html#records"});
}

export async function notifyWorkoutFeedbackReply(env, feedbackId, trainerId, body) {
  const context = await env.DB.prepare(`SELECT f.id,w.id AS workout_id,w.athlete_id,w.workout_date,w.title,t.name AS trainer_name
    FROM workout_feedback f JOIN workouts w ON w.id=f.workout_id JOIN users t ON t.id=w.trainer_id
    WHERE f.id=? AND w.trainer_id=?`).bind(feedbackId,trainerId).first();
  if (!context) return;
  const now = new Date().toISOString();
  await env.DB.prepare(`INSERT INTO notifications
    (id,recipient_user_id,actor_user_id,type,title,body,resource_type,resource_id,context_date,created_at)
    VALUES (?,?,?,'workout_feedback_reply',?,?,'workout',?,?,?)
    ON CONFLICT(recipient_user_id,type,resource_id) DO UPDATE SET
      actor_user_id=excluded.actor_user_id,title=excluded.title,body=excluded.body,
      context_date=excluded.context_date,created_at=excluded.created_at,read_at=NULL`)
    .bind(notificationId(),context.athlete_id,trainerId,context.trainer_name+" respondeu",
      context.trainer_name+" respondeu ao seu relato de “"+context.title+"”.",
      context.workout_id,context.workout_date,now).run();
}
