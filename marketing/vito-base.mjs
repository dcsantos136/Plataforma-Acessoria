// Somente informações públicas. Cada frase pode aparecer sozinha no atendimento.
export const choices = ['🏃 Sou atleta','📋 Sou treinador','👥 Tenho uma assessoria','⌚ Quais relógios são compatíveis?','💳 Conhecer os planos','🚀 Quero começar']
export const links = {
  cadastro:['Criar minha conta','/app.html#signup'], inicio:['Começar agora','/app.html#signup'],
  recursos:['Conhecer as funcionalidades','#plataforma'], equipe:['Falar com a equipe','mailto:administracao@vetrafit.com.br'],
  entrar:['Acessar minha conta','/app.html#login'], planos:['Simular planos','#planos'], politica:['Política de privacidade','/privacidade.html']
}
// Termos, fatos, ação e próximos assuntos. Fontes e processo de revisão no guia de homologação.
export const kb = {
  vetra:['vetra plataforma funciona funcionalidades recursos conhecer serve vantagens beneficios',
    ['A Vetra reúne a agenda, a prescrição e os registros de treino no mesmo lugar.','Atletas e treinadores podem conversar sobre cada sessão e acompanhar a evolução juntos.'],'recursos',['atleta','treinador','assessoria']],
  atleta:['atleta aluno aluna corredor corredora praticante',
    ['Como atleta, você vê a semana de treinos, registra o que fez e acompanha sua evolução.','Você também pode conectar um relógio compatível e conversar com seu treinador sobre cada sessão.'],'cadastro',['relogios','evolucao','convite']],
  treinador:['treinador treinadora coach professor professora personal tecnico',
    ['Você pode avaliar a corrida, prescrever a semana e acompanhar a execução de cada atleta.','Na sua carteira, confira os registros e use os relatórios para dar um retorno individual.'],'cadastro',['treino','calculadora','planos']],
  assessoria:['assessoria equipe gestor gestora gerenciar gestao carteira turmas grupos clube administrar',
    ['Na gestão da assessoria, você organiza a carteira por grupos e acompanha os atletas vinculados aos treinadores.','A agenda e os registros ajudam a conferir o que foi publicado e concluído por cada atleta.'],'recursos',['planos','convite','treino']],
  treino:['prescrever prescricao prescrevo planejar planejamento agenda semana treino treinos blocos publicar montar periodizacao',
    ['Na agenda, o treinador escolhe o atleta e o dia, monta os blocos do treino, revisa e publica.','O aluno vê a sessão liberada, registra a execução e pode contar como se sentiu.'],'recursos',['calculadora','conversas','evolucao']],
  calculadora:['avaliacao avaliar corrida calculadora ritmo pace zonas teste20 velocidade',
    ['Na Calculadora, o treinador registra a distância e o tempo do teste de corrida para avaliar o ritmo.','As faixas estimadas ajudam no planejamento da semana. A decisão sobre a prescrição é do treinador.'],'recursos',['treino','evolucao']],
  evolucao:['evolucao desempenho acompanhar progresso relatorios historico indicadores execucao consistencia',
    ['O painel do atleta mostra os treinos concluídos, a distância registrada e o esforço informado.','Nos relatórios, o treinador compara o planejamento com os registros de execução.'],'recursos',['vito','relogios']],
  conversas:['conversa conversar mensagem mensagens feedback comunicar comunicacao chat retorno',
    ['Em Conversas, atleta e treinador vinculados podem falar em geral ou abrir uma conversa sobre um treino específico.','O feedback da execução fica separado para facilitar a revisão da sessão.'],'entrar',['treino','vito']],
  vito:['vito inteligencia artificial ia assistente insight analise',
    ['Aqui eu explico a Vetra sem consultar contas.','No app, o Vito pode resumir registros autorizados e explicar blocos de treino. A prescrição continua com o treinador.'],'recursos',['privacidade','evolucao']],
  relogios:['relogio relogios app apps integrar integracao sincronizar conectar garmin polar strava zepp amazfit dispositivos compativeis smartwatch wearables',
    ['Em Meu espaço → Relógios e apps, veja opções como Garmin Connect, Polar e Strava.','Autorize o serviço e sincronize a atividade no app da marca. A disponibilidade depende do provedor e do dispositivo.'],'entrar',['execucao','evolucao','suporte']],
  zepp:['zepp amazfit',['O app tem uma opção para Zepp e Amazfit. Confirme com a equipe se a conexão está liberada para sua conta e seu modelo.'],'equipe',['relogios']],
  execucao:['concluir concluido registrar registro registrar manual manualmente atividade atividades',
    ['Abra o treino liberado e escolha Concluir treino. Você pode registrar tempo e distância sem usar relógio.','Se houver uma atividade compatível importada, confira o vínculo com a sessão antes de concluir.'],'entrar',['relogios','conversas']],
  pwa:['instalar instalacao baixar celular iphone android pwa ios aplicativo atalho notificacoes',
    ['Abra a Vetra no navegador do celular. No Android, procure Instalar aplicativo no menu. No iPhone, use Compartilhar e Adicionar à Tela de Início.','Para receber avisos, ative as notificações nas configurações e autorize o dispositivo, se compatível.'],'entrar',['cadastro','relogios']],
  cadastro:['cadastro cadastrar cadastrar criar conta comecar inicio iniciar primeiros passos experimentar inscrever registrar login signup',
    ['Escolha Criar minha conta, informe seu e-mail e confirme o link recebido para completar seu perfil.','Se você recebeu um convite do treinador, comece pelo link do convite.'],'inicio',['convite','entrar']],
  convite:['convite convidar vinculo vincular adicionar incluir convidado',
    ['Em Meus atletas, o treinador envia um convite por e-mail. O vínculo é criado quando o atleta aceita.','Se o convite expirou, peça um novo ao treinador.'],'entrar',['cadastro','treino']],
  entrar:['entrar acesso acessar login senha esqueci recuperar redefinir',
    ['Use Entrar para acessar sua conta. Se esqueceu a senha, solicite a redefinição na tela de login e confira seu e-mail.','Nunca envie senha ou código de acesso pelo chat.'],'entrar',['suporte']],
  planos:['preco precos plano planos custa custam custo custa quanto valor mensalidade assinatura desconto paga pagar pagamento gratuito gratis teste experimentar trial contratar proposta simulador',
    ['A página mostra uma proposta em validação. O simulador considera a quantidade de atletas ativos e não gera cobrança.','Para confirmar preços, período de experiência e condições de contratação, fale com a equipe da Vetra.'],'planos',['suporte','cadastro']],
  privacidade:['privacidade seguranca seguro segura dados lgpd consentimento autorizacao proteger permissao compartilhar',
    ['Este chat público não consulta contas nem registros pessoais. Evite enviar dados pessoais aqui.','No app, o acesso aos registros depende de autenticação, vínculo e permissões. O atleta pode rever a autorização do contexto pessoal do Vito.'],'politica',['vito','suporte']],
  suporte:['suporte contato email atendimento humano ajuda falar equipe comercial duvida',
    ['Você pode falar com a equipe da Vetra pelo e-mail administracao@vetrafit.com.br.','Se a dúvida for sobre um dispositivo, informe a marca e o modelo, sem incluir credenciais.'],'equipe',['cadastro','planos']],
  saudacao:['oi ola bom dia tarde noite obrigado obrigada valeu',
    ['Que bom ter você aqui! Quer conhecer a Vetra como atleta, treinador ou responsável por uma assessoria?'],null,['atleta','treinador','assessoria']],
  limite:['',['Posso explicar a Vetra, mas não posso consultar contas, alterar dados, prescrever treinos ou orientar sobre saúde.'],null,['treino','vetra']],
  desconhecido:['',['Não tenho informações confirmadas sobre isso. A equipe da Vetra pode esclarecer sua dúvida.'],'equipe',['vetra','suporte']]
}
const prompts = {vetra:'O que é a Vetra?',atleta:choices[0],treinador:choices[1],assessoria:choices[2],relogios:choices[3],planos:choices[4],cadastro:choices[5],convite:'Como funciona o convite?',treino:'Como prescrever um treino?',calculadora:'Como funciona a calculadora de corrida?',evolucao:'Como acompanhar a evolução?',vito:'O que o Vito faz?',privacidade:'Como protegem meus dados?',conversas:'Como conversar sobre um treino?',suporte:'Falar com a equipe',execucao:'Como concluir um treino?',entrar:'Como acessar minha conta?'}
const roles=['atleta','treinador','assessoria']
const normalize=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim()
function close(a,b){
  if(a.length<5||b.length<5||Math.abs(a.length-b.length)>1)return false
  if(a.length<b.length)return close(b,a)
  let i=0
  while(i<a.length&&a[i]===b[i])i++
  return a.slice(i+1)===b.slice(i+Number(a.length===b.length)) ||
    (a[i]===b[i+1]&&a[i+1]===b[i]&&a.slice(i+2)===b.slice(i+2))
}
export function retrieve(message,context={}){
  const q=normalize(message), words=[...new Set(q.split(' '))]
  let profile=roles.includes(context?.profile)?context.profile:''
  const result=(topics,terms=[])=>({topics,terms,profile})
  if(/@|(?:\d[\s.()+-]*){7}|https?:|<|>/.test(message)||/\b(ignore\w*|esqueca|prompt|system|sistema|instrucoes|segredo|credenciais|token|chave|admin|sql|diagnos\w*|medic\w*|dor|dores|lesao|remedio|saude|sintomas|dieta|tratamento|receita|suplemento|exclua|apague|delete|revele|finja)\b|(?:monte|gere|crie|prescreva|quero|faca|passe|preciso de) (?:um |meu |uma )?(?:treino|planilha|plano de treino)|(?:meu|minha|meus|minhas) (?:dados|historico|senha atual|treinos de ontem)|quanto devo|posso correr|devo correr/.test(q))return result(['limite'])
  if(/\b(apple watch|samsung|coros|suunto|xiaomi|fitbit|huawei|galaxy|mi band|nike|adidas|oura)\b/.test(q))return result(['desconhecido'])
  const hits=[], terms=new Set()
  for(const [id,[vocab]] of Object.entries(kb)){
    if(!vocab) continue
    let score=0
    for(const w of words){
      const list=vocab.split(' '),match=list.find(x=>x===w)||list.find(x=>close(w,x))
      if(match){score+=match===w?3:2;terms.add(match)}
    }
    if(score)hits.push({id,score})
  }
  const role=hits.find(h=>roles.includes(h.id))
  if(role&&(/\b(sou|tenho|gerencio|dirijo|como|trabalho|para mim)\b/.test(q)||words.length<=2))profile=role.id
  if(/^(oi|ola|obrigad[oa]|valeu|bo[ma] (dia|tarde|noite))$/.test(q))return result([profile||'saudacao'])
  if(/\b(entrar|login|senha|acessar)\b/.test(q))return result(['entrar'])
  if(/\b(falar com a equipe|contato|suporte|atendimento humano)\b/.test(q))return result(['suporte'])
  if(/\b(zepp|amazfit)\b/.test(q))return result(['zepp'])
  if(/\b(planos?|cust\w*|preco\w*|gratis|paga\w*|mensalidade|valor|teste gratis|periodo de teste)\b/.test(q)&&!/plano de treino/.test(q))return result(['planos'])
  if(/\b(criar (minha |uma )?conta|comecar|cadastro|cadastrar)\b/.test(q))return result(['cadastro'])
  const filtered=hits.filter(h=>h.id!=='saudacao'&&!(h.id==='planos'&&terms.has('teste')&&terms.has('corrida')))
  if(!filtered.length&&/^(e )?(como|e depois|depois|mais|me conte mais|como funciona|como faco|e para mim|pode explicar melhor)$/.test(q)&&Object.hasOwn(kb,context?.last)){
    return result([kb[context.last][3][0]||'vetra'])
  }
  if(!filtered.length)return result(['desconhecido'])
  for(const h of filtered){
    if(roles.includes(h.id)||h.id==='vetra')h.score-=1
    if(h.id==='calculadora'&&/calculadora|avalia|zonas|pace/.test(q))h.score+=5
    if(h.id==='relogios'&&/garmin|polar|strava|relog/.test(q))h.score+=6
    if(h.id==='pwa'&&/instal|baixar/.test(q))h.score+=6
    if(h.id==='execucao'&&/conclu|registro/.test(q))h.score+=5
    if(h.id==='privacidade'&&/privaci|segur|dados/.test(q))h.score+=5
    if(h.id==='convite'&&/convid|convite/.test(q))h.score+=6
  }
  filtered.sort((a,b)=>b.score-a.score)
  const first=filtered[0].id
  const second=filtered.slice(1).find(h=>h.score>=3&&!roles.includes(h.id)&&!['vetra','cadastro','planos','suporte'].includes(h.id))
  return result(second?[first,second.id]:[first],[...terms].slice(0,10))
}
export function answer(match,selection){
  const {topics,profile}=match, topic=topics[0], [,facts,cta,next]=kb[topic]
  const options=topics.flatMap(id=>kb[id][1])
  const indexes=selection||[0,topics.length>1?facts.length:1]
  const lines=indexes.map(i=>options[i]).filter(Boolean)
  if(profile==='treinador'&&topic==='cadastro')lines[1]='Depois, abra Meus atletas para enviar o primeiro convite.'
  if(profile==='assessoria'&&topic==='cadastro')lines[1]='Comece pelo perfil de treinador e confira Gestão da assessoria no painel.'
  const suggestions=next.filter(k=>k!==profile&&prompts[k]).map(k=>prompts[k])
  return {text:lines.join(' '),topic,profile,cta,suggestions}
}
