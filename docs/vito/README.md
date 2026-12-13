# Vito público | Publicação de 13 de dezembro de 2026

[Prévia da landing](https://feat-vito-publico-homologaca.plataforma-acessoria.pages.dev/) · [Revisão das mudanças](https://github.com/dcsantos136/Plataforma-Acessoria/pull/16/files)

Publicação autorizada para [a landing oficial](https://vetrafit.com.br/). A IA exige correspondência entre ambiente e domínio. O domínio oficial utiliza o widget Turnstile do site com ação exclusiva vito_public. A prévia usa um widget próprio. Os links de cadastro e login são os fluxos reais. Para homologar o chat basta navegar como visitante.

## Decisão sobre o modelo

Comparação documental. Somente o Mistral foi medido com o Vito. Suporte a português não garante bom desempenho em português brasileiro. O vocabulário, as respostas e as sugestões são escritos em pt-BR.

| Alternativa | Idioma e velocidade | Licença, privacidade e custo |
| --- | --- | --- |
| [Mistral Small 3.1 24B](https://developers.cloudflare.com/workers-ai/models/mistral-small-3.1-24b-instruct/) no Workers AI | [Português](https://docs.mistral.ai/resources/languages), instruções multilíngues e resposta curta. A página abre sem baixar pesos. | [Apache 2.0](https://mistral.ai/news/mistral-small-3-1/), uso comercial permitido conforme a licença. Hospedado pela Cloudflare com retenção zero indicada na ficha do modelo. Escolhido. |
| [Llama 3.2 3B](https://developers.cloudflare.com/workers-ai/models/llama-3.2-3b-instruct/) | Português oficial, pequeno e potencialmente rápido. A ficha desta versão indica descontinuação em novembro de 2026. | [Licença comunitária](https://huggingface.co/meta-llama/Llama-3.2-3B-Instruct) com obrigações comerciais próprias. A versão hospedada estava sujeita à franquia compartilhada da Cloudflare. |
| [Qwen3 30B A3B](https://developers.cloudflare.com/workers-ai/models/qwen3-30b-a3b-fp8/) | Multilíngue. A versão hospedada consultada também estava marcada como descontinuada. | Para uma alternativa de pesos pequenos, [Qwen3 0.6B](https://huggingface.co/Qwen/Qwen3-0.6B) usa Apache 2.0 e exigiria validação adicional em pt-BR. |
| [Gemma](https://ai.google.dev/gemma/docs/core) | Multilíngue. A variante [3 12B IT](https://developers.cloudflare.com/workers-ai/models/gemma-3-12b-it/) não estava disponível no catálogo consultado. | [Termos da Google](https://ai.google.dev/gemma/terms) com condições de uso e distribuição. Sem pressupor preço gratuito para outro provedor. |
| [Modelo quantizado no navegador](https://huggingface.co/docs/transformers.js/guides/webgpu) | Latência inicial de download e desempenho variáveis no celular. Exigiria testes de memória e WebGPU. | Pesos e inferência locais dispensam cota de inferência da Cloudflare. Permitem manter entradas no aparelho. A licença depende dos pesos e ainda há distribuição de arquivos. |

O [Workers AI](https://developers.cloudflare.com/workers-ai/platform/pricing/) é o serviço de inferência, não um modelo. A franquia de 10.000 neurônios por conta reinicia à meia-noite UTC. No Workers Free, a plataforma bloqueia excedentes. No Paid, a tarifa indicada é US$ 0,011 por mil neurônios adicionais. Nenhum upgrade, crédito ou faturamento adicional foi ativado. Verificamos o plano Free no painel. [Tratamento dos dados pela Cloudflare](https://developers.cloudflare.com/workers-ai/platform/data-usage/).

## Fluxo e fontes

1. A landing carrega o chat por importação dinâmica. O formulário funciona sem login. O navegador usa POST sem credenciais para /api/public/vito. A aba conserva no máximo doze interações e desconsidera a sessão após trinta minutos de inatividade. Nova conversa limpa o histórico. A abertura do painel não conta como conversa até o primeiro envio.
2. A recuperação lexical considera acentos, termos de uso comum, erros de uma edição e troca de letras adjacentes, além do perfil e do último assunto. A API seleciona até dois assuntos. O perfil é um sinal de interesse, sem relação com acesso a uma conta.
3. O modelo gera uma sequência curta de referências às frases pertinentes. A aplicação interpreta apenas índices válidos, distintos e pertencentes às fontes recuperadas, e monta o texto com as frases públicas. É uma composição restrita. Não há geração livre de preços, URLs ou instruções. Preços, privacidade, contato e assuntos restritos têm respostas determinísticas. O texto integral do visitante não é incluído no prompt. A interface apresenta progressivamente o texto validado, sem transmitir fragmentos brutos do modelo.
4. O código de atendimento opera com o banco de métricas público, o binding Workers AI e as chaves do widget do respectivo ambiente. Não consulta sessões, banco de usuários, Gemini, serviços de relógios ou dados individuais. A função está no mesmo projeto Pages das outras funções e recebe apenas as dependências selecionadas no adaptador. Isto é isolamento lógico, não uma conta Cloudflare separada. A configuração de Preview no Pages é compartilhada entre prévias do projeto.
5. Falha de serviço, fonte ruim ou limite esgotado deixam o visitante com o conteúdo local. O recurso de nova tentativa é oferecido em erros de comunicação. Um assunto não documentado encaminha ao suporte oficial.

Para atualizar, edite [a base](../../marketing/vito-base.mjs) e rode os testes. Cada entrada tem termos, frases autocontidas, ação e próximos tópicos. A chave de cache inclui o prompt com os fatos e o perfil. Alterar o conteúdo invalida a opção anterior. Os links ficam em lista fechada. Não importar documentos internos em tempo de execução.

Conferência de fontes públicas e do funcionamento do app

- README.md, app.js, docs/RUNNING-ASSESSMENT-PLANNER.md e docs/CONVERSAS-ALUNO-TREINADOR.md para carteiras, convites, avaliação, planejamento, execução e comunicação.
- docs/PERFORMANCE-DASHBOARD-HANDOFF.md, docs/TEMA-ESCURO-PAGINAS-HANDOFF.md, docs/ASSISTENTE-GEMINI.md e o fluxo atual do app para painel e consentimento.
- assets/devices.js e telas de integração para opções existentes. Não presumir aprovação de um provedor apenas pela existência de um botão.
- index.html, marketing/oferta.mjs, manifest.webmanifest e privacidade.html para identidade visual, instalação, contato e planos. A proposta em validação não autoriza o Vito a anunciar valores definitivos.

## Controles e operação

- Até 320 caracteres por pergunta e corpo de até 4.096 bytes. A partir da oitava solicitação no minuto por IP, ou com sinal de automação quando disponível, o visitante precisa concluir o [Turnstile](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/). A API verifica host e ação. A verificação também conta no teto de 14 requisições por minuto. Redes compartilhadas podem encontrar o limite mais cedo. Eventos possuem teto adicional de 28 por minuto e recibo de uso único por categoria.
- O cache de decisões públicas dura 24 horas. O banco guarda contadores diários, chaves derivadas por minuto, índices de resposta e recibos temporários. Não salva perguntas completas. Os itens expirados são removidos em lotes no tráfego seguinte. Sem banco não há inferência.
- Reserva atômica por dia UTC de 64 neurônios por chamada, até 8.000 por dia, no máximo 125 chamadas, mesmo em falha. Com 1.600 bytes de prompt, margem de 256 tokens para formatação e até 48 tokens de saída, a estimativa conservadora é 61,59 neurônios pelas taxas de 31.876 e 50.488 por milhão. O teto independente da plataforma no Free protege contra consumo de outros projetos. Em mudança de plano, modelo ou preço, revalidar o orçamento antes de nova ativação.
- [Esquema](schema.sql) e [consultas agregadas](metricas.sql) para o D1 separado. O banco público mantém o nome original vetra-vito-public-preview. As consultas mostram a produção com prefixo prod: e a reserva global. A média de tempo representa o processamento até a preparação do lote de métricas, excluindo rede, persistência final e digitação. Satisfação é a fração de votos positivos entre votos recebidos. Cliques são eventos de intenção. Cadastro efetivo não é inferido, pois o chat não cruza dados pessoais. Sem conexão com o servidor as interações locais não entram na contagem.
- Em falha prolongada, desativar a variável de ativação de IA na configuração do ambiente e republicar. O fluxo local continua atendendo.

## Amostra observada na prévia

Primeiras 17 mensagens de teste com 8 inferências, 1 acerto de cache e 8 respostas locais, incluindo testes repetidos de limite. Foram 1.350 tokens de entrada e 82 de saída. O custo estimado foi 47,17 neurônios, cerca de 0,47% da franquia, com 512 reservados. O processamento médio agregado foi de 287 ms. As chamadas de teste pela rede de desenvolvimento demoraram entre 5 e 7,2 segundos, incluindo transporte. Amostra pequena e sem garantia de latência.

Trechos de respostas reais do modelo com composição restrita na prévia de interface

- **Visitante** — Sou treinador
- **Vito** — Você pode avaliar a corrida, prescrever a semana e acompanhar a execução de cada atleta. Na sua carteira, confira os registros e use os relatórios para dar um retorno individual.
- **Visitante no mesmo perfil** — Como começar?
- **Vito** — Escolha Criar minha conta, informe seu e-mail e confirme o link recebido para completar seu perfil. Depois, abra Meus atletas para enviar o primeiro convite.
- **Visitante** — Tenho uma assessoria
- **Vito** — Na gestão da assessoria, você organiza a carteira por grupos e acompanha os atletas vinculados aos treinadores. A agenda e os registros ajudam a conferir o que foi publicado e concluído por cada atleta.

Hipótese de capacidade com 20% dos visitantes iniciando conversas, três perguntas por conversa e metade das perguntas exigindo inferência antes do limite. Média observada de 5,90 neurônios por chamada. Não é previsão de conversão comercial.

| Visitas/dia | Mensagens | Demanda por IA | Chamadas máximas no cenário | Tokens estimados | Neurônios estimados | Reserva | Respostas locais ou cache |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 100 | 60 | 30 | 30 | 5.370 | 177 | 1.920 | 30 |
| 500 | 300 | 150 | 125 | 22.375 | 737 | 8.000 | 175 |
| 1.000 | 600 | 300 | 125 | 22.375 | 737 | 8.000 | 475 |

Se todos os visitantes fizerem perguntas, a mesma reserva diária se aplica. O limite privilegia margem operacional em vez de aproveitar toda a franquia. Respostas de cache e da base continuam sem chamadas ao modelo. O custo adicional previsto nos três cenários é zero no plano atual.

## Validação

Executar `node --test tests/*.test.mjs` com Node 24. A suíte verificou 52 testes, incluindo oito do atendimento público. A validação da interface em Chromium local usou a base pública para respostas determinísticas e simulação de erro. Verificamos 1440 × 900, 390 × 844, 320 × 568 e 844 × 390, além de teclado, avaliação, nova conversa, histórico e retentativa. Em homologação conferimos chamadas reais ao Workers AI, cache, resposta de preço e a exigência do desafio na oitava mensagem. O fluxo completo de uma pessoa resolvendo o desafio não foi testado. A validação do token pelo backend foi testada com respostas simuladas.
