import { reply, requireUser } from "../../_lib/auth.js";
import { panelPeriods, panelToday, panelWorkouts, summarizeExecutions } from "../../_lib/panel.js";

export async function onRequestGet({ request, env }) {
  const { user, error } = await requireUser(request, env, "treinador(a)");
  if (error) return error;
  const athleteId = new URL(request.url).searchParams.get("id");
  if (!athleteId || athleteId.length > 80) return reply({ error: "Perfil não encontrado." }, 404);
  const today = panelToday();
  const profile = await env.DB.prepare(`SELECT u.id,u.name,(u.profile_photo IS NOT NULL OR u.profile_photo_key IS NOT NULL) AS has_photo,
    ap.health_data_consent_at IS NOT NULL AS shared,
    CASE WHEN ap.health_data_consent_at IS NOT NULL THEN ta.training_level END AS training_level,
    CASE WHEN ap.health_data_consent_at IS NOT NULL THEN ap.training_group END AS training_group,
    CASE WHEN ap.health_data_consent_at IS NOT NULL THEN ap.primary_modality END AS primary_modality,
    CASE WHEN ap.health_data_consent_at IS NOT NULL THEN ap.training_goal END AS training_goal,
    CASE WHEN ap.health_data_consent_at IS NOT NULL THEN ta.created_at END AS linked_at,
    CASE WHEN ap.health_data_consent_at IS NOT NULL AND ap.birth_date IS NOT NULL THEN
      CAST(strftime('%Y',?) AS INTEGER) - CAST(strftime('%Y',ap.birth_date) AS INTEGER)
      - (strftime('%m-%d',?) < strftime('%m-%d',ap.birth_date)) END AS age
    FROM trainer_athletes ta JOIN users u ON u.id=ta.athlete_id
    LEFT JOIN athlete_profiles ap ON ap.user_id=u.id
    WHERE ta.trainer_id=? AND ta.athlete_id=? AND ta.status='active'`).bind(today,today,user.user_id,athleteId).first();
  if (!profile) return reply({ error: "Perfil não encontrado." }, 404);
  if (!profile.shared) return reply({ profile });
  const { history } = panelPeriods(new URLSearchParams(), today);
  const [next, recent, eligible] = await Promise.all([
    panelWorkouts(env.DB, user, { start: today }, { athleteId, next: true }).first(),
    panelWorkouts(env.DB, user, history, { athleteId, history: true }).all(),
    env.DB.prepare(`SELECT COUNT(*) AS total FROM workouts
      WHERE trainer_id=? AND athlete_id=? AND workout_date BETWEEN ? AND ? AND cancelled_at IS NULL AND status IN ('released','completed','missed')`)
      .bind(user.user_id,athleteId,history.start,history.end).first(),
  ]);
  return reply({ profile, next, history, recent: summarizeExecutions(recent.results), eligible: eligible.total });
}
