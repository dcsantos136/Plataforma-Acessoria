# Conversas entre aluno e treinador

## Fluxo e acesso

Atletas e treinadores usam a caixa **Conversas**. A conversa geral é separada do feedback formal; conversas contextuais são iniciadas a partir de um treino liberado ou de uma sessão de corrida publicada. O contexto armazena um snapshot da prescrição e sua versão para que mensagens antigas continuem apontando para o que foi atribuído naquele momento.

Toda leitura, criação e mensagem exige sessão autenticada. A API resolve a identidade pela sessão, verifica o papel e confirma o vínculo ativo em `trainer_athletes`. IDs recebidos do cliente servem apenas para localizar o treino/sessão; o servidor determina participantes e escopo. Quando o vínculo termina, as conversas deixam de aparecer e nenhuma das partes consegue ler ou enviar mensagens.

Mensagens não alteram prescrição, não registram execução e não substituem feedback formal. Cada envio possui chave de idempotência para permitir nova tentativa sem duplicação. Limite: 1.500 caracteres por mensagem. A interface mantém um rascunho por conversa em `sessionStorage` até o envio bem-sucedido; ele não é sincronizado entre dispositivos nem guardado no servidor. Se o envio falhar, o texto permanece no aparelho e a ação **Tentar novamente** repete a mesma chave.

## Notificações e leitura

O destinatário recebe uma notificação interna com o nome do remetente e a indicação “Você recebeu uma mensagem”. O conteúdo da mensagem não é copiado para o aviso. Ao abrir o histórico, a posição de leitura da pessoa é atualizada e a conversa deixa de contar como não lida. A confirmação de leitura é apresentada para mensagens próprias quando o outro participante abriu a conversa.

## Retenção, edição e exclusão

Mensagens enviadas são imutáveis: não há edição ou exclusão individual pela interface. Rascunhos ainda não enviados podem ser alterados ou apagados localmente. Conversas e mensagens ficam disponíveis durante 12 meses desde a atividade mais recente; uma nova mensagem renova esse prazo. Após o vencimento, a API rejeita o acesso e remove a conversa e seus avisos quando uma operação de conversas é processada. A exclusão da conversa remove as mensagens relacionadas por cascata. A remoção de conta também segue as cascatas do cadastro.

O vínculo inativo interrompe acesso imediatamente, mas não apaga o histórico. A eliminação física de conversas vencidas é oportunística: ocorre quando há atividade nos endpoints de conversa, não por uma tarefa agendada independente. Este comportamento deve ser considerado ao definir a política pública de privacidade e processos de solicitação de exclusão.

## Implementação e validação

- Migração: `migrations/0027_conversations.sql`.
- APIs: `functions/api/conversations.js`, `functions/api/conversations/[id]/messages.js`, `functions/api/notifications.js` e `functions/_lib/conversations.js`.
- Interface: `app.js`, `assets/ritmo-cobalto-app.css`, `app.html` e `sw.js`.
- Cobertura automatizada: `tests/conversations.test.mjs`.

Não houve publicação em produção nem aplicação da migração ao banco de produção nesta entrega.
