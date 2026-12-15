# Apple Watch · piloto de desenvolvimento · 15/12/2026

## Decisão e operação

A PWA abre o Atalhos por ação do atleta. O iPhone lê as corridas no Saúde por meio do Actions. A Vetra não acessa HealthKit diretamente. O tutorial apple-watch.html é uma receita de montagem e o link shortcuts://run-shortcut só executa um atalho já instalado com o nome exato. Não existe ainda atalho assinado ou link iCloud. Não usar credenciais ou dados reais na montagem compartilhada.

O piloto está habilitado por padrão apenas em https://vetrafit.com.br por solicitação de publicação. APPLE_HEALTH_PILOT=false desliga o acesso. O primeiro acesso autenticado cria a estrutura da migração 0040 se ausente. A configuração preview atual aponta para o banco principal. Não aplicar a migração ali. Para homologar, use um projeto isolado, DB local ou D1 de teste com migrações anteriores e migrations/0040_wearable_runs.sql, APP_BASE_URL igual à origem HTTPS de teste e APPLE_HEALTH_PILOT=true. A exceção HTTP é exclusiva de localhost e 127.0.0.1. Nunca apontar o atalho real para loopback. Definir a flag como false interrompe as rotas do piloto. Antes de encerrar o ambiente, oferecer exclusão e revogar pareamentos.

## Contrato v1

Prefixo /api/integrations/apple-health/. Respostas JSON no-store. POST exige application/json e máximo de 64 KiB. Ações de conta exigem cookie da Vetra, atleta e origem verificada. Nunca registrar conteúdo, Authorization, código ou URL com credenciais. Sem chaves na query string.

| Método | Rota | Contrato |
|---|---|---|
| GET | availability | Disponibilidade pública do piloto |
| POST | connect ou rotate | {"consent":true,"share":false} invalida a chave anterior e devolve code de uso único por 600 s |
| POST | pair | {"code":"variável do atalho"} devolve token por 90 dias, somente para o Keychain |
| POST | sync | Authorization Bearer e {"days":7,"activities":[]} com até 25 corridas. Resposta ok, imported e repeated |
| GET | status | Conexão, total, sincronização, últimas 100, opções e semanas. Treinador usa ?athlete=ID com vínculo ativo e consentimento de compartilhamento |
| GET | roster | Até 100 atletas que compartilham com o treinador autenticado |
| POST | match | id interno da atividade e target retornado nas opções ou extra. Não altera execução |
| POST | disconnect ou delete | {"confirm":true}. Desconectar interrompe envio e compartilhamento. Excluir apaga históricos e relações da integração |

Limites em dez minutos por IP e ação de escrita, 8 pareamentos e 40 demais. Sync também limitado a 15 por conta e IP. Falhas 400/415/422 exigem revisar formato, 401 exige pareamento, 403/404 não autorizado ou indisponível, 409 conflito, 429 aguardar. Sem fila em background. Após falha, consultar novamente os últimos 7 dias (1–30). As operações de importação são em lote. Repetir não enriquece campos anteriormente ausentes.

## Dados, permissões e análise

As tabelas wearable_connections e device_activities permitem somente Strava e pressupõem OAuth. A extensão preserva essas tabelas. wearable_links guarda provedor, atleta, hashes SHA-256 de códigos de alta entropia, expiração, consentimento e compartilhamento. wearable_runs armazena identidade, data em Brasília, horário UTC, resumo JSON e associação. wearable_sync_logs guarda eventos e quantidade, com limpeza oportunista após 90 dias. O histórico é mantido até exclusão dos dados ou da conta. Não guardar sono, peso, GPS, séries brutas ou biometria extra. O atalho pode ser editado pelo usuário e não comprova a origem física dos dados.

Obrigatórios type (running, indoorRunning, outdoorRunning) e startedAt ISO 8601 com fuso. Opcionais endedAt, externalId, sourceApp, device, durationSeconds, distanceMeters, averageHeartRate e maxHeartRate em bpm, activeCalories em kcal, cadenceSpm em passos/min, ascentMeters em metros, averagePowerWatts em W. Use números ou null. paceSecondsKm deriva de distância e duração positivas. Suporte no contrato não significa disponibilidade confirmada no Actions. Nenhuma métrica foi validada fisicamente.

