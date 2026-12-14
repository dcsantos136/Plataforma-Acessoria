const el=(tag,text,attrs={})=>Object.assign(document.createElement(tag),{textContent:text},attrs);
const get=s=>document.querySelector(s);
const bar=get(".topbar"),actions=get(".top-actions"),theme=get("#theme-toggle"),view=get("#coach-view");
const search=el("div","",{className:"discovery"});
search.innerHTML='<label><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="M15 15l6 6"/></svg><input type="search" autocomplete="off" role="combobox" aria-label="Buscar na Vetra" placeholder="Buscar na Vetra..." aria-expanded="false" aria-autocomplete="list" aria-controls="matches"><kbd>Ctrl K</kbd></label><section hidden><div role="status"></div><div id="matches" role="listbox" aria-label="Resultados"></div></section>';
actions.before(search);
const trigger=el("button","",{id:"ux-search",type:"button"});
trigger.innerHTML=window.VetraNav.icon("search");
trigger.ariaLabel="Buscar na Vetra";
trigger.ariaExpanded="false";
actions.prepend(trigger);
function showSearch(){search.classList.add("shown");trigger.ariaExpanded="true";input.focus();input.select()}
trigger.onclick=()=>search.matches(".shown")?hide():showSearch();
const help=el("button","",{className:"ask-help"});
help.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M9 9a3 3 0 1 1 4 3q-1 0-1 2M12 17h.01"/></svg><span>Ajuda</span>';
help.ariaLabel="Ajuda";
const menu=el("div","",{className:"help-menu",hidden:true});
get("#account-menu").before(help,menu);
const input=search.querySelector("input"),pop=search.querySelector("section"),status=pop.firstChild,list=get("#matches");
const dialog=el("dialog","",{className:"support-dialog"});
document.body.append(dialog);
let timer,request,index=-1;
function hide(keepSearch=false){
  if(!keepSearch)search.classList.remove("shown");trigger.ariaExpanded="false";
  clearTimeout(timer);request?.abort();pop.hidden=menu.hidden=true;
  input.ariaExpanded=help.ariaExpanded="false";input.removeAttribute("aria-activedescendant");index=-1;
}
function sync(){
  hide();input.value="";list.replaceChildren();dialog.close();dialog.replaceChildren();
  if(view.hidden)document.body.prepend(theme);else get("#account-menu").before(theme);
}
new MutationObserver(sync).observe(view,{attributes:true,attributeFilter:["hidden"]});sync();
document.addEventListener("pointerdown",e=>{if(!trigger.contains(e.target)&&!search.contains(e.target)&&!menu.contains(e.target)&&!help.contains(e.target))hide()});
document.addEventListener("keydown",e=>{
  if(view.hidden||document.querySelector("dialog[open]"))return;
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="k"){e.preventDefault();showSearch()}
  if(e.key==="Escape"){if(!menu.hidden)get("#top-avatar").focus();if(search.matches(".shown"))trigger.focus();hide()}
});
async function api(options={},query=""){
  const r=await fetch("/api/discovery?q="+encodeURIComponent(query),{cache:"no-store",...options});
  const data=await r.json();if(!r.ok)throw Error(data.error||"Serviço indisponível.");return data;
}
function lookup(){
  hide(true);search.classList.add("shown");trigger.ariaExpanded="true";pop.hidden=false;input.ariaExpanded="true";list.replaceChildren();status.textContent="Buscando…";
  const {signal}=request=new AbortController();
  timer=setTimeout(async()=>{
    try{
      const {items}=await api({signal},input.value);
      if(signal.aborted)return;
      status.textContent=items.length?items.length+" resultados":"Nenhum resultado. Tente outro termo.";
      let group;
      items.forEach(({title,desc,route,group:g},i)=>{
        if(group!==g)list.append(el("strong",group=g));
        const option=el("div","",{role:"option",id:"match-"+i});
        if(route && g==="Funcionalidades") title=window.VetraNav.labels(document.body.dataset.role==="athlete")[route]||title;
        option.append(el("b",({Atletas:"♙",Treinadores:"♙",Treinos:"◷",Tutoriais:"?",Agenda:"▦",Relatórios:"↗"})[g]||"→"),el("span",title),el("small",desc));
        option.onclick=()=>{hide();input.value="";if(route){input.blur();location.hash=route}else showHelp(title,desc)};
        list.append(option);
      });
    }catch{if(!signal.aborted)status.textContent="Erro na pesquisa. Digite para tentar novamente."}
  },220)
}
input.onfocus=input.oninput=lookup;input.onclick=()=>{if(pop.hidden)lookup()};
input.onkeydown=e=>{
  const options=[...list.querySelectorAll('[role=option]')];
  if(e.key==="Tab")hide();
  if(pop.hidden||!options.length)return;
  if(e.key==="Enter"){e.preventDefault();options[Math.max(0,index)].click()}
  if(["ArrowDown","ArrowUp"].includes(e.key)){
    e.preventDefault();index=(index+(e.key==="ArrowDown"?1:index<0?0:-1)+options.length)%options.length;
    options.forEach((o,i)=>o.ariaSelected=String(i===index));
    input.setAttribute("aria-activedescendant",options[index].id);options[index].scrollIntoView({block:"nearest"});
  }
};
help.onclick=()=>{const open=menu.hidden;hide();menu.hidden=!open;help.ariaExpanded=String(open)};
["Central de ajuda","Perguntas frequentes","Tutoriais da plataforma","Entrar em contato com o suporte","Reportar um problema","Enviar sugestões"].forEach((title,i)=>{
  const button=el("button",title);button.onclick=()=>showHelp(title,null,["","","","Contato","Problema","Sugestão"][i]);menu.append(button);
});
async function showHelp(title,desc,kind){
  hide();help.focus();
  const close=el("button","Fechar",{className:"secondary-button"});close.onclick=()=>dialog.close();
  const content=el("div","Carregando…");
  dialog.ariaLabel=title;dialog.replaceChildren(close,el("h2",title),content);dialog.showModal();
  if(desc){content.textContent=desc;return}
  if(kind){
    const form=el("form","");
    form.innerHTML='<label>Categoria<select name="category"><option>Acesso</option><option>Treinos</option><option>Integrações</option><option>Vito</option><option>Outro</option></select></label><label>Título<input name="title" required maxlength="100"></label><label>Descrição<textarea name="description" required maxlength="2000"></textarea></label><label>Página de origem<input readonly name="page"></label><small>Seu e-mail e os campos acima serão enviados à equipe da Vetra. Evite incluir dados de saúde.</small><button class="primary-button">Enviar</button><p role="status"></p>';
    form.elements.page.value=get("#page-crumb").textContent;
    content.replaceChildren(form);
    form.onsubmit=async e=>{
      e.preventDefault();const btn=form.querySelector("button"),msg=form.querySelector("p");
      btn.disabled=true;msg.textContent="Enviando…";
      try{const result=await api({method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({kind,...Object.fromEntries(new FormData(form))})});
        if(!result.ok)throw Error("Envio não confirmado.");form.reset();msg.textContent="Solicitação enviada à Vetra."}
      catch(err){btn.disabled=false;msg.textContent=err.message}
    };return
  }
  try{
    const {tutorials}=await api();content.replaceChildren();
    for(const [name,body] of Object.entries(tutorials)){
      const row=el("details","");row.append(el("summary",title.startsWith("Perguntas")?"Como usar "+name+"?":name),el("p",body));content.append(row);
    }
  }catch{content.textContent="Ajuda indisponível. Reabra para tentar novamente."}
}

// Desloca o bal�o apenas quando h� uma a��o sob ele.
let frame;
function positionChat(){
  if(frame)return;
  frame=requestAnimationFrame(()=>{
    frame=null;
    const chat=get(".vetra-chat-launcher");
    if(!chat||view.hidden||chat.hidden)return;
    const rect=chat.getBoundingClientRect();
    const base=rect.top+Number(chat.dataset.lift||0);
    const targets=[...document.querySelectorAll(".workspace :is(button,a,input,textarea,select)")].map(x=>x.getBoundingClientRect()).filter(r=>r.right>rect.left&&r.left<rect.right&&r.height&&r.height<180);
    let lift=0;
    for(let i=0;i<3;i++){
      const hit=targets.find(r=>r.top<base-lift+rect.height&&r.bottom>base-lift);
      if(!hit)break;
      lift=base-hit.top+6;
    }
    if(base-lift<bar.getBoundingClientRect().bottom)lift=0;
    chat.dataset.lift=lift;chat.style.translate="0 -"+lift+"px";
  });
}
new ResizeObserver(positionChat).observe(get("#page-content"));
window.addEventListener("scroll",positionChat,{capture:true,passive:true});
window.addEventListener("resize",positionChat);
