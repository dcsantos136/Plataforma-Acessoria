# Zepp no perfil do atleta

O atleta conecta ou desconecta a conta e solicita as atividades de hoje e dos seis dias anteriores, no horário de Brasília. O servidor recusa sync-workouts para atletas. O envio pelo treinador pertence a um fluxo separado, ainda não disponibilizado.

Esta atualização usa as tabelas Zepp existentes. Configure APP_BASE_URL, ZEPP_CLIENT_ID, ZEPP_CLIENT_SECRET e WEARABLES_ENCRYPTION_KEY no servidor e registre o callback OAuth /api/athlete/integrations/zepp/callback. Preserve as chaves já usadas em outras conexões.

Enquanto Activity Files estiver indisponível, mantenha ZEPP_ACTIVITY_FIT_ENABLED ausente ou false. Após a autorização da Zepp, confirme também o acesso à Backfill API. Configure /api/webhooks/zepp/<chave> e ZEPP_WEBHOOK_KEY com 32 a 128 caracteres URL-safe. Ative ZEPP_ACTIVITY_FIT_ENABLED=true, faça nova implantação e renove a autorização individual se necessário.

Sincronizar dados solicita [Backfill de atividades](https://devopen.zepp.com/docs/data-apis/backfill-api). HTTP 202 indica solicitação aceita. As atividades chegam depois por webhook FIT e são deduplicadas por conexão e summaryId. Reabrir a página consulta o histórico sem solicitar um novo lote. O último recebimento não deve ser confundido com o horário da solicitação.
