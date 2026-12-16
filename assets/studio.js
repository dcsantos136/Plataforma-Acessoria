import {studio,calendar,library,handle,icon} from './studio-views.js'
import {groups,detail,handleGroups} from './studio-groups.js'
import {wizard,stepAction,start} from './studio-wizard.js'
const $=q=>document.querySelector(q),root=$('#root'),dlg=$('#modal'),params=new URLSearchParams(location.search)
const e=v=>String(v??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]))
const b=(action,label,id='',cls='')=>`<button type="button" class="${cls}" data-action="${action}" data-id="${e(id)}">${label}</button>`
const field=(name,label,value='',type='text',extra='')=>`<label>${label}<input type="${type}" name="${name}" value="${e(value)}" ${extra}></label>`
const opt=(id,name,v)=>`<option value="${e(id)}" ${v===id?'selected':''}>${e(name)}</option>`
const pick=(name,label,items,v)=>`<label>${label}<select name="${name}">${items.map(x=>opt(x.id,x.name,v)).join('')}</select></label>`
const check=(name,id,label,on=false)=>`<label class="tick"><input type="checkbox" name="${name}" value="${e(id)}" ${on?'checked':''}>${e(label)}</label>`
const table=(heads,rows)=>`<div class="gridtable"><table><thead><tr>${heads.map(x=>'<th scope="col">'+e(x)+'</th>').join('')}</tr></thead><tbody>${rows.map(row=>'<tr>'+row.map((x,i)=>'<td data-l="'+e(heads[i])+'">'+x+'</td>').join('')+'</tr>').join('')}</tbody></table></div>`
const modes=Object.entries({'7':'Semanal','15':'A cada 15 dias',month:'Mensal',manual:'Manual',all:'Integral'}).map(([id,name])=>({id,name}))
const days=['Seg','Ter','Qua','Qui','Sex','Sáb','Dom']
const views={studio:'Training Studio',calendar:'Calendário',library:'Biblioteca modular',groups:'Turmas',detail:'Turma',wizard:'Prescrever',batch:'Publicação'}
const s={e,b,field,pick,check,table,modes,days,act,go,save,post,draw,modal,say,close:()=>dlg.close(),date:'',athleteId:params.get('athlete')||'',groupId:params.get('group')||'',tab:0,view:params.get('view')==='groups'?'groups':'studio',reload,submit,person,confirmChange}
let timer
function say(msg){
 if(dlg.open){$('#modal-alert').textContent=msg;return}
 clearTimeout(timer);$('#notice').textContent=msg;$('#notice').classList.add('visible')
 timer=setTimeout(()=>$('#notice').classList.remove('visible'),4800)
}
function modal(title,body){
 dlg.innerHTML=`<div class="bt"><h2 id="title">${e(title)}</h2><button type="button" aria-label="Fechar" data-action="close">×</button></div><div role="alert" id="modal-alert"></div>${body}`
 if(!dlg.open)dlg.showModal()
 dlg.scrollTop=0
}
function submit(id,fn){
 $('#'+id).onsubmit=async ev=>{
  ev.preventDefault()
  const button=ev.submitter
  if(button)button.disabled=true
  try{await fn(new FormData(ev.target))}catch(err){say(err.message)}
  finally{if(button)button.disabled=false}
 }
}
async function post(data){
 if(!navigator.onLine)throw Error('Sem conexão. Reconecte para tentar novamente.')
 const r=await fetch('/api/trainer/studio',{method:data?'POST':'GET',cache:'no-store',headers:{'Content-Type':'application/json'},body:data?JSON.stringify(data):undefined})
 const result=await r.json().catch(()=>null)
 if(!r.ok||!result)throw Error(result?.error||'Não consegui consultar o Studio. Tente novamente.')
 return result
}
async function reload(){
 const data=await post()
 Object.assign(s,data)
 s.date ||= s.today
 if(!s.groupId)s.groupId=s.groups.find(g=>!g.archived&&(!s.athleteId||g.athleteIds.includes(s.athleteId)))?.id||''
 draw()
}
async function save(data){
 const r=await post(data)
 if(data.action==='group'){s.groupId=r.id;if(s.view==='wizard')s.w.groupId=r.id}
 if(data.action==='template'){s.templateId=r.id;if(s.view==='wizard')s.w.templateId=r.id}
 dlg.close();await reload();say('Alterações salvas.')
 return r
}
function go(view){
 dlg.close();s.view=view;draw();scrollTo(0,0);$('#main-title').focus({preventScroll:true})
}
function draw(){
 s.group=s.groups.find(x=>x.id===s.groupId)
 s.template=s.templates.find(x=>x.id===s.templateId)
 const main={studio,calendar,library,groups,detail,wizard,batch}[s.view]
 const nav=['Início','Atletas','Treinos','Mensagens'].map((x,i)=>b(['home','athletes','studio','messages'][i],icon(['home','user','cal','chat'][i])+x,'',i===2?'on':'')).join('')
 const secondary=['studio','calendar','library','groups'].map((v,i)=>b(v,['Studio','Calendário','Biblioteca','Turmas'][i],'',s.view===v?'on':'')).join('')
 root.innerHTML=`<nav class="bar" aria-label="Training Studio">${secondary}</nav><div class="app"><aside class="rail"><div class="brand"><img alt="" src="/assets/icon-192.png">vetra</div><nav class="nav" aria-label="Principal">${nav}</nav><small>${e(s.userName)}<br>Treinador</small></aside><main class="wrap stack">
 <header class="bt"><div><div class="tag">Atletas / Turmas</div><h1 id="main-title" tabindex="-1">${e(s.view==='detail'?s.group?.name:views[s.view])}</h1></div><div class="tools">${b('vito','<img alt="" src="/assets/vito-chat.svg" width="30" height="30"> Vito','','vito')}<button data-action="theme" aria-label="Ativar tema ${document.body.classList.contains('light')?'escuro':'claro'}">${document.body.classList.contains('light')?'☾':'☀'}</button></div></header>
 ${['studio','calendar','library'].includes(s.view)?`<div class="bt">${pick('groupPicker','Turma',[{id:'',name:'Individual'},...s.groups.filter(g=>!g.archived)],s.groupId)}<div class="row">${b('new-group','+ Nova turma','','on')}${b('wizard','+ Prescrever','','primary')}</div></div>`:''}
 ${main(s)}
 ${s.view==='studio'?groups(s):''}
 <footer class="row">${b('calculator','Calculadora')}${b('legacy','Planos e treinos')}${b('athletes','Meus atletas')}${b('drafts','Rascunhos')}${b('reload','Atualizar')}</footer></main></div>`
}
function batch(){
 const plan=s.plans.find(x=>x.id===s.planId)
 if(!plan)return 'Nenhum lote selecionado.'
 const rows=s.sessions.filter(x=>x.planId===plan.id)
 return `<section class="card stack"><div class="tag">Publicação concluída</div><h2>${e(plan.name)}</h2><p>${rows.length} prescrições · ${rows.filter(x=>x.live).length} liberadas · ${rows.filter(x=>!x.live).length} reservadas</p><div class="row">${b('calendar','Abrir calendário','','primary')}${b('release','Liberar período',plan.id,'on')}</div>${sessionList(rows)}</section>`
}
const delivery={done:'Sincronizado',auth:'Autorização necessária',failed:'Falha de sincronização',review:'Revisão necessária',pending:'Aguardando sincronização',sending:'Em processamento',unsupported:'Dispositivo incompatível',closed:'Encerrado'}
function sessionList(rows){
 return table(['Data','Atleta','Treino','Ritmo','Publicação','Relógio'],rows.map(x=>{
 const a=s.athletes.find(a=>a.id===x.athleteId)
 const jobs=s.deliveries.filter(j=>j.id===x.id)
 return [e(x.date),e(a?.name),b('session',e(x.title),x.id),e(x.pace),x.live?'Liberada':'Reservada',jobs.map(j=>e(j.provider)+' · '+delivery[j.state]+(['failed','auth'].includes(j.state)?b('retry','Tentar novamente',x.id):'')).join('<br>')||(!x.live?'Reservada':!x.sync?'Não solicitado':a?.devices.length?'Incompatível':'Desconectado')]
 }))
}
function editGroup(g={},copy=false){
 const form=`<form class="stack" id="group-form"><div class="pair">
 ${field('name','Nome',copy?g.name+' · Cópia':g.name,'text','required maxlength="120"')}${field('goal','Objetivo esportivo',g.goal,'text','required')}
 ${field('description','Descrição',g.description)}${field('level','Nível recomendado',g.level)}
 ${field('km','Distância-alvo (km)',g.km,'number','min="0" step=".01"')}${field('color','Cor',g.color||'#1552e8','color')}
 ${pick('templateId','Ciclo',[{id:'',name:'Sem ciclo'},...s.templates.filter(t=>t.type==='cycle'&&!t.archived)],g.templateId)}
 ${pick('mode','Publicação',modes,g.mode||'15')}
 ${field('start','Início',g.start||s.today,'date')}${field('end','Conclusão prevista',g.end,'date')}
 ${field('race','Competição-alvo',g.race)}${field('raceDate','Data da competição',g.raceDate,'date')}</div>
 <fieldset><legend>Dias preferenciais</legend><div class="row">${days.map((d,i)=>check('days',i+1,d,g.days?.map(Number).includes(i+1))).join('')}</div></fieldset>
 <p>Responsável · ${e(s.userName)}</p><fieldset><legend>Auxiliares com leitura</legend>${s.trainers.filter(t=>t.id!==s.trainerId).map(t=>check('assistants',t.id,t.name,g.assistants?.includes(t.id))).join('')||'Sem outros treinadores'}</fieldset>
 <fieldset><legend>Atletas</legend>${s.athletes.map(a=>check('athleteIds',a.id,a.name,!copy&&g.athleteIds?.includes(a.id))).join('')||'Nenhum atleta vinculado.'}</fieldset>
 <button class="primary">Salvar turma</button></form>`
 modal(copy?'Duplicar turma':g.id?'Editar turma':'Nova turma',form)
 submit('group-form',async f=>{
  const ids=f.getAll('athleteIds')
  const item={...(copy?{}:g),...Object.fromEntries(f),days:f.getAll('days').map(Number),assistants:f.getAll('assistants'),athleteIds:ids,primaryIds:(g.primaryIds||[]).filter(id=>ids.includes(id))}
  if(item.end&&item.start>item.end)throw Error('A conclusão deve ocorrer após o início.')
  const added=ids.filter(id=>!g.athleteIds?.includes(id))
  if(added.length&&s.plans.some(p=>p.groupId===g.id&&p.end>=s.today))return join(added,g.id,item)
  await save({action:'group',item})
 })
}
function person(id){
 const a=s.athletes.find(x=>x.id===id)
 if(!a)return say('Atleta indisponível.')
 s.athleteId=id
 const links=s.memberships.filter(m=>m.athleteId===id)
 const title=i=>e(s.groups.find(g=>g.id===i)?.name)
 const fmt=n=>n?Math.floor(n/60)+':'+String(n%60).padStart(2,'0'):'—'
 modal(a.name,`<div class="stack"><p>${e(a.goal||'Sem objetivo informado')} · ${e(s.userName)}</p>
 <p>Disponibilidade · ${a.availability.map(i=>days[+i-1]).join(', ')||'Não informada'}<br>Relógios · ${e(a.devices.join(', ')||'Nenhum conectado')}</p>
 <p>Última avaliação · ${e(a.testDate||'Pendente')} · ${fmt(a.pace)}/km</p>
 ${table(['Zona','Ritmo / km'],a.zones.map(z=>[e(z.name),fmt(z.paceFastSecondsPerKm)+' – '+fmt(z.paceSlowSecondsPerKm)]))}
 <div class="row">${b('calculator','Avaliar',id,'on')}${b('apply-person','Prescrever','','primary')}${b('membership','Gerenciar turmas',id)}</div>
 <h3>Histórico</h3>${links.map(l=>'<div>'+title(l.groupId)+(l.primary?' · Principal':'')+' · '+e(l.joinedAt.slice(0,10))+' → '+e(l.leftAt?.slice(0,10)||'Atual')+'</div>').join('')||'Sem turma'}
 ${s.plans.filter(p=>p.athleteIds.includes(id)).map(p=>b('batch',e(p.name)+' · '+e(p.end),p.id)).join('')}</div>`)
}
function membership(id){
 const mine=s.groups.filter(g=>!g.readOnly&&!g.archived)
 const existing=mine.filter(g=>g.athleteIds.includes(id))
 modal('Gerenciar turmas',`<form class="stack" id="membership">${pick('target','Turma',mine,s.groupId)}${pick('source','Transferir de',[{id:'',name:'Manter outros vínculos'},...existing],'')}${check('main',1,'Tornar principal')}${check('remove',1,'Encerrar vínculo com a turma selecionada')}<button class="primary">Revisar vínculo</button></form>`)
 submit('membership',async f=>{
  const g=mine.find(g=>g.id===f.get('target'))
  if(!g)throw Error('Crie uma turma primeiro.')
  const item={...g,athleteIds:g.athleteIds.filter(x=>x!==id),primaryIds:g.primaryIds.filter(x=>x!==id)}
  if(!f.has('remove')){
   item.athleteIds.push(id)
   if(f.has('main'))item.primaryIds.push(id)
   if(f.get('source'))item.transferFrom={[id]:f.get('source')}
   if(!g.athleteIds.includes(id)&&s.plans.some(p=>p.groupId===g.id&&p.end>=s.today))return join([id],g.id,item)
  }
  if(confirm('Confirmar alteração em '+g.name+'? O histórico será preservado.'))await save({action:'group',item})
 })
}
function join(ids,gid,item){
 if(!ids)return editGroup(s.group)
 const p=s.plans.find(x=>x.groupId===gid&&x.end>=s.today)
 const current=Math.max(1,1+Math.floor((Date.parse(s.today)-Date.parse(p.start))/604800000))
 const choices=['Semana atual','Primeira semana individual','Semana escolhida','Outro ciclo','Somente vincular'].map((name,i)=>({id:String(i),name}))
 modal('Entrada no ciclo',`<form class="stack" id="entry"><p>${ids.length} participante(s) · ${e(p.name)} · semana ${current}</p>
 ${pick('choice','Ponto de entrada',[{id:'',name:'Selecione como entrar'},...choices],'')}
 ${field('week','Semana escolhida',current,'number','min="1"')}${pick('other','Outro ciclo',s.templates.filter(t=>t.type==='cycle'&&!t.archived),null)}
 <p>A associação mantém o histórico. A prescrição só será aplicada após revisão e publicação.</p>
 <button class="primary">Conferir impacto</button></form>`)
 submit('entry',async f=>{
  const choice=f.get('choice')
  if(!choice)throw Error('Escolha o ponto de entrada.')
  const data={groupId:gid,athleteIds:ids,templateId:choice==='3'?f.get('other'):p.templateId,weekOffset:choice==='0'?current-1:choice==='2'?+f.get('week')-1:0,start:choice==='0'&&p.start>s.today?p.start:s.today,mode:p.mode==='manual'?'15':p.mode}
  const result=choice==='4'?null:await post({...data,action:'entry-preview',groupId:gid})
  const impact=result?`${result.sessions.length} sessões · ${result.plans[0].start} a ${result.plans[0].end}. ${s.sessions.filter(x=>ids.includes(x.athleteId)&&x.date>=s.today).length} sessões existentes. ${s.athletes.filter(a=>ids.includes(a.id)&&!a.zones.length).length} sem zonas. ${result.sessions.filter(x=>x.issues.length).length} sessões com alertas. ${s.athletes.filter(a=>ids.includes(a.id)&&a.devices.some(d=>['garmin','zepp'].includes(d))).length} com Garmin ou Zepp.`:'Sem novos treinos ou envios.'
  if(!confirm(impact+' Confirmar vínculo?'))return
  await save({action:'group',item})
  if(result)start(s,data)
 })
}
function session(id){
 const x=s.sessions.find(x=>x.id===id)
 const related=s.sessions.filter(r=>r.planId===x.planId&&r.slot===x.slot)
 const a=s.athletes.find(a=>a.id===x.athleteId)
 modal(x.title,`<div class="stack"><p>${e(a?.name)} · ${e(x.date)} · v${x.version}</p><p>${e(x.prescription)}</p>
 <details><summary>Participantes e sincronização</summary>${sessionList(related)}</details>
 ${x.locked||x.date<s.today?'<p>Registro protegido.</p>':`<form id="edit-session" class="stack">
 ${field('date','Data',x.date,'date','required')}${field('title','Título',x.title)}
 <div class="pair">${field('km','Distância (km)',x.km,'number','min="0" step=".01"')}${field('minutes','Minutos fixos',x.fixedMinutes,'number','min="0"')}</div>${field('zone','Zona',x.zone)}
 ${pick('scope','Alcance',[{id:'one',name:'Somente este atleta'},{id:'group',name:'Sessão da turma'},{id:'selected',name:'Selecionados'},{id:'future',name:'Futuras elegíveis do plano'}],'one')}
 <details><summary>Selecionar atletas</summary>${related.map(r=>check('ids',r.athleteId,s.athletes.find(a=>a.id===r.athleteId)?.name)).join('')}</details>
 ${check('copy',1,'Duplicar como reserva')}<button class="primary">Ver impacto</button></form>`}</div>`)
 if($('#edit-session'))submit('edit-session',f=>{
  const d={action:'edit',id,version:x.version,date:f.get('date'),scope:f.get('scope'),duplicate:f.has('copy'),athleteIds:f.getAll('ids')}
  for(const [k,v] of Object.entries({km:x.km,minutes:x.fixedMinutes,zone:x.zone,title:x.title}))if(f.get(k)!==String(v??''))d[k]=f.get(k)
  return confirmChange(d)
 })
}
async function confirmChange(d){
 const {sessions:rows}=await post(d)
 if(!rows.length)return modal('Revisão','<p>Nenhuma sessão elegível para esta alteração.</p>')
 modal('Confirmar impacto',`<form class="stack" id="impact"><p>${rows.length} sessões · ${rows.filter(x=>x.live).length} liberadas após a alteração · ${rows.filter(x=>x.sync).length} com envio solicitado.</p>
 ${table(['Atleta','Data','Antes','Depois','Alertas'],rows.map(x=>[e(s.athletes.find(a=>a.id===x.athleteId)?.name),e(x.date),e(x.previousPace||s.sessions.find(o=>o.id===x.id)?.pace||'—'),e(x.pace||'—'),e(x.issues.join(', '))]))}
 ${rows.some(x=>x.issues.length)?check('accept',1,'Revisei as exceções indicadas'):''}
 <button class="primary" ${rows.some(x=>x.blocked)?'disabled':''}>Confirmar alterações</button></form>`)
 submit('impact',async f=>{await post({...d,acceptConflicts:f.has('accept'),confirmed:true});dlg.close();await reload();say('Atualização concluída.')})
}
async function vito(){
 if(!s.group)return say('Selecione uma turma para consultar o Vito.')
 const from=s.date.slice(0,7)+'-01',to=new Date(Date.UTC(+from.slice(0,4),+from.slice(5,7),0)).toISOString().slice(0,10)
 modal('✨ Vito · '+s.group.name,`<form class="stack" id="insight"><div class="pair">${field('from','De',from,'date','required')}${field('to','Até',to,'date','required')}</div>
 ${pick('athleteId','Consultar',[{id:'',name:'Turma inteira'},...s.athletes.filter(a=>s.group.athleteIds.includes(a.id))],s.athleteId)}
 ${pick('query','Pergunta',['Como está a consistência?','Quem não realizou os treinos?','Há avaliações pendentes?','Qual foi a distância registrada?','Onde há conflitos?'].map((name,i)=>({name,id:String(i)})),'0')}
 <button class="primary">Consultar indicadores</button><div id="answer" class="stack" role="status"></div></form>`)
 submit('insight',async f=>{
  const r=await post({action:'vito',groupId:s.groupId,...Object.fromEntries(f)})
  const m=r.metrics
  const fields=['completed','missed','assessment','km','conflicts']
  $('#answer').innerHTML=`<h3>📊 ${e(f.get('from'))} a ${e(f.get('to'))}</h3><p>${e(r.summary)}</p><p>Conclusão · ${m.completion??'—'}% · ${m.missed} não realizados · ${m.unrecorded} sem registro · ${m.km??'—'} km</p>${table(['Atleta','Resultado'],r.rows.map(row=>[e(row.name),e(row[fields[+f.get('query')]]??'—')]))}`
 })
}
async function act(action,id=''){
 if(action==='close')return dlg.close()
 if(action==='theme'){
  const light=document.body.classList.toggle('light')
  localStorage.setItem('vetra-studio-theme',light?'light':'dark')
  return draw()
 }
 const routes={home:'dashboard',athletes:'athletes',messages:'conversations',legacy:'workouts',calculator:'calculator'+(id?'?athlete='+encodeURIComponent(id):'')}
 if(Object.hasOwn(routes,action)){
  const url='/app#'+routes[action]
  if(location.hostname==='127.0.0.1'&&location.port==='8127')return say('A prévia isolada mantém o app e as contas externas desconectados.')
  if(action==='calculator')window.open(url,'_blank','noopener')
  else location.href=url
  return
 }
 if(action==='reload')return reload()
 if(action==='select'||action==='detail'){
  s.groupId=id;s.studioSlot=0;s.athleteId='';s.tab=0
  s.templateId=s.groups.find(g=>g.id===id)?.templateId||''
  return action==='detail'?go(action):draw()
 }
 if(action==='batch'){s.planId=id;return go('batch')}
 if(['studio','calendar','groups','library'].includes(action))return go(action)
 if(action==='new-group')return editGroup()
 const g=s.groups.find(g=>g.id===id)||s.group
 if(action==='edit-group'||action==='duplicate-group')return editGroup(g,action==='duplicate-group')
 if(action==='archive-group'&&confirm(g.archived?'Reativar turma?':'Arquivar turma sem excluir o histórico?'))return save({action:'group',item:{...g,archived:!g.archived}})
 if(action==='join')return join()
 if(action==='person')return person(id)
 if(action==='membership')return membership(id)
 if(action==='vito')return vito()
 if(action==='session')return session(id)
 if(action==='zones')return confirmChange({action:'zones',groupId:s.groupId,athleteIds:id&&s.athletes.some(a=>a.id===id)?[id]:s.group.athleteIds})
 if(action==='release'){
   const plan=s.plans.find(p=>p.id===id)
   modal('Liberar próximo período',`<form id="release" class="stack">${field('until','Liberar até',plan.end,'date','required')}<button class="primary">Revisar</button></form>`)
   return submit('release',f=>confirmChange({action:'release',planId:id,until:f.get('until')}))
 }
 if(action==='retry'){await post({action:'retry',id});return reload()}
 if(await stepAction(action,id,s))return
 if(await handleGroups(action,id,s))return
 await handle(action,id,s)
}
document.addEventListener('click',async ev=>{
 const btn=ev.target.closest('[data-action]')
 if(!btn||btn.disabled)return
 btn.disabled=true
 try{await act(btn.dataset.action,btn.dataset.id)}catch(error){say(error.message)}finally{btn.disabled=false}
})
document.addEventListener('change',ev=>{if(ev.target.name==='groupPicker')act('select',ev.target.value)})
async function boot(){
 try{
  document.body.classList.toggle('light',localStorage.getItem('vetra-studio-theme')==='light')
  await reload()
  if(s.athleteId)person(s.athleteId)
 }catch(err){
  root.innerHTML='<main class="wrap stack"><h1>Training Studio</h1><p role="alert">'+e(err.message)+'</p><button id="again">Tentar novamente</button><a href="/app">Voltar à Vetra</a></main>'
  $('#again').onclick=boot
 }
}
boot()
