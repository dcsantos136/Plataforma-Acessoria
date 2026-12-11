const escapeHtml = value => String(value || "").replace(/[&<>\"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[char]));

export function emailIsConfigured(env) {
  return Boolean(env.RESEND_API_KEY && env.EMAIL_FROM && env.APP_BASE_URL);
}

export async function sendAccountActivation(env, { to, activationUrl, expiresAt, registrationId }) {
  if (!emailIsConfigured(env)) throw new Error("O envio de e-mails ainda não está configurado. Configure RESEND_API_KEY e EMAIL_FROM no Cloudflare.");
  const safeUrl = escapeHtml(activationUrl);
  const until = new Date(expiresAt).toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric", timeZone: "America/Sao_Paulo" });
  const text = `Confirme seu e-mail para concluir a criação da sua conta Vetra.\n\nAcesse este link para confirmar: ${activationUrl}\n\nO link vence em 24 horas. Se você não solicitou uma conta, ignore esta mensagem.`;
  const html = `<!doctype html><html lang="pt-BR"><body style="margin:0;background:#f4f7fa;font-family:Arial,sans-serif;color:#26384b"><div style="max-width:560px;margin:30px auto;padding:28px;background:#fff;border:1px solid #e6ebf1;border-radius:14px"><p style="margin:0 0 18px;color:#2674e8;font-weight:bold;letter-spacing:2px">VETRA</p><h1 style="font-size:22px;margin:0 0 12px">Confirme seu e-mail</h1><p style="font-size:15px;line-height:1.6">Use o botão abaixo para confirmar seu endereço e continuar seu cadastro na Vetra.</p><p style="margin:24px 0"><a href="${safeUrl}" style="display:inline-block;background:#2674e8;color:#fff;text-decoration:none;padding:13px 20px;border-radius:8px;font-weight:bold">Confirmar meu e-mail</a></p><p style="font-size:13px;color:#68788b;line-height:1.6">Este link vence em ${escapeHtml(until)}. Se você não solicitou uma conta, ignore esta mensagem.</p><p style="font-size:12px;color:#68788b;word-break:break-all">Se o botão não abrir, copie este endereço: ${safeUrl}</p><hr style="border:0;border-top:1px solid #edf0f4;margin:24px 0"><p style="margin:0;font-size:12px;color:#8491a0">Vetra — Treino com direção</p></div></body></html>`;
  const response = await fetch("https://api.resend.com/emails", { method: "POST", headers: { authorization: "Bearer " + env.RESEND_API_KEY, "content-type": "application/json", "idempotency-key": "account-activation-" + registrationId }, body: JSON.stringify({ from: env.EMAIL_FROM, to: [to], subject: "Confirme seu e-mail para entrar na Vetra", text, html }) });
  if (!response.ok) throw new Error(response.status === 403 ? "O remetente ainda não foi verificado no serviço de e-mail." : "Não foi possível enviar o e-mail de confirmação. Confira a configuração do serviço de e-mail.");
  return (await response.json().catch(() => ({}))).id || null;
}

export async function sendAthleteInvitation(env, { to, trainerName, inviteUrl, expiresAt, invitationId }) {
  if (!emailIsConfigured(env)) throw new Error("O envio de e-mails ainda não está configurado. Adicione RESEND_API_KEY e EMAIL_FROM no Cloudflare.");
  const safeTrainer = escapeHtml(trainerName), safeUrl = escapeHtml(inviteUrl);
  const until = new Date(expiresAt).toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric", timeZone: "America/Sao_Paulo" });
  const text = `${trainerName} convidou você para acompanhar seus treinos na Vetra.\n\nConclua seu cadastro e preencha seu perfil neste link: ${inviteUrl}\n\nO convite vence em ${until}. Se você não esperava este e-mail, pode ignorá-lo.\n\nVetra — Treino com direção`;
  const html = `<!doctype html><html lang="pt-BR"><body style="margin:0;background:#f4f7fa;font-family:Arial,sans-serif;color:#26384b"><div style="max-width:560px;margin:30px auto;padding:28px;background:#fff;border:1px solid #e6ebf1;border-radius:14px"><p style="margin:0 0 18px;color:#2674e8;font-weight:bold;letter-spacing:2px">VETRA</p><h1 style="font-size:22px;margin:0 0 12px">${safeTrainer} convidou você</h1><p style="font-size:15px;line-height:1.6">${safeTrainer} convidou você para acompanhar seus treinos na Vetra. Conclua seu cadastro e preencha seu perfil para receber a orientação de ${safeTrainer}.</p><p style="margin:24px 0"><a href="${safeUrl}" style="display:inline-block;background:#2674e8;color:#fff;text-decoration:none;padding:13px 20px;border-radius:8px;font-weight:bold">Concluir cadastro</a></p><p style="font-size:13px;color:#68788b;line-height:1.6">Este convite vence em ${escapeHtml(until)}. Se você não esperava este e-mail, pode ignorá-lo.</p><hr style="border:0;border-top:1px solid #edf0f4;margin:24px 0"><p style="margin:0;font-size:12px;color:#8491a0">Vetra — Treino com direção</p></div></body></html>`;
  const response = await fetch("https://api.resend.com/emails", { method: "POST", headers: { authorization: "Bearer " + env.RESEND_API_KEY, "content-type": "application/json", "idempotency-key": "athlete-invite-" + invitationId }, body: JSON.stringify({ from: env.EMAIL_FROM, to: [to], subject: safeTrainer + " convidou você para a Vetra", text, html }) });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(response.status === 403 ? "O remetente ainda não foi verificado no serviço de e-mail." : "Não foi possível enviar o convite por e-mail. Confira a configuração do serviço de e-mail.");
  return result.id || null;
}

export async function sendPasswordReset(env, { to, resetUrl, resetId }) {
  if (!env.RESEND_API_KEY || !env.APP_BASE_URL) throw new Error("E-mail de recuperação não configurado.");
  const safeUrl = escapeHtml(resetUrl);
  const text = `Recebemos uma solicitação para redefinir a senha da sua conta Vetra.\n\nUse este link para criar uma nova senha: ${resetUrl}\n\nO link vence em 1 hora e pode ser usado uma única vez. Se você não solicitou a redefinição, ignore esta mensagem.`;
  const html = `<!doctype html><html lang="pt-BR"><body style="margin:0;background:#f2f6fc;font-family:Arial,sans-serif;color:#182e47"><div style="max-width:560px;margin:30px auto;padding:28px;background:#fff;border:1px solid #d2ddec;border-radius:14px"><p style="margin:0 0 18px;color:#2856c8;font-weight:bold;letter-spacing:2px">VETRA</p><h1 style="font-size:22px;margin:0 0 12px">Redefina sua senha</h1><p style="font-size:15px;line-height:1.6">Recebemos uma solicitação para redefinir a senha da sua conta. Use o botão abaixo para escolher uma nova senha.</p><p style="margin:24px 0"><a href="${safeUrl}" style="display:inline-block;background:#2856c8;color:#fff;text-decoration:none;padding:13px 20px;border-radius:8px;font-weight:bold">Criar nova senha</a></p><p style="font-size:13px;color:#68788b;line-height:1.6">O link vence em 1 hora e só pode ser usado uma vez. Se você não pediu a redefinição, ignore esta mensagem; sua senha não será alterada.</p><p style="font-size:12px;color:#68788b;word-break:break-all">Se o botão não abrir, copie este endereço: ${safeUrl}</p><hr style="border:0;border-top:1px solid #edf0f4;margin:24px 0"><p style="margin:0;font-size:12px;color:#8491a0">Vetra — Treino com direção</p></div></body></html>`;
  const response = await fetch("https://api.resend.com/emails", { method: "POST", headers: { authorization: "Bearer " + env.RESEND_API_KEY, "content-type": "application/json", "idempotency-key": "password-reset-" + resetId }, body: JSON.stringify({ from: "Vetra <noreply@vetrafit.com.br>", to: [to], subject: "Redefina sua senha da Vetra", text, html }) });
  if (!response.ok) throw new Error("Não foi possível enviar a redefinição de senha.");
  return (await response.json().catch(() => ({}))).id || null;
}
