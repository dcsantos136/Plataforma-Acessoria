import {calendar} from './studio-views.js'

const labels=['Visão geral','Atletas','Planejamento','Agenda','Avaliações','Desempenho','Configurações']
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const b=(action,text,id='',cls='')=>`<button type="button" data-action="${action}" data-id="${esc(id)}" class="${cls}">${esc(text)}</button>`
const pct=v=>v==null?'—':Math.round(v)+'%'
const fmt=d=>d?esc(d.split('-').reverse().join('/')):'A definir'
const pace=n=>n>0?Math.floor(n/60)+':'+String(Math.round(n%60)).padStart(2,'0'):'—'
const norm=x=>String(x).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
function table(cols,rows){
  return rows.length?`<div class="gridtable"><table><thead><tr>${cols.map(h=>'<th scope="col">'+h+'</th>').join('')}</tr></thead><tbody>${rows.map(r=>'<tr>'+r.map((v,i)=>'<td data-l="'+cols[i]+'">'+v+'</td>').join('')+'</tr>').join('')}</tbody></table></div>`:'<p class="empty">Ainda não há registros nesta turma.</p>'
}
function summary(s,g){
  const people=s.athletes.filter(a=>g.athleteIds.includes(a.id))
  const plans=s.plans.filter(p=>p.groupId===g.id)
  const plan=plans.find(p=>p.start<=s.today&&p.end>=s.today)||plans.at(-1)
  const sessions=s.sessions.filter(x=>x.groupId===g.id&&x.status!=='cancelled')
  const due=sessions.filter(x=>x.live&&x.date<=s.today)
  const done=due.filter(x=>x.status==='completed')
  const start=plan?.start||g.start,end=plan?.end||g.end
  const week=start&&start<=s.today&&end>=s.today?Math.floor((Date.parse(s.today)-Date.parse(start))/604800000)+1:0
  const total=start&&end?Math.floor((Date.parse(end)-Date.parse(start))/604800000)+1:0
  const phase=g.archived?'Arquivada':week?'Semana '+week+'/'+total:end&&end<s.today?'Encerrada':start?'Em preparação':'Sem ciclo'
  const cycle=plan?.name||s.templates.find(t=>t.id===g.templateId)?.name||'Sem metodologia'
  const reserved=sessions.filter(x=>!x.live)
  const dates=plans.filter(p=>p.automatic&&reserved.some(x=>x.planId===p.id)).map(p=>p.until).sort()
  const next=dates.length?fmt(new Date(Date.parse(dates[0])+86400000).toISOString().slice(0,10)):reserved.length?'Manual':plan?'Integral':'A definir'
  const state=a=>!a.testDate?'Sem avaliação':!a.zones?.length?'Sem zonas':Date.parse(s.today)-Date.parse(a.testDate)>42*86400000?'Desatualizada':a.zonesReviewed?'Revisada':'Revisar zonas'
  const missing=people.filter(a=>state(a)!=='Revisada').length
  const score=due.length?100*done.length/due.length:null
  const individual=people.map(a=>{
    const all=due.filter(x=>x.athleteId===a.id)
    const count=all.filter(x=>x.status==='completed').length
    const km=all.filter(x=>Number.isFinite(x.recordedKm))
    return {a,count,n:all.length,rate:all.length?100*count/all.length:null,km:km.length?km.reduce((v,x)=>v+x.recordedKm,0).toLocaleString('pt-BR')+' km':'—',pending:all.filter(x=>x.date<s.today&&x.status==='released').length,missed:all.filter(x=>x.status==='missed').length}
  })
  const rated=individual.filter(i=>i.n)
  const avg=rated.length?rated.reduce((v,i)=>v+i.rate,0)/rated.length:null
  const editable=!g.readOnly&&!g.archived
  return {g,people,plans,sessions,due,done,phase,week,cycle,next,state,missing,score,individual,avg,editable}
}
function card(x){
  const g=x.g
  const color=/^#[0-9a-f]{6}$/i.test(g.color)?g.color:'var(--a)'
  return `<article class="card stack"><div class="bt"><span class="pill"><i class="dot" style="background:${color}"></i>${x.phase}</span><small>${x.people.length} atletas</small></div>
  <h2>${esc(g.name)}</h2><p>${esc(g.goal)} · ${esc(x.cycle)}</p><div class="bt"><b>${pct(x.score)} concluídos</b><small>${x.done.length}/${x.due.length} sessões até hoje</small></div>
  <div class="track"><i style="width:${x.score||0}%"></i></div>
  <small>Consistência média ${pct(x.avg)}<br>${x.missing} avaliações pendentes<br>${x.sessions.length} sessões programadas<br>Próxima liberação · ${x.next}</small>
  <div class="row">${b('detail','Abrir turma →',g.id,'on')}${g.readOnly?'<small>Leitura</small>':b('edit-group','Editar',g.id)}</div></article>`
}
function results(s){
  const a=s.groups.filter(g=>norm(g.name+' '+g.goal).includes(norm(s.gSearch||''))).map(g=>summary(s,g)).filter(x=>[!x.g.archived,!x.g.archived&&x.week,x.g.archived,true][s.gFilter||0])
  if(s.gSort===1)a.sort((a,b)=>a.g.name.localeCompare(b.g.name,'pt-BR'))
  if(s.gSort===2)a.sort((a,b)=>b.people.length-a.people.length)
  const limit=24
  if(!a.length)return s.groups.length?'<div class="empty">Sem turmas para estes filtros. Revise a busca ou a situação.</div>':'<div class="empty">Crie a primeira turma para começar. '+b('new-group','+ Nova turma','','primary')+'</div>'
  s.gPage=Math.min(s.gPage||0,Math.ceil(a.length/limit)-1)
  const subset=a.slice(s.gPage*limit,(s.gPage+1)*limit)
  const list=s.gTable?table(['Turma','Atletas','Ciclo','Conclusão','Pendentes','Liberação'],subset.map(x=>[b('detail',x.g.name,x.g.id,'on'),x.people.length,esc(x.cycle),pct(x.score),x.missing,x.next])):'<div class="trio">'+subset.map(card).join('')+'</div>'
  return list+(a.length>limit?`<div class="bt">${s.gPage?b('g-page','Anterior',s.gPage-1):''}Página ${s.gPage+1} de ${Math.ceil(a.length/limit)}${(s.gPage+1)*limit<a.length?b('g-page','Próxima',s.gPage+1):''}</div>`:'')
}
const bound=new WeakSet()
function bind(s){
  if(typeof document==='undefined'||bound.has(s))return
  bound.add(s)
  document.addEventListener('input',e=>{
    const key=e.target.dataset.directory
    if(!['gFilter','gSearch','gSort'].includes(key))return
    s[key]=key==='gSearch'?e.target.value:Number(e.target.value)
    s.gPage=0
    document.getElementById('group-results').innerHTML=results(s)
  })
}
export function groups(s){
  bind(s)
  const select=(key,title,items)=>`<select aria-label="${title}" data-directory="${key}">${items.map((name,i)=>`<option value="${i}" ${s[key]===i?'selected':''}>${name}</option>`).join('')}</select>`
  return `<div class="bt"><h2>Minhas turmas</h2>${b('g-view',s.gTable?'Ver cartões':'Ver tabela','','on')}</div>
    <div class="row"><input type="search" data-directory="gSearch" aria-label="Buscar turma" placeholder="Buscar turma ou objetivo" value="${esc(s.gSearch)}">
    ${select('gFilter','Filtrar por situação',['Não arquivadas','Em andamento','Arquivadas','Todas'])}
    ${select('gSort','Ordenar',['Ordem de criação','Nome','Mais atletas'])}</div>
    <div id="group-results" class="stack" aria-live="polite">${results(s)}</div>`
}
export function detail(s){
  const g=s.group
  if(!g)return groups(s)
  const x=summary(s,g)
  const tab=Number(s.tab)||0
  const person=a=>b('person',a.name,a.id,'on')
  const heading=(title,button='')=>`<div class="bt"><h2>${title}</h2>${button}</div>`
  const actions=x.editable?b('wizard','Prescrever para turma',g.id,'primary'):''
  const content=[
    ()=>`<div class="cols">${card(x)}<div class="card stack vito"><div class="tag">Vito</div><h2>${x.missing} avaliações pendentes</h2><p>Confira os registros antes da próxima publicação.</p>${b('tab','Ver avaliações',4,'on')+b('vito','Consultar indicadores',g.id)}</div></div>`,
    ()=>heading(x.people.length+' atletas',x.editable?b('join','+ Incluir atleta','','primary'):'')+table(['Atleta','Vínculo','Disponibilidade','Relógios','Ações'],x.people.map(a=>[person(a),g.primaryIds?.includes(a.id)?'Principal':'Adicional',esc(a.availability?.map(d=>['Dom','Seg','Ter','Qua','Qui','Sex','Sáb','Dom'][d]||d).join(' · ')||'Não informada'),esc(a.devices?.join(', ')||'Sem conexão'),b('person','Gerir vínculo',a.id)])),
    ()=>heading(esc(x.cycle),b('studio','Abrir Studio','','on'))+table(['Plano','Início','Conclusão','Liberado até','Ação'],x.plans.map(p=>[esc(p.name),fmt(p.start),fmt(p.end),fmt(p.until),x.editable&&x.sessions.some(y=>y.planId===p.id&&!y.live)?b('release','Revisar lote',p.id):b('calendar','Ver calendário')]))+b('library','Escolher metodologia'),
    ()=>calendar(s),
    ()=>heading('Avaliações',x.editable?b('zones','Revisar zonas','','primary'):'')+table(['Atleta','Último teste','Resultado','Próximo teste','Situação','Ação'],x.people.map(a=>[person(a),fmt(a.testDate),a.pace?pace(a.pace)+'/km':'—',fmt(x.sessions.filter(y=>y.athleteId===a.id&&y.type==='test'&&y.date>=s.today).map(y=>y.date).sort()[0]),x.state(a),b('calculator','Calculadora',a.id)])),
    ()=>heading('Consistência média · '+pct(x.avg))+table(['Atleta','Concluídos','Conclusão','Distância','Sem registro','Não realizados'],x.individual.map(i=>[person(i.a),i.count+'/'+i.n,pct(i.rate),i.km,i.pending,i.missed]))+'<small>Todos os planos desta turma até hoje. Média das taxas individuais entre atletas com sessões liberadas no período. Traço indica ausência de dados.</small>',
    ()=>heading(esc(g.name))+`<p>${esc(g.description||g.desc)} · ${esc(g.goal)} · ${esc(g.level)}</p><p>Responsável · ${esc(s.trainers.find(t=>t.id===g.trainerId)?.name||s.userName)}<br>Auxiliares · ${esc(s.trainers.filter(t=>g.assistants?.includes(t.id)).map(t=>t.name).join(', ')||'Nenhum')}<br>Competição · ${esc(g.race||g.competition||'A definir')} · ${fmt(g.raceDate)}</p><div class="row">${g.readOnly?'Apenas leitura':b('edit-group','Editar turma',g.id,'primary')+b('duplicate-group','Duplicar',g.id)+b('archive-group',g.archived?'Reativar':'Arquivar turma',g.id)}</div>`
  ]
  return `<div class="bt">${b('groups','← Minhas turmas','','on')}${actions}</div><div class="switch">${labels.map((l,i)=>b('tab',l,i,i===tab?'on':'')).join('')}</div><section class="${tab===0||tab===3?'':'card '}stack">${(content[tab]||content[0])()}</section>`
}
export function handleGroups(action,id,s){
  if(action==='tab')s.tab=Number(id)
  else if(action==='g-view')s.gTable=!s.gTable
  else if(action==='g-page')s.gPage=Number(id)
  else return false
  s.draw()
  return true
}
