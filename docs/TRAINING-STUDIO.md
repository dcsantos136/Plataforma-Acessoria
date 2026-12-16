# Training Studio · homologação local de 16/12/2026

## Arquitetura

A navegação do treinador abre /studio por app.html e assets/studio-link.js. O cache v100 inclui apenas o novo atalho, sem dados pessoais do Studio. A página protegida em functions/studio.js usa os arquivos assets/studio*. As telas seguem C, com calendário A e biblioteca B. O conteúdo varia conforme a carteira. Há seletor de sessão para visualizar a faixa individual e navegação interna adicional.

GET /api/trainer/studio recupera dados da carteira ativa, planos e situação dos envios. POST na mesma rota exige origem válida e papel de treinador. Ações group, template, draft, preview, entry-preview, publish, release, edit, zones, retry e vito. O servidor compara o resumo criptográfico da prévia ao publicar e usa chave de idempotência. Ajustes individuais preservam o modelo. A autorização do Vito exige flags Gemma e contexto pessoal, consentimento cf1 vigente e vínculo ativo. Consulta indicadores calculados sem enviar dados a um modelo externo. O cache em memória dura até um minuto.

As migrações 0041 a 0043 criam turmas, vínculos históricos, biblioteca versionada, rascunhos, planos, sessões, histórico e fila. Somente sessões liberadas geram workouts. As funções em functions/_lib/studio-* separam dados, planejamento, entrega e indicadores. A fila processa até seis itens por chamada. O Worker workers/studio.mjs executa a liberação e o processamento periódico. A integração Zepp em functions/_lib/zepp.js limita o envio a corridas simples compatíveis. Conflitos podem exigir revisão. Garmin reutiliza o exportador existente. Strava fica fora da fila. A confirmação do provedor não garante chegada ao pulso.

## Validação

- Chrome local com treinador e atletas de teste em SQLite volátil. O servidor auxiliar studio-preview.mjs fica fora do site e só atende 127.0.0.1. Não distribuir esse servidor. A sessão automática local não dá acesso ao aplicativo externo.
- Comparação visual C e capturas das cinco telas em outputs/studio/index.html na raiz do workspace. 320, 375, 390, 430, 768, 1024, 1366 e 1440 px sem excesso horizontal da página. Inspeção visual amostral. Tema claro no fluxo de publicação e escuro na navegação. Sete abas, criação de turma, treino e semana, rascunho recuperado, alertas, bloqueio sem zonas, revisão, publicação e indicadores. 72 sessões para três atletas, 18 liberadas e 54 reservadas.
- API local com edição, arquivo e reativação, vínculo adicional e transferência registrada. Semanas 1, 3 e 5 de oito resultaram em 24, 18 e 12 sessões. Testes Node em tests/studio-*.test.mjs cobrem também isolamento, versões, 96 prescrições, edição isolada, validade da prévia, virada de mês, recálculo, consentimento e fila com respostas controladas.
- Ainda sem homologação integral da navegação pelo app autenticado, duplicação de turma pela interface, cinco opções de entrada em ciclo real, avaliação coletiva até aprovação de resultados na Calculadora, dispositivo físico, notificações externas, agendador, escala e limites de D1. Calendário usa controles de data e ações de edição. O painel Vito responde a perguntas predefinidas. O lote é carregado integralmente. Antes de ampliar a carteira medir paginação, tempo e custo.

## Publicação e reversão

Somente após homologação e aprovação. Conferir versão da base e migrations aplicadas, backup D1 e configuração de ambiente. Validar 0041–0043 em cópia isolada, rotas de Pages, ASSETS, DB e vinculação das credenciais já usadas pelos provedores e push. Publicar Pages em prévia e configurar o Worker separado com scheduled, mesmo DB e segredos do ambiente, sem distribuir scripts auxiliares. Executar teste com duas assessorias e contas de atleta, validar horário e fila, observar falhas e duplicação antes da promoção. O cron deve rodar com frequência suficiente para drenar a fila, inclusive entre janelas. Não usar a base de produção em prévias.

Para reverter, interromper cron e envios, restaurar versão anterior do Pages e manter tabelas e histórico. Conciliar treinos já liberados, dispositivos e avisos antes de reativar. O rollback visual não desfaz entregas externas. Não excluir registros ou restaurar backup sobre novas execuções.
