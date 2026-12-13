import { reply, parseJson, rateLimit, passwordHash, PASSWORD_HASH_ITERATIONS, safeEqual, createSession, sameOrigin } from "../../_lib/auth.js";
import { verifyTurnstile } from "../../_lib/turnstile.js";
export async function onRequestPost({ request, env }) {
  if (!await sameOrigin(request, env)) return reply({ error: "Origem não autorizada." }, 403);
  if (!await rateLimit(env, request, "login", 10)) return reply({ error: "Muitas tentativas. Aguarde alguns minutos." }, 429, { "retry-after": "900" });
  const d = await parseJson(request), email = String(d?.email || "").trim().toLowerCase(), password = String(d?.password || "");
  const challenge=await verifyTurnstile(env,d?.turnstileToken,request);
  if (!challenge.valid) return reply({error:challenge.unavailable?"Verificação indisponível. Tente novamente em instantes.":"Conclua a verificação de segurança e tente novamente."},challenge.unavailable?503:403);
  if (email.length > 254 || !password || new TextEncoder().encode(password).length > 128) return reply({ error: "E-mail ou senha incorretos." }, 401);
  const user = await env.DB.prepare("SELECT id,name,email,role,gender,password_salt,password_hash,password_algorithm,email_verified_at FROM users WHERE email_normalized=?").bind(email).first();
  let valid = false;
  try {
    if (user && user.password_algorithm !== "OAUTH-ONLY") {
      const salt = Uint8Array.from(atob(user.password_salt), c => c.charCodeAt(0));
      const storedIterations = Number(/^PBKDF2-SHA256-(\d+)$/.exec(user.password_algorithm || "")?.[1]);
      if (Number.isInteger(storedIterations) && storedIterations > 0 && storedIterations <= PASSWORD_HASH_ITERATIONS) {
        valid = safeEqual(await passwordHash(password, salt, storedIterations), user.password_hash);
      }
    } else {
      await passwordHash(password, crypto.getRandomValues(new Uint8Array(16)));
    }
  } catch {}
  if (!valid || !user) return reply({ error: "E-mail ou senha incorretos." }, 401);
  if (!user.email_verified_at) return reply({ error: "Confirme seu e-mail pelo link enviado antes de entrar." }, 403);
  const cookie = await createSession(env, user.id, request);
  return reply({ user: { id: user.id, name: user.name, email: user.email, role: user.role, gender: user.gender } }, 200, { "set-cookie": cookie });
}
