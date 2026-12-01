import { reply, parseJson, sameOrigin, rateLimit, cookieToken, registrationCookieName, sha256, randomToken, setSessionCookie, clearRegistrationCookie } from "../../_lib/auth.js";

async function getRegistration(request, env) {
  const token = cookieToken(request, registrationCookieName(request));
  if (!token || token.length > 128) return null;
  return env.DB.prepare("SELECT email,email_normalized,password_salt,password_hash,password_algorithm,terms_accepted_at FROM verified_registrations WHERE token_hash=? AND expires_at>? LIMIT 1")
    .bind(await sha256(token), new Date().toISOString()).first();
}

export async function onRequestGet({ request, env }) {
  const registration = await getRegistration(request, env);
  return reply({ profileRequired: Boolean(registration), email: registration?.email || "" });
}

export async function onRequestPost({ request, env }) {
  if (!await sameOrigin(request, env)) return reply({ error: "Origem não autorizada." }, 403);
  if (!await rateLimit(env, request, "registration-profile", 8)) return reply({ error: "Muitas tentativas. Aguarde alguns minutos." }, 429, { "retry-after": "900" });
  const data = await parseJson(request), registration = await getRegistration(request, env);
  if (!registration) return reply({ error: "A etapa de cadastro expirou. Confirme o e-mail novamente." }, 401, { "set-cookie": clearRegistrationCookie(request) });
  const name = String(data?.name || "").trim(), role = String(data?.role || ""), gender = String(data?.gender || "prefiro_nao_informar");
  if (name.length < 2 || name.length > 120) return reply({ error: "Informe seu nome completo." }, 400);
  if (!["treinador(a)", "atleta"].includes(role)) return reply({ error: "Escolha se você é atleta ou treinador(a)." }, 400);
  if (!["feminino", "masculino", "nao_binario", "prefiro_nao_informar"].includes(gender)) return reply({ error: "Escolha uma opção válida para gênero." }, 400);

  const id = crypto.randomUUID(), sessionToken = randomToken(32), now = new Date().toISOString(), expires = new Date(Date.now() + 7 * 86400000).toISOString();
  try {
    await env.DB.batch([
      env.DB.prepare("INSERT INTO users (id,name,email,email_normalized,role,password_salt,password_hash,password_algorithm,terms_accepted_at,gender,email_verified_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)")
        .bind(id, name, registration.email, registration.email_normalized, role, registration.password_salt, registration.password_hash, registration.password_algorithm, registration.terms_accepted_at, gender, now),
      env.DB.prepare("INSERT INTO sessions (token_hash,user_id,expires_at) VALUES (?,?,?)").bind(await sha256(sessionToken), id, expires),
      env.DB.prepare("DELETE FROM verified_registrations WHERE email_normalized=?").bind(registration.email_normalized)
    ]);
    const response = reply({ user: { id, name, email: registration.email, role, gender } }, 201);
    response.headers.append("set-cookie", setSessionCookie(request, sessionToken));
    response.headers.append("set-cookie", clearRegistrationCookie(request));
    return response;
  } catch (error) {
    const duplicate = await env.DB.prepare("SELECT 1 AS found FROM users WHERE email_normalized=?").bind(registration.email_normalized).first().catch(() => null);
    if (duplicate) return reply({ error: "Este e-mail já possui conta. Entre para continuar." }, 409, { "set-cookie": clearRegistrationCookie(request) });
    console.error("auth.registration_profile.failed", { errorName: String(error?.name || "Error") });
    return reply({ error: "Não foi possível concluir o cadastro. Tente novamente." }, 500);
  }
}
