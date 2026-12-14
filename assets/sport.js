(()=>{
const paths={home:'M3 10L12 3L21 10V21H15V14H9V21H3Z',run:'M3 16L8 16L11 11L14 14L14 21M5 10L8 6L13 7L16 10H21M14 3a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0 -3 0',chart:'M4 19V13M11 19V8M18 19V4',cal:'M3 5H21V21H3ZM7 3V7M17 3V7M3 10H21M8 15L11 18L16 13',more:'M4 6H20M4 12H20M4 18H20',bell:'M5 15V10A7 7 0 0 1 19 10V15L21 18H3ZM10 21H14',user:'M8 7a4 4 0 1 0 8 0a4 4 0 1 0 -8 0M4 21a8 7 0 0 1 16 0',chat:'M3 4H21V17H9L3 21ZM8 9H16M8 13H13',star:'M12 2L15 9L22 10L17 15L18 22L12 18L6 22L7 15L2 10L9 9Z',clock:'M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0M12 6V12L16 14',search:'M3 10a7 7 0 1 0 14 0a7 7 0 1 0 -14 0M15 15L21 21'};
const icon=k=>`<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[k]}"/></svg>`;
Object.assign(paths,{heart:'M12 21L3 12C-2 5 7 0 12 7C17 0 26 5 21 12Z',share:'M12 15V2M7 7L12 2L17 7M4 11V21H20V11',lock:'M5 10H19V21H5ZM8 10V7A4 4 0 0 1 16 7V10M12 14V17',sun:'M7 12a5 5 0 1 0 10 0a5 5 0 1 0 -10 0M12 1V4M12 20V23M1 12H4M20 12H23M4 4L6 6M18 18L20 20M4 20L6 18M18 6L20 4',bike:'M1 16a4 4 0 1 0 8 0a4 4 0 1 0 -8 0M15 16a4 4 0 1 0 8 0a4 4 0 1 0 -8 0M5 16L9 8L13 16L17 8H9M7 5H11M19 16L16 4H13',gym:'M3 8V16M6 5V19M18 5V19M21 8V16M6 12H18',walk:'M11 21L13 15L10 11L11 6L6 11M11 6L16 11H20M10 11L7 17H3M12 2H13',swim:'M2 17Q5 13 9 17T16 17T23 17M3 12L12 8L7 3L4 5M14 10L17 12M18 7a2 2 0 1 0 4 0a2 2 0 1 0 -4 0',bolt:'M14 2L4 14H11L10 22L20 9H13Z'});
const tabs=['Atividades','Estatísticas','Conquistas','Sobre'],levels=['Bronze','Prata','Ouro','Platina','Diamante','Lendária'],colors=['#ee9966','#d3e1ff','#ffcf55','#63f2d4','#6bcfff','#d790ff'],goals=['Primeiro treino','Primeiros 5 km','Primeiros 10 km','Meia maratona','Maratona','100 km','500 km','1.000 km','Semana completa','30 dias de evolução','Recorde pessoal','Desafio concluído','Atleta do mês','Meta superada'],rank=[0,1,2,4,5,2,3,4,1,3,4,2,5,3],marks=['1','5K','10K','21K','42K','100','500','1K','7D','30D','RP','★','M','↑'],rules=['Concluir a primeira sessão','Correr 5 km em uma atividade','Correr 10 km em uma atividade','Completar 21,0975 km de corrida','Completar 42,195 km de corrida','Somar 100 km de corrida','Somar 500 km de corrida','Somar 1.000 km de corrida','Cumprir a agenda de 7 dias, incluindo as pausas','Cumprir as metas semanais de um ciclo de 30 dias','Melhorar uma marca em distância equivalente','Concluir um desafio da equipe','Receber o reconhecimento mensal da assessoria','Ultrapassar uma meta pessoal de regularidade'];
const sports=['Corrida','Ciclismo','Musculação','Caminhada','Natação','Funcional','Outra'],sym=['run','bike','gym','walk','swim','bolt','star'];
const metric=(x,y)=>`<div><small>${x}</small><strong>${y}</strong></div>`;
const cover=`<div class="cover"><svg viewBox="0 0 1000 125" preserveAspectRatio="none" aria-hidden="true">${Array.from({length:15},(_,i)=>`<path d="M-10 ${130+i*6}Q260 ${40-i*7} 470 ${90+i*6}T1010 ${-45+i*9}" stroke="#93e1ff" stroke-opacity=".4" fill="none" stroke-width="1.5"/>`).join('')}<path d="M710 -32L789 127L866 -32M763 -32L815 75L867 -32L923 -32L840 143" fill="none" stroke="#fff" stroke-width="23" opacity=".12"/></svg></div>`;
window.sportProfile=async(box,{api,esc,navigate,params,coach=false})=>{
const b=(k,t,c='link',alt='')=>`<button data-k="${k}" class="${c}" ${alt?'aria-label="'+alt+'"':''}>${t}</button>`;
function medal(i){let c=colors[rank[i]],a='g'+i;return `<svg class="medal ${won().includes(i)?'':'locked'}" viewBox="0 0 110 116" aria-hidden="true"><defs><linearGradient id="${a}" x1="0" y1="0" x2="1" y2=".8"><stop stop-color="white"/><stop offset=".32" stop-color="${c}"/><stop offset=".64" stop-color="#fff" /><stop offset="1" stop-color="${c}"/></linearGradient></defs><path fill="#1742a3" d="M16 3H42L58 31L38 49Z"/><path fill="#367eff" d="M94 3H68L50 33L72 49Z"/><path d="M25 3L46 39M84 3L64 39" stroke="${c}" stroke-width="4"/><path d="M55 19L95 41V87L55 110L15 87V41Z" fill="#0a1e3a" stroke="url(#${a})" stroke-width="6"/><path d="M55 27L87 45V82L55 101L23 82V45Z" fill="${c}" fill-opacity=".15" stroke="${c}"/><path d="M26 78L55 30L84 78L55 95Z" fill="${c}" opacity=".12"/><path d="M47 36L52 46H58L64 36M52 36L56 43" stroke="${c}" fill="none" stroke-width="3"/><text x="55" y="75" font-family="Geist,Arial" font-size="25" font-weight="800" text-anchor="middle" fill="url(#${a})">${marks[i]}</text>${Array.from({length:rank[i]+1},(_,j)=>`<circle cx="${55+(j-rank[i]/2)*5}" cy="85" r="1.6" fill="${c}"/>`).join('')}</svg>`}
function gallery(ids,full=false){return `<div class="medals ${full?'gallery':''}">${ids.map(i=>b('med'+i,medal(i)+goals[i]+(full?'<small>'+levels[rank[i]]+' · '+(won().includes(i)?fav.includes(i)?'★ Favorita':'Obtida':'Bloqueada')+'</small>':''),'')).join('')}</div>`}
const keys=["feed","stats","badges","heart","map","city","network","personal","photo"];
const labels=["Atividades","Estatísticas","Medalhas e XP","Frequência cardíaca","Percursos","Cidade","Rede de seguidores","Identidade e informações esportivas","Foto"];
const root=document.createElement("div");
root.className="sp";
box.replaceChildren(root);
root.innerHTML='<div class="sk" role="status">Carregando perfil…</div>';
const $=s=>root.querySelector(s),endpoint=coach?"/api/trainer/athlete-profile":"/api/athlete/sport",handle=params.get("u")||"";
const athlete=params.get("id")||"",startKey=coach?"sportFrom":"from";
const context=coach?{id:athlete,section:"sport",assessmentId:params.get("assessmentId")||""}: {handle};
const get=(extra={})=>api(endpoint+"?"+new URLSearchParams({...context,period:params.get("period")||"30",from:params.get(startKey)||"",to:params.get("to")||"",...extra}));
const post=(action,data={})=>api(endpoint,{method:"POST",body:JSON.stringify({action,handle,...data})});
let tab=[1,2,3].includes(Number(params.get("tab")))?Number(params.get("tab")):0,p,fav=[],seq=0,unit=params.get("unit")==="mi"?0.621371:1;
const won=()=>p.score?.badges||[],num=v=>v==null?"—":v.toLocaleString("pt-BR",{maximumFractionDigits:2});
const distance=m=>m==null?"—":num(m/1000*unit)+(unit===1?" km":" mi");
const time=s=>s==null?"—":Math.floor(s/60)+":"+String(Math.floor(s%60)).padStart(2,"0");
const date=d=>d?new Date(d.slice(0,10)+"T12:00Z").toLocaleDateString("pt-BR"):"—";
const event=(item,kind)=>p.events?.find(e=>e.item===item&&e.kind===kind)||{n:0};
const count=(key,n,t)=>b(key,'<strong>'+n+'</strong><small>'+t+'</small>',"");
const link=(v,ref="")=>location.origin+"/u/"+v+(ref?"?"+ref:"");
const row=x=>'<div class="line">'+x+'</div>';
const hint=t=>'<p class="card">'+t+'</p>';
const panel=(title,body)=>'<section class="card stack"><h2>'+title+'</h2>'+body+'</section>';
function show(title,html){
 let dlg=$("dialog");
 if(!dlg){dlg=document.createElement("dialog");root.append(dlg);dlg.onclose=()=>dlg.remove();}
 dlg.setAttribute("aria-label",title);
 dlg.innerHTML='<div class="bt"><h2>'+esc(title)+'</h2>'+b("close","×","ico","Fechar")+'</div><div class="stack">'+html+'</div><p role="alert"></p>';
 if(!dlg.open)dlg.showModal();
 dlg.scrollTop=0;
}
function error(msg){
 if($("dialog"))$("dialog [role=alert]").textContent=msg;
 else{root.querySelector(".toast")?.remove();const el=document.createElement("div");el.className="toast";el.role="alert";el.textContent=msg;root.append(el);setTimeout(()=>el.remove(),3800);}
}
function syncUrl(){
 if(!root.isConnected)return;
 params.set("tab",tab);params.set("unit",unit===1?"km":"mi");
 history.replaceState(history.state,"",location.pathname.startsWith("/u/")?location.pathname+"?"+params:(coach?"#athlete-profile?":"#profile?")+params);
}
function activity(x,i,detail=false){
 const like=event(x.id,"like"),comments=event(x.id,"comment"),d=x.detail;
 const pace=x.m>0&&x.s>0?(x.kind===1?metric("Velocidade",num(x.m*3.6*unit/x.s)+(unit===1?" km/h":" mph")):x.kind===4?metric("Ritmo",time(x.s*100/x.m)+"/100 m"):[0,3].includes(x.kind)?metric("Ritmo",time(x.s*1000/x.m/unit)+(unit===1?" /km":" /mi")):""):"";
 const head='<div class="bt"><div class="row"><div class="sport kind'+x.kind+'">'+icon(sym[x.kind])+'</div><div><h2>'+esc(x.title||sports[x.kind])+'</h2><small>'+sports[x.kind]+' · '+date(x.date)+(x.stamp?" · "+new Date(x.stamp).toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit",timeZone:"America/Sao_Paulo"}):"")+'</small></div></div>↗</div>'+
 '<div class="metrics">'+(x.m!=null?metric("Distância",distance(x.m)):"")+metric("Tempo",x.s==null?"—":num(x.s/60)+" min")+pace+(x.kind===5&&d?.effort?metric("Esforço",d.effort+"/10"):"")+'</div>'+
 '<div class="bt"><small>'+esc(x.provider||"")+'</small><div class="row">'+(x.record?'<span class="pill">Recorde pessoal</span>':"")+(x.xp?'<span class="pill">+'+x.xp+' XP</span>':"")+'</div></div>';
 if(detail)return head+[x.hr!=null?"FC média · "+x.hr+" bpm":"",x.kcal!=null?"Energia · "+x.kcal+" kcal":"",d?.planned?"Previsto · "+d.planned+" min":"",d?.km?"Distância prevista · "+distance(d.km*1000):"",d?.blocks,d?.effort?"Esforço · "+d.effort+"/10":"",d?.feedback?"Retorno · "+d.feedback:"",d?.note,"Percurso indisponível ou protegido."].filter(Boolean).map(s=>row(esc(s))).join("")+(!p.mine&&p.member?b("report:"+x.id,"Denunciar atividade"):"");
 return '<article class="card stack">'+b("run:"+i,head,"open")+(coach?"":'<div class="act">'+(p.member?b("like:"+i,icon("heart")+(like.own?"Curtiu":"Curtir")+" "+like.n,like.own?"link":"")+b("thread:"+i,icon("chat")+"Comentar "+comments.n,""):"")+b("share:"+x.id,icon("share"),"","Compartilhar atividade")+'</div>')+'</article>';
}
function statistics(){
 const a=p.stats,period=params.get("period")||"30",months=Object.entries(a.months).slice(0,6).reverse();
 const graph=(k,title)=>'<h3>'+title+'</h3><div class="chart">'+months.map(([m,v])=>'<div>'+num(k==="m"&&v.m!=null?v.m/1000*unit:v[k])+'<i style="height:'+100*(v[k]||0)/Math.max(1,...months.map(([,r])=>r[k]||0))+'px"></i>'+m.slice(5)+'/'+m.slice(2,4)+'</div>').join("")+'</div>';
 return panel("Evolução",'<div class="bt"><select aria-label="Período" id="period">'+Object.entries({"7":"7 dias","30":"30 dias","90":"90 dias",year:"Ano atual",all:"Todo o histórico",custom:"Personalizado"}).map(([v,t])=>'<option value="'+v+'" '+(period===v?"selected":"")+'>'+t+'</option>').join("")+'</select>'+b("unit",unit===1?"km":"mi","btn sub")+'</div>'+
 (period==="custom"?'<label>Início<input type="date" id="from" value="'+esc(params.get(startKey))+'"></label><label>Fim<input type="date" id="to" value="'+esc(params.get("to"))+'"></label>'+b("applyDates","Aplicar intervalo"):"")+
 (!a.count?"Sem atividades neste período.":'<div class="metrics">'+metric("Atividades",a.count)+metric("Distância",distance(a.m))+metric("Tempo",a.s==null?"—":num(a.s/60)+" min")+metric("Ritmo · corrida",a.pace?time(a.pace/unit)+(unit===1?"/km":"/mi"):"—")+metric("Dias ativos",a.days)+metric("Por semana ativa",num(a.count/a.weeks))+'</div>'+graph("count","Atividades por mês")+graph("m","Distância mensal · "+(unit===1?"km":"mi"))+'<h3>Modalidades</h3>'+a.types.map((n,i)=>n?row(sports[i]+" · "+n+'<div class="track"><i style="width:'+100*n/a.count+'%"></i></div>'):"").join("")+'<h3>Consistência</h3>'+a.weeks+' semana(s) com atividade<h3>Melhores marcas validadas · corrida</h3>'+(Object.entries(a.records).map(([m,r])=>row(distance(+m)+" · "+time(r.s)+" min · "+date(r.date))).join("")||"Sem marcas comparáveis.")+'<small>Elevação e metas sem dados disponíveis neste recorte.</small>'));
}
function render(){
 const s=p.score,n=p.network,guest=!p.mine;
 fav=p.favorites||[];
 const xp=s?'<div class="xp"><div class="bt"><b>'+s.rank+' · '+num(s.xp)+' XP</b>'+b("xp",s.remaining+' XP até o nível '+(s.level+1)+' →')+'</div>'+b("xp",'<div class="track" role="progressbar" aria-label="Progresso do nível" aria-valuenow="'+(100-s.remaining)+'"><i style="width:'+(100-s.remaining)+'%"></i></div>',"xpbar","Histórico de experiência")+'</div>':"";
 const actions=coach?b("followup","Acompanhamento","btn")+b("message",icon("chat"),"ico","Enviar mensagem"):guest?p.member?b(p.relation?"unfollow":"follow",p.relation==="following"?"Deixar de seguir":p.relation?"Cancelar pedido":p.hidden?"Solicitar acesso":"Seguir","btn")+b("safety","•••","ico","Segurança"):b("login","Entrar na Vetra","btn"):b("edit","Editar perfil","btn");
 const identity='<section class="hero card">'+cover+'<div class="bio"><div class="portrait"><img alt="Foto de perfil" src="'+(p.photo?(coach?"/api/profile/photo?userId="+encodeURIComponent(athlete):p.mine?"/api/profile/photo":endpoint+"?action=photo&handle="+encodeURIComponent(p.handle)):"/assets/avatar-neutral.svg")+'">'+(s?'<span class="badge">◆ Nível '+s.level+'</span>':"")+'</div><div class="stack identity"><h1>'+esc(p.name||"@"+p.handle)+'</h1><small>'+[p.handle&&p.name?"@"+p.handle:"",p.sport,p.city].filter(Boolean).map(esc).join(" · ")+'</small><p>'+esc(p.bio)+'</p></div><div class="side stack"><div class="numbers">'+(n?count("network",n.followers,"Seguidores")+count("network",n.following,"Seguindo"):"")+(p.count!=null?count("tab0",p.count,"Atividades"):"")+'</div><div class="row">'+actions+(!coach&&!p.hidden?b("share",icon("share"),"ico","Compartilhar perfil"):"")+(guest?"":b("privacy",icon("lock"),"ico","Privacidade"))+'</div></div>'+xp+'</div></section>';
 const high=s&&tab===0?'<section class="card stack"><div class="bt"><h2>Em destaque</h2>'+(p.mine?b("tab2","Editar"):"")+'</div>'+(fav.length?gallery(fav):"Nenhuma medalha em destaque.")+b("tab2","Ver todas as conquistas →")+'</section>':"";
 const badgeBox=s?panel("Vetra XP","Nível "+s.level+" · "+s.rank+b("xp","Níveis e histórico →")):"";
 const body=[()=>p.feed?.map((x,i)=>activity(x,i)).join("")+(p.cursor?b("more","Carregar mais atividades","btn sub"):p.count?"":hint("Nenhuma atividade registrada.")),statistics,()=>panel("Conquistas · "+won().length+" de 14","Toque em uma medalha para consultar os requisitos."+gallery(goals.map((_,i)=>i),true)),()=>panel("Sobre",'<p>'+esc(p.bio)+'</p>'+[p.sport,p.goal,p.city,p.team,p.coach&&"Treinador responsável · "+p.coach,p.watch&&"Relógio · "+p.watch,p.joined?"Na Vetra desde "+date(p.joined):"",p.stats?.types.map((n,i)=>n?sports[i]:"").filter(Boolean).join(" · ")].filter(Boolean).map(t=>row(esc(t))).join("")+(p.mine?b("account","Cadastro, foto e treinadores","btn"):""))];
 const menu='<nav class="tabs" aria-label="Seções do perfil">'+tabs.map((t,i)=>b("tab"+i,t,i===tab?"on":"")).join("")+'</nav>';
 const tools=p.mine?b("search","Buscar atletas")+b("network","Minha rede")+(p.review.length?b("review","Revisar possíveis duplicatas · "+p.review.length):""):"";
 root.innerHTML=identity+(p.hidden?hint("Perfil privado. Aguarde a aprovação para ver os conteúdos compartilhados."):menu+'<div class="grid"><aside class="stack">'+(coach?'<section class="card"><details><summary>Ações do treinador</summary><div class="stack">'+b("calendar","Ver treinos","btn sub")+b("feedback","Enviar feedback","btn sub")+b("calculator","Avaliação de corrida","btn sub")+'</div></details></section>':"")+high+(tab===2?badgeBox:"")+'<div class="desktop stack">'+(tab===2?"":badgeBox)+(p.mine?b("privacy","Gerenciar privacidade","btn sub"):"")+'</div></aside><div class="stack feed">'+(coach&&tab<2?'<small>Somente treinos deste acompanhamento</small>':"")+([p.feed,p.stats,s,p.name][tab]?body[tab]():hint(coach?"O atleta não compartilhou as conquistas.":"Esta seção é privada."))+'</div></div>')+'<div class="row">'+tools+(guest&&p.member?b("home","Meu perfil"):"")+'</div>';
 $(".portrait img").onerror=function(){this.onerror=null;this.src="/assets/avatar-neutral.svg";};
 $(".tabs .on")?.setAttribute("aria-current","page");
}
async function load(sync=false){
 const ticket=++seq;
 const data=await get();
 if(!root.isConnected||ticket!==seq)return;
 p=data;render();
 if(sync&&p.mine){
  const updated=await post("sync");
  if(!root.isConnected||ticket!==seq)return;
  if(updated.promoted||updated.earned?.length)show(updated.promoted?"Você alcançou o nível "+p.score.level+"!":"Conquista desbloqueada!",'<p class="unlock">Sua dedicação está construindo sua história na Vetra.</p>'+gallery(updated.earned||[])+b("tab2","Ver minha evolução")+b("share","Compartilhar conquista")+b("close","Continuar"));
 }
}
function privacy(){
 show("Privacidade","Defina quem pode consultar cada informação. Perfil privado restringe até itens públicos aos seguidores aprovados."+
 keys.map((k,i)=>'<label>'+labels[i]+'<select id="pol'+i+'">'+["Público","Seguidores aprovados","Somente eu"].map((v,j)=>'<option value="'+j+'" '+((p.policy[k]??2)===j?"selected":"")+'>'+v+'</option>').join("")+'</select></label>').join("")+
 '<small>Percursos sem proteção suficiente nunca são exibidos. A identidade inclui objetivo e assessoria. Estes controles não autorizam o Vito.</small>'+
 ["Perfil privado","Aparecer na busca pelo @","Receber avisos sociais"].map((t,i)=>'<label><input type="checkbox" id="set'+i+'" '+([p.private,p.listed,p.alerts][i]?"checked":"")+'> '+t+'</label>').join("")+b("savePrivacy","Salvar privacidade","btn"));
}
function med(i){
 const unlocked=won().includes(i),item="m"+i,cheer=event(item,"cheer");
 show(goals[i],medal(i)+levels[rank[i]]+" · "+(unlocked?"Conquistada":"Bloqueada")+row(rules[i])+(p.score.progress?num(p.score.progress[i])+"% concluído":"")+
 (!unlocked?([9,11,12,13].includes(i)?"Requer validação oficial indisponível no momento.":""):
 (p.mine?b("fav:"+i,fav.includes(i)?"Remover destaque":"Adicionar aos destaques","btn")+(fav.indexOf(i)>0?b("first:"+i,"Mover para o início"):"")+"Celebrações · "+cheer.n:p.member?b("cheer:"+i,(cheer.own?"Celebrado":"Celebrar")+" · "+cheer.n,"btn"):"")+(coach?"":b("share:m"+i,"Compartilhar medalha"))));
}
async function network(){
 const {relations}=await get({action:"network"});
 show("Rede de atletas",relations.map(r=>{
  const h=esc(r.handle),state=r.state==="blocked"?"Bloqueado":r.state==="pending"?(r.outgoing?"Pedido enviado":"Solicitação"):r.outgoing?"Seguindo":"Seguidor";
  return row(state+" · "+b("visit:"+h,"@"+h)+(p.mine?'<div class="row">'+(r.state==="blocked"?b("unblock:"+h,"Desbloquear"):r.outgoing?b("unfollow:"+h,r.state==="pending"?"Cancelar pedido":"Deixar de seguir"):(r.state==="pending"?b("accept:"+h,"Aceitar"):"")+b("remove:"+h,r.state==="pending"?"Recusar":"Remover"))+'</div>':""));
 }).join("")||"Nenhuma conexão visível.");
}
async function thread(i){
 const item=p.feed[i].id;
 const {comments}=await get({action:"thread",item});
 show("Comentários",'<label>Comentar<textarea maxlength="500"></textarea></label>'+b("send:"+i,"Publicar comentário","btn")+(comments.map(c=>row(b("visit:"+esc(c.handle),"@"+esc(c.handle))+'<p>'+esc(c.body)+'</p><div class="row">'+(c.own?b("change:"+i+":"+c.id,"Editar"):b("report:"+item+":"+c.id,"Denunciar"))+(c.own||p.mine?b("delete:"+i+":"+c.id,"Excluir"):"")+'</div>')).join("")||"Sem comentários."));
}
async function share(item="",height=1350){
 if(!p.handle)return show("Compartilhar","Defina seu @ para criar um link."+b("edit","Editar perfil"));
 const badge=/^m\d+$/.test(item);
 const publicData=await get({handle:p.handle,action:"public",item});
 if(publicData.hidden||item&&(badge?!publicData.score?.badges.includes(+item.slice(1)):!publicData.feed?.length))return show("Conteúdo protegido","Somente conteúdos públicos podem ser compartilhados.");
 const url=link(p.handle,item?badge?"tab=2&medal="+item.slice(1):"item="+item:"");
 const qr=window.qrcode(0,"M");qr.addData(url);qr.make();
 show("Compartilhar",'<canvas aria-label="Prévia do cartão" width="1080" height="'+height+'"></canvas><div class="row">'+[["Stories",1920],["Quadrado",1080],["Vertical",1350]].map(([k,n])=>b("size:"+item+":"+n,k)).join("")+'</div><input aria-label="Link público" readonly value="'+esc(url)+'"><small>Cópias exportadas não poderão ser recolhidas.</small><div class="row">'+b("copy","Copiar link")+b("native:"+item,"Compartilhar")+b("wa:"+item,"WhatsApp")+b("download:"+item,"Baixar PNG")+'</div>');
 const canvas=$("canvas"),ctx=canvas.getContext("2d"),grad=ctx.createLinearGradient(0,0,1080,height);
 grad.addColorStop(0,"#1552e8");grad.addColorStop(.6,"#081427");ctx.fillStyle=grad;ctx.fillRect(0,0,1080,height);
 const image=async(src,x,y,w,h)=>{const im=new Image();im.src=src;try{await im.decode();ctx.drawImage(im,x,y,w,h);}catch{}};
 await image("/assets/vetra-logo-branco.svg",72,64,280,100);
 const text=(t,y,size)=>{ctx.fillStyle="white";ctx.font="700 "+size+"px Geist, sans-serif";ctx.fillText(t,72,y,920);};
 if(publicData.photo)await image(endpoint+"?action=photo&handle="+p.handle,800,60,176,176);
 text(publicData.name||"@"+p.handle,310,72);text(["@"+p.handle,publicData.sport].filter(Boolean).join(" · "),383,42);
 if(publicData.score)text("Nível "+publicData.score.level+" · "+publicData.score.rank,475,48);
 if(publicData.count!=null)text(publicData.count+" atividades",550,44);
 if(item&&!badge)text(sports[publicData.feed[0].kind]+" · "+distance(publicData.feed[0].m),640,50);
 const ids=badge?[+item.slice(1)]:publicData.favorites||[];
 for(const [j,i] of ids.entries())await image("data:image/svg+xml;charset=utf-8,"+encodeURIComponent(medal(i).replace("<svg ",'<svg xmlns="http://www.w3.org/2000/svg" ')),70+j*185,height-320,170,180);
 await image(qr.createDataURL(10,40),710,height-357,300,300);
 const current=()=>get({handle:p.handle,action:"public",item}).then(x=>JSON.stringify(x)===JSON.stringify(publicData));
 canvas.valid=current;
 canvas.send=async action=>{
  if(!await current())throw Error("O perfil mudou. Reabra o compartilhamento.");
  if(action==="wa")return window.open("https://wa.me/?text="+encodeURIComponent(url),"_blank","noopener");
  const file=new File([await new Promise(r=>canvas.toBlob(r))],"vetra.png",{type:"image/png"});
  if(action==="native"&&navigator.share)return navigator.share(navigator.canShare?.({files:[file]})?{files:[file],url}:{url});
  const a=document.createElement("a");a.href=URL.createObjectURL(file);a.download=file.name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
 };
}
root.onchange=async ev=>{
 if(ev.target.id!=="period")return;
 params.set("period",ev.target.value);params.delete(startKey);params.delete("to");syncUrl();
 try{await load();$("#period")?.focus();}catch(e){error(e.message);}
};
root.onclick=async ev=>{
 const button=ev.target.closest("[data-k]");if(!button)return;
 const [k,v="",id=""]=button.dataset.k.split(":"),i=+v;
 const field=s=>$(s).value.trim();
 const close=()=>$("dialog")?.close();
 const refresh=async()=>{close();await load();};
 try{
  if(/^tab\d$/.test(k)){tab=+k[3];syncUrl();render();$(".tabs .on").focus({preventScroll:true});return;}
  if(/^med\d+$/.test(k))return med(+k.slice(3));
  switch(k){
   case "close":return close();
   case "retry":return await load(true);
   case "followup":return navigate("athlete-profile?"+new URLSearchParams({...Object.fromEntries(params),section:"followup"}));
   case "message":return navigate("conversations?startAthlete="+encodeURIComponent(athlete));
   case "calendar":case "feedback":case "calculator":return navigate(k+"?athlete="+encodeURIComponent(athlete));
   case "account":return navigate("profile?cadastro=1");
   case "edit":return show("Editar perfil",'<label>Nome de usuário<input id="handle" maxlength="31" placeholder="@seu.nome" value="'+esc(p.handle)+'"></label>'+b("check","Conferir disponibilidade")+'<label>Modalidade principal<input id="sport" maxlength="40" value="'+esc(p.sport)+'"></label><label>Cidade<input id="city" maxlength="60" value="'+esc(p.city)+'"></label><label>Biografia<textarea maxlength="240">'+esc(p.bio)+'</textarea></label><small>Ao mudar seu @, o link anterior deixará de apontar para seu perfil.</small>'+b("save","Salvar","btn")+b("account","Cadastro, foto, disponibilidade e treinadores"));
   case "check":return error((await get({action:"available",handle:field("#handle")})).available?"Disponível":"Indisponível ou inválido.");
   case "save":await post("save",{handle:field("#handle"),sport:field("#sport"),bio:field("textarea"),city:field("#city")});if(handle)return navigate("profile?tab=0");return await refresh();
   case "privacy":return privacy();
   case "savePrivacy":await post("privacy",{policy:Object.fromEntries(keys.map((k,j)=>[k,+field("#pol"+j)])),private:$("#set0").checked,listed:$("#set1").checked,alerts:$("#set2").checked});return await refresh();
   case "xp":{
    const ledger=p.mine?(await get({action:"ledger"})).ledger:[];
    return show("Vetra XP",'<h3>'+p.score.rank+" · Nível "+p.score.level+'</h3>'+p.score.xp+" XP · Faltam "+p.score.remaining+" XP para o próximo nível.<p>Participação, sem classificação de condicionamento. Primeira conclusão do dia vale 10 XP em até cinco dias. Meta ou desafio validado vale 20 XP por semana. Limite de 70 XP.</p>"+'<div class="levels">'+["1 Iniciante","6 Explorador","11 Atleta","21 Competidor","36 Elite","51 Lenda Vetra"].map(x=>"<b>"+x+"</b>").join("")+'</div>'+ledger.map(l=>row(date(l.event.replace("bonus:",""))+" · "+(l.points<0?"Estorno":l.event.startsWith("bonus")?"Meta ou desafio":"Treino concluído")+" · "+l.points+" XP")).join(""));
   }
   case "fav":case "first":{
    const next=fav.filter(x=>x!==i);
    if(k==="first")next.unshift(i);else if(!fav.includes(i))next.push(i);
    if(next.length>3)return error("Remova uma favorita antes de adicionar a quarta.");
    await post("favorites",{favorites:next});return await refresh();
   }
   case "review":return show("Possíveis duplicatas","Fora dos totais até sua conferência."+p.review.map(r=>row(esc(r.provider)+" · "+date(r.date)+" · "+distance(r.m)+" · "+time(r.s)+'<div class="row">'+b("separate:"+r.id,"Atividade distinta")+b("duplicate:"+r.id,"Já contabilizada")+'</div>')).join(""));
   case "separate":case "duplicate":await post("review",{item:v,decision:k});close();return await load(true);
   case "more":{
    const cursor=p.cursor;button.disabled=true;
    try{
     const data=await get({cursor});
     if(!data.feed||data.hidden){await load();return;}
     if(p.cursor!==cursor)return;
     const old=p.feed.length;
     p.feed.push(...data.feed);(p.events??=[]).push(...(data.events||[]));p.cursor=data.cursor;render();
     $('[data-k="run:'+old+'"]')?.focus();
    }finally{button.disabled=false;}return;
   }
   case "run":return show("Detalhes da atividade",activity(p.feed[i],i,true));
   case "unit":unit=unit===1?.621371:1;syncUrl();return render();
   case "applyDates":{
    const from=field("#from"),to=field("#to");
    if(!from||!to||from>to)return error("Revise o intervalo.");
    params.set(startKey,from);params.set("to",to);syncUrl();return await load();
   }
   case "login":return location.assign("/app");
   case "home":return navigate("profile?tab=0");
   case "visit":return navigate("profile?u="+encodeURIComponent(v));
   case "network":return await network();
   case "search":return show("Buscar atletas",'<label>Nome ou @<input maxlength="50" id="term"></label>'+b("find","Pesquisar","btn")+'<div id="results" class="stack"></div>');
   case "find":$("#results").innerHTML=(await get({action:"search",term:field("#term")})).people.map(r=>b("visit:"+esc(r.handle),esc(r.name)+" @"+esc(r.handle))).join("")||"Nenhum atleta disponível. Use ao menos dois caracteres.";return;
   case "safety":return show("Segurança",b("block","Bloquear")+b("report","Denunciar perfil"));
   case "block":await post(k);return navigate("profile?tab=0");
   case "remove":case "accept":case "unblock":case "follow":case "unfollow":
    await post(k,{handle:v||handle});await refresh();if(v)await network();return;
   case "like":case "cheer":{
    const key=k==="like"?p.feed[i].id:"m"+i;
    const e=event(key,k);
    await post(k,{item:key,on:!e.own});
    if(!p.events.includes(e))p.events.push(Object.assign(e,{kind:k,item:key}));
    e.n+=e.own?-1:1;e.own=!e.own;render();if(k==="cheer")med(i);return;
   }
   case "thread":return await thread(i);
   case "change":$("textarea").value=button.closest(".line").querySelector("p").textContent;$("textarea").dataset.id=id;$("textarea").focus();return;
   case "delete":case "send":{
    const item=p.feed[i].id;
    await post(k==="delete"?"delete":"comment",{item,comment:id||$("textarea").dataset.id,body:field("textarea")});
    const data=await get({item});p.events=p.events.filter(e=>e.item!==item).concat(data.events);render();return await thread(i);
   }
   case "report":return show("Denunciar",'<label>Motivo<select id="reason">'+["Assédio","Spam","Conteúdo inadequado","Violação de privacidade","Falsa identidade","Outros"].map((t,j)=>'<option value="'+j+'">'+t+'</option>').join("")+'</select></label>'+b("flag:"+v+":"+id,"Enviar denúncia","btn"));
   case "flag":await post("report",{item:v,comment:id,reason:+field("#reason")});close();return error("Denúncia registrada.");
   case "share":return await share(v);
   case "size":return await share(v,+id);
   case "copy":if(!await $("canvas").valid())return error("Atualize a prévia.");await navigator.clipboard.writeText(field("dialog input"));return error("Link copiado.");
   case "native":case "wa":case "download":return await $("canvas").send(k);
  }
 }catch(e){error(e.message||"Tente novamente.");}
};
try{
 await load(true);
 if(coach)return;
 if(params.has("network"))await network();
 if(params.has("item")){
  const x=(await get({item:params.get("item")})).feed?.[0];
  if(x)show("Detalhes da atividade",activity(x,0,true));else error("Atividade indisponível.");
 }
 const id=+params.get("medal");
 if(params.has("medal")&&won().includes(id))med(id);
}catch(e){root.innerHTML=hint(esc(e.message)+" "+b("retry","Tentar novamente"));}
};
})();