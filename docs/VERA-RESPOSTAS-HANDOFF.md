# Handoff — apresentação e respostas da Vera

**Data:** 11/12/2026  
**Ambiente:** desenvolvimento local; sem publicação.

## Decisões

- Mantida a API Gemini, os limites de uso, a autenticação e as permissões existentes. O nome do usuário continua na saudação da interface; não é enviado isoladamente às instruções do modelo. Se um contexto pessoal autorizado incluir o nome do atleta, a instrução permite usar o primeiro nome com naturalidade.
- As instruções do modelo agora pedem respostas diretas para dúvidas simples; estrutura analítica e comparações com medidas calculadas pelo backend; e lista/tabela para detalhes de treino. Ausência de dados permanece distinta de zero.
- O Markdown é convertido em elementos DOM permitidos. HTML arbitrário, atributos, scripts e links externos não viram elementos executáveis. Links internos precisam pertencer à lista de rotas do papel atual.
- O detalhe de treino aberto é enviado como referência e a API consulta o registro novamente, aplicando identidade autenticada, papel, estado e vínculo. O identificador de tela não concede acesso.
- Respostas mostram fontes consultadas e janela usada. A interface também avisa quando as listas de contexto foram limitadas. Histórico continua temporário no navegador e mantém as mensagens formatadas ao reabrir uma conversa na sessão.
- Tabelas mantêm cabeçalho, divisórias e alinhamento numérico; em telas estreitas, a rolagem fica dentro da tabela. O tema escuro usa os tokens aprovados; o claro conserva o tema atual.

## Arquivos desta entrega

- `assets/vera-markdown.mjs` — parser e renderizador Markdown seguro.
- `assets/vetra-assistant-widget.css` — hierarquia de resposta, tabela, ações complementares e cores escuras.
- `assets/vetra-assistant.js` — renderização formatada, fontes/período, contexto da página, estados de carregamento e sugestões por papel.
- `functions/_lib/assistant-presentation.js` — instruções de estilo e contexto por papel/página.
- `functions/_lib/assistant-context.js` e `functions/api/assistant/chat.js` — leitura de treino focado, período, limites e autorização.
- `functions/api/assistant/context.js` — saudação com nome autenticado.
- `app.js` — associação do identificador do treino ao diálogo já existente.
- `app.html`, `sw.js` — carregamento do módulo e do cache `vetra-app-v60`.
- `tests/vera-responses.test.mjs` e testes existentes de contexto da Vera.
- `vetra-knowledge/ARCHITECTURE.md` e `DESIGN_SYSTEM.md` — contratos e padrões atualizados.

## Validação

- `node --test tests/vera-responses.test.mjs tests/assistant-training-insights.test.mjs` — 5 testes aprovados, incluindo resposta simples, análise/tabela, detalhe de treino, bloqueio de HTML e destinos externos, rotas por papel e autorização/isolamento do contexto.
- O teste de contexto usa banco temporário e Gemini simulado; não lê nem altera dados reais. A prova do renderizador usa nós DOM simulados.
- O acesso ao Chrome local não estava disponível nesta sessão. Portanto, não foi possível capturar evidência visual real em desktop/celular nos dois temas nem confirmar foco e aparência renderizada pelo navegador. Não há capturas anexadas. O CSS contém regras responsivas e tema escuro, mas a conferência visual humana permanece pendente.
- Não foi feito deploy, commit, alteração de dados, nem chamada ao Gemini de produção.

## Próximo passo

Abrir a versão local com uma sessão de teste de atleta e outra de treinador; conferir uma pergunta simples, análise semanal, comparação, treino aberto e acompanhamento de atleta em desktop/celular nos temas claro e escuro; guardar capturas para homologação. Depois revisar o resultado com Produto antes de qualquer autorização de publicação.
