import { parseJson, reply, requireUser, sameOrigin } from "../../_lib/auth.js";

export async function onRequestPatch({ request, env }) {
  if (!await sameOrigin(request, env)) return reply({ error: "Origem não autorizada." }, 403);
  const { user, error } = await requireUser(request, env, "treinador(a)");
  if (error) return error;
  const data = await parseJson(request);
  const id = data?.id;
  if (typeof id !== "string" || !id || id.length > 80 ||
      ![null,"beginner","intermediate","advanced"].includes(data.trainingLevel)) {
    return reply({ error: "Informe um atleta e um nível de treino válidos." }, 400);
  }
  const { meta } = await env.DB.prepare(`UPDATE trainer_athletes SET training_level=?
    WHERE trainer_id=? AND athlete_id=? AND status='active'
    AND EXISTS (SELECT 1 FROM athlete_profiles WHERE user_id=athlete_id AND health_data_consent_at IS NOT NULL)`)
    .bind(data.trainingLevel,user.user_id,id).run();
  if (!meta.changes) return reply({ error: "Perfil compartilhado não encontrado na carteira ativa." }, 404);
  return reply({ ok: true });
}
