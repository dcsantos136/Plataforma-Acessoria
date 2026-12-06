# Avaliação e planejamento semanal de corrida

## Decisões

- Menu Calculadora e rota #calculator exclusivos do treinador. A ficha de aluno tem atalho contextual; API exige papel treinador e vínculo ativo.
- A avaliação grava tipo, data, distância em metros, tempo em segundos, FC opcional e ritmo médio (segundos/km arredondados). Teste marcado como 20 min exige 20:00.
- Divisão semanal 80/20: volume leve = total × 0,80; moderado/intenso = total × 0,20. Tempo é recomendado; exibição é arredondada ao minuto. Distância opcional é exibida com duas casas. Para 100 min e três sessões, sugestões 30/30/40 min geram parcelas leves/fortes de 18/12, 30/0 e 32/8 min, totalizando 80/20. Blocos incluem aquecimento/recuperação/desaquecimento na parcela leve. A API gera blocos com as faixas revisadas: 10 min Z1/Z2 + 6 × (2 min Z4 + 1 min Z1) + 2 min Z1; 30 min Z2; 24 min Z2 + 8 min Z3 + 8 min Z1/Z2. O serviço rejeita dias fora da disponibilidade do atleta.
- Para avaliação identificada como teste de 20 minutos, a aplicação calcula velocidade do teste em km/h, aplica 0,95 à velocidade sem arredondar prematuramente, converte o resultado em pace e aplica os percentuais de zona fornecidos pelo usuário. Exemplo de validação: 3 km em 20 min = 9,00 km/h; limiar estimado = 8,55 km/h; pace de limiar = 7:01/km. Pace-alvo usa 3600 / (velocidade-limiar × percentual); o pace é arredondado para segundo somente na exibição. O treinador pode editar percentuais; o servidor recalcula os paces e guarda método, zonas e limites na avaliação. Para outros testes, as zonas ficam indisponíveis.
- As zonas são estimativas e exigem conferência explícita do treinador antes da publicação; não representam avaliação médica nem inferem condição física ou segurança. A divisão volumétrica semanal 80/20 permanece separada do cálculo de pace.
- O plano valida os dias contra a disponibilidade persistida do atleta. Sessões e publicação guardam snapshots; cada publicação incrementa versão. Confirmação de revisão é salva pelo servidor e invalidada ao editar o rascunho. Relato do atleta é ligado à versão publicada e não muda prescrição.
- A visão padrão do atleta carrega a publicação da semana atual ou, se ainda não houver, a próxima semana publicada. A API aceita `?week=YYYY-MM-DD` para consultar uma semana específica e mantém o filtro pelo vínculo ativo.
- Atleta acessa apenas sua semana publicada e informa concluída, substituída ou não realizada, esforço 0–10 e comentário. Pendências sem relato ficam visíveis ao treinador após a data, sem alteração automática.

## Arquivos e integração

- migrations/0024_running_assessment_planner.sql
- functions/api/trainer/running-planner.js
- functions/api/athlete/running-week.js
- assets/running-planner-ui.js, app.js, app.html, assets/ritmo-cobalto-app.css, sw.js
- tests/running-planner.test.mjs
- Referência visual: ../prototipos-vetra/dist/avaliacao-corrida.html

## Validação

Teste automatizado cobre papéis, vínculo, ritmo médio, limiar, conversão das zonas, ajuste pelo treinador, confirmação de publicação, snapshot 80/20, seleção padrão da próxima semana publicada e registro do atleta. A geração das sugestões ocorre na API do treinador; alterações de frequência, volume ou unidade atualizam as sessões sugeridas. A tela mostra a divisão leve/moderada por sessão e no resumo da revisão. Todas as 14 verificações passam; sintaxe dos scripts e diff também passam. Mobile usa composição de uma coluna abaixo de 760 px e a barra das etapas mantém rolagem horizontal controlada em telas estreitas. A migração D1 0024 foi aplicada no D1 de produção. A visão padrão do atleta retorna a publicação atual ou futura mais próxima; APIs continuam filtradas pela sessão e vínculo ativo. Inspeção visual autenticada continua como próximo passo.

- As sessões da calculadora também aparecem em `view=agenda` para o treinador e em `view=upcoming` / `view=calendar` para o atleta correspondente. A publicação mostra resumo de volume e sessões com atalho para os detalhes no calendário do aluno. As consultas exigem sessão autenticada e vínculo ativo.
- O cache do PWA é versionado nas alterações da jornada de corrida. Abas já abertas podem manter código em memória até recarga completa, embora a API já retorne os treinos publicados.
- Na tela `Minha semana`, `Registrar sessão` usa o mesmo modal compartilhado de registro de treino (`openCompletion`): seleção de resultado, esforço em botões acessíveis, comentário, rascunho local restaurado, estados de envio/erro e confirmação de sucesso. Para corrida, os resultados são Concluída, Substituída e Não realizada; o envio mantém o endpoint e a prescrição versionada de corrida.
- **Notificação ao atleta** — Ao publicar uma semana de corrida, a publicação inclui uma notificação persistente para o atleta na mesma transação D1. O aviso é inserido na central como novo treino e aponta para a primeira sessão ordenada por data na agenda. Migração `0025_running_publication_notifications.sql` cria avisos retroativos para a versão mais recente de semanas atuais/futuras sem duplicar os existentes.
