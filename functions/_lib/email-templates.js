// Conteúdo aprovado em prototipos-vetra/dist/emails-vetra/azul-noite.
const copy = {
  confirmacao: {
    subject: "Confirme seu e-mail e ative sua conta Vetra",
    preheader: "Falta confirmar seu endereço para ativar sua conta Vetra.",
    label: "Criação de conta",
    title: "Confirme seu e-mail",
    intro: "Para concluir a criação da sua conta na Vetra, confirme seu endereço pelo botão abaixo.",
    button: "Confirmar meu e-mail",
    validity: "O link vence 24 horas após o envio.",
    note: "Se você não criou uma conta na Vetra, pode ignorar esta mensagem.",
  },
  senha: {
    subject: "Redefina sua senha da Vetra",
    preheader: "O link para redefinir sua senha é de uso único e vence em 1 hora.",
    label: "Redefinição de senha",
    title: "Crie uma nova senha",
    intro: "Recebemos uma solicitação para redefinir a senha da sua conta Vetra. Use o botão abaixo para escolher uma nova senha.",
    button: "Redefinir minha senha",
    validity: "O link vence 1 hora após a solicitação e só pode ser usado uma vez.",
    note: "Se você não solicitou a redefinição, ignore esta mensagem. Sua senha atual continua válida.",
  },
  convite: {
    subject: "{{trainer_name}} convidou você para a Vetra",
    preheader: "Acesse a Vetra para acompanhar os treinos prescritos pelo seu treinador.",
    label: "Convite para atleta",
    title: "Você recebeu um convite",
    intro: "{{trainer_name}} convidou você para acompanhar seus treinos na Vetra. Abra o convite para criar uma conta ou entrar com o e-mail que recebeu esta mensagem.",
    button: "Abrir convite",
    validity: "O convite vence em {{expires_at}}.",
    note: "Se você não esperava este convite, pode ignorar esta mensagem.",
  },
};

const expiryFormatter = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit", month: "long", year: "numeric",
  hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  timeZone: "America/Sao_Paulo", timeZoneName: "shortOffset",
});

const entities = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const escapeHtml = value => value.replace(/[&<>"']/g, char => entities[char]);

export function renderTransactionalEmail(env, kind, { actionUrl, trainerName, expiresAt }) {
  let url, origins;
  try {
    url = new URL(actionUrl);
    origins = [env.APP_BASE_URL, env.APP_ALTERNATE_ORIGIN].filter(Boolean).map(value => new URL(value).origin);
  } catch {
    throw new Error("O endereço de ação do e-mail é inválido.");
  }
  const loopback = url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname);
  if (url.username || url.password || (!loopback && url.protocol !== "https:") || !origins.includes(url.origin)) {
    throw new Error("O endereço de ação do e-mail é inválido.");
  }

  const variables = {
    trainer_name: trainerName?.replace(/\s+/gu, " ").trim() || "Seu treinador",
    expires_at: kind === "convite" ? expiryFormatter.format(new Date(expiresAt)) : "",
  };
  const fill = value => value.replace(/{{(trainer_name|expires_at)}}/g, (_, name) => variables[name]);
  const { subject, preheader, label, title, intro, button, validity, note } = copy[kind];
  const renderedSubject = fill(subject);
  const introText = fill(intro);
  const validityText = fill(validity);
  const safeUrl = escapeHtml(actionUrl);
  const text = [title, introText, `${button}\n${actionUrl}`, validityText, note, "Equipe Vetra\nTreino com direção"].join("\n\n");

  const html = `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(renderedSubject)}</title>
</head>
<body style="margin:0;padding:0;background-color:#0C1B2A;font-family:Arial,Helvetica,sans-serif;color:#E5EDF7;">
  <div style="display:none;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all;">${escapeHtml(preheader)}</div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="#0C1B2A">
    <tr><td align="center" style="padding:24px 12px;">
      <!--[if mso]><table role="presentation" width="544" cellspacing="0" cellpadding="0"><tr><td><![endif]-->
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="#14283B" style="max-width:544px;border:1px solid #36526C;border-top:4px solid #B7EF49;border-radius:14px;">
        <tr><td bgcolor="#102A43" style="padding:24px 26px 20px;border-bottom:1px solid #36526C;border-radius:12px 12px 0 0;">
          <table role="presentation" cellspacing="0" cellpadding="0"><tr><td><img src="https://vetrafit.com.br/assets/icon-192.png" width="38" height="38" alt="" style="display:block;border:0;border-radius:9px;"></td><td style="padding-left:9px;color:#F6FAFF;font-size:24px;font-weight:bold;letter-spacing:-1px;">vetra</td></tr></table>
          <p style="margin:20px 0 6px;color:#B7EF49;font-size:13px;font-weight:bold;">${escapeHtml(label)}</p>
          <h1 style="margin:0;color:#F6FAFF;font-size:29px;line-height:1.14;letter-spacing:-0.6px;">${escapeHtml(title)}</h1>
        </td></tr>
        <tr><td style="padding:22px 26px 24px;">
          <p style="margin:0 0 18px;color:#E5EDF7;font-size:16px;line-height:1.55;">${escapeHtml(introText)}</p>
          <table role="presentation" cellspacing="0" cellpadding="0">
            <tr><td align="center" bgcolor="#B7EF49" style="mso-padding-alt:14px 19px;border-radius:8px;">
              <a href="${safeUrl}" style="display:inline-block;color:#102A43;font-size:15px;font-weight:bold;line-height:20px;padding:14px 19px;mso-padding-alt:0;text-decoration:none;">${escapeHtml(button)}</a>
            </td></tr>
          </table>
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-top:21px;">
            <tr><td bgcolor="#1D3650" style="padding:12px 14px;border-radius:8px;color:#E5EDF7;font-size:14px;line-height:1.5;">
              <strong>${escapeHtml(validityText)}</strong><br>${escapeHtml(note)}
            </td></tr>
          </table>
          <p style="margin:17px 0 0;color:#B9CBDE;font-size:13px;line-height:1.5;">Se o botão não abrir, copie este endereço no navegador.<br><a href="${safeUrl}" style="color:#BFEE68;text-decoration:underline;word-break:break-all;">${safeUrl}</a></p>
        </td></tr>
        <tr><td style="padding:15px 26px;border-top:1px solid #36526C;color:#B9CBDE;font-size:12px;line-height:1.5;"><strong style="color:#F6FAFF;">Equipe Vetra</strong><br>Treino com direção</td></tr>
      </table>
      <!--[if mso]></td></tr></table><![endif]-->
    </td></tr>
  </table>
</body>
</html>`;
  return { subject: renderedSubject, html, text };
}
