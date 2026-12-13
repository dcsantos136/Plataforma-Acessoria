(() => {
  'use strict'
  const secure=location.protocol==='https:'
  const key=secure?'__Host-vetra_privacy':'vetra_privacy'
  const optional=['functional','analytics','marketing']
  const days=86400000
  const read=()=>{
    try{
      const value=document.cookie.split('; ').find(s=>s.startsWith(key+'='))?.split('=')[1]
      if(!/^v1\.[01]{3}\.\d{13}$/.test(value))return null
      const [,flags,stamp]=value.split('.')
      if(+stamp>Date.now()+60000||Date.now()-stamp>=180*days)return null
      return Object.fromEntries(optional.map((name,i)=>[name,flags[i]==='1']))
    }catch{return null}
  }
  const allowed=name=>read()?.[name]===true
  const get=k=>{try{return localStorage.getItem(k)}catch{return null}}
  const put=(k,v)=>{try{if(v===null)localStorage.removeItem(k);else localStorage.setItem(k,v)}catch{}}
  const profileKey='vetra-public-profile'
  const browserKey='vetra-analytics-v1'
  const onLanding=document.body.classList.contains('ai')&&!!document.querySelector('#launch')
  const inApp=!!document.querySelector('#app-loading')
  function channel(){
    let host=''
    try{host=new URL(document.referrer).hostname}catch{}
    let src=new URLSearchParams(location.search).get('utm_source')?.toLowerCase()
    if(!['instagram','google','facebook','linkedin','email','whatsapp'].includes(src))src=null
    if(src)return src
    if(!host||host===location.hostname)return 'direto'
    return /(^|\.)google\.(com|com.br)$/.test(host)?'google':host.match(/(?:^|\.)(instagram|facebook|linkedin|whatsapp)\.com$/)?.[1]||'outros'
  }
  const send=body=>fetch('/api/public/audience',{method:'POST',keepalive:true,credentials:'omit',referrerPolicy:'no-referrer',headers:{'content-type':'application/json'},body:JSON.stringify(body)}).catch(()=>{})
  function identity(){
    const [id,stamp]=String(get(browserKey)||'').split('|')
    if(id&&+stamp>Date.now()-30*days)return id
    const next=crypto.randomUUID()
    put(browserKey,next+'|'+Date.now())
    return next
  }
  const sent=new Set()
  function track(event){
    if(!allowed('analytics')||sent.has(event)||!crypto.randomUUID)return
    sent.add(event)
    send({event,id:identity(),version:1,analytics:true,channel:onLanding?channel():'direto'})
  }
  function campaign(){
    if(!onLanding||!allowed('marketing')||sent.has('campaign'))return
    const medium=new URLSearchParams(location.search).get('utm_medium')?.toLowerCase()
    if(!['cpc','paid_social','email','social','display','referral'].includes(medium))return
    sent.add('campaign')
    send({event:'campaign',version:1,marketing:true,medium})
  }
  function profile(value){
    if(!allowed('functional'))return ''
    if(value!==undefined)put(profileKey,value?value+'|'+Date.now():null)
    const [name,stamp]=String(get(profileKey)||'').split('|')
    if(!['atleta','treinador','assessoria'].includes(name)||+stamp<Date.now()-30*days)return ''
    return name
  }
  function clearOptional(){
    if(!profile())put(profileKey,null)
    if(!allowed('functional')){
      try{sessionStorage.removeItem('vetra-public-1')}catch{}
    }
    if(!allowed('analytics')){
      const previous=get(browserKey)
      if(previous){put(browserKey,null);send({event:'erase',version:1,id:previous.split('|')[0]})}
      for(const key of sent)if(key!=='campaign')sent.delete(key)
    }
  }
  const observers=[]
  if(onLanding||inApp)setInterval(()=>{
    if(!document.hidden){sent.delete('pulse');track('pulse')}
  },180000)
  function initEvents(){
    if(!allowed('analytics'))for(const observer of observers.splice(0))observer.disconnect()
    if(onLanding){
      track('landing')
      campaign()
      if(!observers.length&&allowed('analytics')&&'IntersectionObserver' in window){
        for(const [id,event] of [['plataforma','features'],['planos','plans']]){
          const observer=new IntersectionObserver(entries=>{
            if(entries[0].isIntersecting){track(event);observer.disconnect()}
          },{rootMargin:'-10% 0px -15%'})
          const section=document.getElementById(id)
          if(section){observers.push(observer);observer.observe(section)}
        }
      }
    }
    if(inApp){
      track('app')
      if(document.body.dataset.appView==='app')track('workspace')
    }
  }
  window.VetraPrivacy={allowed,track,profile,open:()=>open(true)}
  const pane=document.createElement('dialog')
  pane.id='vc-dialog'
  pane.setAttribute('aria-labelledby','vc-title')
  const banner=document.createElement('aside')
  banner.id='vc-banner'
  banner.hidden=true
  banner.setAttribute('aria-label','Escolha de cookies')
  const info='<a href="/privacidade.html#cookies" target="_blank" rel="noopener">Política de cookies</a>'
  const choice='<button type="button" data-vc="none">Somente essenciais</button><button type="button" data-vc="all">Aceitar todos</button>'
  banner.innerHTML='<strong>Sua privacidade também faz parte do treino.</strong><p>Usamos cookies essenciais para acesso e segurança. Com sua escolha, podemos lembrar preferências, medir a navegação e avaliar campanhas. '+info+'</p><div>'+choice+'<button type="button" data-vc="options">Personalizar</button></div>'
  pane.innerHTML='<div class="vc-head"><h2 id="vc-title">Privacidade e cookies</h2><button type="button" data-vc="close" aria-label="Fechar preferências">×</button></div><p>Escolha o que permitir neste navegador. Você pode mudar de ideia a qualquer momento. '+info+'</p>'+
    [['required','Essenciais','Sessão, segurança, cadastro e registro da sua escolha. Sempre ativos.'],
     ['functional','Funcionais','Lembrar seu perfil de interesse no Vito por 30 dias e restaurar a conversa na aba.'],
     ['analytics','Analíticos','Medir visitas, origem, recursos utilizados e etapas do cadastro com um identificador aleatório por até 30 dias.'],
     ['marketing','Marketing','Contar visitas por tipo de campanha, sem pixels de terceiros ou publicidade personalizada.']]
    .map(([id,name,help])=>'<label><input type="checkbox" name="'+id+'" '+(id==='required'?'checked disabled':'')+'><span><b>'+name+'</b><small>'+help+'</small></span></label>').join('')+
    '<div class="vc-actions">'+choice+'<button type="button" data-vc="save">Salvar preferências</button></div>'
  document.body.append(banner,pane)
  const feedback=document.createElement('div')
  feedback.id='vc-feedback';feedback.setAttribute('role','status');document.body.append(feedback)
  let timer
  function open(){
    for(const name of optional)pane.querySelector('[name="'+name+'"]').checked=allowed(name)
    banner.hidden=true
    pane.showModal()
  }
  function sync(){
    clearOptional()
    banner.hidden=!!read()||pane.open||document.documentElement.classList.contains('app-redirecting')
    document.body.classList.toggle('vc-pending',!banner.hidden)
    window.dispatchEvent(new Event('vetra:privacy'))
    initEvents()
  }
  function choose(mode){
    const bits=optional.map(name=>Number(mode==='all'||(mode==='save'&&pane.querySelector('[name="'+name+'"]').checked))).join('')
    const value='v1.'+bits+'.'+Date.now()
    try{document.cookie=key+'='+value+'; Path=/; SameSite=Lax; Max-Age=15552000'+(secure?'; Secure':'')}catch{}
    if(pane.open)pane.close()
    sync()
    feedback.textContent=read()?'Preferências salvas.':'Não foi possível salvar. Verifique as permissões do navegador.'
    clearTimeout(timer);timer=setTimeout(()=>feedback.textContent='',4000)
  }
  pane.addEventListener('close',sync)
  document.addEventListener('click',e=>{
    const action=e.target.closest('[data-vc]')?.dataset.vc
    if(action==='options')open()
    else if(action==='close')pane.close()
    else if(['save','all','none'].includes(action))choose(action)
    if(e.target.closest('[data-plan],#count'))track('simulation')
    if(e.target.closest('[data-chat],[data-question]'))track('vito_open')
    if(e.target.closest('a[href$="#signup"]'))track('signup_click')
  })
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync()})
  window.addEventListener('pageshow',e=>{if(e.persisted)sync()})
  sync()
})()
