# Galeria de dispositivos — integração

Aplicar migrations/0028_device_gallery.sql no D1 antes de distribuir o código. O ambiente de testes usa https://vetrafit.com.br. Manter APP_BASE_URL sem barra final e a chave WEARABLES_ENCRYPTION_KEY existente (32 bytes em Base64).

## Garmin Connect

Em 10/12/2026, a equipe Vetra company tinha acesso ao programa, mas a página Apps estava vazia. Confirmar se existe cliente em outra equipe antes de criar outro. Registrar o cliente OAuth 2 com Activity API, callback https://vetrafit.com.br/api/athlete/integrations/garmin/callback e entrega PUSH de resumos `activities` e `manuallyUpdatedActivities` em /api/webhooks/garmin/{chave}. Usar segredo aleatório de 32 a 128 caracteres URL-safe e proteger URLs dos logs. A rota aceita até 50 resumos no total por requisição de 512 KiB. Confirmar esses limites e formato com a entrega real. Não configurar Ping/Pull neste endpoint.

No Pages configurar GARMIN_CLIENT_ID, GARMIN_CLIENT_SECRET e GARMIN_WEBHOOK_KEY como secrets. O token OAuth é emitido e renovado em `https://diauth.garmin.com/di-oauth2-service/oauth/token`, conforme o guia OAuth2 PKCE atual; APIs de dados usam `apis.garmin.com`. A Vetra verifica ACTIVITY_EXPORT na autorização do atleta e na consulta. Starter oferece entrega PUSH, sem histórico; a interface deve informar “Aguardando atividades” até a Garmin enviar novos resumos. Não chamar backfill no Starter. Configure os tipos `activities` e `manuallyUpdatedActivities` na ferramenta Garmin Endpoint Configuration. `Activity Files` não substitui o tipo `activities` (resumo). Para contas sem relógio, validar atividades manuais via `manuallyUpdatedActivities`; não assumir que uma atividade manual antiga será reenviada automaticamente.

Quando uma chamada ao endpoint de permissões falhar, não classificar 403 automaticamente como consentimento ausente: confirme que a troca/renovação do token usa o host `diauth.garmin.com` do guia atual; uma incompatibilidade de host é uma hipótese a validar com nova autorização. Starter não inclui consulta histórica (backfill); verifique atividades novas por PUSH separadamente. Ver https://developerportal.garmin.com/sites/default/files/OAuth2PKCE_1.pdf e https://developerportal.garmin.com/developer-programs/connect-developer-api.

## Verificação local

Executar node --test tests/devices.test.mjs tests/workout-imports.test.mjs tests/zepp-workouts.test.mjs. As APIs externas são simuladas e as consultas usam SQLite em memória com as migrations do produto. Os registros de teste não integram a aplicação.