Chave pelo atleta, provedor e ID original ou instante UTC. Mesmo instante por provedor evita duplicata com ID ausente. Possíveis duplicatas de Garmin, Polar, Strava e Zepp usam início com diferença até 60 s e duração ou distância dentro de 15%. É uma heurística conservadora, sem fusão ou exclusão do original. A associação usa dia de Brasília, modalidade, sessão publicada vigente ou treino liberado, vínculo ativo e valores comparáveis dentro de 15%. Sem hora prescrita estruturada, o atleta resolve ambiguidades. A atividade extra e o vínculo não contam como conclusão. Nenhuma alteração de prescrição, registro, indicador de consistência ou integração anterior.

weeks agrega volume, duração e ritmo ponderado sobre a janela visível, excluindo possíveis duplicatas. O ritmo considera somente pares válidos de distância e duração. Esses dados ficam disponíveis para análise local futura do Vito, sem chamada ao Gemini. Não usar em comércio ou publicidade. Revisar base de tratamento, revogação, retenção, transferências, consentimento e fornecedores antes de autorizar IA externa. A política atualizada está em privacidade.html#apple.

## Referências e custos consultados

- [Actions](https://sindresorhus.com/actions) descreve Find Workout para iOS, métricas de exercício, origem e Keychain. A [App Store brasileira](https://apps.apple.com/br/app/actions/id1586435171) lista o app gratuito e requisito iOS 26 na versão atual.
- Apple documenta [automações de exercício](https://support.apple.com/guide/shortcuts/add-automations-apdfbdbd7123/ios), [URLs de Atalhos](https://support.apple.com/en-ca/guide/shortcuts/apda283236d7/ios), [corpo JSON](https://support.apple.com/en-ca/guide/shortcuts-mac/apd58d46713f/mac), [proteção do Saúde](https://support.apple.com/en-ie/guide/security-pdf/sec88be9900f/web) e [compartilhamento pelo iCloud](https://support.apple.com/en-gb/guide/shortcuts/apdf01f8c054/ios).
- [Workers Free](https://developers.cloudflare.com/workers/platform/limits/) oferece 100 mil requisições/dia. [D1 Free](https://developers.cloudflare.com/d1/platform/pricing/) inclui 5 milhões de linhas lidas e 100 mil escritas/dia e 5 GB de armazenamento total. As cotas são compartilhadas. Verificar consumo e plano da conta antes de ampliar o piloto. Não foi ativado serviço pago.
- Se o Actions se mostrar inviável, avaliar [XML exportado pelo Saúde](https://support.apple.com/en-gb/guide/iphone/iph5ede58c3d/ios) com leitura local incremental, filtragem exclusiva de Workout de corrida e prévia antes de enviar os mesmos resumos. Não enviar o XML completo. Não implementado como substituto automático.

## QA e aceite

Node com SQLite em memória e envio HTTP local de JSON sintético. Executar node --test tests/*.test.mjs. 71 testes aprovados. Cobertura em tests/apple-health.test.mjs inclui consentimento, flag, pareamento único, expiração, rotação, lotes, limites, rejeição de campos, nulos, zeros, corridas internas/externas, reenvio, associação, duplicidade entre provedores, treinador sem vínculo, revogação e exclusão. Chrome local com respostas simuladas em 320, 390 e 1280 px, temas claro/escuro, campos ausentes e erro de conexão simulado. Não equivale a teste de Safari nem a Cloudflare D1 remoto.

Aceite físico em aberto. Registrar modelo, iOS e watchOS e repetir em duas versões compatíveis. Montar o atalho seguindo apple-watch.html. Conferir a lista real de campos e unidades, comparar corrida interna e externa com o app Saúde, verificar recusa e revogação de permissões, chaveiro, acionamento pela PWA, automação ao terminar, tela bloqueada, atraso Apple Watch → Saúde, perda de rede, repetição, troca de conta e exclusão. Validar o histórico com treinador autorizado e não autorizado. Limpar informações pessoais do atalho antes de compartilhá-lo, abrir em segundo dispositivo e só então registrar o link oficial. A publicação do piloto foi autorizada antes da validação física.

[Trello do piloto](https://trello.com/c/HCrkduze) · [Indicadores](https://trello.com/c/PCAFXBuC)
