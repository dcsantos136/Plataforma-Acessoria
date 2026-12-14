import {trainerSport} from "../../_lib/trainer-sport.js";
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
  const assessmentId = params.get("assessmentId");
  const today = panelToday();
  let profile;
  if (assessmentId) {
    const membership = await env.DB.prepare(`SELECT member_role FROM assessment_trainers
      WHERE assessment_id=? AND trainer_id=? AND status='active'`).bind(assessmentId,user.user_id).first();
    if (!membership) return reply({ error: "Perfil não encontrado." }, 404);
    const managesRoster = ["owner","admin"].includes(membership.member_role);
    profile = await env.DB.prepare(`SELECT u.id,u.name,ta.trainer_id,coach.name AS trainer_name,
      (u.profile_photo IS NOT NULL OR u.profile_photo_key IS NOT NULL) AS has_photo,
      ap.health_data_consent_at IS NOT NULL AS shared,
      CASE WHEN ap.health_data_consent_at IS NOT NULL THEN ap.training_group END AS training_group,
      CASE WHEN ap.health_data_consent_at IS NOT NULL THEN ap.training_goal END AS training_goal,
      CASE WHEN ap.health_data_consent_at IS NOT NULL THEN ap.watch_model END AS watch_model,
      'active' AS link_status
      FROM trainer_athletes ta JOIN assessment_trainers member ON member.trainer_id=ta.trainer_id
        AND member.assessment_id=? AND member.status='active'
      JOIN users coach ON coach.id=ta.trainer_id JOIN users u ON u.id=ta.athlete_id
      LEFT JOIN athlete_profiles ap ON ap.user_id=u.id
      WHERE ta.athlete_id=? AND ta.status='active' AND (?=1 OR ta.trainer_id=?)
      ORDER BY ta.is_primary DESC,coach.name COLLATE NOCASE,ta.trainer_id LIMIT 1`)
      .bind(assessmentId,athleteId,managesRoster?1:0,user.user_id).first();
  } else {
    profile = await env.DB.prepare(`SELECT u.id,u.name,ta.trainer_id,coach.name AS trainer_name,
      (u.profile_photo IS NOT NULL OR u.profile_photo_key IS NOT NULL) AS has_photo,
      ap.health_data_consent_at IS NOT NULL AS shared,
      CASE WHEN ap.health_data_consent_at IS NOT NULL THEN ap.training_group END AS training_group,
      CASE WHEN ap.health_data_consent_at IS NOT NULL THEN ap.training_goal END AS training_goal,
      CASE WHEN ap.health_data_consent_at IS NOT NULL THEN ap.watch_model END AS watch_model,
      'active' AS link_status
      FROM trainer_athletes ta JOIN users coach ON coach.id=ta.trainer_id JOIN users u ON u.id=ta.athlete_id
      LEFT JOIN athlete_profiles ap ON ap.user_id=u.id
      WHERE ta.trainer_id=? AND ta.athlete_id=? AND ta.status='active'`).bind(user.user_id,athleteId).first();
  }
  if (!profile) return reply({ error: "Perfil não encontrado." }, 404);
  const { trainer_id: profileTrainerId, ...publicProfile } = profile;
  if(params.get("section")==="sport")return reply(await trainerSport(env,publicProfile,profileTrainerId,user.user_id,params,today));
  const profileCoach = { ...user, user_id: profileTrainerId };
  const period = { start: shiftPanelDate(today, -Number(days) + 1), end: today };
  const { week } = panelPeriods(new URLSearchParams(), today);
  const [next, recent, eligible, weekly, lastRecord] = await Promise.all([
    panelWorkouts(env.DB, profileCoach, { start: today }, { athleteId, next: true }).first(),
    panelWorkouts(env.DB, profileCoach, period, { athleteId, history: true }).all(),
    env.DB.prepare(`SELECT COUNT(*) AS total FROM workouts
      WHERE trainer_id=? AND athlete_id=? AND workout_date BETWEEN ? AND ? AND cancelled_at IS NULL AND status IN ('released','completed','missed')
      AND EXISTS (SELECT 1 FROM trainer_athletes ta WHERE ta.trainer_id=workouts.trainer_id
        AND ta.athlete_id=workouts.athlete_id AND ta.status='active')`)
      .bind(profile.trainer_id,athleteId,period.start,period.end).first(),
    panelWorkouts(env.DB, profileCoach, week, { athleteId }).all(),
    env.DB.prepare(`SELECT id,workout_date,title,status,execution_outcome FROM workouts
      WHERE trainer_id=? AND athlete_id=? AND workout_date BETWEEN ? AND ? AND cancelled_at IS NULL
      AND status IN ('completed','missed') AND EXISTS (SELECT 1 FROM trainer_athletes ta
        WHERE ta.trainer_id=workouts.trainer_id AND ta.athlete_id=workouts.athlete_id AND ta.status='active')
      ORDER BY workout_date DESC,created_at DESC,id DESC LIMIT 1`)
      .bind(profile.trainer_id,athleteId,period.start,period.end).first(),
  ]);
  const sessions = (weekly.results || []).filter(workout => ['planned','released','completed','missed'].includes(workout.status));
  return reply({ profile:publicProfile, next: next || null, week: sessions, recent: summarizeExecutions(recent.results),
    lastRecord: lastRecord || null, eligible: eligible.total,
    period: { ...period, days: Number(days) }, weekPeriod: { start: week.start, end: week.end } });
}
