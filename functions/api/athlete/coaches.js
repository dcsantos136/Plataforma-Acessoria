import { parseJson, reply, requireUser, sameOrigin } from "../../_lib/auth.js";

export async function onRequestGet({ request, env }) {
  const { user, error } = await requireUser(request, env, "atleta");
  if (error) return error;
    const { results } = await env.DB.prepare(`SELECT u.id,u.name,(u.profile_photo IS NOT NULL OR u.profile_photo_key IS NOT NULL) AS has_photo,
    COALESCE(a.name,NULLIF(TRIM(cp.organization),'')) AS organization,cp.specialty,cp.bio,ta.is_primary,ta.training_level
    FROM trainer_athletes ta JOIN users u ON u.id=ta.trainer_id
    LEFT JOIN coach_profiles cp ON cp.user_id=u.id
    LEFT JOIN assessment_trainers member ON member.trainer_id=u.id AND member.status='active'
    LEFT JOIN assessments a ON a.id=member.assessment_id
    WHERE ta.athlete_id=? AND ta.status='active' ORDER BY ta.is_primary DESC,u.name COLLATE NOCASE,u.id`).bind(user.user_id).all();
  return reply({ coaches: results });
}

export async function onRequestPatch({ request, env }) {
  if (!await sameOrigin(request, env)) return reply({ error: "Origem não autorizada." }, 403);
  const { user, error } = await requireUser(request, env, "atleta");
  if (error) return error;
  const data = await parseJson(request);
  const id = data?.id;
  if (id !== null && (typeof id !== "string" || !id || id.length > 80)) {
    return reply({ error: "Informe um treinador válido." }, 400);
  }
  const athleteId = user.user_id;
  if (!id) {
    await env.DB.prepare("UPDATE trainer_athletes SET is_primary=0 WHERE athlete_id=? AND is_primary=1").bind(athleteId).run();
    return reply({ ok: true });
  }
  const [, selected] = await env.DB.batch([
    env.DB.prepare(`UPDATE trainer_athletes SET is_primary=0 WHERE athlete_id=? AND is_primary=1
      AND EXISTS (SELECT 1 FROM trainer_athletes ta WHERE ta.athlete_id=? AND ta.trainer_id=? AND ta.status='active')`)
      .bind(athleteId,athleteId,id),
    env.DB.prepare("UPDATE trainer_athletes SET is_primary=1 WHERE athlete_id=? AND trainer_id=? AND status='active'")
      .bind(athleteId,id),
  ]);
  if (!selected.meta.changes) return reply({ error: "Treinador sem vínculo ativo." }, 404);
  return reply({ ok: true });
}
