import {answer,retrieve,links,choices} from './vito-base.mjs?v=2'
const $=s=>document.querySelector(s)
const log=$('#messages'), field=$('#visitor'), form=$('#ask-vito'), dialog=$('#chat')
const storage='vetra-public-1', welcome='✨ Vito\n\nOlá! 👋 Sou o assistente virtual da Vetra.\n\nPosso ajudar você a conhecer a plataforma e descobrir como ela pode facilitar sua rotina de treinos.\n\nComo posso ajudar?'
const endpoint='/api/public/vito'
const privacy=window.VetraPrivacy
let history=[],context={profile:privacy?.profile()||''},active=false,busy=false,generation=0,controller,widget
try {
  const saved=privacy?.allowed('functional')&&JSON.parse(sessionStorage.getItem(storage))
  if(Array.isArray(saved?.history)&&saved.expires>Date.now()){history=saved.history;context=saved.context}
}catch{}
function save(){
  history=history.slice(-12)
  if(!privacy?.allowed('functional'))return
  try{sessionStorage.setItem(storage,JSON.stringify({history,context,expires:Date.now()+1800000}))}catch{}
}
function node(tag,parent,cls,text){
  const el=document.createElement(tag)
  if(cls)el.className=cls
  if(text)el.textContent=text
  parent.append(el)
  return el
}
function button(parent,text,fn,label){
  const el=node('button',parent,'',text)
  el.type='button'
  if(label)el.setAttribute('aria-label',label)
  el.onclick=fn
  return el
}
function event(item,name){
  if(!item.receipt||!privacy?.allowed('analytics'))return
  fetch(endpoint,{method:'POST',credentials:'omit',keepalive:true,headers:{'Content-Type':'application/json'},body:JSON.stringify({event:name,receipt:item.receipt,analytics:true})}).catch(()=>{})
}
function suggest(prompts){
  log.querySelector('.prompts')?.remove()
  const group=node('div',log,'prompts')
  for(const text of prompts)button(group,text,()=>send(text))
}
function intro(){
  node('div',log,'reply welcome',context.profile?'Que bom ter você de volta! 👋 Quer continuar explorando a Vetra para '+context.profile+' ou conhecer outro recurso?':welcome)
  suggest(choices)
}
function actions(el,item){
  const bar=node('div',el,'vito-actions')
  if(Object.hasOwn(links,item.cta)){
    const [text,href]=links[item.cta]
    const a=node('a',bar,'',text+' →')
    a.href=href
    a.onclick=()=>{event(item,item.cta);if(href.startsWith('#'))dialog.close()}
  }
  const rating=node('div',bar,'rating')
  if(!item.receipt||!privacy?.allowed('analytics'))rating.hidden=true
  else if(item.rating)rating.textContent='Obrigado!'
  else for(const [symbol,value,label] of [['👍','sim','Resposta útil'],['👎','nao','Resposta pouco útil']]){
    button(rating,symbol,()=>{item.rating=value;save();event(item,value);rating.textContent='Obrigado!'},label)
  }
  if(item.retry)button(el,'Tentar novamente',()=>send(item.message,true))
}
function render(item){
  node('div',log,'reply mine',item.message)
  const el=node('div',log,'reply')
  node('strong',el,'','✨ Vito')
  node('br',el)
  node('span',el,'',item.text)
  actions(el,item)
}
function reset(){
  generation++
  controller?.abort()
  clearWidget()
  busy=false;form.querySelector('button').disabled=false
  history=[];context={};privacy?.profile('');save();field.value=''
  log.replaceChildren();intro();field.focus({preventScroll:true})
}
function clearWidget(){
  if(widget!=null)window.turnstile?.remove(widget)
  widget=null;$('#verify').replaceChildren()
}
async function challenge(key,signal){
  if(!window.turnstile)await new Promise((resolve,reject)=>{
    const script=node('script',document.head)
    script.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
    script.onload=resolve;script.onerror=reject
    signal.addEventListener('abort',reject,{once:true})
  })
  signal.throwIfAborted()
  return new Promise((resolve,reject)=>{
    signal.addEventListener('abort',reject,{once:true})
    widget=window.turnstile.render('#verify',{sitekey:key,size:'flexible',action:'vito_public',callback:resolve,'error-callback':reject,'expired-callback':reject})
  })
}
async function request(payload,signal){
  const r=await fetch(endpoint,{method:'POST',credentials:'omit',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),signal})
  const data=await r.json()
  if(r.status===429&&data.site&&!payload.token){
    const token=await challenge(data.site,signal)
    clearWidget()
    return request({...payload,token},signal)
  }
  if(r.status===429)return {...answer(retrieve(payload.message,payload.context)),retry:true,limited:true}
  if(!r.ok||!data.text)throw new Error()
  return data
}
async function send(raw,retry=false){
  const message=raw.trim()
  if(!message||message.length>320||busy)return
  if(history.length&&history.at(-1).at+1800000<=Date.now())reset()
  privacy?.track('vito_chat')
  const run=++generation
  busy=true
  form.querySelector('button').disabled=true
  field.value=''
  const restricted=/@|(?:\d[\s.()+-]*){7}|https?:|\b(senha|token|cpf)\s*[:=]/i.test(message)
  const visible=restricted?'[Dados omitidos]':message
  log.querySelector('.prompts')?.remove()
  if(!retry)node('div',log,'reply mine',visible)
  const loading=node('div',log,'writing','✨ Vito está escrevendo')
  loading.setAttribute('role','status')
  for(let i=0;i<3;i++)node('i',loading)
  log.scrollTop=log.scrollHeight
  controller=new AbortController()
  const signal=controller.signal
  const timer=setTimeout(()=>controller?.signal===signal&&controller.abort(),45000)
  let item
  try {
    item=restricted?{text:'Para proteger sua privacidade, retire os dados pessoais e escreva só a dúvida sobre a Vetra.',topic:'limite',suggestions:choices}:
      await request({message,context,analytics:privacy?.allowed('analytics')===true,start:!history.some(i=>i.receipt)},signal)
  }catch{
    item={...answer(retrieve(message,context)),retry:true,source:'local'}
  }finally{clearTimeout(timer);if(run===generation)clearWidget()}
  if(run!==generation)return
  loading.remove()
  item.at=Date.now()
  item.message=visible
  if(item.profile){context.profile=item.profile;privacy?.profile(item.profile)}
  if(!['limite','desconhecido'].includes(item.topic))context.last=item.topic
  if(retry){history=history.filter(i=>!(i.message===visible&&i.retry));log.replaceChildren();history.forEach(render);node('div',log,'reply mine',visible)}
  history.push(item);save()
  const el=node('div',log,'reply')
  node('strong',el,'','✨ Vito')
  node('br',el)
  const copy=node('span',el)
  // Somente a resposta final validada é revelada. Leitores de tela recebem uma única atualização.
  if(!matchMedia('(prefers-reduced-motion: reduce)').matches&&dialog.open){
    el.setAttribute('aria-busy','true')
    for(let n=12;n<item.text.length;n+=12){
      copy.textContent=item.text.slice(0,n);log.scrollTop=log.scrollHeight
      await new Promise(resolve=>setTimeout(resolve,20))
      if(run!==generation)return
    }
  }
  copy.textContent=item.text
  if(item.retry)node('small',el,'local',item.limited?'Limite temporário. Usei a base local. Tente novamente em um minuto.':'Conexão limitada. Resposta da base local.')
  actions(el,item)
  el.removeAttribute('aria-busy')
  suggest(item.suggestions)
  log.scrollTop=log.scrollHeight
  busy=false;form.querySelector('button').disabled=false
}
export function open(question){
  if(!active){
    active=true
    log.replaceChildren()
    if(history.length){history.forEach(render);suggest(history.at(-1).suggestions);log.scrollTop=log.scrollHeight}
    else intro()
    $('#fresh').onclick=reset
    form.onsubmit=e=>{e.preventDefault();send(field.value)}
    dialog.addEventListener('close',()=>{field.value=''})
  }
  if(history.length&&history.at(-1).at+1800000<=Date.now())reset()
  if(question)send(question)
  if(matchMedia('(pointer:fine)').matches)field.focus({preventScroll:true})
}
