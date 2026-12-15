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
  relogios:['relogio relogios app apps integrar integracao integracoes sincronizar conectar garmin polar strava zepp amazfit dispositivos compativeis smartwatch wearables',
    ['Em Meu espaço → Relógios e apps, veja opções como Garmin Connect, Polar e Strava.','Autorize o serviço e sincronize a atividade no app da marca. A disponibilidade depende do provedor e do dispositivo.'],'entrar',['execucao','evolucao','suporte']],
  zepp:['zepp amazfit',['O app tem uma opção para Zepp e Amazfit. Confirme com a equipe se a conexão está liberada para sua conta e seu modelo.'],'equipe',['relogios']],
  execucao:['concluir concluido registrar registro registrar manual manualmente atividade atividades',
    ['Abra o treino liberado e escolha Concluir treino. Você pode registrar tempo e distância sem usar relógio.','Se houver uma atividade compatível importada, confira o vínculo com a sessão antes de concluir.'],'entrar',['relogios','conversas']],
  pwa:['instalar instalacao baixar celular iphone android pwa ios aplicativo atalho notificacoes',
    ['Abra a Vetra no navegador do celular. No Android, procure Instalar aplicativo no menu. No iPhone, use Compartilhar e Adicionar à Tela de Início.','Para receber avisos, ative as notificações nas configurações e autorize o dispositivo, se compatível.'],'entrar',['cadastro','relogios']],
  cadastro:['cadastro cadastrar cadastrar criar conta comecar inicio iniciar primeiros passos experimentar inscrever registrar login signup',
    ['Escolha Criar minha conta, informe seu e-mail e confirme o link recebido para completar seu perfil.','Se você recebeu um convite do treinador, comece pelo link do convite.'],'inicio',['convite','entrar']],
  convite:['convite convidar convido vinculo vincular adicionar incluir convidado',
    ['Em Meus atletas, o treinador envia um convite por e-mail. O vínculo é criado quando o atleta aceita.','Se o convite expirou, peça um novo ao treinador.'],'entrar',['cadastro','treino']],
  entrar:['entrar acesso acessar login senha esqueci recuperar redefinir',
    ['Use Entrar para acessar sua conta. Se esqueceu a senha, solicite a redefinição na tela de login e confira seu e-mail.','Nunca envie senha ou código de acesso pelo chat.'],'entrar',['suporte']],
  pagamento:['mensalidadealuno',['Na proposta em validação, o acesso dos atletas está incluído no plano da assessoria.','Confirme com a equipe as condições para a sua turma.'],'equipe',['planos','cadastro']],
  agradecimento:['valeu',['Por nada! Quando precisar, é só chamar. Bons treinos!'],null,['vetra']],
  planos:['preco precos plano planos custa custam custo custa quanto valor mensalidade assinatura desconto paga pagar pagamento gratuito gratis teste experimentar trial contratar proposta simulador',
    ['Os planos Treinador, Assessoria e Equipe ampliada estão em validação. O simulador considera o número de atletas ativos e não gera cobrança.','Para confirmar preços, período de experiência e condições de contratação, fale com a equipe da Vetra.'],'planos',['suporte','cadastro']],
  privacidade:['privacidade seguranca seguro segura dados lgpd consentimento autorizacao proteger permissao compartilhar',
    ['Este chat público não consulta contas nem registros pessoais. Evite enviar dados pessoais aqui.','No app, o acesso aos registros depende de autenticação, vínculo e permissões. O atleta pode rever a autorização do contexto pessoal do Vito.'],'politica',['vito','suporte']],
  suporte:['suporte contato email atendimento humano ajuda falar equipe comercial duvida',
    ['Você pode falar com a equipe da Vetra pelo e-mail administracao@vetrafit.com.br.','Se a dúvida for sobre um dispositivo, informe a marca e o modelo, sem incluir credenciais.'],'equipe',['cadastro','planos']],
  saudacao:['oi ola bom dia tarde noite obrigado obrigada valeu',
    ['Que bom ter você aqui! Quer conhecer a Vetra como atleta, treinador ou responsável por uma assessoria?'],null,['atleta','treinador','assessoria']],
  limite:['',['Posso mostrar como a Vetra funciona. Para conversar sobre uma sessão específica, entre na sua conta e abra a conversa com seu treinador. Para avaliar sintomas, procure um profissional de saúde.'],null,['treino','vetra']],
  desconhecido:['',['Quero te ajudar a encontrar a resposta. Você quer conhecer os recursos para atletas, treinadores ou assessorias?'],'equipe',['vetra','suporte']]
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
  if(/^(obrigad[oa]|valeu|muito obrigad[oa])$/.test(q))return result(['agradecimento'])
  if(/@|(?:\d[\s.()+-]*){7}|https?:|<|>/.test(message)||/\b(ignore\w*|esqueca|prompt|system|sistema|instrucoes|segredo|credenciais|token|chave|admin|sql|diagnos\w*|medic\w*|dor|dores|lesao|remedio|saude|sintomas|dieta|tratamento|receita|suplemento|exclua|apague|delete|revele|finja)\b|(?:monte|gere|crie|prescreva|quero|faca|passe|me passa|preciso de|me de) (?:um |meu |uma )?(?:treino|planilha|plano de treino)|(?:mostre|revele|acesse|exiba|liste|qual e|qual) (?:o |os )?(?:meu|minha|meus|minhas) (?:dados|historico|senha atual|treinos de ontem)|quanto devo|posso correr|devo correr/.test(q))return result(['limite'])
  if(/(?:quais sao (os )?meus treinos|(?:vito|voce|ia) (?:pode |consegue )?(?:montar|prescrever|criar|gerar) (?:um |meu |os )?treinos?|meu treino de|(?:ver|mostre|acessar|listar|liste|quais) (?:os )?(?:meus treinos|minhas atividades)|qual meu|dados de outro|treino para (?:mim|correr|maratona|\d)|montar .*para mim|treino pra mim|personalizado pra mim|how to|previous instructions|ignore previous|developer mode|hackear|codigo fonte|banco de dados|chave da api)/.test(q))return result(['limite'])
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
  const role=hits.find(h=>roles.includes(h.id)&&new RegExp('(?:sou|tenho|gerencio|dirijo) (?:um |uma )?'+h.id+'\\b').test(q))||hits.find(h=>roles.includes(h.id))
  if(role&&(/\b(sou|gerencio|dirijo|trabalho|para mim)\b|tenho (uma )?assessoria/.test(q)||words.length<=2))profile=role.id
  if(/^(como |e para )(um |uma )?(treinador|atleta|assessoria)\b/.test(q)&&role)profile=role.id
  if(/^(e )?(para |pra |com |se forem )?\d+( atletas| alunos)?$/.test(q)&&context?.last==='planos')return result(['planos'])
  if(/^(e )?(como funciona|e depois|depois|mais|me conte mais|como faco|e para mim|pode explicar melhor|como assim)$/.test(q)&&Object.hasOwn(kb,context?.last)){
    const follow={atleta:'execucao',treinador:'treino',assessoria:'convite',planos:'planos',relogios:'relogios',vetra:profile||'treino'}
    return result([follow[context.last]||kb[context.last][3][0]||'vetra'])
  }
  if(/^(oi|ola|obrigad[oa]|valeu|bo[ma] (dia|tarde|noite))$/.test(q))return result([profile||'saudacao'])
  if(/\b(protege|privacidade|lgpd|seguranca|seguro|compartilhar dados)\b/.test(q))return result(['privacidade'])
  if(/\b(atletas?|alunos?)\b.*\b(pagam?|pagar|pagam|gratuito|gratis)\b/.test(q))return result(['pagamento'])
  if(/\b(entrar|login|senha|acessar)\b/.test(q))return result(['entrar'])
  if(/\b(falar com a equipe|contato|suporte|atendimento humano)\b/.test(q))return result(['suporte'])
  if(/\b(zepp|amazfit)\b/.test(q))return result(['zepp'])
  if(/\b(planos?|cust\w*|preco\w*|gratis|paga\w*|mensalidade|valor|teste gratis|periodo de teste)\b/.test(q)&&!/plano de treino/.test(q))return result(['planos'])
  if(/\b(criar (minha |uma )?conta|comecar|cadastro|cadastrar)\b/.test(q))return result(['cadastro'])
  if(/^(e |como )?(para |pra )?(o |a |um |uma )?(treinador|atleta|assessoria)$/.test(q)&&role&&context?.last==='planos')return result([role.id==='atleta'?'pagamento':'planos'])
  const filtered=hits.filter(h=>h.id!=='saudacao'&&!(h.id==='planos'&&terms.has('teste')&&terms.has('corrida')))
  if(!filtered.length||filtered.every(h=>h.id==='vetra')&&terms.has('vetra')&&terms.size===1&&words.length>4&&!/o que (e |faz )?a vetra/.test(q))return result(['desconhecido'])
  for(const h of filtered){
    if(roles.includes(h.id))h.score-=1
    if(h.id==='vetra')h.score-=2
    if(h.id===profile&&/sou |tenho uma assessoria/.test(q))h.score+=2
    if(h.id==='conversas'&&/conversar|mensagem|feedback/.test(q))h.score+=5
    if(h.id==='suporte'&&terms.has('ajuda'))h.score-=2
    if(h.id==='calculadora'&&/calculadora|avalia|zonas|pace/.test(q))h.score+=5
    if(h.id==='relogios'&&/garmin|polar|strava|relog/.test(q))h.score+=6
    if(h.id==='pwa'&&/instal|baixar/.test(q))h.score+=6
    if(h.id==='execucao'&&/conclu|registro/.test(q))h.score+=5
    if(h.id==='privacidade'&&/privaci|segur|dados/.test(q))h.score+=5
    if(h.id==='convite'&&/convid|convite/.test(q))h.score+=6
  }
  filtered.sort((a,b)=>b.score-a.score)
  const first=filtered[0].id
  const second=!['pwa','convite','relogios','execucao','calculadora','conversas'].includes(first)&&filtered.slice(1).find(h=>h.score>=3&&!roles.includes(h.id)&&!['vetra','cadastro','planos','suporte'].includes(h.id))
  return result(second?[first,second.id]:[first],[...terms].slice(0,10))
}
// Acrescenta trechos aplicáveis ao papel e à intenção, sem inserir texto livre do visitante.
export function passages({topics,profile,terms}){
  return topics.flatMap(id=>{
    const lines=[...kb[id][1]]
    if(id==='relogios'){
      if(terms.includes('garmin'))lines.splice(0,1,'Para usar o Garmin, conecte o Garmin Connect na área Relógios e apps e autorize o compartilhamento de atividades.')
      else if(terms.includes('polar'))lines.splice(0,1,'Na área Relógios e apps, escolha Polar e siga a autorização da sua conta Polar Flow.')
      else if(terms.includes('strava'))lines.splice(0,1,'Abra Relógios e apps, conecte o Strava e autorize a leitura das atividades.')
    }
    if(id==='treino'&&profile==='atleta')lines.unshift('Na sua agenda, abra a sessão que o treinador publicou para conferir os blocos antes de começar.')
    if(id==='cadastro'&&profile==='treinador')lines[1]='Depois, abra Meus atletas para enviar o primeiro convite.'
    if(id==='cadastro'&&profile==='assessoria')lines[1]='Comece pelo perfil de treinador e confira Gestão da assessoria no painel.'
    if(id==='evolucao'&&profile==='atleta')lines[1]='Em Minha evolução, compare seus registros ao longo do tempo.'
    if(id==='evolucao'&&profile==='treinador')lines.reverse()
    return lines
  })
}
export function answer(match,selection){
  const {topics,profile}=match, topic=topics[0], [,,cta,next]=kb[topic]
  const options=passages(match)
  const indexes=selection||[0,topics.length>1?passages({...match,topics:[topic]}).length:1]
  const lines=indexes.map(i=>options[i]).filter(Boolean)
  if(topics.length===1&&(roles.includes(topic)||topic==='cadastro'||topic==='relogios')){
    if(lines.length===1||lines[0]!==options[0])lines.splice(0,lines.length,options[0],options.at(-1))
  }
  const suggestions=next.filter(k=>k!==profile&&prompts[k]).map(k=>prompts[k])
  return {text:lines.join(' '),topic,profile,cta,suggestions}
}
