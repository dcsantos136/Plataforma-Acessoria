import { reply, parseJson, passwordHash, PASSWORD_HASH_ALGORITHM, randomToken, sha256, sameOrigin } from "../../_lib/auth.js";

export async function onRequestPost({ request, env }) {
  if (!await sameOrigin(request, env)) return reply({ error: "Origem não autorizada." }, 403);
  const data = await parseJson(request), token = String(data?.token || ""), password = String(data?.password || "");
  if (token.length < 32 || token.length > 128) return reply({ error: "Este link não é válido ou expirou. Solicite outro." }, 400);
  const bytes = new TextEncoder().encode(password).length;
  if (bytes < 8 || bytes > 128) return reply({ error: "A senha deve ter entre 8 e 128 bytes." }, 400);
  const tokenHash = await sha256(token), now = new Date().toISOString();
  const stored = await env.DB.prepare("SELECT user_id FROM password_reset_tokens WHERE token_hash=? AND expires_at>? LIMIT 1").bind(tokenHash, now).first();
  if (!stored) return reply({ error: "Este link não é válido ou expirou. Solicite outro." }, 400);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const digest = await passwordHash(password, salt);
  const results = await env.DB.batch([env.DB.prepare(`UPDATE users SET password_salt=?,password_hash=?,password_algorithm=?
    WHERE id=? AND EXISTS (SELECT 1 FROM password_reset_tokens WHERE token_hash=? AND user_id=? AND expires_at>?)`)
    .bind(btoa(String.fromCharCode(...salt)), digest, PASSWORD_HASH_ALGORITHM, stored.user_id, tokenHash, stored.user_id, now),
    env.DB.prepare("DELETE FROM password_reset_tokens WHERE user_id=? AND EXISTS (SELECT 1 FROM users WHERE id=? AND password_hash=? AND password_salt=?)").bind(stored.user_id,stored.user_id,digest,btoa(String.fromCharCode(...salt))),
    env.DB.prepare("DELETE FROM sessions WHERE user_id=? AND EXISTS (SELECT 1 FROM users WHERE id=? AND password_hash=? AND password_salt=?)").bind(stored.user_id,stored.user_id,digest,btoa(String.fromCharCode(...salt))),
  ]);
  if (!results[0]?.meta?.changes) return reply({ error: "Este link já foi usado ou expirou. Solicite outro." }, 400);
  return reply({ ok: true, message: "Senha redefinida. Entre com sua nova senha." });
}
