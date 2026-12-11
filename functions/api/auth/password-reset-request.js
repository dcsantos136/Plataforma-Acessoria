import { reply, parseJson, rateLimit, sameOrigin, getSession, randomToken, sha256 } from "../../_lib/auth.js";
import { sendPasswordReset } from "../../_lib/email.js";

const generic = { ok: true, message: "Se o endereço estiver cadastrado, enviaremos um link de redefinição. Confira também o spam." };
export async function onRequestPost({ request, env }) {
  if (!await sameOrigin(request, env)) return reply({ error: "Origem não autorizada." }, 403);
  if (!await rateLimit(env, request, "password-reset", 5, 900)) return reply({ error: "Muitas solicitações. Aguarde alguns minutos." }, 429, { "retry-after": "900" });
  const session = await getSession(request, env);
  const data = await parseJson(request);
  const email = session?.email || String(data?.email || "").trim().toLowerCase();
  if (!session && (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) return reply({ error: "Informe um e-mail válido." }, 400);
  const account = await env.DB.prepare("SELECT id,email FROM users WHERE email_normalized=? AND " +
    "(email_verified_at IS NOT NULL OR EXISTS (SELECT 1 FROM oauth_accounts o WHERE o.user_id=users.id AND o.email_verified=1))")
    .bind(email.toLowerCase()).first();
  if (!account) return reply(generic, 202);
  const token = randomToken(32), tokenHash = await sha256(token), expires = new Date(Date.now() + 60 * 60 * 1000).toISOString();
  await env.DB.batch([
    env.DB.prepare("DELETE FROM password_reset_tokens WHERE user_id=? OR expires_at<=?").bind(account.id, new Date().toISOString()),
    env.DB.prepare("INSERT INTO password_reset_tokens (token_hash,user_id,expires_at) VALUES (?,?,?)").bind(tokenHash, account.id, expires),
  ]);
  const resetUrl = new URL("/app.html", env.APP_BASE_URL); resetUrl.hash = "redefinir-senha=" + encodeURIComponent(token);
  try { await sendPasswordReset(env, { to: account.email, resetUrl: resetUrl.toString(), resetId: tokenHash }); }
  catch (error) {
    await env.DB.prepare("DELETE FROM password_reset_tokens WHERE token_hash=?").bind(tokenHash).run();
    console.error("auth.password_reset.email_failed", { errorName: String(error?.name || "Error") });
  }
  return reply(generic, 202);
}
