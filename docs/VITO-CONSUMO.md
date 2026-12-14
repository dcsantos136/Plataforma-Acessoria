# Vito · auditoria de 14/12/2026

[Uso](https://aistudio.google.com/usage) e [limites](https://aistudio.google.com/rate-limit), projeto Vetra IA, UTC−8, todas as chaves, Gemini 3.8 Flash, Free. Em 7 dias foram 37 pedidos, 52.465 tokens de entrada e 9.273 de saída. Em 28 e 90 dias os totais coincidiram, permitindo inferir 53 pedidos e 58.075/12.031 em 30 dias. Picos em 7 dias de 2/5 RPM, 3.940/250.000 TPM e 19/20 RPD. Em 90 dias o pico por minuto foi 3/5. Erro 503 visível. Sem confirmação de 429, horário do pico, contagem exata de falhas, outros consumidores, pensamentos ou vínculo da chave secreta do Pages com esse projeto. O projeto experiments tem dados separados. Nenhuma cobrança alterada.

## Decisões

1. Prioridade imediata, baixo esforço. O arquivo de produção declarava Paid. Por precaução a proposta local usa Free e desliga personalização externa. Orientação geral usa a primeira fonte local, sem geração. O insight pessoal fica indisponível. Confirmar vínculo da chave e condições de tratamento antes de reativar. [Termos](https://ai.google.dev/gemini-api/terms). Consentimento e vínculo continuam obrigatórios. Não representa auditoria jurídica.
2. Alto impacto, esforço médio. Antes, uma chamada por pergunta elegível, histórico de conversa fora do pedido, mas cinco resumos, agenda e exemplos juntos. Agora agenda e treinador em perguntas específicas são locais e comparações usam projeção reduzida após autorização. A consulta SQL completa ainda ocorre. A seleção por expressão pode perder contexto em perguntas ambíguas. O insight já usava reserva e cache por atleta, data e hash. Continua sob demanda, sem fila. Correção do campo de ação ausente no prompt e raciocínio LOW no 3.8. Mudanças irrelevantes no hash ainda podem invalidar o cache.
3. Controle compartilhado D1 em functions/_lib/vito.js. Aplicar 0034 e 0035 em homologação. Reserva atômica de 5/min e 20/dia do Pacífico por banco, intervalo de 2 s por usuário e bloqueio de repetição de 24 s. Sem retry automático. Pausa com jitter para 503/429, até virada do dia para cota diária reconhecida. Não controla outros clientes Google. Registros pseudônimos expiram após 48 h na próxima reserva. Ajustar limites se o plano mudar. Sem cache semântico por risco de mistura. Cache explícito teria custo de armazenamento e não resolve RPD. Flash-Lite e Pro não foram confirmados nesse projeto. Sem troca automática.
4. Monitorar logs vito por dia, semana e mês, agrupando por feature/model, status, motivo, chamadas, tempos médio e P95, campos de usageMetadata e acertos do insight. Alertar a 80% da cota e investigar falhas. Painel administrativo adiado. Sem prompts nos novos eventos. Faltam contadores das respostas locais e custo por evento.

## Comparação sintética

Base 15a1508, testes assistant-training-insights e athlete-performance com SQLite e provedor simulado Paid. Medir options.body.length no fetch interceptado. Comparação atleta 8810 → 6589, treinador 8990 → 6544, consulta agenda 4253 → 0, treinadora 6152 → 0, insight inicial 2080 → 2129. Reabertura em cache sem nova inferência. Total 30285 → 15262 caracteres UTF-16, queda de 49,6%. Chamadas 5 → 3. Os testes cobrem isolamento, consentimento, repetição, origem e medidas. Tokens reais, custos, erros, latência média/P95 e qualidade generativa antes/depois exigem ensaio com provedor real. Não extrapolar caracteres para faturamento.

## Demanda mensal hipotética em USD

Média observada em 7 dias por requisição, incluindo possíveis falhas. 30 dias ativos. Por usuário/dia no cenário médio, chat 0,4, insight 0,3, execução 0,1, evolução 0,1, motivação 0 e treinador 0,1. São categorias exclusivas dentro das duas rotas. Baixo multiplica por 0,25 e alto por 3. Limite diário excedido com 81, 21 ou 7 usuários respectivamente, antes de considerar picos. Simulação de toda a carga paga, sem descontos nem raciocínio extra. [Preço padrão](https://ai.google.dev/gemini-api/docs/pricing) de US$ 0,75/3,75 por milhão de entrada/saída até dezembro, dobro anunciado para janeiro de 2027. Plano gratuito observado tem custo de inferência zero dentro da cota.

|Ativos|Baixo|Médio|Alto|
|---|---:|---:|---:|
|10|0.15|0.60|1.80|
|50|0.75|3.00|9.01|
|100|1.50|6.01|18.03|
|500|7.51|30.05|90.15|
|1000|15.02|60.10|180.30|
|5000|75.12|300.50|901.49|
|10000|150.25|600.99|1802.98|
