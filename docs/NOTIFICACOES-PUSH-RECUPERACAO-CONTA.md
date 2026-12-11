# Notificações push e redefinição de senha

## Push para instalação PWA

O app cria uma inscrição por usuário e dispositivo; o navegador solicita permissão somente depois do toque explícito em **Ativar notificações** nas Configurações da conta. O envio usa Web Push com VAPID e criptografia de payload (AES-128-GCM). Os avisos informam apenas que há um treino publicado ou um registro atualizado, sem comentário, nome do atleta ou detalhes do treino na tela bloqueada. Inscrições que respondem 404/410 são removidas. O usuário pode desativar cada dispositivo nas mesmas configurações.

O ambiente Cloudflare Pages precisa dos secrets:

- VAPID_PUBLIC_KEY: chave pública P-256 em Base64 URL-safe, sem padding.
- VAPID_PRIVATE_KEY: escalar privado P-256 (d) em Base64 URL-safe, sem padding.

Gere um par localmente (não compartilhe o resultado em chat nem o registre no Git):

~~~powershell
node --input-type=module -e "import { webcrypto } from 'node:crypto'; const pair=await webcrypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']); const jwk=await webcrypto.subtle.exportKey('jwk',pair.privateKey); const pub=Buffer.from(await webcrypto.subtle.exportKey('raw',pair.publicKey)).toString('base64url'); console.log(JSON.stringify({VAPID_PUBLIC_KEY:pub,VAPID_PRIVATE_KEY:jwk.d},null,2));"
~~~

Cadastre ambos como Secrets do projeto Pages plataforma-acessoria, no ambiente Production usado como testes pela Vetra. Depois de definir/rotacionar o par, novos dispositivos precisam se inscrever com a chave pública atual. Não é necessário incluir chaves no bundle, no Wrangler versionado, no banco ou na documentação.

Antes de o recurso ficar ativo, aplique uma vez migrations/0032_password_reset_push.sql ao D1 vetra-users. A aplicação não executa migrations automaticamente. GET /api/push-subscriptions informa quando o servidor está sem chaves; nessa condição o controle fica desativado. Os eventos atendidos são publicação de treino normal ou da Calculadora e registro/correção de execução do atleta, inclusive por sincronização de atividade.

## Redefinição de senha

Solicitações usam resposta neutra para evitar revelar se uma conta existe. A conta deve ter e-mail confirmado. O link sai de Vetra <noreply@vetrafit.com.br>, expira em 1 hora, é de uso único, e seu token só é armazenado como SHA-256. Ao concluir, a senha PBKDF2 é substituída e as sessões existentes são revogadas. Tokens pendentes são removidos quando um novo é emitido ou após sucesso. O provedor configurado é Resend (RESEND_API_KEY); confirme que o domínio vetrafit.com.br permite esse remetente.

## Cache do PWA e privacidade

O service worker vetra-app-v51 mantém os arquivos novos no shell e instala handlers de push e clique. API e respostas com tokens não entram no cache. Não há retenção de rascunho ou conteúdo de mensagem push no D1; as inscrições persistem até o usuário removê-las/desativar no dispositivo ou o endpoint expirar.
