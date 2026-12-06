import { reply, requireUser, sameOrigin, parseJson } from "../../_lib/auth.js";
import { notifyWorkoutFeedbackReply } from "../../_lib/notifications.js";

const activeLink = `EXISTS (SELECT 1 FROM trainer_athletes ta
  WHERE ta.trainer_id=w.trainer_id AND ta.athlete_id=w.athlete_id AND ta.status='active')`;
const currentReport = `f.id=(SELECT latest.id FROM workout_feedback latest
  WHERE latest.workout_id=w.id AND latest.athlete_id=w.athlete_id
  ORDER BY COALESCE(latest.revision,0) DESC,latest.created_at DESC,latest.id DESC LIMIT 1)`;

export async function onRequestGet({ request, env }) {
  const { user, error } = await requireUser(request, env, "treinador(a)");
  if (error) return error;
  const athleteId = new URL(request.url).searchParams.get("athlete");
  if (athleteId && athleteId.length > 80) return reply({ error: "Aluno não encontrado." },404);
  const result = await env.DB.prepare(`SELECT f.id,f.body,COALESCE(f.execution_effort,f.effort) AS effort,f.created_at,
    f.coach_seen_at,f.revision,w.id AS workout_id,w.athlete_id,w.title,w.workout_date,u.name AS athlete_name,
    r.body AS coach_reply,r.updated_at AS coach_reply_at
    FROM workout_feedback f JOIN workouts w ON w.id=f.workout_id JOIN users u ON u.id=f.athlete_id
    LEFT JOIN workout_coach_replies r ON r.feedback_id=f.id AND r.trainer_id=w.trainer_id
    WHERE w.trainer_id=? AND (? IS NULL OR w.athlete_id=?) AND ${activeLink} AND ${currentReport}
    ORDER BY CASE WHEN f.coach_seen_at IS NULL THEN 0 ELSE 1 END,f.created_at DESC,f.id DESC LIMIT 100`)
    .bind(user.user_id,athleteId,athleteId).all();
  return reply({ feedback: result.results || [] });
}

export async function onRequestPost({ request, env }) {
  if (!await sameOrigin(request,env)) return reply({ error: "Origem não autorizada." },403);
  const { user,error } = await requireUser(request,env,"treinador(a)");
  if (error) return error;
  const data = await parseJson(request), id = String(data?.id || "");
  if (!/^[0-9a-f-]{36}$/i.test(id)) return reply({ error: "Feedback inválido." },400);
  const trainer = user.user_id, now = new Date().toISOString();
  if (data?.action === "reply") {
    const body = String(data.body || "").trim();
    if (body.length < 3 || body.length > 1200) return reply({ error: "A resposta deve ter entre 3 e 1.200 caracteres." },400);
    const saved = await env.DB.prepare(`INSERT INTO workout_coach_replies (feedback_id,trainer_id,body,created_at,updated_at)
      SELECT f.id,w.trainer_id,?,?,? FROM workout_feedback f JOIN workouts w ON w.id=f.workout_id
      WHERE f.id=? AND w.trainer_id=? AND ${activeLink} AND ${currentReport}
      ON CONFLICT(feedback_id) DO UPDATE SET body=excluded.body,updated_at=excluded.updated_at
      WHERE workout_coach_replies.trainer_id=excluded.trainer_id`).bind(body,now,now,id,trainer).run();
    if (!saved.meta?.changes) {
      const owned = await env.DB.prepare(`SELECT 1 FROM workout_feedback f JOIN workouts w ON w.id=f.workout_id
        WHERE f.id=? AND w.trainer_id=? AND ${activeLink}`).bind(id,trainer).first();
      return owned ? reply({ error: "O aluno corrigiu este registro. Abra a revisão atual antes de responder." },409) :
        reply({ error: "Feedback não encontrado na sua equipe." },404);
    }
    await env.DB.prepare("UPDATE workout_feedback SET coach_seen_at=COALESCE(coach_seen_at,?) WHERE id=?").bind(now,id).run();
    await notifyWorkoutFeedbackReply(env,id,trainer,body);
    return reply({ ok:true });
  }
  const result = await env.DB.prepare(`UPDATE workout_feedback SET coach_seen_at=COALESCE(coach_seen_at,?)
    WHERE id IN (SELECT f.id FROM workout_feedback f JOIN workouts w ON w.id=f.workout_id
    WHERE f.id=? AND w.trainer_id=? AND ${activeLink} AND ${currentReport})`).bind(now,id,trainer).run();
  if (!result.meta?.changes) return reply({ error: "Relato atual não encontrado." },404);
  return reply({ ok:true });
}
