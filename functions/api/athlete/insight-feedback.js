import { reply, requireUser, sameOrigin, parseJson } from "../../_lib/auth.js";

const reasons = new Set(["incorrect", "repeated", "irrelevant", "unclear", "other"]);

export async function onRequestPost({ request, env }) {
  if (!await sameOrigin(request, env)) return reply({ error: "Origem não autorizada." }, 403);
  const { user, error } = await requireUser(request, env, "atleta"); if (error) return error;
  const data = await parseJson(request);
  if (typeof data?.id !== "string" || data.id.length > 80 || typeof data.useful !== "boolean") return reply({ error: "Avaliação inválida." }, 400);
  const reason = data.useful ? null : data.reason == null ? null : String(data.reason);
  if (reason !== null && !reasons.has(reason)) return reply({ error: "Motivo inválido." }, 400);
  const insight = await env.DB.prepare(`SELECT i.id FROM athlete_daily_insights i JOIN athlete_profiles p ON p.user_id=i.athlete_id
    WHERE i.id=? AND i.athlete_id=? AND i.status='ready' AND p.assistant_context_consent_at IS NOT NULL`).bind(data.id, user.user_id).first();
  if (!insight) return reply({ error: "Insight não disponível." }, 404);
  await env.DB.prepare(`INSERT INTO athlete_insight_feedback(insight_id,athlete_id,useful,reason)
    VALUES(?,?,?,?) ON CONFLICT(insight_id,athlete_id) DO UPDATE SET useful=excluded.useful,reason=excluded.reason,created_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')`)
    .bind(insight.id, user.user_id, data.useful ? 1 : 0, reason).run();
  return reply({ ok: true });
}
