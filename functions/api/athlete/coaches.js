import { reply, requireUser } from "../../_lib/auth.js";

export async function onRequestGet({ request, env }) {
  const { user, error } = await requireUser(request, env, "atleta");
  if (error) return error;
  const { results } = await env.DB.prepare(`SELECT u.id,u.name,u.profile_photo IS NOT NULL AS has_photo,
    COALESCE(a.name,NULLIF(TRIM(cp.organization),'')) AS organization,cp.specialty,cp.bio
    FROM trainer_athletes ta JOIN users u ON u.id=ta.trainer_id
    LEFT JOIN coach_profiles cp ON cp.user_id=u.id
    LEFT JOIN assessment_trainers member ON member.trainer_id=u.id AND member.status='active'
    LEFT JOIN assessments a ON a.id=member.assessment_id
    WHERE ta.athlete_id=? AND ta.status='active' ORDER BY u.name COLLATE NOCASE,u.id`).bind(user.user_id).all();
  return reply({ coaches: results });
}
