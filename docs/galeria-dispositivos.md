# Galeria de dispositivos — integração

Aplicar migrations/0028_device_gallery.sql no D1 antes de distribuir o código. O ambiente de testes usa https://vetrafit.com.br. Manter APP_BASE_URL sem barra final e a chave WEARABLES_ENCRYPTION_KEY existente (32 bytes em Base64).

## Garmin Connect

Em 10/12/2026, a equipe Vetra company tinha acesso ao programa, mas a página Apps estava vazia. Confirmar se existe cliente em outra equipe antes de criar outro. Registrar o cliente OAuth 2 com Activity API, callback https://vetrafit.com.br/api/athlete/integrations/garmin/callback e entrega PUSH de resumos `activities` e `manuallyUpdatedActivities` em /api/webhooks/garmin/{chave}. Usar segredo aleatório de 32 a 128 caracteres URL-safe e proteger URLs dos logs. A rota aceita até 50 resumos no total por requisição de 512 KiB. Confirmar esses limites e formato com a entrega real. Não configurar Ping/Pull neste endpoint.

No Pages configurar GARMIN_CLIENT_ID, GARMIN_CLIENT_SECRET e GARMIN_WEBHOOK_KEY como secrets. A Vetra verifica ACTIVITY_EXPORT na autorização do atleta e na consulta. O botão solicita à Garmin os resumos dos últimos sete dias (dentro do limite documentado de 90 dias por pedido de backfill). A entrega ocorre pelo PUSH e pode chegar após a consulta. Configure os tipos `activities` e `manuallyUpdatedActivities` na ferramenta Garmin Endpoint Configuration. `Activity Files` não substitui o tipo `activities` (resumo). Para contas sem relógio, validar atividades manuais via `manuallyUpdatedActivities`; não assumir que uma atividade manual antiga será reenviada automaticamente.

Ao receber HTTP 412 no backfill, distinguir consentimento individual de configuração do provedor: a autorização OAuth `ACTIVITY_EXPORT` não garante por si só que o resumo histórico `activities` esteja habilitado no Garmin Developer Portal. Se a resposta nomear permissão/consentimento, reconectar a conta depois de habilitar Atividades; se nomear endpoint, habilitar `Activity Summary`/`activities` na configuração Garmin. O recebimento de atividades novas por PUSH deve ser verificado separadamente. Ver https://developerportal.garmin.com/sites/default/files/OAuth2PKCE.pdf e a seção Summary Backfill da documentação da Activity API.

## Verificação local

Executar node --test tests/devices.test.mjs tests/workout-imports.test.mjs tests/zepp-workouts.test.mjs. As APIs externas são simuladas e as consultas usam SQLite em memória com as migrations do produto. Os registros de teste não integram a aplicação.
