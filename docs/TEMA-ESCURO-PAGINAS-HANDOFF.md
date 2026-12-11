# Handoff — Composição das páginas em tema escuro

## Decisão

A primeira entrega aplicou a paleta escura aos componentes existentes, mas deixou a composição diferente do protótipo aprovado. Esta correção aproxima a tela de Acesso e os painéis do atleta e do treinador da hierarquia e dos agrupamentos em `prototipos-vetra/dist/tema-escuro.html`, sem introduzir os dados fictícios do protótipo.

## Composição implementada

- **Acesso, desktop:** marca, texto de apresentação e assinatura institucional à esquerda; cartão com formulário existente à direita. Em telas estreitas permanece um cartão único, com a marca móvel já usada pelo app.
- **Painel do atleta:** métricas seguidas pelo cartão “Próximo treino” e pelo cartão “Seu treinador”. Acessos rápidos e histórico permanecem abaixo. Nome do treinador e treino vêm das respostas autenticadas existentes.
- **Painel do treinador:** métricas seguidas por “Atividade recente”, com até cinco conclusões reais e links às fichas dos atletas. O histórico vem de `/api/panel`, que limita os resultados aos vínculos ativos do treinador autenticado. Ações, semana e lista de atletas continuam abaixo.
- **Navegação:** no dashboard em tema escuro, a navegação repetida no cabeçalho do painel fica oculta; a barra lateral desktop e a navegação móvel existentes continuam ativas.

## Acessibilidade e responsividade

Os links de atividade e de treinador têm foco visível e rótulo textual. Em telas menores, o acesso e as colunas do atleta refluem para uma coluna. Estados sem vínculo ou atividade usam mensagens explícitas. Os controles e APIs não mudam.

## Arquivos

- `app.js` — seleção da composição por papel, contexto de página e lista recente baseada nos dados da API.
- `assets/ritmo-cobalto-app.css` — composição desktop/móvel no tema escuro.
- `app.html`, `sw.js` — versões dos ativos e cache `vetra-app-v54`.
- `tests/dark-theme-pages.test.mjs`, `tests/account-notifications.test.mjs` — verificações de composição e cache.
- `../vetra-knowledge/STATUS.md`, `ARCHITECTURE.md`, `DESIGN_SYSTEM.md` — decisão e contrato visual atualizados.

## Validação e limite

`node --check app.js`, `node --check sw.js` e `node --test` passaram (29/29); `git diff --check` também passou. Não havia navegador local disponível para capturar a versão do app com sessão autenticada nesta execução. A comparação de composição foi feita pelo DOM/CSS do protótipo e do app; conferir em desktop e celular no Pages após a publicação.

## Próximo passo

Publicar a correção autorizada na solicitação anterior e conferir no Pages os três estados em tema escuro, além da alternância para o claro e da versão móvel.
