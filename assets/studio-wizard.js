const labels=['Turma','Metodologia','Atletas','Individualização','Calendário','Revisão']
const available=s=>s.groups.filter(g=>!g.archived&&!g.readOnly)
const members=(s,g)=>s.athletes.filter(a=>!g||g.athleteIds.includes(a.id))
export function start(s,data={}){
 const monday=new Date(s.today+'T00:00Z')
 monday.setUTCDate(monday.getUTCDate()+(8-monday.getUTCDay())%7)
 const g=available(s).find(x=>x.id===s.groupId)
 s.w={step:0,key:crypto.randomUUID(),start:monday.toISOString().slice(0,10),mode:g?.mode||'15',groupId:g?.id||'',templateId:s.templateId||g?.templateId||'',athleteIds:g?.athleteIds||[],overrides:{},...data}
 s.preview=null
 s.go('wizard')
}
function read(s){
 const w=s.w,f=new FormData(document.querySelector('#steps'))
 if(w.step===0){
  const id=f.get('group')
  if(id!==w.groupId){w.groupId=id;w.mode=available(s).find(g=>g.id===id)?.mode||'15';w.athleteIds=available(s).find(g=>g.id===id)?.athleteIds||[];w.overrides={}}
 }
 if(w.step===1){
  w.templateId=f.get('template')
  w.templateVersion=s.templates.find(t=>t.id===w.templateId)?.version
  w.weekOffset=Number(f.get('week'))-1
 }
 if(w.step===2)w.athleteIds=f.getAll('people').filter(Boolean)
 if(w.step===4)Object.assign(w,{start:f.get('start'),mode:f.get('mode'),until:f.get('until'),automatic:f.has('auto'),sync:f.has('sync')})
}
const preview=async s=>{s.preview=await s.post({...s.w,action:'preview'})}
export function wizard(s){
 const {w,e,b,pick,check,field,table}=s
 const g=available(s).find(x=>x.id===w.groupId)
 const people=members(s,g), models=s.templates.filter(t=>!t.archived)
 const t=models.find(t=>t.id===w.templateId)
 const rows=s.preview?.sessions||[],plan=s.preview?.plans[0]
 const selected=people.filter(a=>w.athleteIds.includes(a.id))
 const blocked=rows.filter(x=>x.blocked).length
 const conflicts=rows.filter(x=>x.issues.length).length
 const contents=[
 ()=>pick('group','Para quem?',[{id:'',name:'Individual'},...available(s)],w.groupId)+b('new-group','+ Nova turma'),
 ()=>pick('template','Modelo da biblioteca',models.map(m=>({id:m.id,name:m.name+' · v'+m.version})),w.templateId)+field('week','Começar na semana',1+(w.weekOffset||0),'number','min="1" max="104" required')+b('new-template','+ Criar do zero'),
 ()=>g?b('all-people','Selecionar todos')+people.map(a=>check('people',a.id,a.name+' · '+(a.zones.length?'Zonas disponíveis':'Sem zonas'),w.athleteIds.includes(a.id))).join('')||'Adicione atletas à turma.':pick('people','Atleta',people,w.athleteIds[0]||s.athleteId),
 ()=>table(['Atleta','Sessões','Volume','Ritmos','Atenção','Ajustes'],selected.map(a=>{
 const r=rows.filter(x=>x.athleteId===a.id)
 return [e(a.name),r.length,r.reduce((n,x)=>n+x.km,0).toFixed(1)+' km · '+r.reduce((n,x)=>n+x.minutes,0)+' min',e([...new Set(r.map(x=>x.zone+' '+x.pace))].join(' · ')),e([...new Set(r.flatMap(x=>x.issues))].join(', ')||'OK'),b('override','Ajustar',a.id)+b('calculator','Avaliar',a.id)]
 })),
 ()=>'<div class="pair">'+field('start','Início do ciclo',w.start,'date','required min="'+s.today+'"')+pick('mode','Liberação',s.modes,w.mode)+field('until','Liberar até (manual)',w.until,'date')+'</div>'+check('auto','1','Liberar automaticamente por período semanal, quinzenal ou mensal',w.automatic)+check('sync','1','Enviar sessões liberadas aos dispositivos Garmin e Zepp conectados',w.sync)+b('recalculate','Atualizar calendário')+schedule(),
 ()=>'<p>'+e(g?.name||'Individual')+' · '+e(t?.name)+' · v'+e(w.templateVersion)+' · '+selected.length+' atleta(s)</p><p>'+e(plan?.start)+' a '+e(plan?.end)+' · Liberar até '+e(plan?.until)+' · '+(plan?.automatic?'Automático':'Sem avanço automático')+'</p><p>'+rows.filter(x=>x.live).length+' liberadas de '+rows.length+' · '+conflicts+' com alertas · '+blocked+' bloqueadas</p><p>'+e(selected.map(a=>a.name+' · '+(w.sync?a.devices.join(', ')||'Sem dispositivo':'Sem envio')).join(' | '))+'</p>'+schedule()+(blocked?'<p role="alert">Corrija os bloqueios antes de publicar.</p>':check('review','1','Revisei as sessões, datas, alertas e envios e confirmo a publicação.'))
 ]
 function schedule(){return table(['Data','Atleta','Treino','Meta','Liberação','Alertas'],[...rows].sort((x,y)=>x.date.localeCompare(y.date)).map(x=>[e(x.date),e(people.find(a=>a.id===x.athleteId)?.name),e(x.title),e([x.km&&x.km+' km',x.minutes&&x.minutes+' min',x.zone,x.pace].filter(Boolean).join(' · ')),x.live?'Liberar':'Reservar',e(x.issues.join(', ')||'—')]))}
 return '<div class="steps">'+labels.map((l,i)=>'<span class="'+(i===w.step?'current':'')+'">'+(i+1)+' '+l+'</span>').join('')+'</div><form id="steps" class="card stack"><h2>'+labels[w.step]+'</h2>'+contents[w.step]()+'<div class="row">'+b('prev','Voltar')+b('draft','Salvar rascunho')+(w.step<5?b('next','Continuar →','','primary'):'<button type="button" data-action="publish" class="primary" disabled>Publicar</button>')+'</div></form>'
}
document.addEventListener('change',ev=>{
 if(ev.target.matches('#steps [name=review]'))document.querySelector('#steps [data-action=publish]').disabled=!ev.target.checked
})
export async function stepAction(action,id,s){
 const {w,b,e,field}=s
 if(['apply','wizard','apply-person'].includes(action)){
  start(s,{templateId:(action!=='wizard'&&id)||s.templateId||s.group?.templateId||'',...(action==='apply-person'?{groupId:'',athleteIds:s.athleteId?[s.athleteId]:[]}: {})})
 }else if(action==='drafts'){
  s.modal('Rascunhos',s.drafts.filter(d=>!d.archived).map(d=>b('resume',e(d.name),d.id)).join('')||'Nenhum rascunho salvo.')
 }else if(action==='resume'){
  start(s,{...s.drafts.find(d=>d.id===id),step:0})
 }else if(action==='all-people'){
  document.querySelectorAll('#steps [name=people]').forEach(x=>x.checked=true)
 }else if(action==='override'){
  const o=w.overrides[id]||{}
  s.modal('Ajustar todas as sessões deste atleta','<form class="stack" id="adjust"><p>Deixe em branco para herdar o modelo.</p>'+field('zone','Zona',o.zone)+field('km','Distância em km',o.km,'number','min="0.01" step="0.01"')+field('minutes','Duração em minutos',o.minutes,'number','min="1"')+'<button>Atualizar prévia</button></form>')
  s.submit('adjust',async f=>{
   const old=w.overrides[id]
   w.overrides[id]=Object.fromEntries([...f].filter(([,v])=>v))
   try{await preview(s)}catch(err){w.overrides[id]=old;throw err}
   s.close();s.draw()
  })
 }else if(['next','prev','draft','publish','recalculate'].includes(action)){
  read(s)
  if(action==='draft'){
   const r=await s.post({action:'draft',item:{...w,name:(s.templates.find(t=>t.id===w.templateId)?.name||'Prescrição')+' · '+w.start}})
   Object.assign(w,{id:r.id,version:r.version})
   await s.reload();s.say('Rascunho salvo.')
  }else if(action==='prev'){
   if(!w.step)s.go('studio')
   else{w.step--;s.draw()}
  }else if(action==='publish'){
   if(!document.querySelector('#steps [name=review]')?.checked)throw Error('Confirme a revisão.')
   const r=await s.post({...w,action:'publish',review:s.preview.review,confirmed:true,acceptConflicts:true})
   s.planId=r.plans[0].id;s.groupId=w.groupId;s.date=w.start
   if(w.id)await s.post({action:'draft',item:{...w,archived:true}}).catch(()=>s.say('Publicação concluída. Rascunho mantido.'))
   await s.reload();s.go('batch')
  }else{
   if(!document.querySelector('#steps').reportValidity())return true
   if(w.step===1&&!w.templateId)throw Error('Crie ou selecione um modelo.')
   if(w.step>=2)await preview(s)
   if(action==='next')w.step++
   s.go('wizard')
  }
 }else return false
 return true
}
