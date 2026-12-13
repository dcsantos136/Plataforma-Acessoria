'use strict'
const $=id=>document.getElementById(id)
const labels={landing:'Visitantes da landing',features:'Recursos visualizados',plans:'Planos visualizados',simulation:'Simulador',vito_open:'Chat aberto',vito_chat:'Conversaram com o Vito',signup_click:'Clique para cadastro',signup_start:'Iniciaram cadastro',signup_done:'Finalizaram cadastro',workspace:'Ambiente logado',calendar:'Agenda',workouts:'Treinos',records:'Registros',reports:'Evolução e relatórios',feedback:'Feedbacks',conversations:'Conversas',integrations:'Relógios e apps',calculator:'Calculadora',athletes:'Atletas','running-week':'Semana de corrida',administration:'Gestão da assessoria',relogios:'Relógios',vetra:'Plataforma',treino:'Treinos',evolucao:'Evolução',privacidade:'Privacidade',desconhecido:'Sem informação',limite:'Fora do escopo',saudacao:'Saudação',direto:'Direto ou sem referência',outros:'Outras origens',cpc:'Links patrocinados',paid_social:'Redes sociais pagas'}
function el(parent,tag,content,cls){
  const child=document.createElement(tag)
  if(cls)child.className=cls
  if(content!=null)child.textContent=content
  parent.append(child);return child
}
const num=n=>Number(n||0).toLocaleString('pt-BR',{maximumFractionDigits:2})
const pct=(n,d)=>d?num(n*100/d)+'%':'—'
function draw({accounts:a,summary:s,features,channels,series,stats,budget,days}){
  const root=$('report');root.replaceChildren()
  const flat=arr=>Object.fromEntries(arr.map(r=>[r.name,r.n]))
  const f=flat(features),v=flat(stats)
  const section=title=>{el(root,'h2',title);return el(root,'div',null,'grid')}
  function tiles(grid,entries){
    for(const [name,n] of entries){
      const card=el(grid,'article')
      el(card,'span',name);el(card,'b',typeof n==='number'?num(n):n)
    }
  }
  function bars(grid,title,list){
    const box=el(grid,'section');el(box,'h2',title)
    const max=Math.max(1,...list.map(r=>r.n))
    if(!list.length)el(box,'p','Sem registros no período.')
    for(const {name,n} of list){
      const label=labels[name]||name
      const row=el(box,'div',null,'line')
      el(row,'span',label);el(row,'b',num(n))
      const bar=el(box,'progress');bar.max=max;bar.value=n;bar.setAttribute('aria-label',label)
    }
  }
  const audience=section('Visitas e conversão')
  tiles(audience,[['Navegadores únicos',s.visitors],['Ativos nos últimos 5 min',s.online],['Retorno em dias distintos',days===1?'—':pct(s.returning_count,s.visitors)],['Conversão da landing',pct(s.converted,f.landing)]])
  bars(audience,'Jornada na landing',['landing','features','plans','simulation','vito_chat','signup_click'].map(name=>({name,n:f[name]||0})))
  bars(audience,'Origem da primeira visita',channels)
  tiles(audience,[['Inícios após visita',s.leads],['Conclusões após visita',s.converted],['Após conversa com Vito',s.assisted],['Conclusões no navegador',f.signup_done||0]])
  bars(audience,'Visitas por dia',series.map(r=>({...r,name:r.name.split('-').reverse().slice(0,2).join('/')})))
  bars(audience,'Recursos do app',features.filter(r=>['workspace','calendar','workouts','records','reports','feedback','conversations','integrations','calculator','athletes','running-week','administration'].includes(r.name)))
  el(root,'p','Amostra com consentimento. As etapas podem ser puladas. Conversão mede navegadores que visitaram a landing e depois concluíram o cadastro no período. Trocar de dispositivo ou recusar a medição afeta a contagem.')
  const product=section('Contas da plataforma')
  tiles(product,[['Atletas',a.athletes],['Treinadores',a.trainers],['Assessorias',a.teams],['Novas contas no período',a.registrations],['Com sessão válida',a.sessions],['Sem sessão válida',Math.max(0,a.total-a.sessions)],['Total de contas',a.total],['Receita recorrente','—']])
  el(root,'p','Os totais atuais incluem todas as contas. Sessão válida indica acesso vigente, sem garantir atividade recente. Receita indisponível até a integração de cobranças.')
  const ai=section('Vito público e campanhas')
  tiles(ai,[['Conversas iniciadas',v.conversations||0],['Mensagens',v.messages||0],['Satisfação',pct(v['event:sim']||0,(v['event:sim']||0)+(v['event:nao']||0))],['Tempo médio interno',v.messages?num(v.ms/v.messages)+' ms':'—'],['Sem resposta',v.unanswered||0],['Cliques de cadastro',(v['event:inicio']||0)+(v['event:cadastro']||0)],['Tokens medidos',(v.input||0)+(v.output||0)],['Reserva de IA hoje',pct(budget,10000)]])
  const byPrefix=prefix=>stats.filter(r=>r.name.startsWith(prefix)).map(r=>({...r,name:r.name.slice(prefix.length)}))
  bars(ai,'Assuntos mais buscados',byPrefix('topic:'))
  bars(ai,'Visitas por campanha',byPrefix('campaign:'))
  el(root,'p','A reserva de hoje inclui prévias e produção, com teto de 80% da franquia diária. Plano gratuito, sem excedente pago. Campanhas são contagens agregadas de visitas autorizadas. Não há leitura de conversas.')
}
let sequence=0
async function load(){
  const run=++sequence
  $('status').textContent='Atualizando…'
  try{
    const r=await fetch('/api/admin/overview?days='+$('period').value,{cache:'no-store'})
    if(run!==sequence)return
    if(!r.ok){
      $('report').replaceChildren();$('controls').hidden=true;$('login').hidden=r.status!==401
      $('status').textContent=r.status===401?'Entre com a conta administrativa para continuar.':r.status===403?'Acesso restrito ao proprietário da Vetra.':'Não foi possível carregar os dados. Recarregue a página.'
      return
    }
    const data=await r.json()
    if(run!==sequence)return
    draw(data);$('controls').hidden=false;$('login').hidden=true
    $('status').textContent='Atualizado às '+new Date(data.updatedAt).toLocaleTimeString('pt-BR')+' · Dias em UTC · Atualização a cada minuto'
  }catch{$('status').textContent='Falha de conexão. Recarregue a página para tentar novamente.'}
}
$('period').onchange=load;$('refresh').onclick=load
document.addEventListener('visibilitychange',()=>{if(document.hidden){sequence++;$('report').replaceChildren()}else load()})
window.addEventListener('pagehide',()=>{sequence++;$('report').replaceChildren()})
window.addEventListener('pageshow',load)
setInterval(()=>{if(!document.hidden&&!$('controls').hidden)load()},60000)
