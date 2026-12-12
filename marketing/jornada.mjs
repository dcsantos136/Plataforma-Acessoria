import {offer,plans,topics,benefits,quote} from './oferta.mjs'
const $=s=>document.querySelector(s), all=s=>[...document.querySelectorAll(s)];
const mobile=matchMedia('(max-width:900px)');
function positionChat(){
 const button=$('#launch');
 if(mobile.matches)$('#menu').before(button);
 else $('#offer').before(button);
}
mobile.addEventListener('change',positionChat);positionChat();
function menu(open){
 $('#nav').classList.toggle('show',open);
 $('#menu').setAttribute('aria-expanded',String(open));
 $('#menu').textContent=open?'×':'☰';
}
$('#menu').onclick=()=>menu(!$('#nav').classList.contains('show'));
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('#nav').classList.contains('show')){menu(false);$('#menu').focus()}});
const steps=[
 '<div class="row"><b>Agenda da Ana</b><span class="pill">Publicada</span></div><h3>7 a 13 de dezembro</h3><p>3 sessões de corrida</p><div class="line row">Ter · Leve<b>34 min</b></div><div class="line row">Qui · Intervalado<b>44 min</b></div><div class="line row">Dom · Leve<b>30 min</b></div>',
 '<div class="row"><b>Qui, 10 dez</b><span class="pill">Concluído</span></div><h3>Intervalado · Ana</h3><div class="line row">Distância<b>7 km</b></div><div class="line row">Tempo<b>44 min</b></div><div class="line row">Esforço percebido<b>7 de 10</b></div><div class="line">“Consegui manter o ritmo nas seis repetições. A última foi a mais difícil.”</div>',
 '<div class="row"><b>Retorno para Ana</b><span class="pill">Enviado</span></div><h3>Intervalado · 10 dez</h3><p>“Boa, Ana! Você manteve o ritmo até o fim. No domingo, me conte como se sentiu na corrida leve.”</p><div class="line"><a href="#vito"><em>Ver o resumo do Vito →</em></a></div>'
];
function stage(i){
 all('.tabs button').forEach((btn,j)=>btn.setAttribute('aria-pressed',String(i===j)));
 $('#step').innerHTML=steps[i]+'<small>Exemplo com dados fictícios</small>';
}
all('.tabs button').forEach((btn,i)=>btn.onclick=()=>stage(i));
stage(0);
$('#benefits').textContent=benefits
$('.grid').innerHTML=plans.map(([name,price,limit,copy],i)=>`
 <article class="box"><h3>${name}</h3><div class="price">${price?'R$ '+price+' <small>/ mês</small>':'Sob consulta'}</div>
 <b>${limit}</b><p>${copy}</p><button class="btn" data-plan="${i}">${price?'Simular '+name:'Falar com a equipe'}</button></article>`).join('')
for(const [q,a] of Object.values(topics).slice(0,8)){
 $('.faq').insertAdjacentHTML('beforeend',`<details><summary>${q}</summary><p>${a}</p></details>`)
}
for(const key of ['plataforma','treino','evolucao','relogios','vito']){
 $('#features').insertAdjacentHTML('beforeend','<li>'+topics[key][1]+'</li>')
}
function estimate(){
 const q=quote($('#count').valueAsNumber)
 $('#estimate').textContent=q?'Recomendado: '+q.label:'Informe um número inteiro de atletas a partir de 1.'
 all('.grid article').forEach((card,i)=>{
  card.classList.toggle('best',q?.i===i)
  const button=card.querySelector('button')
  button.classList.toggle('out',q?.i!==i)
  button.disabled=!q
 })
}
$('#count').oninput=estimate
estimate()
function choose(i){
 const n=$('#count').valueAsNumber,q=quote(n)
 if(!q)return
 if(i===2){
  $('#planTitle').textContent=plans[i][0]
  $('#summary').innerHTML='<p>Proposta personalizada sob consulta.</p><a class="btn" href="mailto:administracao@vetrafit.com.br">Contatar a equipe</a>'
  if(!$('#offer').open)$('#offer').showModal()
  return
 }
 $('#planTitle').textContent='Simulação · '+plans[i][0]
 $('#summary').innerHTML=q.i>i?
  `<p>Para ${n} atletas, recomendamos ${q.label}.</p><button class="btn" data-plan="${q.i}">Ver opção recomendada</button>`:
  `<h3>R$ ${i===1?offer.team:q.price}/mês</h3><p>${n} atleta(s) · ${benefits}</p><a class="btn" href="/app.html#signup">Criar conta</a>`
 if(!$('#offer').open)$('#offer').showModal()
}
function demo(button){
 const panel=$('#messages')
 const key=['vito','treino','preco','teste','evolucao'][all('.chips button').indexOf(button)]
 const topic=button.classList.contains('ask')?'plataforma':key
 if(topic){
  const [question,description]=topics[topic]
  const sample=topic==='preco'?'Para 30 atletas, a estimativa é '+quote(30).label+'. '+benefits:description
  panel.innerHTML='<div class="reply mine"></div><div class="reply"></div>'
  panel.firstElementChild.textContent=key?button.textContent:question
  panel.lastElementChild.textContent=sample
 }else panel.replaceChildren($('.conversation').cloneNode(true))
 if(!$('#chat').open)$('#chat').showModal()
 panel.scrollTop=0
}
document.addEventListener('click',e=>{
 if(!e.target.closest('#menu'))menu(false)
 const b=e.target.closest('button')
 if(!b)return
 if(b.hasAttribute('data-close'))b.closest('dialog').close()
 if(b.matches('[data-chat],[data-question]'))demo(b)
 if(b.hasAttribute('data-plan'))choose(Number(b.dataset.plan))
})
