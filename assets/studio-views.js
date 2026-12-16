const paths={home:'M3 10L12 3L21 10V21H15V14H9V21H3Z',run:'M3 16L8 16L11 11L14 14L14 21M5 10L8 6L13 7L16 10H21M14 3a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0 -3 0',chart:'M4 19V13M11 19V8M18 19V4',cal:'M3 5H21V21H3ZM7 3V7M17 3V7M3 10H21M8 15L11 18L16 13',more:'M4 6H20M4 12H20M4 18H20',bell:'M5 15V10A7 7 0 0 1 19 10V15L21 18H3ZM10 21H14',user:'M8 7a4 4 0 1 0 8 0a4 4 0 1 0 -8 0M4 21a8 7 0 0 1 16 0',chat:'M3 4H21V17H9L3 21ZM8 9H16M8 13H13',star:'M12 2L15 9L22 10L17 15L18 22L12 18L6 22L7 15L2 10L9 9Z',clock:'M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0M12 6V12L16 14',search:'M3 10a7 7 0 1 0 14 0a7 7 0 1 0 -14 0M15 15L21 21'};
export const icon=k=>`<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[k]}"/></svg>`;

const esc = v => String(v ?? '').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]))
const btn = (action,label,cls='',id='')=>`<button type="button" class="${cls}" data-action="${action}" data-id="${esc(id)}">${label}</button>`
const line = (name,value)=>`<div class="bt line">${name}${value}</div>`
const opts = (list,selected)=>list.map(([id,label])=>`<option value="${esc(id)}" ${String(id)===String(selected)?'selected':''}>${esc(label)}</option>`).join('')
const days=['Seg','Ter','Qua','Qui','Sex','Sáb','Dom']
const types={workout:'Treino',week:'Semana',cycle:'Ciclo',test:'Teste'}
const iso=date=>date.toISOString().slice(0,10)
const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'}).format(new Date())
const shift=(day,n)=>iso(new Date(Date.parse(day)+86400000*n))
const dow=date=>(new Date(date).getUTCDay()+6)%7
const fmt=date=>date?String(date).slice(5,10).split('-').reverse().join('/'):'—'
const time=sec=>sec>0?`${Math.floor(sec/60)}:${String(Math.round(sec%60)).padStart(2,'0')}`:''
const members=s=>s.athletes.filter(a=>s.group?.athleteIds.includes(a.id))
const plans=s=>s.plans.filter(p=>p.groupId===s.groupId)
const sessions=s=>{
  const ids=new Set(plans(s).map(p=>p.id))
  return s.sessions.filter(x=>x.groupId===s.groupId||ids.has(x.planId)).sort((a,b)=>a.date.localeCompare(b.date))
}
function expand(s,t,week=1,phase='',depth=0){
  if(!t||depth>2)return []
  if(['workout','test'].includes(t.type))return [{...t,week,phase}]
  return (t.items||[]).flatMap(item=>expand(s,item.template||s.templates.find(x=>x.id===item.templateId),t.type==='cycle'?item.week:week,item.phase||phase,depth+1).map(x=>({...x,day:t.type==='week'?item.day:x.day})))
}
function block(s){
  const plan=plans(s).filter(p=>p.end>=today()).sort((a,b)=>a.start.localeCompare(b.start))[0]||plans(s).at(-1)
  const model=s.templates.find(t=>t.id===(plan?.templateId||s.group?.templateId))||s.template
  const start=plan?.start||s.group?.start
  const all=expand(s,model)
  const weeks=new Map()
  for(const row of all){
    const w=weeks.get(row.week)||{minutes:0,km:0,n:0,phase:row.phase}
    w.minutes+=Number(row.minutes||0)
    w.km+=Number(row.km||0)
    w.n++
    weeks.set(row.week,w)
  }
  const unit=all.every(x=>x.km>0)?'km':all.every(x=>x.minutes>0)?'minutes':'n'
  const max=Math.max(1,...[...weeks.values()].map(w=>w[unit]))
  const current=start?Math.floor((Date.parse(today())-Date.parse(start))/604800000)+1:null
  const next=plan?.until&&plan.until<plan.end?shift(plan.until,1):null
  return `<h2>${esc(model?.name||'Sem metodologia')}</h2>${weeks.size?`<small>${start?`${fmt(start)} – ${fmt(plan?.end||s.group?.end||shift(start,7*weeks.size-1))} · `:''}${weeks.has(current)?`Semana ${current} de ${weeks.size}`:weeks.size+' sem.'}</small><div class="stack cycle-bars">${[...weeks].sort(([a],[b])=>a-b).map(([i,w])=>`<div class="bt"><small>S${i}${start?' · '+fmt(shift(start,(i-1)*7)):''}</small><div class="track" style="flex:1"><i style="width:${100*w[unit]/max}%;background:${current===i?'#55e9bb':'#498eff'}"></i></div><small>${esc(w.phase)} ${+w[unit].toFixed(1)}</small></div>`).join('')}<small>Modelo · ${unit==='n'?'sessões':unit==='km'?'km':'minutos'} por semana${next?' · Próxima janela '+fmt(next):''}</small></div>`:'<p>Escolha um modelo na biblioteca para estruturar o planejamento.</p>'}`
}
export function studio(s){
  bind(s)
  const groups=s.groups.filter(g=>!g.archived)
  const model=s.templates.find(t=>t.id===s.group?.templateId)||s.template
  const rows=expand(s,model)
  const choices=rows.length?rows:sessions(s).filter((x,i,all)=>all.findIndex(y=>x.date===y.date&&x.title===y.title)===i)
  const session=choices[s.studioSlot]||choices[0]
  const zone=session?.zone
  const roster=members(s)
  return `<div class="studio">
    <section class="card stack"><div class="tag">01 / Para quem</div>
      ${groups.length>4?`<input type="search" aria-label="Buscar turma no Studio" placeholder="Buscar turma" data-studio-search value="${esc(s.studioSearch)}">`:''}
      <div class="stack studio-list">${groups.map(g=>btn('select',`<i class="dot" style="background:${/^#[a-f0-9]{6}$/i.test(g.color)?g.color:'var(--a)'}"></i>${esc(g.name)}<small>${g.athleteIds.length} atletas · ${esc(g.goal)}</small>`,'mini '+(s.groupId===g.id?'on':''),g.id)).join('')||`<p>Crie uma turma para reunir atletas.</p>${btn('new-group','+ Nova turma','on')}`}</div>
    </section>
    <section class="card stack"><div class="tag">02 / Estrutura</div>${block(s)}
      ${s.group?btn('edit-group','Configurar ciclo →','on',s.groupId):''}
      <div class="row">${btn('library','Biblioteca')+btn('calendar','Calendário')}</div>
    </section>
    <section class="card stack"><div class="tag">03 / Ritmos individuais</div>
      ${session?`<h3>${esc([session.km?session.km+' km':session.minutes?session.minutes+' min':'',zone&&'em '+zone].filter(Boolean).join(' ')||session.name||session.title)}</h3>${choices.length>1?`<select aria-label="Sessão para individualizar" data-studio-slot>${opts(choices.map((x,i)=>[i,(x.week?'S'+x.week:fmt(x.date))+' · '+(x.name||x.title)]),s.studioSlot)}</select>`:''}`:'<p>Escolha uma sessão para consultar os ritmos.</p>'}
      <div class="studio-list">${roster.map(a=>{
        const z=a.zones?.find(z=>z.name===zone)
        const slow=time(z?.paceSlowSecondsPerKm),fast=time(z?.paceFastSecondsPerKm)
        const issue=session?.issues?.length&&session.athleteId===a.id?session.issues.join(' · '):''
        const pace=zone?(fast?(zone==='Z5'?'&lt; '+fast:fast+(slow?'–'+slow:''))+'/km':'Sem '+esc(zone)):'—'
        return line(btn('person',esc(a.name),'',a.id),`<b class="${zone&&!fast?'warn':'ok'}">${pace}</b>${issue?`<small class="warn">${esc(issue)}</small>`:''}`)
      }).join('')||'<p>Adicione integrantes para revisar os ritmos.</p>'}</div>
      ${btn('wizard','Revisar e publicar →','primary')}
    </section>
  </div>`
}
const views={day:'Dia',week:'Semana',month:'Mês',cycle:'Ciclo'}
const calDate=s=>s.date||s.group?.start||today()
export function calendar(s){
  bind(s)
  const day=calDate(s), view=s.calendarMode||'week'
  const all=sessions(s).filter(x=>!s.athleteId||x.athleteId===s.athleteId)
  let start=day,end=day
  if(view==='week'){start=shift(day,-dow(day));end=shift(start,6)}
  if(view==='month'){start=day.slice(0,8)+'01';end=shift(shift(start,32).slice(0,8)+'01',-1)}
  if(view==='cycle'){start=all[0]?.date||s.group?.start||day;end=all.at(-1)?.date||s.group?.end||day}
  const race=s.group?.raceDate
  const selected=all.filter(x=>x.date>=start&&x.date<=end)
  const label=x=>[x.title,x.zone,x.km&&x.km+' km',x.minutes&&x.minutes+' min'].filter(Boolean).join(' · ')
  const grouped=new Map()
  for(const x of selected){
    const k=JSON.stringify([x.date,x.planId,label(x),x.live,x.status])
    if(!grouped.has(k))grouped.set(k,[])
    grouped.get(k).push(x)
  }
  const dates=new Set(all.map(x=>x.date))
  const grid=['week','month'].includes(view)?`<div class="week">${'<span></span>'.repeat(dow(start))}${Array.from({length:Number(end.slice(-2))-Number(start.slice(-2))+1>0&&view==='month'?Number(end.slice(-2)):7},(_,i)=>{
    const date=shift(start,i)
    const preferred=s.group?.days?.map(Number).includes(dow(date)+1)
    return btn('cal-day',`<small>${days[dow(date)]}</small><strong>${date.slice(-2)}</strong>${dates.has(date)||race===date?'<i></i>':'·'}`,preferred?'active':'',date)
  }).join('')}</div><small>Azul · dias preferenciais da turma. Ponto · sessão ou competição.</small>`:''
  return `<div class="cols"><section class="card stack">
    <div class="switch">${Object.entries(views).map(([id,name])=>btn('cal-view',name,id===view?'on':'',id)).join('')}</div>
    <div class="pair">
      <label>Atleta<select data-cal-athlete>${opts([['','Toda a turma'],...s.athletes.filter(a=>!s.group||s.group.athleteIds.includes(a.id)||sessions(s).some(x=>x.athleteId===a.id)).map(a=>[a.id,a.name])],s.athleteId)}</select></label>
      <label>Data<input type="date" data-cal-date value="${esc(day)}"></label>
    </div>
    <div class="bt">${view!=='cycle'?'<button class="on" data-action="cal-prev" aria-label="Período anterior">←</button>':''}<b>${fmt(start)}${start!==end?' — '+fmt(end):''} · ${end.slice(0,4)}</b>${view!=='cycle'?'<button class="on" data-action="cal-next" aria-label="Próximo período">→</button>':''}</div>${grid}
    ${race>=start&&race<=end?`<p>${fmt(race)} · Competição · ${esc(s.group.race||s.group.competition)}</p>`:''}
    <div class="studio-list">${[...grouped.values()].map(items=>{
      const x=items[0]
      const info=`<b>${fmt(x.date)} · ${esc(label(x))}</b><br><small>${x.live?'Publicado':'Reservado'} · ${esc(x.status)}${items.some(v=>v.issues?.length)?' · Revisar pendências':''}</small>`
      if(items.length===1)return line(info,btn('session',esc(s.athletes.find(a=>a.id===x.athleteId)?.name||'Ver sessão'),'on',x.id))
      return `<details class="line"><summary>${info} · ${items.length} atletas</summary>${items.map(y=>line(esc(s.athletes.find(a=>a.id===y.athleteId)?.name),btn('session','Detalhes','on',y.id))).join('')}</details>`
    }).join('')||'<p>Sem sessões neste intervalo.</p>'}</div>
    ${btn('wizard','Prescrever para turma →','primary')}</section>
    <section class="card hero stack"><div class="tag">Planejamento · ${esc(s.group?.name||'Individual')}</div>${block(s)}
      ${btn('studio','Abrir planejamento','primary')}</section></div>`
}
const kindIndex=t=>Object.keys(types).indexOf(t.type)
export function library(s){
  bind(s)
  const state=s.libraryState||{}
  const active=s.templates.filter(t=>state.status==='archived'?t.archived:!t.archived&&(state.status!=='favorite'||t.favorite))
    .filter(t=>(!state.type||state.type===t.type)&&[t.name,t.goal,t.modality].join(' ').toLowerCase().includes((state.search||'').toLowerCase()))
    .sort((a,b)=>kindIndex(a)-kindIndex(b))
  const t=active.find(t=>t.id===s.templateId)||active[0]
  return `<div class="cols"><section class="card stack">
    <div class="bt"><h2>Biblioteca</h2><small>${active.length} modelos</small>${btn('new-template','+ Novo modelo','on')}</div>
    <div class="row"><input aria-label="Pesquisar modelos" type="search" data-lib="search" value="${esc(state.search)}" placeholder="Pesquisar modelos">
    <select aria-label="Tipo de modelo" data-lib="type">${opts([['','Todos os tipos'],...Object.entries(types)],state.type)}</select>
    <select aria-label="Mostrar modelos" data-lib="status">${opts([['','Ativos'],['favorite','Favoritos'],['archived','Arquivados']],state.status)}</select></div>
    <div class="pair">${active.map(x=>btn('lib-book',`<small>${x.favorite?'★ ':''}${types[x.type]} · v${x.version}</small>${icon(['run','cal','chart','clock'][kindIndex(x)])}<b>${esc(x.name)}</b>`,'book k'+kindIndex(x)+(x===t?' chosen':''),x.id)).join('')}</div>
    ${active.length?'':`<div class="empty">${s.templates.length?'Nenhum modelo encontrado. Altere os filtros.':'Crie um treino ou teste para começar sua biblioteca.'}</div>`}
    </section><section class="card stack"><div class="tag">Modelo selecionado</div>
    ${t?`<h2>${esc(t.name)}</h2><p>${esc(t.goal)} · ${esc(t.modality)} · ${esc(t.level)}</p>
    <div class="studio-list">${expand(s,t).map(x=>line(`<b>${esc(x.name)}</b>`, `<small>${x.day?'S'+x.week+' · '+days[x.day-1]+' · ':''}${esc([x.km&&x.km+' km',x.minutes&&x.minutes+' min',x.zone].filter(Boolean).join(' · '))}</small>`)).join('')}</div>
    <details><summary>Estrutura e orientações</summary>${expand(s,t).map(x=>`<p>${esc([x.name,x.intensity,x.warmup,x.repeat&&x.repeat+'×',x.blocks,x.recovery,x.cooldown,x.notes].filter(Boolean).join(' · '))}</p>`).join('')}</details>
    ${t.archived?'':`<div class="empty">Destino · ${esc(s.group?.name||'Individual')}<br>${members(s).length} atletas na turma</div>${s.group?btn('apply','Aplicar à turma →','primary',t.id):''}${btn('apply-person','Aplicar a um atleta','on',t.id)}`}
    <div class="row">${btn('lib-edit','Editar','',t.id)+btn('lib-copy','Duplicar','',t.id)+btn('lib-star',t.favorite?'★ Remover favorito':'☆ Favoritar','',t.id)+btn('lib-archive',t.archived?'Reativar':'Arquivar','',t.id)}</div>`:'<p>Escolha um modelo para revisar os detalhes.</p>'}</section></div>`
}
const formModels=new WeakMap()
function childRow(s,type,item={}){
  const week=type==='week'
  const options=s.templates.filter(t=>!t.archived&&(week?['test','workout'].includes(t.type):t.type==='week'))
  if(item.template&&!options.some(t=>t.id===item.template.id&&t.version===item.template.version))options.unshift(item.template)
  return `<div class="bt structure-row">
    ${week?`<label>Dia<select data-day>${opts(days.map((d,i)=>[i+1,d]),item.day)}</select></label>`:`<label>Fase<input data-phase maxlength="80" placeholder="Fase" value="${esc(item.phase)}"></label>`}
    <label>${week?'Sessão':'Semana'}<select required data-child><option value="">Selecionar</option>${opts(options.map(t=>[t.id+'@'+t.version,t.name+' · v'+t.version]),item.templateId+'@'+item.version)}</select></label>
    <button type="button" data-row-remove>Remover</button></div>`
}
function editor(s,t={},copy=false){
  const field=(key,label,num=false,required=false)=>`<label>${label}<input name="${key}" ${num?'type="number" min="0.01" max="10000" step="0.01"':'maxlength="160"'} ${required?'required':''} value="${esc(copy&&key==='name'?t.name+' · cópia':t[key]??(key==='modality'?'Corrida':''))}"></label>`
  const type=t.type||s.libraryState?.type||'workout'
  s.modal(copy?'Duplicar modelo':t.id?'Editar modelo':'Novo modelo',`<form class="stack" id="studio-model">
    <div class="pair"><label>Tipo<select name="type" ${t.id?'disabled':''}>${opts(Object.entries(types),type)}</select></label>
    ${field('name','Nome',false,true)+field('goal','Objetivo')+field('modality','Modalidade',false,true)+field('level','Nível recomendado')}</div>
    <div data-structure></div><p role="alert" class="warn"></p><button class="primary">Salvar modelo</button>
  </form>`)
  const form=document.querySelector('#studio-model')
  const section=form.querySelector('[data-structure]')
  function update(){
    const kind=form.elements.type.value
    if(kind==='week'||kind==='cycle'){
      const items=kind===t.type&&t.items?.length?t.items:[{}]
      section.innerHTML=`<p>${kind==='week'?'Escolha um treino ou teste para cada dia.':'Cada linha representa a próxima semana do ciclo, na ordem de aplicação.'}</p><div class="stack" data-rows>${items.map(x=>childRow(s,kind,x)).join('')}</div><button type="button" class="on" data-row-add>+ ${kind==='week'?'Sessão':'Semana'}</button>`
      section.querySelector('[data-row-add]').onclick=()=>{
        const rows=section.querySelector('[data-rows]')
        const last=rows.lastElementChild?.querySelector('[data-child]')?.value
        const item=s.templates.find(x=>x.id+'@'+x.version===last)
        rows.insertAdjacentHTML('beforeend',childRow(s,kind,item?{templateId:item.id,version:item.version}:{}))
        rows.lastElementChild.querySelector('input,select').focus()
      }
    } else section.innerHTML=`<div class="pair">
        ${field('minutes','Duração total (min)',true)+field('km','Distância (km)',true)}
        <label>Zona relativa<select name="zone">${opts([['','Sem zona'],...['Z1','Z2','ZX','Z3','ZY','Z4','Z5'].map(z=>[z,z])],t.zone)}</select></label>
        ${field('intensity','Intensidade')+field('warmup','Aquecimento')+field('recovery','Recuperação')+field('cooldown','Desaquecimento')}
        <label>Repetições<input type="number" name="repeat" min="1" max="100" value="${esc(t.repeat||1)}"></label>
        <label class="wide">Bloco principal<textarea name="blocks" maxlength="1200">${esc(t.blocks)}</textarea></label>
        <label class="wide">Orientações<textarea name="notes" maxlength="800">${esc(t.notes)}</textarea></label>
      </div>`
  }
  form.elements.type.onchange=update
  update()
  form.onclick=e=>{
    if(e.target.hasAttribute('data-row-remove'))e.target.closest('.structure-row').remove()
  }
  form.onsubmit=async e=>{
    e.preventDefault()
    const alert=form.querySelector('[role=alert]')
    const item={favorite:!!t.favorite,archived:!copy&&!!t.archived,...Object.fromEntries(new FormData(form)),type:form.elements.type.value}
    if(t.id&&!copy){item.id=t.id; item.version=t.version}
    if(!item.name.trim()){alert.textContent='Dê um nome ao modelo.';return}
    item.items=Array.from(form.querySelectorAll('.structure-row')).map((row,i)=>{
      const [templateId,version]=row.querySelector('[data-child]').value.split('@')
      return {templateId,version:Number(version),day:Number(row.querySelector('[data-day]')?.value||1),week:item.type==='cycle'?i+1:1,phase:row.querySelector('[data-phase]')?.value||''}
    })
    for(const key of ['km','minutes','repeat'])item[key]=item[key]?Number(item[key]):null
    if(['week','cycle'].includes(item.type)?!item.items.length:!item.minutes&&!item.km){
      alert.textContent='Inclua a estrutura do modelo ou informe uma duração ou distância.';return
    }
    const submit=form.querySelector('.primary')
    submit.disabled=true
    try{await s.save({action:'template',item})}catch(err){alert.textContent=err.message}finally{submit.disabled=false}
  }
}
function bind(s){
  if(formModels.has(s))return
  formModels.set(s,true)
  document.addEventListener('change',e=>{
    const el=e.target
    if(el.matches('[data-cal-date]')&&el.value)s.date=el.value
    else if(el.matches('[data-cal-athlete]'))s.athleteId=el.value
    else if(el.matches('[data-studio-slot]'))s.studioSlot=Number(el.value)
    else if(el.matches('[data-lib]'))(s.libraryState??={})[el.dataset.lib]=el.value
    else return
    s.draw()
  })
  document.addEventListener('input',e=>{
    if(!e.target.matches('[data-studio-search]'))return
    for(const row of document.querySelectorAll('.studio-list .mini'))row.hidden=!row.textContent.toLowerCase().includes(e.target.value.toLowerCase())
  })
}
export function handle(action,id,s){
  if(action==='new-template'){editor(s);return true}
  if(action==='lib-book')s.templateId=id
  else if(action==='lib-edit'||action==='lib-copy'){editor(s,s.templates.find(t=>t.id===id),action==='lib-copy');return true}
  else if(action==='lib-archive'||action==='lib-star'){
    const t=s.templates.find(x=>x.id===id)
    const key=action==='lib-star'?'favorite':'archived'
    const item={...t,[key]:!t[key],items:t.items?.map(({template,...item})=>item)}
    return s.save({action:'template',item}).then(()=>true)
  }
  else if(action==='cal-day'){s.date=id;s.calendarMode='day'}
  else if(action==='cal-view')s.calendarMode=id
  else if(action==='cal-prev'||action==='cal-next'){
    const n=action==='cal-next'?1:-1
    const date=calDate(s)
    s.date=s.calendarMode==='month'?shift(date.slice(0,8)+'01',n>0?32:-1).slice(0,8)+'01':shift(date,n*(s.calendarMode==='day'?1:7))
  }
  else return false
  s.draw()
  return true
}
