import { reply, requireUser } from "../_lib/auth.js";
import { panelToday, shiftPanelDate } from "../_lib/panel.js";

export async function onRequestGet({ request, env }) {
  const { user, error } = await requireUser(request, env);
  if (error) return error;
  const trainer = user.role === "treinador(a)";
  if (!trainer && user.role !== "atleta") return reply({ error: "Acesso não autorizado." }, 403);
  const today = panelToday(), start = shiftPanelDate(today,-29), pendingThrough = shiftPanelDate(today,-3);
  const scope = trainer ? `w.trainer_id=? AND EXISTS (SELECT 1 FROM trainer_athletes l
    WHERE l.trainer_id=w.trainer_id AND l.athlete_id=w.athlete_id AND l.status='active')` : "w.athlete_id=?";
  const rows = await env.DB.prepare(`SELECT w.id,w.title,w.workout_date,w.modality,w.status,w.execution_outcome,
    a.name AS athlete_name,t.name AS trainer_name,f.id AS feedback_id,r.feedback_id IS NOT NULL AS has_reply
    FROM workouts w JOIN users a ON a.id=w.athlete_id JOIN users t ON t.id=w.trainer_id
    LEFT JOIN workout_feedback f ON f.id=(SELECT latest.id FROM workout_feedback latest WHERE latest.workout_id=w.id
      AND latest.athlete_id=w.athlete_id ORDER BY COALESCE(latest.revision,0) DESC,latest.created_at DESC,latest.id DESC LIMIT 1)
    LEFT JOIN workout_coach_replies r ON r.feedback_id=f.id AND r.trainer_id=w.trainer_id
    WHERE ${scope} AND w.workout_date BETWEEN ? AND ? AND w.cancelled_at IS NULL AND
      (w.status IN ('completed','missed') OR (w.status='released' AND w.workout_date<=?))
    ORDER BY w.workout_date DESC,w.id`).bind(user.user_id,start,today,pendingThrough).all();
  return reply({ workouts: rows.results, period: { start, end: today } });
}
