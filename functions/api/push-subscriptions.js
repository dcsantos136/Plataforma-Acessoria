import { reply, requireUser, sameOrigin, parseJson, sha256, rateLimit } from "../_lib/auth.js";

export async function onRequestGet({ request, env }) {
  const { error } = await requireUser(request, env); if (error) return error;
  return reply({ publicKey: env.VAPID_PUBLIC_KEY || null, configured: Boolean(env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY) });
}
export async function onRequestPost({ request, env }) {
  if (!await sameOrigin(request, env)) return reply({ error: "Origem não autorizada." }, 403);
  const { user, error } = await requireUser(request, env); if (error) return error;
  if (!await rateLimit(env, request, "push-subscriptions", 20, 900)) return reply({ error: "Aguarde antes de atualizar as notificações deste dispositivo." }, 429, { "retry-after": "900" });
  if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY) return reply({ error: "As notificações neste dispositivo ainda não estão configuradas." }, 503);
  const data = await parseJson(request), sub = data?.subscription;
  if (!sub || typeof sub.endpoint !== "string" || sub.endpoint.length > 2048 || typeof sub.keys?.p256dh !== "string" || typeof sub.keys?.auth !== "string" || sub.keys.p256dh.length > 256 || sub.keys.auth.length > 128) return reply({ error: "Não foi possível registrar este dispositivo." }, 400);
  let endpoint;
  try { endpoint = new URL(sub.endpoint); const provider=endpoint.hostname==="fcm.googleapis.com"||endpoint.hostname==="web.push.apple.com"||endpoint.hostname.endsWith(".push.services.mozilla.com")||endpoint.hostname.endsWith(".notify.windows.com"); if (endpoint.protocol!=="https:"||!provider) throw new Error(); } catch { return reply({ error: "Endereço de notificação inválido." }, 400); }
  const endpointHash = await sha256(endpoint.toString());
  await env.DB.prepare(`INSERT INTO push_subscriptions (endpoint_hash,user_id,endpoint,p256dh,auth)
    VALUES (?,?,?,?,?) ON CONFLICT(endpoint_hash) DO UPDATE SET user_id=excluded.user_id,endpoint=excluded.endpoint,p256dh=excluded.p256dh,auth=excluded.auth,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')`)
    .bind(endpointHash,user.user_id,endpoint.toString(),sub.keys.p256dh,sub.keys.auth).run();
  return reply({ ok: true });
}
export async function onRequestDelete({ request, env }) {
  if (!await sameOrigin(request, env)) return reply({ error: "Origem não autorizada." }, 403);
  const { user, error } = await requireUser(request, env); if (error) return error;
  const data = await parseJson(request), endpointInput = String(data?.endpoint || "");
  if (endpointInput.length > 2048) return reply({ error: "Endereço de notificação inválido." }, 400);
  if (endpointInput) {
    let endpoint;
    try { endpoint = new URL(endpointInput).toString(); } catch { return reply({ error: "Endereço de notificação inválido." }, 400); }
    await env.DB.prepare("DELETE FROM push_subscriptions WHERE endpoint_hash=? AND user_id=?").bind(await sha256(endpoint),user.user_id).run();
  }
  else await env.DB.prepare("DELETE FROM push_subscriptions WHERE user_id=?").bind(user.user_id).run();
  return reply({ ok: true });
}
