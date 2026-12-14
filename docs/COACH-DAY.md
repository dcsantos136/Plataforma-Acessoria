# Painel do treinador · homologação local · 14/12/2026

Branch feature/coach-day. Publicação autorizada. 0037 aplicada no D1 vetra-users, coluna e quatro objetos confirmados, zero concessões iniciais. AI Studio Vetra IA Free confirmado em 14/12. Sem mudança de cobrança. Produção usa resumo local sem inferência pessoal. A prévia http://127.0.0.1:8026/ usa dados de demonstração e respostas simuladas fora do repositório. Na pasta Vetra, day-preview.py inicia o servidor e day-check.py reproduz a verificação com Playwright, Chrome e Pillow. Capturas day-1440.png, day-390.png, day-320.png e day-light-{1440,390}.png.

## Comparativo e roteiro

Opção 3 com avatares em seis colunas, desempenho e cartão violeta em paralelo, evolução e retornos abaixo. Em celular, três avatares por linha e Vito após desempenho. A faixa compacta da opção 2 e os filtros aumentam a altura antes dos cartões. Mantidos menu e cabeçalho do app, sem copiar os controles de cenário do protótipo. A busca local é por nome, não global.

Selecionar Caio e logo Bia, verificar que o cartão permanece em Bia. Filtrar Grupo 10 km, voltar para toda a equipe, selecionar Ana, abrir a última semana e fechar com Escape. Escrever retorno, solicitar sugestão, editar, confirmar e conferir a baixa. Na prévia isso só altera a memória local. Perguntar ao Vito aciona o evento do chat, cujo processamento completo exige o aplicativo autenticado.

## Regras propostas para homologação

- Carteira direta ativa e participação ativa do treinador em assessoria. Não estender a administradores sem vínculo. O modelo existente vincula treinador e atleta, sem identificador da assessoria em cada treino. Turma e objetivo dependem do compartilhamento de perfil.
- Quatro intervalos móveis de sete dias até hoje, calendário de São Paulo. Só sessões publicadas válidas. Inclui a versão atual da Calculadora. Distância e minutos vêm da execução ou atividade associada. Sem medida permanece ausente. Ritmo ponderado de corridas concluídas com as duas medidas. Consistência usa concluídas sobre previstas até hoje. Sessões de hoje ainda abertas podem reduzir o percentual. Agenda futura até 28 dias fora do cálculo.
- Alta para relatos da última revisão sem resposta em 28 dias e indícios textuais de pedido de ajuste em relatos ou mensagens não lidas. Detecção por frases limitadas, exige conferência. Conflitos com disponibilidade semanal são médios. Retornos oficiais só para workout_feedback. Relatos da Calculadora permanecem consultáveis, com conversa geral.
- Média para não realizados confirmados em 7 dias, registros anteriores a hoje ainda ausentes em 28 dias, queda de pelo menos 25 pontos de consistência com duas sessões ou mais em cada período ou aumento de esforço de 2 pontos na mesma modalidade, distância e prescrição textual. Informativo nos demais casos. Tempo menor com esforço igual ou menor na comparação sinaliza evolução. Validar limiares com produto. Prioridades contam retornos e sessões, revisão e ajustes contam pessoas.
- Perfil, agenda, prescrição e conversa usam rotas existentes. A sugestão nunca envia por conta própria. A confirmação usa trainer/feedback e verifica a revisão vigente.

## IA e consumo

Configurações da conta do atleta permite revogar ou conceder por treinador com consentimento de contexto prévio. O chat mantém confirmação por pergunta. Trocar de atleta limpa a conversa e ignora respostas tardias. Para geração diária exigem-se também ambiente pago e contexto pessoal ligado. wrangler.jsonc local mantém Free e contexto desligado. Nenhuma chave lida ou alterada. A associação ao projeto e o limite real ainda precisam de confirmação.

Somente seleção estabilizada por 300 ms solicita análise. Não há lote. Cache por vínculo, dia e resumo criptográfico dos dados, reavaliado em nova consulta. Revogar ou encerrar vínculo remove o resultado. Um resultado por par, limpeza de entradas com mais de 24 h no próximo uso do treinador. Sem atualização ao vivo. Gemini recebe indicadores e evidências delimitadas, sem nomes, mensagens, contatos ou comentários brutos. Servidor valida índice, campos, comprimentos e restringe números ao texto fornecido pelo servidor. A validação não garante correção semântica. Vito seleciona uma evidência, redige análise, pergunta e sugestão. Sem evidência elegível, nenhuma chamada. Avaliação substituída ao renovar o resultado. Monitorar latência, erros e tokens via vitoFetch. Custo estimado agregado pelo uso, sem cobrança configurada.

Estimativa de planejamento usando docs/VITO-CONSUMO.md, 1.000 tokens de entrada e 300 de saída, US$ 0,75 e 3,75 por milhão, 30 dias. Não inclui raciocínio adicional, chat, sugestões ou invalidações. Valores arredondados.

| Atletas | Chamadas/mês se todos acessados diariamente | US$/mês | US$/mês com 20% acessados por dia |
|---|---:|---:|---:|
|20|600|1,13|0,23|
|50|1.500|2,81|0,56|
|100|3.000|5,63|1,13|
|500|15.000|28,13|5,63|

O limite local compartilhado de 20 chamadas/dia e 5/min não suporta a projeção integral com outros usos. Alternativa atual é operação sem IA pessoal. Priorizar sob demanda e manter cache. Rever orçamento, limites e preço antes de qualquer ativação.

## Validação e arquivos

57 testes Node aprovados, incluindo SQLite com migrações, permissão, correção, cache, cota, falha, avaliação, isolamento, vínculo, envio oficial e notificação. Chrome local em 320, 390 e 1440 px no escuro e 390 e 1440 no claro. Teste de troca rápida, turma, fontes, envio e evento de chat em prévia isolada. Faltam Gemini real autorizado, D1 remoto, carga com 500 atletas, PWA instalado, leitor de tela, teclado virtual e homologação funcional com contas reais. Nenhum exemplo de inferência real disponível.

Arquivos em Plataforma-Acessoria — app.html, app.js, sw.js, assets/coach-day.js, assets/coach-day.css, assets/vetra-assistant.js, functions/_lib/athlete-performance.js, functions/api/trainer/day.js, migrations/0037_coach_day.sql, tests/assistant-training-insights.test.mjs, tests/dark-theme-pages.test.mjs e este documento.