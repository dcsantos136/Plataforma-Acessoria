import { reply, parseJson, rateLimit, passwordHash, PASSWORD_HASH_ALGORITHM, createSession, sameOrigin, sha256, randomToken } from "../../_lib/auth.js";
import { emailIsConfigured, sendAccountActivation } from "../../_lib/email.js";

export async function onRequestPost({ request, env }) {
  if (!await sameOrigin(request, env)) return reply({ error: "Origem não autorizada." }, 403);
  if (!await rateLimit(env, request, "register", 8)) return reply({ error: "Muitas tentativas. Aguarde alguns minutos." }, 429, { "retry-after": "900" });
  const d = await parseJson(request);
  if (!d) return reply({ error: "Dados inválidos." }, 400);
  const email = String(d.email || "").trim(), normalized = email.toLowerCase(), password = String(d.password || "");
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return reply({ error: "Informe um e-mail válido." }, 400);
  if (new TextEncoder().encode(password).length < 8 || new TextEncoder().encode(password).length > 128) return reply({ error: "A senha deve ter entre 8 e 128 bytes." }, 400);
  if (d.termsAccepted !== true) return reply({ error: "Aceite os termos para continuar." }, 400);

  // O convite recebido na caixa de entrada já comprova acesso ao e-mail. Mantemos
  // esse fluxo compatível para não interromper a entrada de atletas por convite.
  const invitationToken = String(d.invitationToken || "");
  if (invitationToken) {
    const name = String(d.name || "").trim(), role = String(d.role || ""), gender = String(d.gender || "prefiro_nao_informar");
    if (name.length < 2 || name.length > 120) return reply({ error: "Informe seu nome completo." }, 400);
    if (role !== "atleta" || !["feminino", "masculino", "nao_binario", "prefiro_nao_informar"].includes(gender) || invitationToken.length < 32 || invitationToken.length > 128 || d.shareProfile !== true) return reply({ error: "Convite ou consentimento inválido." }, 400);
    const invite = await env.DB.prepare("SELECT 1 AS valid FROM athlete_invitations WHERE token_hash=? AND email_normalized=? AND status='pending' AND expires_at>?").bind(await sha256(invitationToken), normalized, new Date().toISOString()).first();
    if (!invite) return reply({ error: "Este convite não é válido ou expirou." }, 404);
    const salt = crypto.getRandomValues(new Uint8Array(16)), id = crypto.randomUUID(), hash = await passwordHash(password, salt), now = new Date().toISOString();
    try {
      await env.DB.prepare("INSERT INTO users (id,name,email,email_normalized,role,password_salt,password_hash,password_algorithm,terms_accepted_at,gender,email_verified_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)")
        .bind(id, name, email, normalized, role, btoa(String.fromCharCode(...salt)), hash, PASSWORD_HASH_ALGORITHM, now, gender, now).run();
      const cookie = await createSession(env, id, request);
      return reply({ user: { id, name, email, role, gender } }, 201, { "set-cookie": cookie });
    } catch {
      return reply({ error: "Não foi possível criar a conta com esses dados. Verifique se o e-mail já está cadastrado." }, 409);
    }
  }

  if (!emailIsConfigured(env)) return reply({ error: "A confirmação por e-mail ainda não está ativada. O cadastro será liberado assim que configurarmos o remetente da Vetra." }, 503);
  const existing = await env.DB.prepare("SELECT 1 AS found FROM users WHERE email_normalized=?").bind(normalized).first();
  if (existing) return reply({ error: "Este e-mail já possui conta. Entre ou use a recuperação de acesso." }, 409);

  const salt = crypto.getRandomValues(new Uint8Array(16)), passwordDigest = await passwordHash(password, salt);
  const id = crypto.randomUUID(), token = randomToken(32), tokenHash = await sha256(token), now = new Date().toISOString();
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  try {
    await env.DB.batch([
      env.DB.prepare("DELETE FROM email_verifications WHERE expires_at<=?").bind(now),
      env.DB.prepare("DELETE FROM verified_registrations WHERE expires_at<=?").bind(now)
    ]);
    await env.DB.prepare(`INSERT INTO email_verifications (id,email,email_normalized,password_salt,password_hash,password_algorithm,terms_accepted_at,token_hash,expires_at)
      VALUES (?,?,?,?,?,?,?,?,?) ON CONFLICT(email_normalized) DO UPDATE SET id=excluded.id,email=excluded.email,password_salt=excluded.password_salt,password_hash=excluded.password_hash,password_algorithm=excluded.password_algorithm,terms_accepted_at=excluded.terms_accepted_at,token_hash=excluded.token_hash,expires_at=excluded.expires_at,created_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')`)
      .bind(id, email, normalized, btoa(String.fromCharCode(...salt)), passwordDigest, PASSWORD_HASH_ALGORITHM, now, tokenHash, expiresAt).run();
    const activationUrl = new URL("/app.html", env.APP_BASE_URL); activationUrl.hash = "confirmar-email=" + encodeURIComponent(token);
    await sendAccountActivation(env, { to: email, activationUrl: activationUrl.toString(), registrationId: tokenHash });
    return reply({ verificationRequired: true, message: "Enviamos um link de confirmação. Confira sua caixa de entrada e o spam." }, 202);
  } catch (error) {
    console.error("auth.register.verification_failed", { errorName: String(error?.name || "Error"), status: Number(error?.status || 0) });
    return reply({ error: "Não foi possível enviar a confirmação. Verifique a configuração do e-mail e tente novamente." }, 503);
  }
}
