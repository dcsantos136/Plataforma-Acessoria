window.VetraNav=(()=>{
const paths={home:'M3 10L12 3L21 10V21H15V14H9V21H3Z',run:'M3 16L8 16L11 11L14 14L14 21M5 10L8 6L13 7L16 10H21M14 3a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0 -3 0',chart:'M4 19V13M11 19V8M18 19V4',cal:'M3 5H21V21H3ZM7 3V7M17 3V7M3 10H21M8 15L11 18L16 13',more:'M4 6H20M4 12H20M4 18H20',bell:'M5 15V10A7 7 0 0 1 19 10V15L21 18H3ZM10 21H14',user:'M8 7a4 4 0 1 0 8 0a4 4 0 1 0 -8 0M4 21a8 7 0 0 1 16 0',chat:'M3 4H21V17H9L3 21ZM8 9H16M8 13H13',star:'M12 2L15 9L22 10L17 15L18 22L12 18L6 22L7 15L2 10L9 9Z',clock:'M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0M12 6V12L16 14',search:'M3 10a7 7 0 1 0 14 0a7 7 0 1 0 -14 0M15 15L21 21'};
const icon=k=>`<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[k]}"/></svg>`;
const home=["Início","home",{dashboard:"Início"}], messages=["Mensagens","chat",{feedback:"Retornos",conversations:"Conversas"}];
const groups=a=>a?[home,["Treinos","run",{workouts:"Próximos",calendar:"Agenda","running-week":"Semana de corrida",records:"Histórico"}],["Evolução","chart",{reports:"Resumo","profile?tab=1&origin=reports":"Estatísticas"}],messages]:
[home,["Atletas","user",{athletes:"Carteira","athlete-profile":"Ficha",reports:"Relatórios",calculator:"Calculadora"}],["Treinos","cal",{calendar:"Agenda",workouts:"Planos",records:"Registros"}],messages];
const account=a=>({profile:"Meu perfil",...(a?{coaches:"Meu treinador",integrations:"Relógios e apps"}:{administration:"Gestão da assessoria"}),settings:"Configurações","settings?focus=push":"Preferências de notificações","settings?focus=security":"Privacidade e segurança"});
const labels=a=>({...Object.assign({},...groups(a).map(g=>g[2])),...account(a),indicator:"Indicadores",notifications:"Notificações"});
const routes=a=>Object.keys(labels(a)).filter(k=>!k.includes("?"));
function mount(a){
 $("#main-nav").innerHTML=groups(a).map(([name,key,tabs])=>'<a href="#'+Object.keys(tabs)[0]+'">'+icon(key)+name+(key==="chat"?'<i id="conversations-count" hidden></i><i id="feedback-count"></i>':'')+'</a>').join("");
 const menu=$("#account-popover");
 menu.querySelectorAll("a,[data-tool]").forEach(x=>x.remove());
 $("#account-logout").insertAdjacentHTML("beforebegin",Object.entries(account(a)).map(([k,t])=>'<a class="account-option" href="#'+k+'">'+t+'</a>').join("")+["Ajuda","Vito","Alternar tema","Instalar app"].map((t,i)=>'<button class="account-option" data-tool="'+i+'">'+t+'</button>').join(""));
 menu.onclick=ev=>{
  const i=ev.target.dataset.tool;if(i==null)return;
  setAccountMenuOpen(false);$("#top-avatar").focus();
  $([".ask-help",".vetra-chat-launcher","#theme-toggle","#pwa-install"][i])?.click();
 };
}
function sync(a,key){
 const p=viewParams(),sections=groups(a);
 let tab=key==="indicator"?"reports":a&&key==="profile"&&p.get("origin")==="reports"&&p.get("tab")==="1"?"profile?tab=1&origin=reports":key;
 const index=sections.findIndex(g=>Object.hasOwn(g[2],tab));
 $$("#main-nav a").forEach((link,i)=>i===index?link.setAttribute("aria-current","page"):link.removeAttribute("aria-current"));
 $("#page-crumb").textContent=sections[index]?.[0]||labels(a)[key];
 $("#ux-date").textContent=(a?"Atleta":"Treinador")+" · "+new Date().toLocaleDateString("pt-BR",{day:"numeric",month:"short"}).replace(" de "," ").replace(".","");
 const links=Object.entries(sections[index]?.[2]||{});
 const id=key==="athlete-profile"?p.get("id"):p.get("athlete");
 $("#ux-tabs").innerHTML=links.length<2?"":links.filter(([k])=>k!=="athlete-profile"||id).map(([k,t])=>{
  let href=k;
  if(id&&k==="athlete-profile")href+="?id="+encodeURIComponent(id);
  if(id&&["calculator","calendar","records","workouts"].includes(k))href+="?athlete="+encodeURIComponent(id);
  if(k==="running-week"&&p.get("week"))href+="?week="+encodeURIComponent(p.get("week"))+"&session="+encodeURIComponent(p.get("workout")||"");
  return '<a href="#'+href+'" '+(k===tab?'aria-current="page"':'')+'>'+t+'</a>';
 }).join("")+(!a&&index===2?'<a href="#calculator'+(id?'?athlete='+encodeURIComponent(id):'')+'">Avaliação e calculadora ↗</a>':"");
}
return {mount,sync,labels,routes,icon};
})();