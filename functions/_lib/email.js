const escapeHtml = value => String(value || "").replace(/[&<>\"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[char]));

const ZOHO_FROM = "convites@vetrafit.com.br";

export function emailIsConfigured(env) {
  return Boolean(env.ZOHO_CLIENT_ID && env.ZOHO_CLIENT_SECRET &&
    env.ZOHO_REFRESH_TOKEN && /^\d+$/.test(env.ZOHO_MAIL_ACCOUNT_ID || "") && env.APP_BASE_URL);
}

async function sendZohoMail(env, { to, subject, html }) {
  if (!emailIsConfigured(env)) throw new Error("O envio pelo Zoho Mail ainda não está configurado.");

  const tokenResponse = await fetch("https://accounts.zoho.com/oauth/v2/token", {
    method: "POST",
    body: new URLSearchParams({
      grant_type: "refresh_token",
      client_id: env.ZOHO_CLIENT_ID,
      client_secret: env.ZOHO_CLIENT_SECRET,
      refresh_token: env.ZOHO_REFRESH_TOKEN,
    }),
  });
  const token = await tokenResponse.json().catch(() => ({}));
  if (!tokenResponse.ok || !token.access_token) {
    const oauthErrors = ["invalid_client", "invalid_code", "invalid_grant", "invalid_scope", "access_denied"];
    console.warn("Zoho Mail OAuth rejected", { status: tokenResponse.status, code: oauthErrors.includes(token.error) ? token.error : "unknown" });
    throw new Error("Não foi possível autenticar o envio pelo Zoho Mail.");
  }

  const response = await fetch("https://mail.zoho.com/api/accounts/" + env.ZOHO_MAIL_ACCOUNT_ID + "/messages", {
    method: "POST",
    headers: {
      authorization: "Zoho-oauthtoken " + token.access_token,
      "content-type": "application/json",
    },
    body: JSON.stringify({ fromAddress: ZOHO_FROM, toAddress: to, subject, content: html, mailFormat: "html" }),
  });
  const result = await response.json().catch(() => ({}));
  const providerStatus = Number(result.status?.code);
  if (!response.ok || ![200, 201].includes(providerStatus)) {
    console.warn("Zoho Mail send rejected", { status: response.status, providerStatus: Number.isInteger(providerStatus) ? providerStatus : null });
    throw new Error("O Zoho Mail não confirmou o envio do e-mail.");
  }
  return result.data?.messageId || null;
}

export async function sendAccountActivation(env, { to, activationUrl, expiresAt }) {
  const safeUrl = escapeHtml(activationUrl);
  const until = new Date(expiresAt).toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric", timeZone: "America/Sao_Paulo" });
  const html = `<!doctype html><html lang="pt-BR"><body style="margin:0;background:#f4f7fa;font-family:Arial,sans-serif;color:#26384b"><div style="max-width:560px;margin:30px auto;padding:28px;background:#fff;border:1px solid #e6ebf1;border-radius:14px"><p style="margin:0 0 18px;color:#2674e8;font-weight:bold;letter-spacing:2px">VETRA</p><h1 style="font-size:22px;margin:0 0 12px">Confirme seu e-mail</h1><p style="font-size:15px;line-height:1.6">Use o botão abaixo para confirmar seu endereço e continuar seu cadastro na Vetra.</p><p style="margin:24px 0"><a href="${safeUrl}" style="display:inline-block;background:#2674e8;color:#fff;text-decoration:none;padding:13px 20px;border-radius:8px;font-weight:bold">Confirmar meu e-mail</a></p><p style="font-size:13px;color:#68788b;line-height:1.6">Este link vence em ${escapeHtml(until)}. Se você não solicitou uma conta, ignore esta mensagem.</p><p style="font-size:12px;color:#68788b;word-break:break-all">Se o botão não abrir, copie este endereço: ${safeUrl}</p><hr style="border:0;border-top:1px solid #edf0f4;margin:24px 0"><p style="margin:0;font-size:12px;color:#8491a0">Vetra — Treino com direção</p></div></body></html>`;
  return sendZohoMail(env, { to, subject: "Confirme seu e-mail para entrar na Vetra", html });
}

export async function sendAthleteInvitation(env, { to, trainerName, inviteUrl, expiresAt }) {
  const safeTrainer = escapeHtml(trainerName), safeUrl = escapeHtml(inviteUrl);
  const until = new Date(expiresAt).toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric", timeZone: "America/Sao_Paulo" });
  const html = `<!doctype html><html lang="pt-BR"><body style="margin:0;background:#f4f7fa;font-family:Arial,sans-serif;color:#26384b"><div style="max-width:560px;margin:30px auto;padding:28px;background:#fff;border:1px solid #e6ebf1;border-radius:14px"><p style="margin:0 0 18px;color:#2674e8;font-weight:bold;letter-spacing:2px">VETRA</p><h1 style="font-size:22px;margin:0 0 12px">Seu treinador convidou você</h1><p style="font-size:15px;line-height:1.6">${safeTrainer} convidou você para acompanhar seus treinos na Vetra. Conclua seu cadastro e preencha seu perfil para que seu treinador possa orientar sua rotina.</p><p style="margin:24px 0"><a href="${safeUrl}" style="display:inline-block;background:#2674e8;color:#fff;text-decoration:none;padding:13px 20px;border-radius:8px;font-weight:bold">Concluir cadastro</a></p><p style="font-size:13px;color:#68788b;line-height:1.6">Este convite vence em ${escapeHtml(until)}. Se você não esperava este e-mail, pode ignorá-lo.</p><hr style="border:0;border-top:1px solid #edf0f4;margin:24px 0"><p style="margin:0;font-size:12px;color:#8491a0">Vetra — Treino com direção</p></div></body></html>`;
  return sendZohoMail(env, { to, subject: trainerName + " convidou você para a Vetra", html });
}
