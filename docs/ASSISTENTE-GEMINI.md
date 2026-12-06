# Assistente Vetra com Gemini

## MVP atual

- Disponível pelo botão circular no canto inferior direito para atleta e treinador com sessão autenticada.
- A rota `POST /api/assistant/chat` verifica origem, sessão e limite de 20 chamadas por IP em 15 minutos.
- O servidor busca somente trechos desta base pequena. Se não encontrar correspondência, devolve uma resposta de escopo sem chamar o Gemini.
- Somente a pergunta atual e os trechos recuperados são enviados ao Gemini. O histórico é para consulta local e cada pergunta deve ser autossuficiente. O servidor aceita apenas atleta e treinador(a), sem acesso a dados de vínculos ou fontes particulares. Há uma triagem de termos de saúde e alguns identificadores, que não garante anonimização. O servidor não consulta nem envia perfil, histórico de treino, feedback ou observações de saúde.
- Conversas ficam apenas na memória da página e não são persistidas no D1. São limpas ao sair ou recarregar. Enter envia, Shift+Enter cria uma linha, Escape fecha. Há limites de 22 s no provedor e 30 s no navegador, com nova tentativa manual.
- A chave do Gemini nunca é exposta no navegador. O modelo padrão é `gemini-3.8-flash`; `GEMINI_MODEL` pode ser configurado como variável não secreta no Pages.

## Configuração

1. Crie uma chave da Gemini API no Google AI Studio e restrinja a chave ao uso da Gemini API, se essa opção estiver disponível para o projeto.
2. No projeto Cloudflare Pages, abra **Settings > Variables and Secrets** e cadastre `GEMINI_API_KEY` como secret nos ambientes de preview e produção que forem usados.
3. Opcionalmente, cadastre `GEMINI_MODEL` como variável simples para selecionar outro modelo Gemini compatível com `generateContent`.
4. Faça novo deploy para que o binding esteja disponível às Pages Functions.
5. Confirme o uso e os limites de faturamento no Google AI Studio/Google Cloud. O limite da aplicação reduz abuso, mas não substitui o orçamento e os controles de cobrança do projeto Google.

Não coloque a chave em `wrangler.jsonc`, JavaScript do navegador, documentação pública ou Git. Não reutilize uma chave pessoal sem restrição para uma aplicação pública.

## Conteúdo e governança

A base inicial fica em `functions/api/assistant/chat.js`, no array `knowledge`. Os conteúdos foram derivados dos contratos documentados de produto e domínio da Vetra e ainda não passaram por revisão de um profissional de treinamento. Essa revisão é necessária antes de ampliar recomendações esportivas ou abrir o chat para atletas reais. Inclua fonte, data de revisão e escopo para cada conteúdo novo.

O assistente não prescreve nem ajusta planos, não avalia sintomas, não diagnostica e não recomenda medicamentos. Perguntas sem correspondência suficiente recebem uma resposta de abstenção. A interface pede para não incluir dados pessoais ou de saúde; ainda assim, o texto da pergunta é enviado ao provedor Gemini quando há conteúdo pertinente. Não use dados reais sensíveis no ambiente gratuito.

## Pendências antes de abrir a usuários reais

- Confirmar o modelo e as configurações de cobrança no projeto Gemini da Vetra.
- Revisão do material de orientação por um profissional de treinamento esportivo.
- Avaliar as respostas e os limites com um conjunto representativo de perguntas e tentativas fora do escopo.
- Definir política de privacidade, retenção e comunicação com usuários para o uso do provedor externo.
- Validar limites de gasto e testar a experiência em celular e leitor de tela.
