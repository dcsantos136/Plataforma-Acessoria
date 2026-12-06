# Fotos de perfil no Amazon S3

O bucket `vetra-profile-images-637804394980` fica em `us-east-2`, com acesso público bloqueado e ACLs desativadas. A API do Pages assina as chamadas S3 e continua servindo as imagens somente depois de validar a sessão e o vínculo entre treinador e atleta. O navegador não acessa o bucket diretamente.

## Permissões AWS necessárias

Configure uma identidade de aplicação dedicada para o Cloudflare Pages. Conceda somente estas ações no prefixo de fotos:

```json
{
  "Version": "2012-10-17",
  "Statement": [{
    "Effect": "Allow",
    "Action": ["s3:GetObject", "s3:PutObject", "s3:DeleteObject"],
    "Resource": "arn:aws:s3:::vetra-profile-images-637804394980/profile-photos/*"
  }]
}
```

Não habilite leitura pública, ACL pública ou `s3:ListBucket`. Guarde a chave de acesso e a chave secreta apenas como secrets do ambiente Pages; nunca as adicione ao Git. Se forem usadas credenciais temporárias, configure também `AWS_SESSION_TOKEN`.

Na conta AWS da Vetra, a identidade criada é `vetra-profile-photo-storage`; a política `VetraProfilePhotosS3` está anexada a ela e tem a descrição das permissões acima.

## Variáveis no Cloudflare Pages

- `S3_BUCKET`: `vetra-profile-images-637804394980` (variável em `wrangler.jsonc`)
- `AWS_REGION`: `us-east-2` (variável em `wrangler.jsonc`)
- Secret `AWS_ACCESS_KEY_ID`
- Secret `AWS_SECRET_ACCESS_KEY`
- Secret `AWS_SESSION_TOKEN` somente para credencial temporária

Depois, aplique `migrations/0023_profile_photo_s3.sql` ao D1 `vetra-users` e publique uma nova versão do Pages. O bucket usa criptografia padrão do S3. O armazenamento e as chamadas de leitura/escrita/exclusão têm cobrança conforme a tabela vigente do S3; acompanhe o custo no Cost Explorer.

## Transição

Fotos já gravadas como BLOB no D1 continuam sendo lidas. Quando a pessoa envia outra foto, a API grava no S3 e limpa o BLOB antigo. A remoção apaga o objeto e a referência do D1.
