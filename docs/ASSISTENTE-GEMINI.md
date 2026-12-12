# Assistente Vetra com Gemini

## Integração

- O widget autenticado chama `POST /api/assistant/chat`, que valida origem, sessão, papel e limite de 20 solicitações por IP em 15 minutos.
- A busca lexical recupera trechos da base Vetra. Sem fonte pertinente, o servidor responde por abstenção e não chama o modelo.
- O servidor usa Gemini `generateContent`, com modelo padrão `gemini-3.8-flash` e raciocínio baixo. `GEMINI_MODEL` pode selecionar outro modelo Gemini compatível.
- `GEMINI_API_KEY` é secret do Cloudflare Pages e só é enviado ao Google pelo servidor. O navegador não recebe a chave.
- Pergunta, fontes e, quando autorizado, contexto de treino são enviados ao Google Gemini para gerar a resposta. O histórico permanece em memória no navegador e não é salvo no D1.
- Não há envio de observações de saúde do perfil. Perguntas de saúde são recusadas antes da chamada; comentários potencialmente sensíveis, telefone e e-mail são filtrados no contexto.

## Ativação da API

1. Crie uma chave no Google AI Studio e restrinja-a à Gemini API.
2. No Cloudflare Pages, cadastre `GEMINI_API_KEY` como secret para os ambientes usados.
3. Opcionalmente, configure `GEMINI_MODEL`; o padrão é `gemini-3.8-flash`.
4. O plano Free pode usar prompts e respostas para melhoria de produtos. Não envie contexto pessoal de atletas nesse nível. O nível Paid informa que esse conteúdo não é usado para melhorar produtos; verifique cobrança e nível do projeto no AI Studio antes de habilitar contexto pessoal. [Preços e condições oficiais](https://ai.google.dev/gemini-api/docs/pricing).
5. Para habilitar contexto pessoal após revisão de privacidade, aplique `migrations/0028_reconfirm_assistant_gemini_context.sql`, confirme que a migration 0026 também está aplicada e configure `GEMINI_DATA_TIER=paid` e `ASSISTANT_PERSONAL_CONTEXT_ENABLED=true` nos ambientes corretos.
6. Faça deploy após cadastrar os secrets e as variáveis.

`GEMINI_DATA_TIER=paid` é uma declaração operacional: só configure como `paid` depois de confirmar o nível Paid no projeto Google efetivamente associado à chave. Sem essa variável, o chat continua aceitando perguntas gerais, mas o contexto pessoal fica indisponível.

Nunca coloque a chave em `wrangler.jsonc`, no JavaScript do cliente, em commits ou em mensagens. Caso ela tenha sido compartilhada, revogue-a e gere outra.

## Consentimento e contexto pessoal

A troca de provedor invalida consentimentos dados quando o Assistente usava Qwen/Cloudflare Workers AI. A migration 0028 limpa os consentimentos existentes para que cada atleta autorize novamente após ver o aviso que identifica o Google Gemini. Treinadores só podem usar contexto de atleta com vínculo ativo, consentimento renovado e confirmação por pergunta.

O contexto é consultado no D1 em tempo de resposta, limitado ao atleta autorizado. A Vetra calcula resumos de 90 dias e comparações de janelas encerradas de 7 e 28 dias. O Gemini recebe os resumos e até 8 exemplos de execução, 8 relatos e 8 sessões de agenda. O modelo não consulta o banco diretamente. A Vetra não indexa nem persiste o contexto junto do histórico do chat. Confira `docs/ASSISTENTE-CONTEXTO-E-INSIGHTS.md`.

Os termos do Google vinculam a classificação Paid da Gemini API a um projeto com faturamento ativo. O Google descreve retenção limitada de perguntas e respostas para segurança e obrigações legais. [Termos da Gemini API](https://aistudio.google.com/docs/terms#paid-services).

## Limites e pendências

O assistente não diagnostica, avalia sintomas, recomenda medicamentos nem prescreve/ajusta plano, ritmo, volume ou carga. A base esportiva ainda exige revisão profissional. Antes de oferecer contexto pessoal a atletas reais, revisar a política de privacidade/base legal e validar o fluxo com contas autorizadas. Configurar limites e alertas de gasto no projeto Gemini; o limite por IP da aplicação não limita a cobrança do provedor.
