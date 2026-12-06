import { reply, requireUser } from "../_lib/auth.js";
import { panelPeriods, panelRunningWorkouts, panelWorkouts, summarizeExecutions } from "../_lib/panel.js";

export async function onRequestGet({ request, env }) {
  const { user, error } = await requireUser(request, env);
  if (error) return error;
  const trainer = user.role === "treinador(a)";
  if (!trainer && user.role !== "atleta") return reply({ error: "Acesso não autorizado." }, 403);
  const params = new URL(request.url).searchParams;
  const athleteId = trainer ? params.get("athlete") : null;
  if (athleteId?.length > 80) return reply({ error: "Selecione um aluno válido." }, 400);
  const periods = panelPeriods(params);
  if (!periods) return reply({ error: "Selecione um período válido." }, 400);
  const [week, history, roster, routine, runningRoutine] = await Promise.all([
    panelWorkouts(env.DB, user, periods.week, { athleteId }).all(),
    panelWorkouts(env.DB, user, periods.history, { history: true, athleteId }).all(),
    trainer ? env.DB.prepare(`SELECT u.id,u.name,
      CASE WHEN ap.health_data_consent_at IS NOT NULL THEN ap.training_group END AS training_group,
      (u.profile_photo IS NOT NULL OR u.profile_photo_key IS NOT NULL) AS has_photo,ap.health_data_consent_at IS NOT NULL AS profile_shared
      FROM trainer_athletes ta JOIN users u ON u.id=ta.athlete_id
      LEFT JOIN athlete_profiles ap ON ap.user_id=u.id
      WHERE ta.trainer_id=? AND ta.status='active' ORDER BY u.name COLLATE NOCASE,u.id`).bind(user.user_id).all() : null,
    !trainer ? panelWorkouts(env.DB,user,periods.routine).all() : null,
    !trainer ? panelRunningWorkouts(env.DB,user,periods.routine).all() : null,
  ]);
  const routineRows=[...(routine?.results||[]),...(runningRoutine?.results||[])].sort((a,b)=>a.workout_date.localeCompare(b.workout_date)||String(a.title||"").localeCompare(String(b.title||"")));
  return reply({ periods, week: week.results, routine: routineRows, history: history.results, athletes: roster?.results || [],
    execution: summarizeExecutions(history.results) });
}
