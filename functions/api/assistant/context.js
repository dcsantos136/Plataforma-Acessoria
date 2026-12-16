import {enabled,authorized,gemma} from "../../_lib/gemma.js";
import { reply, requireUser, sameOrigin, parseJson } from "../../_lib/auth.js";

export async function onRequestGet({ request, env }) {
  const { user, error } = await requireUser(request, env);
  if (error) return error;
  const contextEnabled = enabled(env);
  const firstName = String(user.name || "").trim().split(/\s+/)[0] || "";
  if (user.role === "atleta") {
    if (!contextEnabled) return reply({ role: user.role, firstName, contextConsent: false, contextEnabled: false });
    const profile = await env.DB.prepare("SELECT assistant_context_consent_at FROM athlete_profiles WHERE user_id=?")
      .bind(user.user_id).first();
    return reply({ role: user.role, firstName, contextConsent: authorized(env,profile?.assistant_context_consent_at), contextEnabled: true });
  }
  if (user.role !== "treinador(a)") return reply({ error: "Acesso não autorizado." }, 403);
  if (!contextEnabled) return reply({ role: user.role, firstName, athletes: [], contextEnabled: false });

  const athletes = await env.DB.prepare(`SELECT u.id,u.name
    FROM trainer_athletes ta JOIN users u ON u.id=ta.athlete_id
    JOIN athlete_profiles ap ON ap.user_id=u.id
    WHERE ta.trainer_id=? AND ta.status='active' AND u.role='atleta' AND ap.assistant_context_consent_at IS NOT NULL
      AND (substr(ap.assistant_context_consent_at,1,4)='cf1:')=${gemma(env)?1:0}
      AND EXISTS (SELECT 1 FROM assessment_trainers member
        WHERE member.trainer_id=ta.trainer_id AND member.status='active')
    ORDER BY u.name COLLATE NOCASE LIMIT 200`).bind(user.user_id).all();
  return reply({ role: user.role, firstName, athletes: athletes.results || [], contextEnabled: true });
}

export async function onRequestPost({ request, env }) {
  if (!await sameOrigin(request, env)) return reply({ error: "Origem não autorizada." }, 403);
  const { user, error } = await requireUser(request, env, "atleta");
  if (error) return error;
  if (!enabled(env)) return reply({ error: "O contexto pessoal ainda não está habilitado neste ambiente." }, 503);
  const data = await parseJson(request);
  if (typeof data?.allowContext !== "boolean") return reply({ error: "Informe se autoriza o uso dos dados de treino pelo assistente." }, 400);

  if (gemma(env) && data.allowContext && data.version!=='cf1') return reply({error:'Atualize o aplicativo para revisar a autorização.'},409);
  const consentAt = data.allowContext ? (gemma(env)?'cf1:':'')+new Date().toISOString() : null;
  const result = await env.DB.prepare("UPDATE athlete_profiles SET assistant_context_consent_at=? WHERE user_id=?")
    .bind(consentAt, user.user_id).run();
  if (!result.meta?.changes) return reply({ error: "Perfil de atleta não encontrado." }, 404);
  if (!consentAt) await env.DB.prepare("DELETE FROM athlete_daily_insights WHERE athlete_id=?").bind(user.user_id).run();
  return reply({ ok: true, contextConsent: Boolean(consentAt) });
}
