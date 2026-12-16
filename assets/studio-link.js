(()=>{
 const main=document.querySelector('#main-nav'),page=document.querySelector('#page-content'),mobile=document.querySelector('#mobile-task-nav')
 if(!main||!page||!mobile)return
 function render(){
  if(document.body.dataset.role!=='trainer'){
   document.querySelectorAll('[data-studio-link]').forEach(el=>el.remove())
   return
  }
  const [route,query]=location.hash.slice(1).split('?')
  const link=(parent,label,suffix='')=>{
   if(parent.querySelector('[data-studio-link]'))return
   const a=document.createElement('a')
   a.href='/studio'+suffix;a.className='nav-item';a.dataset.studioLink='';a.textContent=label
   parent.prepend(a)
  }
  link(main,'Training Studio')
  if(page.getAttribute('aria-busy')==='false'){
   if(route==='athletes')link(page,'Turmas','?view=groups')
   if(route==='athlete-profile')link(page,'Prescrever no Studio','?athlete='+encodeURIComponent(new URLSearchParams(query).get('id')||''))
   if(['calendar','workouts','calculator'].includes(route))link(page,'Training Studio')
  }
  const nav=mobile.querySelector('nav:not([data-studio])')
  if(nav){
   nav.dataset.studio='';nav.setAttribute('aria-label','Principal')
   nav.style.setProperty('grid-template-columns','repeat(4,minmax(0,1fr))','important')
   nav.replaceChildren(...[['#dashboard','Início','⌂'],['#athletes','Atletas','♙'],['/studio','Treinos','▦'],['#conversations','Mensagens','✉']].map(([href,text,icon])=>{
    const a=document.createElement('a'),symbol=document.createElement('span')
    symbol.setAttribute('aria-hidden','true');symbol.textContent=icon;a.href=href;a.append(symbol,text)
    if(href==='#'+route)a.setAttribute('aria-current','page')
    return a
   }))
  }
 }
 const observer=new MutationObserver(render)
 for(const node of [main,page,mobile])observer.observe(node,{childList:true,attributeFilter:['aria-busy']})
 observer.observe(document.body,{attributeFilter:['data-role']})
 render()
})()
