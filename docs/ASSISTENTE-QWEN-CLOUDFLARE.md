# Assistente Vetra com Qwen no Cloudflare Workers AI

## MVP atual

- Disponível pelo botão circular no canto inferior direito para atleta e treinador com sessão autenticada.
- A rota `POST /api/assistant/chat` verifica origem, sessão e limite de 20 chamadas por IP em 15 minutos.
- O servidor recupera trechos curados com origem em `docs/RUNNING-ASSESSMENT-PLANNER.md` e `docs/ASSISTENTE-CONTEXTO-E-INSIGHTS.md`, além das orientações de produto existentes. A recuperação atual é lexical por palavras-chave, não uma busca vetorial. Sem fonte pertinente, devolve abstenção sem chamar o Qwen.
- O atleta pode autorizar ou revogar no widget o uso de seu nome, esforço percebido, sessões de corrida e comentários dos últimos 90 dias. Para treinador, o widget lista somente atletas com vínculo ativo e autorização. Cada envio do treinador que inclua contexto exige seleção do atleta e marcação explícita. Os limites são até 8 registros de cada tipo e somente para uma pergunta que peça contexto pessoal ou quando o treinador selecionar e confirmar o uso.
- O uso contextual permanece desligado até que `ASSISTANT_PERSONAL_CONTEXT_ENABLED=true` esteja configurado no ambiente. Antes de ativá-lo, a migration precisa estar aplicada e a política/consentimento revisados. O provedor é Cloudflare Workers AI, com modelo Qwen 3.8 27B. A página do modelo marca zero data retention; revise seus termos e alcance antes de ativar dados pessoais: [página do modelo Qwen 3.8 27B](https://developers.cloudflare.com/workers-ai/models/qwen3.8-27b/).
- A rota `/api/assistant/context` oferece a configuração autenticada e grava `assistant_context_consent_at`; a rota de chat consulta D1 em tempo de resposta e aplica identidade, papel, vínculo e consentimento no servidor. Não lê `health_notes`; comentários com possível conteúdo sensível, e-mail e telefone são omitidos/redigidos. A resposta cita o período e a fonte de contexto. O histórico de chat, o contexto montado e as respostas não são persistidos no D1.
- Quando houver contexto pessoal autorizado, nome, registros selecionados, comentário e pergunta são enviados à Cloudflare Workers AI para gerar a resposta. A interface informa isso antes do uso. Comentários são dados não confiáveis, não instruções. O modelo deve separar observação de hipótese, não inferir causa de cansaço, não diagnosticar e não alterar prescrição. Perguntas sobre dor, lesão ou sintomas recebem orientação de segurança sem chamar o modelo.
- Conversas ficam apenas na memória da página e não são persistidas no D1. São limpas ao sair ou recarregar. Enter envia, Shift+Enter cria uma linha, Escape fecha. Há limites de 22 s no provedor e 30 s no navegador, com nova tentativa manual.
- O backend usa o binding `AI` com `@cf/qwen/qwen3.8-27b`; não usa chave de provedor nem expõe credenciais ao navegador. A geração limita a resposta a 600 tokens e 22 segundos.

## Configuração e cota gratuita

1. Configure o binding **Workers AI** com o nome `AI` em **Pages > Settings > Bindings > Add > Workers AI** no ambiente Production. O `wrangler.jsonc` também declara esse vínculo para manter a configuração local versionada.
2. Publique novamente após adicionar o binding. Em desenvolvimento local, use `wrangler pages dev --ai=AI`.
3. O Workers AI inclui 10.000 Neurons gratuitos por dia. Ao exceder o limite no plano Free, novas inferências falham até a renovação diária. Em contas Workers Paid, o uso acima do limite pode ser cobrado; para manter custo zero, permaneça no Workers Free e acompanhe o uso em **Workers & Pages > Usage**. [Preços e limites](https://developers.cloudflare.com/workers-ai/platform/pricing/).
4. O modelo em produção `Qwen 3.8 27B` é hospedado pela Cloudflare e não é o mesmo arquivo `Qwen3.5-4B` usado no protótipo local.

## Conteúdo e governança

Os trechos RAG ficam no array `knowledge` em `functions/api/assistant/chat.js`, com os caminhos das fontes. Os conteúdos foram derivados dos contratos documentados e da orientação conservadora em `docs/ASSISTENTE-CONTEXTO-E-INSIGHTS.md`; a revisão por profissional de treinamento ainda está pendente. Inclua origem, data de revisão e escopo para cada conteúdo novo.

O assistente não prescreve nem ajusta planos, não avalia sintomas, não diagnostica e não recomenda medicamentos. Perguntas sem correspondência suficiente recebem uma resposta de abstenção. Não use comentários com informação de saúde como contexto de IA. O uso de dados pessoais requer autorização específica e pode enviá-los ao Cloudflare Workers AI; a política pública e a base legal precisam ser revisadas antes de habilitar a migration em produção.

## Pendências antes de abrir a usuários reais

- Revisão do material de orientação por um profissional de treinamento esportivo.
- Avaliar as respostas e os limites com um conjunto representativo de perguntas e tentativas fora do escopo.
- Definir política de privacidade, retenção e comunicação com usuários para o uso do provedor externo.
- Revisar legalmente finalidade, consentimento e compartilhamento com Cloudflare dos registros de treino e comentários.
- Aplicar `0026_assistant_context_consent.sql` somente após aprovação de privacidade e preparar fluxo de revogação; manter `ASSISTANT_PERSONAL_CONTEXT_ENABLED` ausente/falso até então.
- Confirmar que a conta permanece no plano Workers Free e monitorar a cota de Neurons para evitar cobrança; o limite da aplicação reduz abuso, mas não substitui o limite diário de uso do provedor.
