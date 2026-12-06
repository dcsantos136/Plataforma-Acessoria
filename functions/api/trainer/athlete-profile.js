import { reply, requireUser } from "../../_lib/auth.js";
import { panelPeriods, panelToday, panelWorkouts, shiftPanelDate, summarizeExecutions } from "../../_lib/panel.js";

export async function onRequestGet({ request, env }) {
  const { user, error } = await requireUser(request, env, "treinador(a)");
  if (error) return error;
  const athleteId = new URL(request.url).searchParams.get("id");
  if (!athleteId || athleteId.length > 80) return reply({ error: "Perfil não encontrado." }, 404);
  const params = new URL(request.url).searchParams;
  const days = params.get("days") || "7";
  if (!['7','30'].includes(days)) return reply({ error: "Período inválido." }, 400);
  const today = panelToday();
  const profile = await env.DB.prepare(`SELECT u.id,u.name,(u.profile_photo IS NOT NULL OR u.profile_photo_key IS NOT NULL) AS has_photo,
    ap.health_data_consent_at IS NOT NULL AS shared,
    CASE WHEN ap.health_data_consent_at IS NOT NULL THEN ap.training_group END AS training_group,
    CASE WHEN ap.health_data_consent_at IS NOT NULL THEN ap.training_goal END AS training_goal,
    'active' AS link_status
    FROM trainer_athletes ta JOIN users u ON u.id=ta.athlete_id
    LEFT JOIN athlete_profiles ap ON ap.user_id=u.id
    WHERE ta.trainer_id=? AND ta.athlete_id=? AND ta.status='active'`).bind(user.user_id,athleteId).first();
  if (!profile) return reply({ error: "Perfil não encontrado." }, 404);
  const period = { start: shiftPanelDate(today, -Number(days) + 1), end: today };
  const { week } = panelPeriods(new URLSearchParams(), today);
  const [next, recent, eligible, weekly, lastRecord] = await Promise.all([
    panelWorkouts(env.DB, user, { start: today }, { athleteId, next: true }).first(),
    panelWorkouts(env.DB, user, period, { athleteId, history: true }).all(),
    env.DB.prepare(`SELECT COUNT(*) AS total FROM workouts
      WHERE trainer_id=? AND athlete_id=? AND workout_date BETWEEN ? AND ? AND cancelled_at IS NULL AND status IN ('released','completed','missed')
      AND EXISTS (SELECT 1 FROM trainer_athletes ta WHERE ta.trainer_id=workouts.trainer_id
        AND ta.athlete_id=workouts.athlete_id AND ta.status='active')`)
      .bind(user.user_id,athleteId,period.start,period.end).first(),
    panelWorkouts(env.DB, user, week, { athleteId }).all(),
    env.DB.prepare(`SELECT id,workout_date,title,status,execution_outcome FROM workouts
      WHERE trainer_id=? AND athlete_id=? AND workout_date BETWEEN ? AND ? AND cancelled_at IS NULL
      AND status IN ('completed','missed') AND EXISTS (SELECT 1 FROM trainer_athletes ta
        WHERE ta.trainer_id=workouts.trainer_id AND ta.athlete_id=workouts.athlete_id AND ta.status='active')
      ORDER BY workout_date DESC,created_at DESC,id DESC LIMIT 1`)
      .bind(user.user_id,athleteId,period.start,period.end).first(),
  ]);
  const sessions = (weekly.results || []).filter(workout => ['planned','released','completed','missed'].includes(workout.status));
  return reply({ profile, next: next || null, week: sessions, recent: summarizeExecutions(recent.results),
    lastRecord: lastRecord || null, eligible: eligible.total,
    period: { ...period, days: Number(days) }, weekPeriod: { start: week.start, end: week.end } });
}
