(()=>{
const path="/api/trainer/day";
const post=(api,data)=>api(path,{method:"POST",body:JSON.stringify(data)});
const fmt=d=>new Date(d+"T12:00:00").toLocaleDateString("pt-BR",{day:"numeric",month:"short"}).replace(" de "," ");
const num=n=>n==null?"—":n.toLocaleString("pt-BR",{maximumFractionDigits:2});
const labels={reply:"Retornos pendentes",late:"Sem registro",miss:"Não realizados",review:"Revisar desempenho",adjust:"Pedidos de ajuste"};
const states={completed:"Concluído",missed:"Não realizado",partial:"Parcial",substituted:"Substituído",unrecorded:"Sem registro"};
const metrics={km:["Distância","km"],min:["Tempo","min"],consistency:["Consistência","%"],pace:["Ritmo de corrida","/km"],effort:["Esforço","/10"]};
const avatar=p=>'<span class="cd-face" aria-hidden="true">'+p.name.trim().split(/\s+/).slice(0,2).map(w=>w[0]?.match(/\p{L}/u)?.[0]||"").join("")+'</span>';
window.coachPermissions=async(box,api,e)=>{
 const node=document.createElement("section");
 node.className="surface-card settings-list";
 box.append(node);
 node.innerHTML="<h2>Vito · análise diária</h2><p>Autorize por treinador o envio recorrente de indicadores e pendências dos últimos 28 dias ao Google Gemini. A análise pode ser atualizada quando os registros mudarem. Revogue aqui a qualquer momento. Requer consentimento de contexto no Vito.</p>";
 try{
  const {permissions,legacyDisabled}=await api(path);
  if(legacyDisabled){
    if(!permissions.some(p=>p.granted)){node.remove();return;}
    node.querySelector("p").textContent="A análise recorrente anterior está desativada. Você pode revogar autorizações antigas aqui.";
  }
  for(const p of permissions){
   if(legacyDisabled&&!p.granted)continue;
   const label=document.createElement("label");
   label.innerHTML='<input type="checkbox" '+(p.granted?"checked":"")+(!p.consent&&!p.granted?" disabled":"")+'> '+e(p.name)+' <span role="status"></span>';
   node.append(label);
   label.onchange=async({target})=>{
    target.disabled=true;
    try{await post(api,{action:"grant",id:p.id,value:target.checked});label.lastChild.textContent=target.checked?"Autorizado":"Revogado";}
    catch{target.checked=!target.checked;label.lastChild.textContent="Falha ao salvar. Tente novamente.";}
    target.disabled=legacyDisabled&&!target.checked;
   };
  }
  if(!permissions.length)node.append("Nenhum treinador vinculado.");
 }catch{node.append("Não foi possível consultar permissões.");}
};
let saved={};
window.coachDay=async(box,{api,esc:e,navigate,user,openWorkout})=>{
 const root=document.createElement("div");
 root.className="cd";
 box.replaceChildren(root);
 root.innerHTML='<p role="status">Carregando equipe…</p>';
 const $=selector=>root.querySelector(selector);
 const state=saved.user===user.id&&user.id?saved:(saved={user:user.id,team:"",flag:"",search:"",level:"",status:"",page:0,metric:"km"});
 let serial=0,people,today;
 const btn=(action,label,extra="")=>'<button type="button" data-act="'+action+'" '+extra+'>'+label+'</button>';
 const fail='<p role="alert">Falha na consulta ou vínculo encerrado. '+btn("reload","Tentar novamente")+'</p>';
 const reset=()=>window.dispatchEvent(new CustomEvent("vetra:coach-reset"));
 async function init(){
  ++serial;reset();
  try{({people,today}=await api(path));}catch{root.innerHTML=fail;return;}
  if(!root.isConnected)return;
  people.sort((a,b)=>Number(b.flags.includes("adjust"))-Number(a.flags.includes("adjust"))||b.pending-a.pending||b.flags.length-a.flags.length);
  const teams=[...new Set(people.map(p=>p.team).filter(Boolean))];
  if(!teams.includes(state.team))state.team="";
  const hour=new Date().getHours();
  root.innerHTML='<small>'+e(new Date(today+"T12:00:00").toLocaleDateString("pt-BR",{weekday:"long",day:"numeric",month:"short",year:"numeric"}))+'</small>'+
   '<div class="cd-line"><h1>'+(hour<12?"Bom dia":hour<18?"Boa tarde":"Boa noite")+', '+e(user.name.split(" ")[0])+'!</h1><input type="search" aria-label="Buscar atleta" placeholder="Buscar atleta" value="'+e(state.search)+'"></div>'+
   '<div class="cd-tools">'+["",...teams].map((t,i)=>btn("team",e(t||"Toda a equipe"),'data-team="'+e(t)+'"')).join("")+
   '<select aria-label="Prioridade"><option value="">Todas as prioridades</option>'+["Alta","Média","Informativo"].map(v=>'<option>'+v+'</option>').join("")+'</select><select aria-label="Situação"><option value="">Todas as situações</option><option>Com pendências</option><option>Sem pendências</option><option>Evolução</option></select></div>'+ 
   '<h2>Prioridades de hoje</h2><div class="cd-flags"></div><div class="cd-roster"></div><div class="cd-body"></div><p class="cd-note" role="status"></p>';
  const status=$('[aria-label="Situação"]');
  status.value=state.status;
  status.onchange=ev=>filter("status",ev.target.value);
  $("select").value=state.level;
  $("select").onchange=ev=>filter("level",ev.target.value);
  $("input").oninput=ev=>filter("search",ev.target.value);
  draw();
 }
 function filter(k,v){state[k]=v;state.page=0;draw();}
 function draw(){
  const list=people.filter(p=>(!state.status||(state.status==='Evolução'?p.faster:state.status==='Com pendências'?p.flags.length:!p.flags.length))&&(!state.team||p.team===state.team)&&(!state.level||state.level===p.level)&&p.name.toLocaleLowerCase().includes(state.search.trim().toLocaleLowerCase()));
  root.querySelectorAll("[data-team]").forEach(b=>b.setAttribute("aria-pressed",b.dataset.team===state.team));
  $(".cd-flags").innerHTML=Object.entries(labels).map(([key,label])=>btn(key,'<strong>'+list.reduce((s,p)=>s+(key==="reply"?p.pending:(p[key]??+p.flags.includes(key))),0)+'</strong> '+label,'aria-pressed="'+(state.flag===key)+'"')).join("");
  const filtered=list.filter(p=>!state.flag||p.flags.includes(state.flag));
  const pages=Math.ceil(filtered.length/6);
  state.page=Math.max(0,Math.min(state.page,pages-1));
  const visible=filtered.slice(state.page*6,state.page*6+6);
  group=filtered;
  const current=visible.find(p=>p.id===state.id)||visible[0];
  $(".cd-roster").innerHTML='<div class="cd-grid">'+visible.map(p=>btn("select",avatar(p)+'<b>'+e(p.name.split(" ")[0])+'</b><small>'+({reply:"Responder",adjust:"Ajuste",review:"Revisar",miss:"Não realizado",late:"Sem registro"}[p.flags[0]]||(p.faster?"Evolução":"Sem pendências"))+'</small>','data-id="'+e(p.id)+'" aria-label="'+e(p.name+" · "+p.level)+'" aria-pressed="'+(current===p)+'"')).join("")+'</div>'+
   (pages>1?'<div class="cd-line">'+btn("prev","← Anterior",!state.page?"disabled":"")+(state.page+1)+" / "+pages+btn("next","Próxima →",state.page+1>=pages?"disabled":"")+'</div>':"");
  ++serial;reset();
  if(!current){person=null;$(".cd-body").innerHTML=people.length?"Nenhum atleta neste filtro. "+btn("clear","Limpar filtros"):"Nenhum atleta vinculado. "+btn("teamPage","Meus atletas");return;}
  select(current.id,filtered);
 }
 let person,insight,group;
 async function select(id,list){
  const ticket=++serial;
  state.id=id;person=insight=null;group=list;
  const live=()=>root.isConnected&&serial===ticket;
  const body=$(".cd-body");
  body.innerHTML='<p role="status">Consultando registros…</p>';
  try{
   const data=await api(path+"?id="+encodeURIComponent(id));
   if(!live())return;
   const p=data.people[0];
   if(p.id!==id)throw Error();
   person=p;
   const match=r=>({review:p.reviewIds?.includes(r.id),late:r.outcome==="unrecorded"&&r.date<today,miss:r.outcome==="missed"&&r.date>=p.week.start,reply:Boolean(r.feedbackId)}[state.flag]??true);
   const w=p.week,pending=list.filter(a=>a.pending);
   body.innerHTML='<section><div class="cd-line"><h2>'+avatar(p)+e(p.name)+'</h2>'+btn("profile","Ver ficha ↗")+'</div><small>'+fmt(w.start)+" – "+fmt(w.end)+" · "+e(p.team||"Individual")+" · "+({Alta:"⚑ Alta",Média:"◇ Média",Informativo:"ⓘ Informativo"}[p.level])+'</small>'+
    '<div class="cd-line"><strong>'+num(w.km)+' km</strong><b>'+w.done+' de '+w.count+' concluídos</b></div><progress value="'+(w.consistency||0)+'" max="100" aria-label="Conclusão"></progress>'+
    (p.conflict?'<p>◇ Confira a disponibilidade em '+fmt(p.conflict)+'.</p>':"")+
    '<details><summary>Indicadores e próximo treino</summary><p>'+e(p.goal||"Objetivo não informado")+' · '+num(w.min)+' min · Esforço '+num(w.effort)+'/10 · Ritmo '+(w.pace?Math.floor(w.pace/60)+":"+String(w.pace%60).padStart(2,"0"):"—")+'/km</p><p>'+(p.next?fmt(p.next.date)+' · '+e(p.next.title):"Sem próxima sessão nos próximos 28 dias.")+'</p>'+btn("conversation","Conversar")+btn("history","Ver histórico")+'</details>'+
    (p.rows.filter(match).slice(0,3).map(row).join("")||"<p>Sem histórico recente.</p>")+
    '<div class="cd-tools">'+btn("replyNow",p.pending?"Escrever retorno":"Enviar mensagem",'class="cd-primary"')+btn("prescribe","Prescrever")+btn("agenda","Agenda")+'</div></section>'+
    '<section class="cd-ai"><div class="cd-line"><h2><img src="/assets/vito-chat.svg" alt="">Vito · Resumo do dia</h2>'+fmt(today)+'</div><small>EM FOCO · '+e(p.name)+'</small><div class="cd-result" role="status"></div><div class="cd-tools">'+btn("sources","Ver registros →")+btn("ask","Perguntar ao Vito")+'</div><div class="cd-rating"></div></section>'+
    '<section class="cd-chart"></section><section><div class="cd-line"><h2>Retornos pendentes</h2><b>'+pending.reduce((s,a)=>s+a.pending,0)+'</b></div>'+
    (pending.slice(0,4).map(a=>btn("pending",avatar(a)+'<span>'+e(a.name)+'<small>'+a.pending+' pendente(s) · '+num(a.week.km)+' km</small></span><b>Responder ›</b>','data-id="'+e(a.id)+'" class="cd-row"')).join("")||'<p>Nenhum retorno pendente.</p>')+btn("feedback","Histórico de retornos →")+'</section>'+
    '<footer>'+list.length+' atleta(s) · '+list.reduce((s,a)=>s+a.week.done,0)+' sessões concluídas nos últimos 7 dias · Pendências de 28 dias</footer>';
   chart();
   const result=$(".cd-result");
   result.textContent=p.enabled?"Consultando análise…":"Análise individual indisponível. É preciso autorização do atleta e contexto habilitado.";
   if(!p.enabled){
    result.innerHTML='<h3>Resumo local · 7 dias</h3><p>'+w.done+' de '+w.count+' sessões concluídas. '+(p.flags.length?'Acompanhar em Prioridades de hoje · '+p.flags.map(f=>e(labels[f])).join(' · '):'Sem pendências sinalizadas.')+'</p><small>Análise individual por IA indisponível. Os dados deste resumo ficam na Vetra.</small>';
    return;
   }
   await new Promise(resolve=>setTimeout(resolve,300));
   if(!live())return;
   let response;
   try{response=await post(api,{id,action:"insight"});}catch{response={status:"offline"};}
   if(!live())return;
   if(!response.result){
    result.innerHTML=({limit:"Limite de uso atingido.",insufficient:"Ainda não há registros suficientes."}[response.status]||"Vito temporariamente indisponível. "+btn("reload","Tentar novamente"));
    return;
   }
   insight=response;
   const f=response.result;
   result.innerHTML='<small>'+e(f.category)+'</small><h3>'+e(f.title)+'</h3><p>'+e(f.message+" "+f.recommendation)+'</p><small>'+(response.cached?"Análise de ":"Atualizado às ")+new Date(response.created).toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"})+'</small>';
   $(".cd-rating").innerHTML=response.useful!=null?"Avaliação registrada":"Foi útil? "+btn("yes","Sim")+btn("no","Não");
  }catch{if(live())body.innerHTML=fail;}
 }
 function row(r){
  return btn("record",'<span>'+fmt(r.date)+' · '+e(r.title)+'<small>'+e(states[r.outcome]||r.outcome)+'</small></span><b>'+num(r.km)+' km · '+num(r.effort)+'/10</b>','class="cd-row" data-id="'+e(r.id)+'"');
 }
 function chart(){
  const k=state.metric,values=person.weeks.map(w=>w[k]),max=Math.max(1,...values);
  const display=v=>v==null?"—":(k==="pace"?Math.floor(v/60)+":"+String(v%60).padStart(2,"0"):num(v))+" "+metrics[k][1];
  const points=values.map((v,i)=>[10+i*120,95-80*v/max]);
  const lines=points.map(([x,y],i)=>values[i]==null?"":((i&&values[i-1]!=null?"L":"M")+x+" "+y)).join(" ");
  const delta=values[3]==null||values[2]==null?"Sem comparação":(values[3]>values[2]?"+":"")+num(values[3]-values[2])+" "+({pace:"s/km",consistency:"p.p."}[k]||metrics[k][1]);
  $(".cd-chart").innerHTML='<div class="cd-line"><h2>'+e(person.name.split(" ")[0])+' · Evolução</h2><select aria-label="Indicador">'+Object.keys(metrics).map(key=>'<option value="'+key+'">'+metrics[key][0]+'</option>').join("")+'</select></div><small>4 períodos de 7 dias · Variação semanal '+delta+'</small>'+
   '<svg viewBox="0 0 380 105" aria-hidden="true"><defs><linearGradient id="cdFill" x2="0" y2="1"><stop stop-color="#2899ee" stop-opacity=".6"/><stop offset="1" stop-color="#2899ee" stop-opacity="0"/></linearGradient></defs>'+
   points.map(([x,y],i)=>i&&values[i]!=null&&values[i-1]!=null?'<path fill="url(#cdFill)" d="M'+(x-120)+' 105 L'+points[i-1]+' L'+x+' '+y+' V105Z"/>':"").join("")+
   '<path fill="none" stroke="currentColor" stroke-width="2" d="'+lines+'"/>'+points.map(([x,y],i)=>values[i]==null?"":'<circle data-act="week" data-i="'+i+'" cx="'+x+'" cy="'+y+'" r="6" stroke="var(--surface)" fill="currentColor" style="cursor:pointer"/>').join("")+'</svg><div class="cd-line">'+person.weeks.map((w,i)=>btn("week",display(values[i])+'<small>'+fmt(w.start)+'</small>','data-i="'+i+'"')).join("")+'</div>'+btn("week","Ver registros dos últimos 7 dias →",'data-i="3"');
  const s=$(".cd-chart select");s.value=k;s.onchange=()=>{state.metric=s.value;chart();$(".cd-chart select").focus();};
 }
 function dialog(content){
  $("dialog")?.remove();
  const d=document.createElement("dialog");
  d.innerHTML='<h2>'+e(person.name)+'</h2>'+content+btn("close","Cancelar");
  root.append(d);d.showModal();d.onclose=()=>d.remove();return d;
 }
 function records(ids){
  const rows=person.rows.filter(r=>!ids||ids.includes(r.id));
  dialog(rows.map(r=>'<article>'+row(r)+'<p>'+num(r.min)+' min · '+e(r.comment||"Sem comentário")+'</p>'+(r.feedbackId?btn("compose","Escrever retorno",'data-id="'+e(r.feedbackId)+'"'):"")+'</article>').join("")||"Sem registros no período.");
 }
 function compose(record){
  const id=person.id,ticket=serial;
  const d=dialog('<p>'+fmt(record.date)+' · '+e(record.title)+'</p><p>'+e(record.comment)+'</p><label>Editar mensagem<textarea maxlength="1200" rows="5"></textarea></label>'+btn("suggest","Sugerir feedback com Vito",person.enabled?"":"disabled")+btn("copy","Copiar")+btn("send","Enviar feedback",'class="cd-primary"')+'<p role="status"></p>');
  const input=d.querySelector("textarea"),note=d.querySelector('[role="status"]');
  
  d.onclick=async ev=>{
   const b=ev.target.closest("button");
   if(!b||b.dataset.act==="close")return;
   ev.stopPropagation();b.disabled=true;
   const text=input.value.trim();
   try{
    if(b.dataset.act==="suggest"){
     note.textContent="Preparando sugestão…";
     const before=input.value;
     const r=await post(api,{id,action:"suggest",feedbackId:record.feedbackId});
     if(!r.text){note.textContent=r.status==="limit"?"Limite atingido.":"Sugestão indisponível.";return;}
     
     if(input.value===before&&(!before||confirm("Substituir a mensagem atual?")))input.value=r.text;
     note.textContent="Revise antes de enviar.";b.textContent="Gerar outra sugestão";
    }else if(b.dataset.act==="copy"){await navigator.clipboard.writeText(text);note.textContent="Copiado.";}
    else if(text.length<3)note.textContent="Escreva pelo menos três caracteres.";
    else if(confirm("Enviar para "+person.name+"?\n\n"+text)){
     await postFeedback();
     if(ticket!==serial||!root.isConnected)return;
     d.close();await init();if($(".cd-note"))$(".cd-note").textContent="Feedback enviado.";
    }
   }catch{note.textContent="Não foi possível concluir. Tente novamente.";}
   finally{b.disabled=false;}
   function postFeedback(){return api("/api/trainer/feedback",{method:"POST",body:JSON.stringify({action:"reply",id:record.feedbackId,body:text})});}
  };
  input.focus();
 }
 root.onclick=async ev=>{
  const b=ev.target.closest("[data-act]");if(!b)return;
  const {act,id,i,team}=b.dataset;
  if(act==="reload")return init();
  if(act==="teamPage")return navigate("athletes");
  if(act==="clear"){Object.assign(state,{team:"",search:"",level:"",status:"",flag:""});return init();}
  if(act==="team")return filter("team",team);
  if(act in labels){filter("flag",state.flag===act?"":act);root.querySelector('[data-act="'+act+'"]')?.focus();return;} 
  if(act==="prev"||act==="next"){state.page+=act==="next"?1:-1;return draw();}
  if(act==="select"||act==="pending"){
   state.id=id;state.page=Math.floor(group.findIndex(p=>p.id===id)/6);draw();
   root.querySelector('[data-act="select"][aria-pressed="true"]')?.focus({preventScroll:true});
   if(act==="pending")$(".cd-body").scrollIntoView();
   return;
  }
  if(!person)return;
  const key=encodeURIComponent(person.id);
  switch(act){
   case "close":return $("dialog").close();
   case "conversation":return navigate("conversations?startAthlete="+key);
   case "history":return records();
   case "record":if(!b.closest("dialog"))return records([id]);return;
   case "sources":return records(insight?.result.ids);
   case "week":return records(person.weeks[i].ids);
   case "compose":return compose(person.rows.find(r=>r.feedbackId===id));
   case "replyNow":return person.pending?compose(person.rows.find(r=>r.feedbackId)):navigate("conversations?startAthlete="+key);
   case "profile":return navigate("athlete-profile?id="+key+"&back=dashboard");
   case "agenda":return navigate("calendar?athlete="+key);
   case "feedback":return navigate("feedback?athlete="+key);
   case "prescribe":return openWorkout([person]);
   case "ask":{
    const questions=[...(insight?[insight.result.question]:[]),"Como foi a evolução nas últimas quatro semanas?","Compare os últimos treinos leves.","Como está a consistência?","Quais sessões tiveram maior esforço?","O que preciso confirmar?","Sugira uma mensagem de feedback."];
    const d=dialog(questions.map((q,i)=>btn("question",q,'data-i="'+i+'"')).join(""));
    d.onclick=ev=>{
     const q=questions[ev.target.dataset.i];if(!q)return;
     d.close();
     window.dispatchEvent(new CustomEvent("vetra:assistant-open",{detail:{athleteId:person.id,question:q,reference:insight?.result.title}}));
    };return;
   }
   case "yes":case "no":{
    const node=$(".cd-rating");
    try{await post(api,{id:person.id,action:"rate",digest:insight.digest,value:act==="yes"});node.textContent="Avaliação registrada.";}
    catch{node.textContent="Falha ao avaliar. Atualize o painel.";}
   }
  }
 };
 await init();
};
})();