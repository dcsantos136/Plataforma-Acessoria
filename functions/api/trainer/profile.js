import { reply, parseJson, requireUser, sameOrigin } from "../../_lib/auth.js";

export async function onRequestGet({ request, env }) {
  const { user, error } = await requireUser(request, env, "treinador(a)");
  if (error) return error;
  await env.DB.prepare("INSERT OR IGNORE INTO coach_profiles (user_id) VALUES (?)").bind(user.user_id).run();
  const [profile, stats] = await Promise.all([
    env.DB.prepare("SELECT cp.organization,cp.specialty,cp.bio,cp.created_at,u.gender FROM coach_profiles cp JOIN users u ON u.id=cp.user_id WHERE cp.user_id=?").bind(user.user_id).first(),
    env.DB.prepare("SELECT COUNT(*) AS active_athletes FROM trainer_athletes WHERE trainer_id=? AND status='active'").bind(user.user_id).first(),
  ]);
  const hasPhoto = Boolean(await env.DB.prepare("SELECT 1 AS has_photo FROM users WHERE id=? AND (profile_photo IS NOT NULL OR profile_photo_key IS NOT NULL)").bind(user.user_id).first());
  return reply({ profile: profile || {}, hasPhoto, stats: { activeAthletes: Number(stats?.active_athletes || 0) } });
}

export async function onRequestPatch({ request, env }) {
  if (!await sameOrigin(request, env)) return reply({ error: "Origem não autorizada." }, 403);
  const { user, error } = await requireUser(request, env, "treinador(a)");
  if (error) return error;
  const data = await parseJson(request);
  if (!data || typeof data !== "object") return reply({ error: "Dados de perfil inválidos." }, 400);
  const specialty = String(data.specialty || "").trim();
  const bio = String(data.bio || "").trim();
  const gender = String(data.gender || user.gender || "prefiro_nao_informar");
  if (specialty.length > 120) return reply({ error: "A especialidade pode ter até 120 caracteres." }, 400);
  if (bio.length > 1200) return reply({ error: "A apresentação pode ter até 1.200 caracteres." }, 400);
  if (!['feminino','masculino','nao_binario','prefiro_nao_informar'].includes(gender)) return reply({ error: "Escolha uma opção válida para gênero." }, 400);
  await env.DB.prepare("INSERT OR IGNORE INTO coach_profiles (user_id) VALUES (?)").bind(user.user_id).run();
  await env.DB.prepare("UPDATE coach_profiles SET specialty=?,bio=? WHERE user_id=?").bind(specialty, bio, user.user_id).run();
  await env.DB.prepare("UPDATE users SET gender=? WHERE id=?").bind(gender, user.user_id).run();
  return reply({ ok: true });
}
