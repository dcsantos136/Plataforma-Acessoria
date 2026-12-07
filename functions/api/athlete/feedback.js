import { reply, requireUser, sameOrigin, parseJson, rateLimit } from "../../_lib/auth.js";
import { notifyWorkoutActivity } from "../../_lib/notifications.js";

export async function onRequestGet({ request, env }) {
  const { user, error } = await requireUser(request, env, "atleta");
  if (error) return error;
  const [result,coaches] = await Promise.all([
    env.DB.prepare("SELECT w.id AS workout_id,w.workout_date,w.title,w.modality,t.name AS trainer_name,f.id AS feedback_id,f.body,COALESCE(f.execution_effort,f.effort) AS effort,f.created_at,r.body AS coach_reply,r.updated_at AS coach_reply_at FROM workouts w JOIN users t ON t.id=w.trainer_id LEFT JOIN workout_feedback f ON f.id=(SELECT x.id FROM workout_feedback x WHERE x.workout_id=w.id AND x.athlete_id=w.athlete_id ORDER BY COALESCE(x.revision,0) DESC,x.created_at DESC,x.id DESC LIMIT 1) LEFT JOIN workout_coach_replies r ON r.feedback_id=f.id AND r.trainer_id=w.trainer_id WHERE w.athlete_id=? AND (w.status='completed' OR (w.status='missed' AND f.id IS NOT NULL)) ORDER BY w.workout_date DESC,w.created_at DESC LIMIT 100").bind(user.user_id).all(),
    env.DB.prepare("SELECT u.name FROM trainer_athletes ta JOIN users u ON u.id=ta.trainer_id WHERE ta.athlete_id=? AND ta.status='active' ORDER BY ta.is_primary DESC,u.name COLLATE NOCASE,u.id").bind(user.user_id).all(),
  ]);
  const trainerNames=(coaches.results||[]).map(coach=>coach.name);
  return reply({ feedback: result.results || [], trainerName:trainerNames[0]||null, trainerNames });
}

export async function onRequestPost({ request, env }) {
  if (!await sameOrigin(request, env)) return reply({ error: "Origem não autorizada." }, 403);
  const { user, error } = await requireUser(request, env, "atleta");
  if (error) return error;
  if (!await rateLimit(env, request, "athlete-feedback", 20)) return reply({ error: "Muitas tentativas. Aguarde alguns minutos." }, 429);

  const data = await parseJson(request);
  const workoutId = String(data?.workoutId || "");
  const body = String(data?.body || "").trim().slice(0, 1200);
  const effort = data?.effort === "" || data?.effort == null ? null : Number(data.effort);
  if (!/^[0-9a-f-]{36}$/i.test(workoutId) || body.length < 3) return reply({ error: "Escreva um comentário de pelo menos 3 caracteres." }, 400);
  if (effort !== null && (!Number.isInteger(effort) || effort < 1 || effort > 10)) return reply({ error: "O esforço deve ficar entre 1 e 10." }, 400);

  const workout = await env.DB.prepare("SELECT id FROM workouts WHERE id=? AND athlete_id=? AND status='completed'").bind(workoutId, user.user_id).first();
  if (!workout) return reply({ error: "Só é possível enviar feedback de um treino concluído." }, 404);
  const existing = await env.DB.prepare("SELECT id FROM workout_feedback WHERE workout_id=? AND athlete_id=? LIMIT 1").bind(workoutId, user.user_id).first();
  if (existing) return reply({ error: "Você já enviou um feedback para este treino." }, 409);

  await env.DB.prepare("INSERT INTO workout_feedback (id,workout_id,athlete_id,body,effort) VALUES (?,?,?,?,?)")
    .bind(crypto.randomUUID(), workoutId, user.user_id, body, effort).run();
  await notifyWorkoutActivity(env,workoutId,user.user_id,"completed",true);
  return reply({ ok: true }, 201);
}
