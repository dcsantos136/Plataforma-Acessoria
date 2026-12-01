import { reply, parseJson, sameOrigin, rateLimit, sha256, randomToken, setRegistrationCookie } from "../../_lib/auth.js";

export async function onRequestPost({ request, env }) {
  if (!await sameOrigin(request, env)) return reply({ error: "Origem não autorizada." }, 403);
  if (!await rateLimit(env, request, "verify-email", 10)) return reply({ error: "Muitas tentativas. Aguarde alguns minutos." }, 429, { "retry-after": "900" });
  const data = await parseJson(request), token = String(data?.token || "");
  if (token.length < 32 || token.length > 128) return reply({ error: "Este link não é válido ou expirou. Solicite uma nova confirmação." }, 400);
  const now = new Date().toISOString(), tokenHash = await sha256(token);
  await env.DB.prepare("DELETE FROM verified_registrations WHERE expires_at<=?").bind(now).run();
  const pending = await env.DB.prepare("SELECT email,email_normalized FROM email_verifications WHERE token_hash=? AND expires_at>? LIMIT 1").bind(tokenHash, now).first();
  if (!pending) return reply({ error: "Este link não é válido ou expirou. Solicite uma nova confirmação." }, 400);
  const exists = await env.DB.prepare("SELECT 1 AS found FROM users WHERE email_normalized=?").bind(pending.email_normalized).first();
  if (exists) {
    await env.DB.prepare("DELETE FROM email_verifications WHERE token_hash=?").bind(tokenHash).run();
    return reply({ error: "Este e-mail já possui conta. Entre para continuar." }, 409);
  }

  const registrationToken = randomToken(32), registrationHash = await sha256(registrationToken), expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
  try {
    await env.DB.batch([
      env.DB.prepare(`INSERT INTO verified_registrations (token_hash,email,email_normalized,password_salt,password_hash,password_algorithm,terms_accepted_at,expires_at)
        SELECT ?,email,email_normalized,password_salt,password_hash,password_algorithm,terms_accepted_at,? FROM email_verifications WHERE token_hash=? AND expires_at>?
        ON CONFLICT(email_normalized) DO UPDATE SET token_hash=excluded.token_hash,email=excluded.email,password_salt=excluded.password_salt,password_hash=excluded.password_hash,password_algorithm=excluded.password_algorithm,terms_accepted_at=excluded.terms_accepted_at,expires_at=excluded.expires_at`)
        .bind(registrationHash, expiresAt, tokenHash, now),
      env.DB.prepare("DELETE FROM email_verifications WHERE token_hash=?").bind(tokenHash)
    ]);
    const verified = await env.DB.prepare("SELECT 1 AS found FROM verified_registrations WHERE token_hash=? AND expires_at>?").bind(registrationHash, now).first();
    if (!verified) return reply({ error: "Não foi possível confirmar o e-mail. Solicite uma nova confirmação." }, 400);
    return reply({ profileRequired: true, email: pending.email }, 200, { "set-cookie": setRegistrationCookie(request, registrationToken) });
  } catch {
    return reply({ error: "Não foi possível confirmar o e-mail. Solicite uma nova confirmação." }, 409);
  }
}
