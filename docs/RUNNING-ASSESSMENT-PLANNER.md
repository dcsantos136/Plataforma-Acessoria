# Avaliação e planejamento semanal de corrida

## Decisões

- Menu Calculadora e rota #calculator exclusivos do treinador. A ficha de aluno tem atalho contextual; API exige papel treinador e vínculo ativo.
- A avaliação grava tipo, data, distância em metros, tempo em segundos, FC opcional e ritmo médio (segundos/km arredondados). Teste marcado como 20 min exige 20:00.
- Divisão semanal 80/20: volume leve = total × 0,80; moderado/intenso = total × 0,20. Tempo é recomendado; exibição é arredondada ao minuto. Distância opcional é exibida com duas casas. Para 100 min e três sessões, sugestões 30/30/40 min geram parcelas leves/fortes de 18/12, 30/0 e 32/8 min, totalizando 80/20. Blocos incluem aquecimento/recuperação/desaquecimento na parcela leve.
- Zonas de ritmo ficam method_pending, com lista vazia. A página comercial referenciada restringe reprodução/adaptação de fórmulas e faixas sem autorização e descreve o protocolo de pace de 20 min de forma diferente da fórmula recebida. Não foi localizada autorização nem método próprio aprovado pela Vetra; o app não calcula essas faixas. O treinador pode escrever instrução ou faixa manual por sessão. O cálculo semanal 80/20 não define pace.
- O plano valida os dias contra a disponibilidade persistida do atleta. Sessões e publicação guardam snapshots; cada publicação incrementa versão. Confirmação de revisão é salva pelo servidor e invalidada ao editar o rascunho. Relato do atleta é ligado à versão publicada e não muda prescrição.
- Atleta acessa apenas sua semana publicada e informa concluída, substituída ou não realizada, esforço 0–10 e comentário. Pendências sem relato ficam visíveis ao treinador após a data, sem alteração automática.

## Arquivos e integração

- migrations/0024_running_assessment_planner.sql
- functions/api/trainer/running-planner.js
- functions/api/athlete/running-week.js
- assets/running-planner-ui.js, app.js, app.html, assets/ritmo-cobalto-app.css, sw.js
- tests/running-planner.test.mjs
- Referência visual: ../prototipos-vetra/dist/avaliacao-corrida.html

## Validação

Teste automatizado cobre papéis, vínculo, cálculo de ritmo, confirmação de publicação, snapshot 80/20 e registro do atleta. Mobile usa composição de uma coluna abaixo de 760 px e a barra das etapas mantém rolagem horizontal controlada em telas estreitas. Prévia integrada com conta real não foi inspecionada nesta implementação. Deploy de produção autorizado pelo usuário; aplicar migração D1 0024 antes do código. Registrar commit/deployment e verificar HTTP e rotas autenticadas após publicação.