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
  const runs = await env.DB.prepare(`SELECT s.id,s.title,s.workout_date,'Corrida' AS modality,
    'running_planner' AS source, p.version AS publication_version, r.outcome AS execution_outcome,
    CASE WHEN r.outcome IS NULL THEN 'released' WHEN r.outcome='missed' THEN 'missed' ELSE 'completed' END AS status,
    a.name AS athlete_name,t.name AS trainer_name
    FROM running_publication_sessions s JOIN running_publications p ON p.id=s.publication_id
      AND p.published_at IS NOT NULL AND p.athlete_id=s.athlete_id AND p.trainer_id=s.trainer_id
    JOIN users a ON a.id=s.athlete_id JOIN users t ON t.id=s.trainer_id
    LEFT JOIN running_session_reports r ON r.session_id=s.id AND r.athlete_id=s.athlete_id
    WHERE ${trainer?"s.trainer_id":"s.athlete_id"}=? AND s.workout_date BETWEEN ? AND ?
      AND EXISTS (SELECT 1 FROM trainer_athletes l WHERE l.trainer_id=s.trainer_id AND l.athlete_id=s.athlete_id AND l.status='active')
      AND (r.outcome IS NOT NULL OR s.workout_date<=?)`).bind(user.user_id,start,today,pendingThrough).all();
  const workouts=[...rows.results,...runs.results].sort((a,b)=>b.workout_date.localeCompare(a.workout_date)||String(a.id).localeCompare(String(b.id)));
  return reply({ workouts, period: { start, end: today } });
}
