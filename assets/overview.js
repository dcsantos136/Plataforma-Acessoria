// Os painéis de análise permanecem montados para preservar filtros e respostas.
function renderOverview(box,data,people){
 const athlete=!!data, today=localToday(), week=iso(monday(localDate(today)));
 const panel=box.firstElementChild, previous=box.querySelector(".ux-home");
 if(previous)return;
 const pending=people?.reduce((n,p)=>n+p.pending,0);
 const row=(url,title,sub)=>'<a href="#'+url+'"><span>'+title+'<small>'+esc(sub)+'</small></span>→</a>';
 const link=(url,title)=>'<a class="ux-action" href="#'+url+'">'+title+' →</a>';
 const overview=document.createElement("div");
 overview.className="ux-home";
 const progress=athlete?data.week.completed+" de "+data.week.total+" concluídos · "+(data.distance.value==null?"Distância não informada":Number(data.distance.value).toLocaleString("pt-BR")+" km")+(data.week.consistencyPercent==null?"":" · "+data.week.consistencyPercent+"% de consistência"):"";
 overview.innerHTML=`<div>
 <section class="ux-hero"><strong>Hoje · ${athlete?"Próxima sessão":"Acompanhamento"}</strong>
 <h2>${athlete?"Seu treino de hoje":"Quem precisa de retorno?"}</h2>
 <div id="ux-today">${athlete?'<p role="status">Consultando sessões…</p>':'<p>'+(!pending?"Nenhum retorno pendente.":pending+" retorno(s) pendente(s) · "+people.filter(p=>p.pending).slice(0,3).map(p=>esc(p.name)).join(", "))+'</p>'+link(pending?"feedback":"athletes",pending?"Revisar retornos":"Ver atletas")}</div></section>
 <section><header><h2>${athlete?"Minha semana":"Planejamento"}</h2><a href="#calendar">Abrir agenda</a></header>
 <div class="ux-week"></div><div class="ux-list">${athlete?row("running-week","Semana de corrida","Blocos e execução da semana publicada")+row("records","Histórico","Registros e retornos por sessão"):row("workouts","Planos e treinos","Prescrição, rascunhos e revisão")+row("records","Registros","Execuções pendentes e histórico")}</div></section></div>
 <div><section><header><h2>${athlete?"Minha evolução":"Equipe"}</h2>${VetraNav.icon("chart")}</header>
 <div class="ux-list">${athlete?row("reports","Progresso semanal",progress)+row("feedback","Retornos do treinador","Abra o treino que originou a resposta"):row("athletes","Meus atletas",people.length+" na carteira · Vínculos")+row("reports","Situação da equipe","Indicadores e relatórios")}</div>
 ${athlete?"":'<button id="ux-invite">Convidar atleta</button>'}</section>
 <section class="ux-vito"><h2><img src="/assets/vito-chat.svg" alt=""> Vito</h2>
 ${athlete?"":"<p>Escolha um atleta para consultar os registros autorizados.</p>"}
 <button id="ux-more" aria-expanded="false">${athlete?"Desempenho detalhado":"Abrir acompanhamento →"}</button></section></div>`;
 box.prepend(overview);
 const more=overview.querySelector("#ux-more");
 if(athlete)overview.querySelector(".ux-vito h2").remove();
 if(athlete)more.before(panel.querySelector(".performance-insight"),panel.querySelector("#performance-sources"));
 else overview.querySelector("#ux-invite").onclick=()=>openAthlete();
 panel.hidden=true;
 more.onclick=()=>{
  panel.hidden=!panel.hidden;more.setAttribute("aria-expanded",String(!panel.hidden));
  if(!panel.hidden){panel.tabIndex=-1;panel.focus();panel.scrollIntoView({block:"start"});}
 };
 const calendar=overview.querySelector(".ux-week");
 const hero=overview.querySelector("#ux-today");
 const draw=async()=>{
  let sessions;
  try{
   const response=await api((athlete?"/api/athlete/workouts?view=calendar&start=":"/api/trainer/workouts?view=agenda&start=")+week);
   sessions=response.workouts;
  }catch{
   if(!overview.isConnected)return;
   calendar.innerHTML='<button>Agenda indisponível · Tentar novamente</button>';
   calendar.firstChild.onclick=draw;
   if(athlete)hero.innerHTML='<p>Não foi possível consultar o treino.</p>'+link("workouts","Ver treinos");
   return;
  }
  if(!overview.isConnected)return;
  const route=(day,w)=>"calendar?"+new URLSearchParams({week,day,...(w?{workout:w.id}:{})});
  calendar.innerHTML=["Seg","Ter","Qua","Qui","Sex","Sáb","Dom"].map((label,i)=>{
   const date=panelDateShift(week,i),list=sessions.filter(w=>w.workout_date===date);
   const state=list.map(w=>w.status==="released"&&date<today?"Sem registro":workoutStatus(w)).join(", ");
   return '<a href="#'+route(date,list.length===1?list[0]:null)+'" '+(date===today?'aria-current="date"':'')+' aria-label="'+fmt(date)+' · '+esc(state||"Sem sessão")+'"><small>'+label+'</small>'+Number(date.slice(-2))+(list.length?'<span>'+ (list.every(w=>w.status==="completed")?"✓":date<today?"!":list.length)+'</span>':'')+'</a>';
  }).join("");
  if(!athlete){
   const next=sessions.filter(w=>w.workout_date>=today&&w.status==="released").sort((a,b)=>a.workout_date.localeCompare(b.workout_date))[0];
   if(next)calendar.insertAdjacentHTML("afterend",'<a href="#'+route(next.workout_date,next)+'">'+esc(fmt(next.workout_date)+" · "+next.title)+'</a>');
   return;
  }
  const list=sessions.filter(w=>w.workout_date===today);
  const w=list.find(w=>w.status==="released"&&!w.execution_outcome)||list[0];
  if(!w){
   const next=data.nextWorkout;
   hero.innerHTML='<p>Nenhuma sessão publicada para hoje.'+(next?' Próximo treino · '+esc(next.title)+' · '+fmt(next.date):' Consulte a agenda ou fale com seu treinador.')+'</p>'+link(next?"calendar?day="+next.date+"&week="+iso(monday(localDate(next.date))):"workouts","Ver treinos");
   return;
  }
  const info=[w.title,w.modality,w.objective,w.duration_minutes&&w.duration_minutes+" min",w.distance_km&&w.distance_km+" km",w.intensity_text||w.intensity,w.prescription,w.notes].filter(Boolean);
  hero.innerHTML='<p>'+esc(info.join(" · "))+'</p>'+link(route(today,w),w.status==="released"&&!w.execution_outcome?"Ver treino":"Ver resultado")+(w.status==="released"&&!w.execution_outcome?'<button class="ux-action">Registrar execução</button>':link("reports","Evolução"));
  const record=hero.querySelector("button");
  if(record)record.onclick=()=>w.source==="running_planner"?recordRunning(w.id,w.trainer_name,()=>navigate("dashboard")):openCompletion(w.id,()=>navigate("dashboard"),null,{trainerName:w.trainer_name});
 };
 draw();
}