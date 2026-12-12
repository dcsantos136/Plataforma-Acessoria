import { renderTransactionalEmail } from "./email-templates.js";

export function emailIsConfigured(env) {
  return Boolean(env.RESEND_API_KEY && env.EMAIL_FROM && env.APP_BASE_URL);
}

const unverifiedSender = "O remetente ainda não foi verificado no serviço de e-mail.";

export async function sendEmail(env, { to, from, idempotencyKey, message, errorMessage, forbiddenMessage = errorMessage }) {
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      authorization: "Bearer " + env.RESEND_API_KEY,
      "content-type": "application/json",
      "idempotency-key": idempotencyKey,
    },
    body: JSON.stringify({ from, to: [to], ...message }),
  });
  if (!response.ok) throw new Error(response.status === 403 ? forbiddenMessage : errorMessage);
  return (await response.json().catch(() => ({}))).id || null;
}

export async function sendAccountActivation(env, { to, activationUrl, registrationId }) {
  if (!emailIsConfigured(env)) throw new Error("O envio de e-mails ainda não está configurado. Configure RESEND_API_KEY e EMAIL_FROM no Cloudflare.");
  return sendEmail(env, {
    to,
    from: env.EMAIL_FROM,
    idempotencyKey: "account-activation-" + registrationId,
    message: renderTransactionalEmail(env, "confirmacao", { actionUrl: activationUrl }),
    errorMessage: "Não foi possível enviar o e-mail de confirmação. Confira a configuração do serviço de e-mail.",
    forbiddenMessage: unverifiedSender,
  });
}

export async function sendAthleteInvitation(env, { to, trainerName, inviteUrl, expiresAt, invitationId }) {
  if (!emailIsConfigured(env)) throw new Error("O envio de e-mails ainda não está configurado. Adicione RESEND_API_KEY e EMAIL_FROM no Cloudflare.");
  return sendEmail(env, {
    to,
    from: env.EMAIL_FROM,
    idempotencyKey: "athlete-invite-" + invitationId,
    message: renderTransactionalEmail(env, "convite", { actionUrl: inviteUrl, trainerName, expiresAt }),
    errorMessage: "Não foi possível enviar o convite por e-mail. Confira a configuração do serviço de e-mail.",
    forbiddenMessage: unverifiedSender,
  });
}

export async function sendPasswordReset(env, { to, resetUrl, resetId }) {
  if (!env.RESEND_API_KEY || !env.APP_BASE_URL) throw new Error("E-mail de recuperação não configurado.");
  return sendEmail(env, {
    to,
    from: "Vetra <noreply@vetrafit.com.br>",
    idempotencyKey: "password-reset-" + resetId,
    message: renderTransactionalEmail(env, "senha", { actionUrl: resetUrl }),
    errorMessage: "Não foi possível enviar a redefinição de senha.",
  });
}
