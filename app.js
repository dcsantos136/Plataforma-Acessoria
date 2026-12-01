const $=(s,root=document)=>root.querySelector(s), $$=(s,root=document)=>Array.from(root.querySelectorAll(s));
const api=async(path,opts={})=>{const r=await fetch(path,Object.assign({credentials:"same-origin",headers:{"content-type":"application/json"}},opts));const d=await r.json().catch(()=>({}));if(!r.ok)throw Object.assign(new Error(d.error||"Não foi possível concluir."),{status:r.status});return d;};
const esc=x=>String(x==null?"":x).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const initials=n=>String(n||"V").trim().split(/\s+/).slice(0,2).map(x=>x[0]||"").join("").toUpperCase()||"V";
const avatarAsset=gender=>"/assets/avatar-"+(gender==="feminino"?"feminine":gender==="masculino"?"masculine":"neutral")+".svg";
function setUserAvatar(node,account){if(!node||!account)return;node.replaceChildren();const img=document.createElement("img");img.className="avatar-photo";img.alt="Foto de "+account.name;img.src="/api/profile/photo";img.onerror=()=>{img.onerror=null;img.src=avatarAsset(account.gender);};node.append(img);}
function installPwa(){let promptEvent=null;const button=$("#pwa-install"),ios=/iphone|ipad|ipod/i.test(navigator.userAgent),standalone=matchMedia("(display-mode: standalone)").matches||navigator.standalone===true;if(standalone)return;window.addEventListener("beforeinstallprompt",event=>{event.preventDefault();promptEvent=event;button.hidden=false;});window.addEventListener("appinstalled",()=>{promptEvent=null;button.hidden=true;toast("Vetra instalada no dispositivo.");});if(ios)button.hidden=false;button.onclick=async()=>{if(promptEvent){promptEvent.prompt();const choice=await promptEvent.userChoice;if(choice?.outcome==="accepted")button.hidden=true;promptEvent=null;return;}toast(ios?"No Safari, toque em Compartilhar e depois em Adicionar à Tela de Início.":"Abra o menu do navegador e escolha Instalar Vetra ou Adicionar à tela inicial.");};if("serviceWorker"in navigator)window.addEventListener("load",()=>navigator.serviceWorker.register("/sw.js",{scope:"/"}).catch(()=>{}));}
const iso=d=>{d=new Date(d);return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");};
const localDate=s=>new Date(String(s).slice(0,10)+"T12:00:00");
const fmt=s=>localDate(s).toLocaleDateString("pt-BR",{day:"2-digit",month:"short"});
const monday=d=>{d=new Date(d);d.setHours(12,0,0,0);d.setDate(d.getDate()-(d.getDay()+6)%7);return d;};
let user=null,screen="signup",role="treinador(a)",providers={},page="dashboard",start=monday(new Date()),athletes=[],overview=null,activeAssessmentId=null,pendingInviteToken="",pendingInvitation=null;
let pendingSocialRegistration=new URLSearchParams(location.search).get("auth")==="role-required"||sessionStorage.getItem("vetra_social_role_required")==="1";
if(new URLSearchParams(location.search).get("auth")==="role-required")sessionStorage.setItem("vetra_social_role_required","1");
function toast(msg,bad){const el=document.createElement("div");el.className="toast"+(bad?" error":"");el.textContent=msg;document.body.append(el);setTimeout(()=>el.remove(),3500);}
function auth(screenName,msg){
 $("#app-loading")?.remove();
 screen=screenName;$("#auth-view").classList.remove("is-hidden");$("#coach-view").classList.add("is-hidden");
 const invite=Boolean(pendingInvitation),inviteSignup=invite&&screen==="signup",socialSignup=pendingSocialRegistration&&screen==="signup"&&!invite;
 if(socialSignup){role="treinador(a)";$(".role[data-role='treinador(a)']").classList.add("active");$(".role[data-role='treinador(a)']").setAttribute("aria-selected","true");$(".role[data-role='atleta']").classList.remove("active");$(".role[data-role='atleta']").setAttribute("aria-selected","false");}
 $("#auth-eyebrow").textContent=socialSignup?"CADASTRO SOCIAL":invite?"CONVITE DA ASSESSORIA":screen==="signup"?"COMECE SUA JORNADA":"BEM-VINDO DE VOLTA";
 $("#auth-title").textContent=socialSignup?"Como você vai usar a Vetra?":invite?(inviteSignup?"Concluir meu cadastro":"Aceitar convite"):(screen==="signup"?"Criar sua conta":"Entrar na Vetra");
 $("#auth-subtitle").textContent=socialSignup?"Sua identidade foi confirmada. Escolha seu perfil para concluir o cadastro.":invite?pendingInvitation.trainerName+" convidou você para treinar com a Vetra.":screen==="signup"?"É rápido e gratuito. Vamos nessa?":"Acesse sua conta e acompanhe sua jornada.";
 $("#signup-role").classList.toggle("is-hidden",screen!=="signup"||invite);$$(".signup-only").forEach(x=>x.classList.toggle("is-hidden",screen!=="signup"));
 $("#name-field").classList.toggle("is-hidden",socialSignup);$("#gender-field").classList.toggle("is-hidden",screen!=="signup");$("#email-field").classList.toggle("is-hidden",socialSignup);$("#password-field").classList.toggle("is-hidden",socialSignup);
 $("#invite-consent-wrap").classList.toggle("is-hidden",!invite);$("#invite-trainer-name").textContent=invite?pendingInvitation.trainerName:"meu treinador";
 $("#social-actions").classList.toggle("is-hidden",socialSignup||invite&&!pendingInvitation.hasAccount);$("#auth-divider").classList.toggle("is-hidden",socialSignup||invite&&!pendingInvitation.hasAccount);$("#provider-note").classList.toggle("is-hidden",socialSignup||invite&&!pendingInvitation.hasAccount);
 $("#auth-submit").innerHTML=socialSignup?"Concluir cadastro <span>→</span>":screen==="signup"?"Criar minha conta <span>→</span>":"Entrar <span>→</span>";
 $("#password").autocomplete=screen==="signup"?"new-password":"current-password";$("#name").required=screen==="signup";$("#password").minLength=screen==="signup"?8:0;
 $("#auth-switch").innerHTML=invite?"":screen==="signup"?'Já tem uma conta? <button type="button" data-screen="login">Entrar</button>':'Ainda não tem conta? <button type="button" data-screen="signup">Criar conta</button>';
 $("#auth-switch").classList.toggle("is-hidden",invite||socialSignup);$("#auth-form").reset();
 if(invite){$("#email").value=pendingInvitation.email;$("#email").readOnly=true;$("#invite-consent").checked=sessionStorage.getItem("vetra_invite_consent")==="1";}
 else $("#email").readOnly=false;
 $("#auth-feedback").textContent=msg||"";$("#auth-feedback").classList.toggle("error",!!msg);$$(".field").forEach(x=>x.classList.remove("invalid"));
}
async function loadProviders(){try{providers=await api("/api/auth/providers");}catch{providers={google:false,apple:false};}
 $$(".social-button").forEach(b=>{b.disabled=!providers[b.dataset.provider];b.setAttribute("aria-disabled",String(!providers[b.dataset.provider]));});
 const absent=[];if(!providers.google)absent.push("Google");if(!providers.apple)absent.push("Apple");$("#provider-note").textContent=absent.length?"Configure as credenciais de "+absent.join(" e ")+" no Cloudflare para ativar estes botões.":"Escolha Google ou Apple para continuar.";
}
function callbackMessage(){const q=new URLSearchParams(location.search),a=q.get("auth");if(!a)return "";history.replaceState(null,"",location.pathname+location.hash);return ({success:"Acesso confirmado. Bem-vindo à Vetra.","role-required":"","provider-unavailable":"Este login social aguarda a configuração das credenciais do provedor.","terms-required":"Aceite os termos antes de criar sua conta.","invalid-state":"A autenticação expirou. Tente novamente.","google-error":"Não foi possível entrar com Google. Tente novamente.","apple-error":"Não foi possível entrar com Apple. Tente novamente."})[a]||"Não foi possível concluir o acesso. Tente novamente.";}
function social(p){if(!providers[p]){toast("Configure as credenciais do provedor no Cloudflare para ativar o login.",true);return;}if(pendingInvitation){if(!$("#terms").checked&&screen==="signup"){$("#auth-feedback").textContent="Aceite os termos para criar a conta.";$("#auth-feedback").classList.add("error");return;}if(!$("#invite-consent").checked){$("#auth-feedback").textContent="Confirme o compartilhamento do perfil para aceitar o convite.";$("#auth-feedback").classList.add("error");return;}sessionStorage.setItem("vetra_invite_consent","1");}const intent=pendingInvitation&&screen==="signup"?"signup":"login",q=new URLSearchParams({intent,screen});if(intent==="signup"){q.set("role","atleta");q.set("termsAccepted","1");}const destination=location.hash.slice(1);if(!pendingInvitation&&isAppRoute(destination))sessionStorage.setItem(oauthPageKey,destination);else sessionStorage.removeItem(oauthPageKey);location.assign("/api/auth/"+p+"?"+q.toString());}
const appPages = new Set(["dashboard","administration","athletes","workouts","calendar","integrations","feedback","reports","profile","settings","indicator","coaches","athlete-profile"]);
const appPageName = route => (route || "").split("?")[0];
const isAppRoute = route => appPages.has(appPageName(route));
const oauthPageKey = "vetra_oauth_return_page";

function restoreOAuthPage() {
  if (!new URLSearchParams(location.search).has("auth")) return;
  const destination = sessionStorage.getItem(oauthPageKey);
  sessionStorage.removeItem(oauthPageKey);
  if (isAppRoute(destination) && !new URLSearchParams(location.hash.slice(1)).has("convite") &&
      !isAppRoute(location.hash.slice(1))) {
    history.replaceState(null,"",location.pathname+location.search+"#"+destination);
  }
}

function setupAuth(){
 $$(".role").forEach(b=>b.addEventListener("click",()=>{$$(".role").forEach(x=>{x.classList.toggle("active",x===b);x.setAttribute("aria-selected",String(x===b));});role=b.dataset.role;}));
 $("#auth-switch").addEventListener("click",e=>{const b=e.target.closest("[data-screen]");if(b)auth(b.dataset.screen);});
 $$(".social-button").forEach(b=>b.addEventListener("click",()=>social(b.dataset.provider)));
 $("#toggle-password").addEventListener("click",e=>{const i=$("#password"),show=i.type==="password";i.type=show?"text":"password";e.currentTarget.setAttribute("aria-label",show?"Ocultar senha":"Mostrar senha");});
 $("#auth-form").addEventListener("submit",async e=>{e.preventDefault();const socialSignup=pendingSocialRegistration&&screen==="signup"&&!pendingInvitation,data={email:$("#email").value.trim(),password:$("#password").value};let ok=true;
 if(screen==="signup"&&!socialSignup){data.name=$("#name").value.trim();data.gender=$("#gender").value;data.role=role;data.termsAccepted=$("#terms").checked;if(data.name.length<2){$("#name").closest(".field").classList.add("invalid");$(".field-error",$("#name").closest(".field")).textContent="Informe seu nome completo.";ok=false;}if(!data.termsAccepted){$("#auth-feedback").textContent="Aceite os termos para continuar.";$("#auth-feedback").classList.add("error");ok=false;}}
 if(socialSignup){data.role=role;data.gender=$("#gender").value;data.termsAccepted=$("#terms").checked;if(!data.termsAccepted){$("#auth-feedback").textContent="Aceite os termos para continuar.";$("#auth-feedback").classList.add("error");ok=false;}}
 if(pendingInvitation){if(!$("#invite-consent").checked){$("#auth-feedback").textContent="Confirme o compartilhamento do perfil para aceitar o convite.";$("#auth-feedback").classList.add("error");ok=false;}else{sessionStorage.setItem("vetra_invite_consent","1");if(screen==="signup"){data.role="atleta";data.invitationToken=pendingInviteToken;data.shareProfile=true;}}}
 if(!socialSignup&&!$("#email").checkValidity()){const f=$("#email").closest(".field");f.classList.add("invalid");$(".field-error",f).textContent="Informe um e-mail válido.";ok=false;}
 if(!socialSignup&&(!data.password||(screen==="signup"&&new TextEncoder().encode(data.password).length<8))){const f=$("#password").closest(".field");f.classList.add("invalid");$(".field-error",f).textContent="A senha precisa ter pelo menos 8 caracteres.";ok=false;}if(!ok)return;
 const btn=$("#auth-submit");btn.disabled=true;try{const r=await api(socialSignup?"/api/auth/complete-social":screen==="signup"?"/api/auth/register":"/api/auth/login",{method:"POST",body:JSON.stringify(socialSignup?{role,termsAccepted:$("#terms").checked}:data)});if(socialSignup){pendingSocialRegistration=false;sessionStorage.removeItem("vetra_social_role_required");}user=r.user;await enter();}
 catch(err){if(socialSignup&&err.message.toLowerCase().includes("expirou")){pendingSocialRegistration=false;sessionStorage.removeItem("vetra_social_role_required");auth("login",err.message);}else{$("#auth-feedback").textContent=err.message;$("#auth-feedback").classList.add("error");}}finally{btn.disabled=false;}
 });

}
function stat(label,value,icon,foot){return '<article class="stat-card"><div class="stat-top"><span>'+label+'</span><span class="stat-icon">'+icon+'</span></div><b class="stat-value">'+value+'</b><div class="stat-foot">'+foot+'</div></article>';}
function heading(title,desc,action){return '<div class="page-head"><div><h1>'+title+'</h1><p>'+desc+'</p></div>'+(action||"")+'</div>';}
function workoutRow(w){const date=String(w.workout_date||"").slice(0,10),label={planned:"Rascunho",released:"Liberado",completed:"Concluído",missed:"Não realizado"}[w.status]||"Planejado";return '<div class="workout-row"><div class="date-chip"><b>'+localDate(date).getDate()+'</b><small>'+localDate(date).toLocaleDateString("pt-BR",{weekday:"short"}).replace(".","")+'</small></div><div class="workout-info"><b>'+esc(w.title)+'</b><small>'+esc(w.athlete_name||"Atleta")+' · '+esc(w.modality||"Treino")+(w.distance_km?" · "+Number(w.distance_km).toLocaleString("pt-BR")+" km":"")+'</small></div><span class="status-pill '+w.status+'">'+label+'</span></div>';}
async function enter(){
 $("#app-loading")?.remove();
 $("#auth-view").classList.add("is-hidden");$("#coach-view").classList.remove("is-hidden");
 $("#side-name").textContent=user.name;setUserAvatar($("#side-avatar"),user);setUserAvatar($("#top-avatar"),user);
 const athlete=user.role==="atleta";document.body.dataset.role=athlete?"athlete":"trainer";
 $("#workspace-label").textContent=athlete?"MINHA ROTINA":"ASSESSORIA";$("#user-role-label").textContent=athlete?"Atleta Vetra":"Treinador Vetra";
 $("#profile-nav").classList.remove("is-hidden");
 $("#main-nav").innerHTML=athlete?'<button class="nav-item active" data-page="dashboard"><span>⌂</span>Meu espaço</button><button class="nav-item" data-page="workouts"><span>▤</span>Meus treinos</button><button class="nav-item" data-page="calendar"><span>▦</span>Agenda</button><button class="nav-item" data-page="coaches"><span>♙</span>Meu treinador</button><button class="nav-item" data-page="integrations"><span>⌚</span>Relógio e apps</button><button class="nav-item" data-page="feedback"><span>◌</span>Feedbacks</button><button class="nav-item" data-page="reports"><span>↗</span>Minha evolução</button>':'<button class="nav-item active" data-page="dashboard"><span>⌂</span>Próximas ações</button><button class="nav-item" data-page="administration"><span>⚙</span>Gestão da assessoria</button><button class="nav-item" data-page="athletes"><span>♧</span>Meus atletas</button><button class="nav-item" data-page="workouts"><span>▤</span>Planos e treinos</button><button class="nav-item" data-page="calendar"><span>▦</span>Agenda</button><button class="nav-item" data-page="feedback"><span>◌</span>Feedbacks <i id="feedback-count"></i></button><button class="nav-item" data-page="reports"><span>↗</span>Relatórios</button>';
 $("#today-label").textContent=new Date().toLocaleDateString("pt-BR",{weekday:"long",day:"2-digit",month:"long"});
 if(athlete){const token=sessionStorage.getItem("vetra_invite_token"),consent=sessionStorage.getItem("vetra_invite_consent")==="1";if(token&&pendingInvitation&&!consent){await navigate("dashboard");promptInviteAcceptance();return;}if(token&&consent){try{await api("/api/athlete/invitations/accept",{method:"POST",body:JSON.stringify({token,shareProfile:true})});toast("Convite aceito. Seu treinador agora está vinculado à sua conta.");}catch(err){toast(err.message,true);}finally{sessionStorage.removeItem("vetra_invite_token");sessionStorage.removeItem("vetra_invite_consent");pendingInviteToken="";pendingInvitation=null;}}
  const profile=await api("/api/athlete/profile");if(!profile.complete){await navigate("profile");return;}}
 await navigate(location.hash.slice(1)||"dashboard");
}
async function navigate(which){
  const route=location.hash;
  which=appPageName(which);
  const athlete=user?.role==="atleta",allowed=athlete?["dashboard","workouts","calendar","integrations","feedback","reports","profile","settings","indicator","coaches"]:["dashboard","administration","athletes","workouts","calendar","feedback","reports","profile","settings","indicator","athlete-profile"];
 if(!allowed.includes(which))which="dashboard";page=which;
  const labels=athlete?{dashboard:"Meu espaço",workouts:"Meus treinos",calendar:"Agenda",integrations:"Relógio e apps",feedback:"Feedbacks",reports:"Minha evolução",profile:"Meu perfil",settings:"Configurações"}:{dashboard:"Próximas ações",administration:"Gestão da assessoria",athletes:"Meus atletas",workouts:"Planos e treinos",calendar:"Agenda",feedback:"Feedbacks",reports:"Relatórios",profile:"Meu perfil",settings:"Configurações"};
 $("#page-crumb").textContent=labels[which] || ({indicator:"Indicadores",coaches:"Meu treinador","athlete-profile":"Perfil do atleta"})[which];$$(".nav-item[data-page]").forEach(b=>b.classList.toggle("active",b.dataset.page===which));setSidebarOpen(false);const box=$("#page-content");box.innerHTML='<div class="skeleton"></div><div class="skeleton"></div>';
  try{if(which==="dashboard")await (athlete?athleteDashboard(box):dashboard(box));else if(which==="administration")await administrationPage(box);else if(which==="athletes")await teamPage(box);else if(which==="indicator")await indicatorPage(box);else if(which==="coaches")await coachesPage(box);else if(which==="athlete-profile")await athleteSharedProfilePage(box);else if(which==="integrations")await athleteIntegrationsPage(box);else if(which==="profile")await (athlete?athleteProfilePage(box):trainerProfilePage(box));else if(which==="workouts")await (athlete?athleteWorkoutsPage(box):workoutsPage(box));else if(which==="calendar")await (athlete?athleteCalendarPage(box):calendarPage(box));else if(which==="feedback")await (athlete?athleteFeedbackPage(box):feedbackPage(box));else if(which==="reports")await (athlete?athleteReportsPage(box):reportsPage(box));else settingsPage(box);}
 catch(err){if(route!==location.hash)return;box.innerHTML=heading("Não foi possível carregar a página",esc(err.message),'<button class="secondary-button" id="retry">Tentar novamente</button>');$("#retry").onclick=()=>navigate(which);}
  if (route === location.hash && ["indicator","coaches","athlete-profile"].includes(which)) {
    const title = $("h1", box);
    if (title && !box.contains(document.activeElement)) {
      title.tabIndex = -1;
      title.focus({ preventScroll: true });
    }
  }
}
function bindGo(box){$$("[data-go]",box).forEach(b=>b.onclick=()=>location.hash=b.dataset.go);}
function promptInviteAcceptance(){modal("Aceitar convite de treinador",pendingInvitation.trainerName+" convidou você para acompanhar seus treinos. Confirme para vincular as contas.",'<form class="modal-form" id="accept-invite-form"><label class="profile-consent"><input id="accept-invite-consent" type="checkbox" required><span>Autorizo compartilhar meu perfil e as observações de saúde que eu cadastrar com este treinador para orientar meus treinos.</span></label><div class="modal-actions"><button type="button" class="secondary-button" id="cancel-modal">Agora não</button><button class="primary-button">Aceitar convite</button></div></form>');$("#cancel-modal").onclick=()=>{closeModal();sessionStorage.removeItem("vetra_invite_token");pendingInviteToken="";pendingInvitation=null;};$("#accept-invite-form").onsubmit=async e=>{e.preventDefault();const b=e.submitter;b.disabled=true;try{await api("/api/athlete/invitations/accept",{method:"POST",body:JSON.stringify({token:sessionStorage.getItem("vetra_invite_token"),shareProfile:true})});closeModal();sessionStorage.removeItem("vetra_invite_token");sessionStorage.removeItem("vetra_invite_consent");pendingInviteToken="";pendingInvitation=null;toast("Convite aceito.");const profile=await api("/api/athlete/profile");navigate(profile.complete?"dashboard":"profile");}catch(err){toast(err.message,true);b.disabled=false;}};}
const panelMetrics = {
  active: { label: "Atletas ativos", icon: "♧", period: "Hoje" },
  week: { label: "Treinos nesta semana", icon: "▤", period: "Agenda" },
  routine: { label: "Treinos na rotina", icon: "▤", period: "Agenda" },
  completed: { label: "Concluídos em 7 dias", icon: "✓", period: "7 dias" },
  duration: { label: "Tempo de treino", icon: "◷", period: "7 dias", unit: "min" },
  distance: { label: "Distância", icon: "↗", period: "7 dias", unit: "km" },
};

const panelIsAthlete = () => user.role === "atleta";
const panelRange = ({ start, end }) => fmt(start) + " – " + localDate(end).toLocaleDateString("pt-BR", { day: "2-digit", month: "short", year: "numeric" });
const panelNumber = value => value.toLocaleString("pt-BR", { maximumFractionDigits: 3 });
const viewParams = () => new URLSearchParams(location.hash.slice(1).split("?")[1]);
const panelLink = (view, params = {}) => {
  const query = new URLSearchParams(params).toString();
  return "#" + view + (query ? "?" + query : "");
};
const panelDateShift = (date, amount) => {
  const day = localDate(date);
  day.setDate(day.getDate() + amount);
  return iso(day);
};

function panelMetric(key) {
  if (key === "distance" && !panelIsAthlete()) return { ...panelMetrics.distance, label: "Distância registrada" };
  if (key === "completed" && !panelIsAthlete()) return { ...panelMetrics.completed, label: "Concluídos nos últimos 7 dias" };
  return panelMetrics[key];
}

function panelValue(value, unit) {
  if (value == null) return "—";
  return panelNumber(value) + (unit ? " <small>" + unit + "</small>" : "");
}

function panelStat(key, value, caption) {
  const metric = panelMetric(key);
  return '<a class="stat-card panel-stat" href="' + panelLink("indicator", { metric: key }) + '">' +
    '<span class="panel-stat-top"><span class="stat-icon" aria-hidden="true">' + metric.icon + '</span><span>' + metric.period +
    '</span></span><span class="panel-stat-label">' + metric.label + '</span><b class="stat-value">' +
    panelValue(value, metric.unit) + '<span class="panel-sr">' + (value == null ? "Sem medida" : "") + '</span></b>' +
    '<span class="stat-foot">' + esc(caption) + '</span><span class="panel-stat-arrow" aria-hidden="true">↗</span></a>';
}

function panelCards(data) {
  const { week, history } = data.periods;
  const { completed, duration, distance } = data.execution;
  const first = panelIsAthlete()
    ? panelStat("routine", data.week.length, panelRange(week))
    : panelStat("active", data.athletes.length, "Na sua assessoria") + panelStat("week", data.week.length, panelRange(week));
  return '<section class="panel-indicators" aria-labelledby="panel-summary"><h2 id="panel-summary">' +
    (panelIsAthlete() ? "Seu resumo" : "Resumo da carteira") + '</h2><div class="stats-grid">' + first +
    panelStat("completed", completed, panelRange(history)) +
    (panelIsAthlete() ? panelStat("duration", duration.total, panelRange(history)) : "") +
    panelStat("distance", distance.total, panelRange(history)) + '</div></section>';
}

function panelAvatar(person) {
  const photo = person.has_photo ? '<img class="avatar-photo" alt="" src="/api/profile/photo?userId=' +
    encodeURIComponent(person.id) + '" onerror="this.remove()">' : "";
  return '<span class="avatar panel-avatar" aria-hidden="true">' + esc(initials(person.name)) + photo + '</span>';
}

function panelPerson(person, caption, href) {
  return '<a class="panel-person" href="' + esc(href) + '">' + panelAvatar(person) +
    '<span><strong>' + esc(person.name) + '</strong><small>' + esc(caption) +
    '</small></span><span class="panel-person-arrow">Ver perfil <span aria-hidden="true">›</span></span></a>';
}

function panelBack(href, text) {
  return '<a class="panel-back" href="' + href + '"><span aria-hidden="true">←</span> ' + text + '</a>';
}

function panelEmpty(title, text) {
  return '<div class="surface-card empty-state"><strong>' + title + '</strong><p>' + text + '</p></div>';
}

function panelProfileFields(fields) {
  return '<dl class="panel-profile-fields">' + fields.map(([label, value]) =>
    '<div><dt>' + label + '</dt><dd>' + esc(value ?? "Não informado") + '</dd></div>').join("") + '</dl>';
}

function panelWorkout(workout, value) {
  const date = fmt(workout.workout_date);
  const status = { planned: "Rascunho", released: "Liberado", completed: "Concluído", missed: "Não realizado" };
  return '<button type="button" class="calendar-workout panel-workout" data-panel-workout="' + esc(workout.id) +
    '" aria-haspopup="dialog"><span><b>' + esc(workout.title) + '</b><small>' +
    esc([date, panelIsAthlete() ? workout.trainer_name : workout.athlete_name, workout.modality].filter(Boolean).join(" · ")) +
    '</small></span><span class="panel-workout-value">' + (value ??
      '<span class="status-pill ' + workout.status + '">' + status[workout.status] + '</span>') +
    '<span class="workout-open-icon" aria-hidden="true">›</span></span></button>';
}

function bindPanelWorkouts(box, workouts, label) {
  const byId = new Map(workouts.map(workout => [workout.id, workout]));
  $$("[data-panel-workout]", box).forEach(button => {
    button.onclick = () => openWorkoutDetails(byId.get(button.dataset.panelWorkout), button, label);
  });
}

function panelIndicatorRoute(key, weekly, date, athlete) {
  const params = new URLSearchParams({ metric: key });
  if (date) params.set(weekly ? "week" : "end", date);
  if (athlete) params.set("athlete", athlete);
  return panelLink("indicator", params);
}

function panelCalendarContext() {
  const params = viewParams();
  const raw = params.get("week");
  const selected = raw && /^\d{4}-\d{2}-\d{2}$/.test(raw) ? localDate(raw) : null;
  return {
    week: selected && Number.isFinite(selected.getTime()) && selected.getDay() === 1 && iso(selected) === raw ? selected : null,
    source: params.get("from"),
    athlete: params.get("athlete") || "",
  };
}

function panelCalendarBack(context, weekStart) {
  const source = panelIsAthlete() ? "routine" : "week";
  if (context.source !== source) return "";
  return panelBack(esc(panelIndicatorRoute(source, true, iso(weekStart), context.athlete)), "Voltar ao indicador");
}

function changeCalendarWeek(context, weekStart, amount) {
  const week = panelDateShift(iso(weekStart), amount);
  start = localDate(week);
  const settings = new URLSearchParams({ week });
  if (context.source) settings.set("from", context.source);
  if (context.athlete) settings.set("athlete", context.athlete);
  location.hash = panelLink("calendar", settings);
}

async function indicatorPage(box) {
  const params = viewParams(), key = params.get("metric");
  const allowed = panelIsAthlete() ? ["routine", "completed", "duration", "distance"] : ["active", "week", "completed", "distance"];
  if (!allowed.includes(key)) {
    box.innerHTML = panelBack("#dashboard", "Voltar ao painel") + heading("Indicador indisponível", "Escolha um indicador no painel.");
    return;
  }
  const metric = panelMetric(key), weekly = key === "week" || key === "routine";
  const dateKey = weekly ? "week" : "end";
  const requestedDate = params.get(dateKey);
  const filters = new URLSearchParams();
  if (requestedDate) filters.set(dateKey, requestedDate);
  if (params.get("athlete") && !panelIsAthlete()) filters.set("athlete", params.get("athlete"));
  const route = location.hash;
  const data = await api("/api/panel" + (filters.size ? "?" + filters : ""));
  if (route !== location.hash) return;
  const back = panelBack("#dashboard", "Voltar ao painel");
  if (key === "active") {
    box.innerHTML = back + heading(metric.label, "Atletas com vínculo ativo na sua assessoria.", '<a class="secondary-button" href="#athletes">Meus atletas</a>') +
      (data.athletes.length ? '<div class="panel-people">' + data.athletes.map(person =>
        panelPerson(person, person.training_group || "Vínculo ativo", panelLink("athlete-profile", { id: person.id, from: "active" }))).join("") +
        '</div>' : panelEmpty("Nenhum atleta ativo", "Convide um atleta em Meus atletas."));
    return;
  }

  const period = weekly ? data.periods.week : data.periods.history;
  const date = weekly ? period.start : period.end;
  const selected = data.athletes.some(person => person.id === params.get("athlete")) ? params.get("athlete") : "";
  const supportsFilter = !panelIsAthlete() && data.athletes.length > 0;
  const workouts = weekly ? data.week : data.history;
  const measure = key === "duration" ? "duration_minutes" : key === "distance" ? "distance_km" : null;
  const measureSummary = measure ? data.execution[key] : null;
  const total = measureSummary ? measureSummary.total : workouts.length;
  const filter = supportsFilter ? '<label class="panel-filter" for="panel-athlete">Aluno<select class="filter-select" id="panel-athlete"><option value="">Todos os alunos</option>' +
    data.athletes.map(person => '<option value="' + esc(person.id) + '"' + (person.id === selected ? " selected" : "") +
      '>' + esc(person.name) + '</option>').join("") + '</select></label>' : "";
  const next = panelDateShift(date, 7), previous = panelDateShift(date, -7);
  const endLimit = weekly ? "2100-12-27" : period.current;
  const dayBefore = weekly ? "1900-01-01" : "1900-01-07";
  const advance = next <= endLimit;
  const prevLink = previous >= dayBefore ? '<a href="' + esc(panelIndicatorRoute(key, weekly, previous, selected)) +
    '" aria-label="Período anterior">‹</a>' : '<span aria-disabled="true">‹</span>';
  const nextDate = advance ? next : (!weekly && date < endLimit ? endLimit : "");
  const nextLink = nextDate ? '<a href="' + esc(panelIndicatorRoute(key, weekly, nextDate, selected)) +
    '" aria-label="Próximo período">›</a>' : '<span aria-disabled="true">›</span>';
  const agendaParams = { week: period.start, from: key };
  if (selected) agendaParams.athlete = selected;
  const action = weekly ? '<a class="secondary-button" href="' + esc(panelLink("calendar", agendaParams)) + '">Abrir agenda da semana</a>' : "";
  const caption = measureSummary ? measureSummary.measured + " com medida · " + (workouts.length - measureSummary.measured) + " sem medida" : "Treinos no período";
  const summary = '<section class="panel-total" aria-label="Resumo do indicador"><div><span>' + metric.label +
    '</span><strong>' + panelValue(total, metric.unit) + '</strong><small>' + caption + '</small></div></section>';
  const results = workouts.length ? '<div class="panel-workouts">' + workouts.map(workout =>
    panelWorkout(workout, measure ? (Number.isFinite(workout[measure]) ? panelValue(workout[measure], metric.unit) : "Não informado") : null)
  ).join("") + '</div>' : panelEmpty(weekly ? "Nenhum treino na semana" : "Nenhum treino concluído no período",
    selected ? "Altere o filtro ou selecione outro período." : "Selecione outro período para consultar seus treinos.");
  box.innerHTML = back + heading(metric.label, weekly ? "Abra uma prescrição ou consulte a agenda por dia." :
    "Treinos concluídos pela data da sessão. O período atual termina ontem.", action) +
    '<div class="panel-controls"><div><span class="panel-control-label">Período</span><strong>' + esc(panelRange(period)) +
    '</strong></div><nav class="week-nav panel-week-nav" aria-label="Selecionar período">' + prevLink + nextLink + '</nav>' +
    filter + '</div>' + summary + results;
  const picker = $("#panel-athlete", box);
  if (picker) picker.onchange = () => {
    const destination = panelIndicatorRoute(key, weekly, date, picker.value);
    history.replaceState(null, "", destination);
    navigate("indicator").then(() => {
      if (location.hash === destination) $("#panel-athlete", box)?.focus();
    });
  };
  bindPanelWorkouts(box, workouts, "Voltar ao indicador");
}

async function athleteSharedProfilePage(box) {
  const params = viewParams();
  const back = params.get("from") === "active" ? panelLink("indicator", { metric: "active" }) : "#athletes";
  const route = location.hash;
  const data = await api("/api/trainer/athlete-profile?id=" + encodeURIComponent(params.get("id") || ""))
    .catch(error => {
      if (error.status !== 404) throw error;
      return null;
    });
  if (route !== location.hash) return;
  if (!data) {
    box.innerHTML = panelBack(back, "Voltar aos atletas") + heading("Perfil indisponível", "Consultas estão disponíveis para atletas com vínculo ativo.");
    return;
  }
  const { profile, next, history, recent } = data;
  const detail = profile.shared ? '<div class="panel-profile-note"><strong>Perfil compartilhado</strong><p>Dados que o atleta compartilhou para acompanhamento.</p></div>' +
    panelProfileFields([
      ["Turma", profile.training_group], ["Idade", profile.age == null ? null : profile.age + " anos"],
      ["Vínculo ativo desde", profile.linked_at ? fmt(profile.linked_at.slice(0, 10)) + " " + profile.linked_at.slice(0, 4) : null],
      ["Modalidade principal", profile.primary_modality], ["Objetivo compartilhado", profile.training_goal || null],
      ["Resumo recente · " + esc(panelRange(history)), [recent.completed + (recent.completed === 1 ? " treino" : " treinos"),
        recent.duration.total == null ? null : panelNumber(recent.duration.total) + " min",
        recent.distance.total == null ? null : panelNumber(recent.distance.total) + " km registrados"].filter(Boolean).join(" · ")],
    ]) + '<section class="panel-profile-next"><h2>Próximo treino</h2>' +
    (next ? panelWorkout(next) : '<p>Nenhum treino liberado no momento.</p>') + '</section>' :
    '<div class="panel-profile-note limited"><strong>Visibilidade limitada</strong><p>Este atleta tem um vínculo ativo. Os dados adicionais do perfil dependem do compartilhamento do atleta.</p></div>';
  box.innerHTML = panelBack(back, "Voltar aos atletas") + heading("Perfil do atleta", "Ficha de acompanhamento") +
    '<section class="surface-card panel-profile-hero">' + panelAvatar(profile) +
    '<div><h2>' + esc(profile.name) + '</h2><p>Vínculo ativo</p></div></section>' + detail;
  if (next) bindPanelWorkouts(box, [next], "Voltar ao perfil");
}

async function coachesPage(box) {
  const route = location.hash;
  const { coaches } = await api("/api/athlete/coaches");
  if (route !== location.hash) return;
  const id = viewParams().get("id");
  const coach = id ? coaches.find(profile => profile.id === id) : null;
  if (id) {
    box.innerHTML = panelBack("#coaches", "Voltar aos treinadores") + (coach ?
      heading("Perfil do treinador", "Ficha profissional") + '<section class="surface-card panel-profile-hero">' + panelAvatar(coach) +
      '<div><h2>' + esc(coach.name) + '</h2><p>Vínculo ativo</p></div></section>' +
      panelProfileFields([["Assessoria", coach.organization || null], ["Especialidade", coach.specialty || null], ["Apresentação", coach.bio || null]]) :
      heading("Perfil indisponível", "Consultas estão disponíveis para treinadores com vínculo ativo."));
    return;
  }
  box.innerHTML = panelBack("#dashboard", "Voltar ao painel") + heading("Meu treinador", "Consulte os profissionais que acompanham seus treinos.") +
    (coaches.length ? '<div class="panel-people">' + coaches.map(person => panelPerson(
      person, [person.specialty, person.organization].filter(Boolean).join(" · ") || "Treinador vinculado",
      panelLink("coaches", { id: person.id }))).join("") + '</div>' :
      panelEmpty("Você ainda não tem treinador vinculado", "Peça à assessoria um convite para acompanhar seus treinos."));
}

async function dashboard(box){const [d,team,feed,panel]=await Promise.all([api("/api/trainer/overview"),api("/api/trainer/athletes"),api("/api/trainer/feedback"),api("/api/panel")]);overview=d;athletes=team.athletes;const unseen=feed.feedback.filter(f=>!f.coach_seen_at);$("#feedback-count").style.display=unseen.length?"block":"none";
 const actionFeedback=unseen.slice(0,4).map(f=>'<article class="next-action feedback-action"><div class="action-mark">◌</div><div class="next-action-copy"><div class="next-action-top"><span class="action-kind">FEEDBACK DO ATLETA</span><span class="status-pill released">Aguardando retorno</span></div><b>'+esc(f.athlete_name)+' · '+esc(f.title)+'</b><small>'+fmt(f.workout_date)+(f.effort?' · esforço percebido '+f.effort+'/10':"")+'</small><p>'+esc(f.body)+'</p><button class="primary-button reply-feedback" data-id="'+esc(f.id)+'" data-athlete="'+esc(f.athlete_name)+'" data-title="'+esc(f.title)+'" data-date="'+esc(f.workout_date)+'" data-body="'+esc(f.body)+'" data-reply="'+esc(f.coach_reply||"")+'">'+(f.coach_reply?"Editar resposta":"Responder ao atleta")+'</button></div></article>').join("");
 const actionRecords=d.needsRecord.slice(0,4).map(w=>'<article class="next-action"><div class="action-mark pending">◷</div><div class="next-action-copy"><div class="next-action-top"><span class="action-kind">REGISTRO PENDENTE</span><span class="week-title">'+fmt(w.workout_date)+'</span></div><b>'+esc(w.athlete_name)+' · '+esc(w.title)+'</b><small>'+esc(w.modality)+' · treino liberado sem registro até agora</small><button class="text-action" data-go="athletes">Ver acompanhamento →</button></div></article>').join("");
 const actionDrafts=d.drafts.slice(0,4).map(w=>'<article class="next-action"><div class="action-mark draft">▤</div><div class="next-action-copy"><div class="next-action-top"><span class="action-kind">TREINO NÃO LIBERADO</span><span class="week-title">'+fmt(w.workout_date)+'</span></div><b>'+esc(w.athlete_name)+' · '+esc(w.title)+'</b><small>'+esc(w.modality)+' · rascunho planejado para esta semana</small><button class="secondary-button release-draft" data-id="'+esc(w.id)+'" data-athlete="'+esc(w.athlete_name)+'" data-title="'+esc(w.title)+'" data-date="'+esc(w.workout_date)+'">Revisar e liberar</button></div></article>').join("");
 const actionCount=unseen.length+d.needsRecord.length+d.drafts.length;
 const weekBanner='<section class="trainer-week-banner"><div><span>SEMANA EM FOCO</span><h2>'+esc(panelRange(panel.periods.week))+'</h2><p>'+panel.week.length+' treinos na semana · '+panel.athletes.length+' atletas ativos</p></div><a class="secondary-button" href="'+esc(panelLink("calendar",{ week:panel.periods.week.start }))+'">Abrir agenda <span aria-hidden="true">→</span></a></section>';
 box.innerHTML=heading("Olá, "+esc((user.name||"").split(" ")[0])+" 👋","O que precisa da sua atenção primeiro.",'<button class="primary-button" id="new-workout">＋ Prescrever treino</button>')+
 weekBanner+
 '<section class="surface-card next-actions-card"><div class="surface-head"><div><h2>Próximas ações</h2><p>Feedbacks, registros pendentes e treinos para liberar.</p></div><span class="action-total">'+actionCount+' '+(actionCount===1?"ação":"ações")+'</span></div><div class="next-actions-list">'+(actionFeedback+actionRecords+actionDrafts||'<div class="empty-state"><div class="empty-icon">✓</div><strong>Tudo em dia</strong>Quando um atleta enviar feedback, um treino ficar sem registro ou uma sessão precisar de liberação, ela aparecerá aqui.</div>')+'</div>'+((unseen.length>4||d.needsRecord.length>4||d.drafts.length>4)?'<button class="text-action all-actions" data-go="feedback">Ver todos os feedbacks e pendências →</button>':"")+'</section>'+
 panelCards(panel)+
 '<div class="dashboard-grid"><section class="surface-card"><div class="surface-head"><div><h2>Esta semana</h2><p>Prescrições da carteira ativa.</p></div><button class="text-action" data-go="calendar">Abrir agenda →</button></div><div class="upcoming-list">'+(panel.week.length?panel.week.slice(0,6).map(workoutRow).join(""):'<div class="empty-state"><div class="empty-icon">▤</div><strong>Sua semana começa aqui</strong>Adicione atletas e prescreva os primeiros treinos.</div>')+'</div></section><section class="surface-card"><div class="surface-head"><div><h2>Acompanhe seus atletas</h2><p>Contexto rápido da equipe.</p></div><button class="text-action" data-go="athletes">Ver todos →</button></div><div class="focus-list">'+(athletes.slice(0,5).map(a=>'<div class="focus-item"><div class="avatar">'+initials(a.name)+'</div><div><b>'+esc(a.name)+'</b><small>'+(a.next_workout?"Próximo treino "+fmt(a.next_workout):"Sem treino programado")+'</small></div><span class="tag">'+(a.completed||0)+' concluídos</span></div>').join("")||'<div class="empty-state"><strong>Nenhum atleta vinculado</strong>Convide um atleta para começar.</div>')+'</div></section></div>';
 $("#new-workout").onclick=()=>openWorkout();bindGo(box);$$('.reply-feedback',box).forEach(b=>b.onclick=()=>openCoachReply(b.dataset));$$('.release-draft',box).forEach(b=>b.onclick=()=>confirmRelease(b.dataset));}
function athleteWorkoutCard(w,actions=true){const status={released:"Liberado",completed:"Concluído",missed:"Não realizado",planned:"Aguardando treinador"}[w.status]||"Treino";const date=String(w.workout_date||"").slice(0,10);return '<article class="athlete-workout"><div class="date-chip"><b>'+localDate(date).getDate()+'</b><small>'+localDate(date).toLocaleDateString("pt-BR",{weekday:"short"}).replace(".","")+'</small></div><div class="athlete-workout-main"><div class="athlete-workout-title"><div><b>'+esc(w.title)+'</b><small>'+esc(w.modality||"Treino")+' · '+fmt(date)+(w.trainer_name?' · '+esc(w.trainer_name):"")+'</small></div><span class="status-pill '+esc(w.status)+'">'+status+'</span></div>'+(w.prescription?'<p class="workout-prescription">'+esc(w.prescription)+'</p>':"")+'<div class="workout-meta">'+(w.duration_minutes?'<span>◷ '+Number(w.duration_minutes)+' min</span>':"")+(w.distance_km?'<span>↗ '+Number(w.distance_km).toLocaleString("pt-BR")+' km</span>':"")+'</div>'+(actions&&w.status==="released"?'<button class="secondary-button complete-workout" data-id="'+esc(w.id)+'">Concluir treino</button>':"")+'</div></article>';}
async function athleteDashboard(box){const [d,panel]=await Promise.all([api("/api/athlete/overview"),api("/api/panel")]),next=d.nextWorkout;box.innerHTML=heading("Olá, "+esc((user.name||"").split(" ")[0])+" 👋","Sua rotina de treinos e evolução em um só lugar.",'<button class="secondary-button" data-go="calendar">Ver agenda</button>') +panelCards(panel)+'<section class="surface-card panel-context"><div><h2>Perfil do treinador</h2><p>Consulte quem acompanha seus treinos.</p></div><a class="secondary-button" href="#coaches">Meu treinador</a></section><div class="dashboard-grid athlete-dashboard-grid"><section class="surface-card"><div class="surface-head"><h2>Seu próximo treino</h2><button class="text-action" data-go="workouts">Ver todos →</button></div>'+(next?athleteWorkoutCard(next):'<div class="empty-state"><div class="empty-icon">▤</div><strong>Nenhum treino liberado ainda</strong>'+(d.trainerName?'Aguarde o próximo treino de '+esc(d.trainerName)+'.':'Quando seu treinador liberar um treino, ele aparecerá aqui.')+'</div>')+'</section><section class="surface-card"><div class="surface-head"><h2>Atalhos</h2></div><div class="athlete-shortcuts"><button class="shortcut-card" data-go="calendar"><span>▦</span><b>Abrir agenda</b><small>Veja sua semana</small></button><button class="shortcut-card" data-go="feedback"><span>◌</span><b>Enviar feedback</b><small>Conte como foi o treino</small></button><button class="shortcut-card" data-go="integrations"><span>⌚</span><b>Conectar relógio</b><small>Sincronize atividades</small></button></div><p class="trainer-note">'+(d.trainerName?'Acompanhamento com <b>'+esc(d.trainerName)+'</b>':'Você ainda não está vinculado a uma assessoria.')+'</p></section></div><section class="surface-card recent-workouts"><div class="surface-head"><h2>Atividade recente</h2><button class="text-action" data-go="reports">Minha evolução →</button></div><div class="upcoming-list">'+(d.recent.length?d.recent.map(w=>athleteWorkoutCard(w,false)).join(""):'<div class="empty-state"><strong>Seus treinos concluídos aparecerão aqui</strong>Conclua o primeiro treino para começar seu histórico.</div>')+'</div></section>';bindGo(box);$$(".complete-workout",box).forEach(b=>b.onclick=()=>openCompletion(b.dataset.id));}
async function athleteWorkoutsPage(box){const [upcoming,history]=await Promise.all([api("/api/athlete/workouts?view=upcoming"),api("/api/athlete/workouts?view=history")]);box.innerHTML=heading("Meus treinos","Sessões liberadas pelo seu treinador e seu histórico recente.")+'<div class="tabs athlete-tabs"><button class="tab-button active" data-tab="upcoming">Próximos ('+upcoming.workouts.length+')</button><button class="tab-button" data-tab="history">Histórico ('+history.workouts.length+')</button></div><section class="surface-card"><div id="athlete-workout-list" class="upcoming-list"></div></section>';const draw=mode=>{const rows=mode==="history"?history.workouts:upcoming.workouts;$("#athlete-workout-list").innerHTML=rows.length?rows.map(w=>athleteWorkoutCard(w,mode!=="history")).join(""):'<div class="empty-state"><div class="empty-icon">▤</div><strong>'+(mode==="history"?"Seu histórico está vazio":"Nenhum treino liberado no momento")+'</strong>'+(mode==="history"?"Os treinos concluídos ficarão disponíveis aqui.":"Quando o treinador liberar uma sessão, você a encontrará nesta página.")+'</div>';$$(".complete-workout",box).forEach(b=>b.onclick=()=>openCompletion(b.dataset.id));};draw("upcoming");$$('.athlete-tabs .tab-button').forEach(b=>b.onclick=()=>{$$('.athlete-tabs .tab-button').forEach(x=>x.classList.toggle("active",x===b));draw(b.dataset.tab);});}
async function athleteCalendarPage(box){const context=panelCalendarContext(),weekStart=context.week || monday(start),dayList=Array.from({length:7},(_,i)=>{const day=new Date(weekStart);day.setDate(day.getDate()+i);return day;}),d=await api("/api/athlete/workouts?view=calendar&start="+iso(weekStart));box.innerHTML=panelCalendarBack(context, weekStart)+heading("Agenda","Sua programação semanal, organizada por dia.")+'<section class="surface-card"><div class="surface-head"><span class="week-title">'+fmt(iso(dayList[0]))+' — '+fmt(iso(dayList[6]))+'</span><div class="week-nav"><button id="athlete-prev-week" aria-label="Semana anterior">‹</button><button id="athlete-next-week" aria-label="Próxima semana">›</button></div></div><div class="athlete-calendar-list">'+dayList.map(day=>{const key=iso(day),items=d.workouts.filter(w=>String(w.workout_date).slice(0,10)===key);return '<section class="athlete-calendar-day '+(key===iso(new Date())?"today":"")+'"><div class="athlete-day-date"><small>'+day.toLocaleDateString("pt-BR",{weekday:"long"})+'</small><b>'+day.toLocaleDateString("pt-BR",{day:"2-digit",month:"short"})+'</b></div><div class="athlete-day-workouts">'+(items.length?items.map(w=>'<button type="button" class="calendar-workout athlete-calendar-workout" data-workout-id="'+esc(w.id)+'" aria-haspopup="dialog"><span><b>'+esc(w.title)+'</b><small>'+esc(w.modality)+' · '+({released:"Liberado",completed:"Concluído",missed:"Não realizado"}[w.status]||"")+'</small></span><span class="workout-open-icon" aria-hidden="true">›</span></button>').join(""):'<div class="calendar-empty">Dia livre</div>')+'</div></section>';}).join("")+'</div></section>';
 const workoutsById=new Map(d.workouts.map(workout=>[workout.id,workout]));
 $$(".athlete-calendar-workout",box).forEach(button=>{
   button.onclick=()=>openWorkoutDetails(workoutsById.get(button.dataset.workoutId),button);
 });
 $("#athlete-prev-week").onclick=()=>changeCalendarWeek(context, weekStart, -7);$("#athlete-next-week").onclick=()=>changeCalendarWeek(context, weekStart, 7);}
function openWorkoutDetails(workout, trigger, returnLabel = "Voltar à agenda") {
  if (!workout) return;
  const date = localDate(workout.workout_date).toLocaleDateString("pt-BR", { dateStyle: "long" });
  const planned = workout.status === "released" || workout.status === "planned";
  const duration = Number(workout.duration_minutes);
  const distance = Number(workout.distance_km);
  const rows = [
    ["Data", date],
    ["Tipo", workout.modality || "Treino"],
    ["Situação", { planned: "Rascunho", released: "Liberado", completed: "Concluído", missed: "Não realizado" }[workout.status] || "Treino"],
  ];
  if (workout.trainer_name) rows.push(["Treinador", workout.trainer_name]);
  if (workout.athlete_name) rows.push(["Aluno", workout.athlete_name]);
  if (workout.duration_minutes != null && Number.isFinite(duration) && duration >= 0) {
    rows.push([planned ? "Duração prescrita" : "Duração no registro", duration.toLocaleString("pt-BR") + " min"]);
  }
  if (workout.distance_km != null && Number.isFinite(distance) && distance >= 0) {
    rows.push([planned ? "Distância prescrita" : "Distância no registro", distance.toLocaleString("pt-BR") + " km"]);
  }
  const root = $("#modal-root");
  root.innerHTML = '<dialog class="modal workout-details" aria-labelledby="workout-details-title">' +
    '<div class="modal-head"><h2 id="workout-details-title">' + esc(workout.title) + '</h2></div>' +
    '<dl class="workout-details-meta">' + rows.map(([label, value]) =>
      '<div><dt>' + esc(label) + '</dt><dd>' + esc(value) + '</dd></div>').join("") + '</dl>' +
    '<section class="workout-details-prescription"><h3>Instruções</h3><p>' +
      esc(workout.prescription?.trim() || "Nenhuma instrução registrada para este treino.") + '</p></section>' +
    '<form method="dialog" class="modal-actions"><button class="secondary-button" autofocus>' + esc(returnLabel) + '</button></form></dialog>';
  const dialog = $("dialog", root);
  history.pushState({ workoutDialog: workout.id }, "");
  const onBack = () => dialog.close();
  window.addEventListener("popstate", onBack, { once: true });
  dialog.addEventListener("close", () => {
    window.removeEventListener("popstate", onBack);
    if (history.state?.workoutDialog === workout.id) history.back();
    dialog.remove();
    if (trigger.isConnected) trigger.focus({ preventScroll: true });
  }, { once: true });
  dialog.showModal();
}
async function athleteFeedbackPage(box){const d=await api("/api/athlete/feedback"),pending=d.feedback.filter(f=>!f.feedback_id),sent=d.feedback.filter(f=>f.feedback_id);box.innerHTML=heading("Feedbacks","Registre como você se sentiu e ajude seu treinador a acompanhar sua evolução.")+'<section class="surface-card"><div class="surface-head"><h2>Treinos para avaliar</h2><span class="week-title">'+pending.length+' pendentes</span></div><div class="feedback-list">'+(pending.map(w=>'<article class="feedback-row athlete-feedback-row"><div class="stat-icon">◌</div><div><b>'+esc(w.title)+'</b><small>'+fmt(w.workout_date)+' · '+esc(w.modality)+'</small></div><button class="secondary-button send-feedback" data-id="'+esc(w.workout_id)+'" data-title="'+esc(w.title)+'">Enviar feedback</button></article>').join("")||'<div class="empty-state"><strong>Você está em dia</strong>Quando concluir um treino, poderá deixar seu feedback aqui.</div>')+'</div></section><section class="surface-card athlete-sent-feedback"><div class="surface-head"><h2>Feedbacks enviados</h2><span class="week-title">'+sent.length+' registros</span></div><div class="feedback-list">'+(sent.map(f=>'<article class="feedback-row"><div class="avatar">✓</div><div><b>'+esc(f.title)+'</b><small>'+fmt(f.workout_date)+(f.effort?' · esforço '+f.effort+'/10':"")+'</small><p>'+esc(f.body)+'</p></div></article>').join("")||'<div class="empty-state">Seus comentários enviados aparecerão aqui.</div>')+'</div></section>';
 $$(".send-feedback",box).forEach(b=>b.onclick=()=>openAthleteFeedback(b.dataset.id,b.dataset.title));sent.forEach((f,i)=>{if(!f.coach_reply)return;const content=$$(".athlete-sent-feedback .feedback-row",box)[i]?.children[1];if(!content)return;const card=document.createElement("div"),title=document.createElement("b"),body=document.createElement("p"),date=document.createElement("small");card.className="coach-reply";title.textContent="Resposta do treinador";body.textContent=f.coach_reply;date.textContent="Atualizada em "+fmt(f.coach_reply_at);card.append(title,body,date);content.append(card);});}
async function athleteReportsPage(box){const [d,h]=await Promise.all([api("/api/athlete/overview"),api("/api/athlete/workouts?view=history")]);box.innerHTML=heading("Minha evolução","Acompanhe sua consistência e os treinos concluídos.")+'<div class="stats-grid">'+stat("Treinos concluídos",d.stats.completed,"✓","Últimos 7 dias")+stat("Tempo em atividade",d.stats.minutes+" <small>min</small>","◷","Últimos 7 dias")+stat("Distância percorrida",Number(d.stats.km).toLocaleString("pt-BR")+" <small>km</small>","↗","Últimos 7 dias")+stat("Próximos treinos",d.stats.upcoming,"▤","Na sua rotina")+'</div><section class="surface-card athlete-progress-card"><div class="surface-head"><h2>Treinos recentes</h2><span class="week-title">'+h.workouts.length+' no histórico</span></div><div class="upcoming-list">'+(h.workouts.slice(0,8).map(w=>athleteWorkoutCard(w,false)).join("")||'<div class="empty-state"><strong>A evolução começa com consistência</strong>Seus treinos concluídos serão reunidos aqui.</div>')+'</div></section>';}
function genderOptions(value){return [['prefiro_nao_informar','Prefiro não informar'],['feminino','Feminino'],['masculino','Masculino'],['nao_binario','Não binário']].map(([id,label])=>'<option value="'+id+'" '+(value===id?'selected':'')+'>'+label+'</option>').join('');}
function profileOverviewCard(data){const fallback=avatarAsset(data.gender),photo=data.hasPhoto?'/api/profile/photo?userId='+encodeURIComponent(data.userId):fallback;return '<section class="surface-card overview-profile-card"><div class="overview-cover" aria-hidden="true"></div><div class="overview-main"><div class="overview-avatar-row"><div class="overview-photo-wrap"><img class="overview-photo" src="'+esc(photo)+'" alt="Foto de '+esc(data.name)+'" onerror="this.onerror=null;this.src=\''+fallback+'\'"><button type="button" class="overview-photo-edit" id="change-profile-photo" aria-label="Alterar foto do perfil">＋</button><input id="profile-photo-input" class="profile-photo-input" type="file" accept="image/*" capture="user" aria-label="Escolher foto do perfil"></div></div><div class="overview-header"><div class="overview-identity"><span class="eyebrow">'+esc(data.eyebrow)+'</span><h2>'+esc(data.name)+'</h2><p>'+esc(data.role)+'</p></div><span class="overview-verified" title="Perfil ativo" aria-label="Perfil ativo">●</span></div><p class="overview-meta-line"><span>'+esc(data.email)+'</span><span>Na Vetra desde <strong>'+esc(data.joined)+'</strong></span></p><div class="overview-divider"></div><p class="overview-section-label">'+esc(data.focusLabel)+'</p><div class="overview-level-row"><span class="overview-level-pill"><i></i>'+esc(data.focus||'Ainda não informado')+'</span><span class="overview-level-caption">'+esc(data.focusMeta||'')+'</span></div><div class="overview-divider"></div><div class="overview-engagement"><div class="overview-ring"><span>'+esc(data.highlight.value)+'</span></div><div class="overview-engagement-copy"><strong>'+esc(data.highlight.label)+'</strong><span>'+esc(data.highlight.detail)+'</span></div></div><div class="overview-photo-actions">'+(data.hasPhoto?'<button type="button" class="text-action" id="remove-profile-photo">Remover foto</button>':'<span class="profile-photo-note">Use uma foto quadrada; ela será ajustada automaticamente.</span>')+'</div></div></section>';}
function profileEditor(title,description,open,content){return '<details class="surface-card profile-editor-card" '+(open?'open':'')+'><summary class="profile-editor-summary"><span><b>'+title+'</b><small>'+description+'</small></span><i aria-hidden="true">⌄</i></summary><div class="profile-editor-body">'+content+'</div></details>';}
async function encodeProfileImage(file){if(!file||!file.type.startsWith('image/'))throw Error('Escolha um arquivo de imagem.');if(file.size>12*1024*1024)throw Error('A imagem original precisa ter até 12 MB.');const bitmap=await createImageBitmap(file);if(bitmap.width>10000||bitmap.height>10000){bitmap.close();throw Error('A imagem tem dimensões muito grandes.');}const canvas=document.createElement('canvas');canvas.width=512;canvas.height=512;const ctx=canvas.getContext('2d',{alpha:false}),side=Math.min(bitmap.width,bitmap.height),sx=(bitmap.width-side)/2,sy=(bitmap.height-side)/2;ctx.fillStyle='#e5f1ed';ctx.fillRect(0,0,512,512);ctx.drawImage(bitmap,sx,sy,side,side,0,0,512,512);bitmap.close();for(const quality of [.86,.74,.62,.5]){const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',quality));if(blob&&blob.size<=350*1024)return blob;}throw Error('Não foi possível compactar a foto para até 350 KB. Escolha outra imagem.');}
function bindProfilePhoto(box,data){const input=$('#profile-photo-input',box),button=$('#change-profile-photo',box);button.onclick=()=>input.click();input.onchange=async()=>{const file=input.files?.[0];if(!file)return;button.disabled=true;try{const image=await encodeProfileImage(file),response=await fetch('/api/profile/photo',{method:'POST',credentials:'same-origin',headers:{'content-type':'image/webp'},body:image}),result=await response.json().catch(()=>({}));if(!response.ok)throw Error(result.error||'Não foi possível salvar a foto.');toast('Foto de perfil atualizada.');setUserAvatar($('#top-avatar'),user);setUserAvatar($('#side-avatar'),user);navigate('profile');}catch(error){toast(error.message,true);button.disabled=false;}finally{input.value='';}};const remove=$('#remove-profile-photo',box);if(remove)remove.onclick=async()=>{remove.disabled=true;try{await api('/api/profile/photo',{method:'DELETE',body:'{}'});toast('Foto removida.');setUserAvatar($('#top-avatar'),user);setUserAvatar($('#side-avatar'),user);navigate('profile');}catch(error){toast(error.message,true);remove.disabled=false;}};}
async function athleteProfilePage(box){const [data,overview]=await Promise.all([api('/api/athlete/profile'),api('/api/athlete/overview')]),p=data.profile||{},coaches=data.coaches||[],joined=p.created_at?new Date(p.created_at).toLocaleDateString('pt-BR',{month:'long',year:'numeric'}):'—',goalDate=p.goal_target_date?localDate(p.goal_target_date).toLocaleDateString('pt-BR'):'Data não definida',trainerNames=coaches.map(c=>c.name).join(', ')||overview.trainerName||'Sem vínculo ativo',weekLabel='Últimos 7 dias',card=profileOverviewCard({userId:user.id,name:user.name,role:'Aluno'+(p.primary_modality?' · '+p.primary_modality:''),eyebrow:'PERFIL DO ALUNO',email:user.email,gender:data.gender,joined,hasPhoto:data.hasPhoto,focusLabel:'Objetivo atual',focus:p.training_goal||'Defina o que deseja alcançar com os treinos',focusMeta:(p.training_goal?'Meta para '+goalDate:'Seu treinador poderá acompanhar seu objetivo quando compartilhar o perfil.')+' · '+(p.training_group||'Turma não definida'),highlight:{value:String(overview.stats.completed),label:'Treinos concluídos',detail:weekLabel+' · '+Number(overview.stats.km).toLocaleString('pt-BR')+' km'}});const editor='<form id="athlete-profile-form" class="athlete-profile-form"><div class="profile-editor-grid"><div class="modal-field"><label for="profile-gender">Gênero <span>(opcional)</span></label><select id="profile-gender">'+genderOptions(data.gender)+'</select></div><div class="modal-field"><label for="profile-goal">Objetivo atual <span>(opcional)</span></label><input id="profile-goal" maxlength="200" placeholder="Ex.: completar minha primeira prova de 10 km" value="'+esc(p.training_goal||'')+'"></div><div class="modal-field"><label for="profile-goal-date">Data da meta <span>(opcional)</span></label><input id="profile-goal-date" type="date" value="'+esc(p.goal_target_date||'')+'"></div><div class="modal-field"><label for="profile-birth-date">Data de nascimento</label><input id="profile-birth-date" type="date" required max="'+iso(new Date())+'" value="'+esc(p.birth_date||'')+'"></div><div class="modal-field"><label for="profile-weight">Peso (kg)</label><input id="profile-weight" type="number" required min="20" max="350" step="0.1" inputmode="decimal" placeholder="Ex.: 68,5" value="'+(p.weight_kg==null?'':esc(p.weight_kg))+'"></div><div class="modal-field"><label for="profile-height">Altura (cm)</label><input id="profile-height" type="number" required min="100" max="250" step="0.1" inputmode="decimal" placeholder="Ex.: 172" value="'+(p.height_cm==null?'':esc(p.height_cm))+'"></div></div><div class="modal-field"><label for="profile-health-notes">Observações sobre saúde e limitações <span>(opcional)</span></label><textarea id="profile-health-notes" maxlength="1200" placeholder="Descreva somente o que seu treinador precisa saber para adaptar os treinos.">'+esc(p.health_notes||'')+'</textarea><small class="profile-hint">As observações só serão exibidas ao treinador se você autorizar o compartilhamento.</small></div><label class="profile-consent"><input id="profile-share-consent" type="checkbox" '+(p.health_data_consent_at?'checked':'')+' '+(!data.complete?'required':'')+'><span>Autorizo compartilhar meu perfil e as observações informadas com os treinadores vinculados à minha conta, para orientar meus treinos. Posso retirar essa autorização depois.</span></label><p class="profile-hint">Se retirar a autorização, seus dados deixarão de aparecer para os treinadores e as observações de saúde serão apagadas.</p><div class="modal-actions"><button class="primary-button" id="save-athlete-profile">Salvar perfil</button></div></form>';box.innerHTML=heading(data.complete?'Meu perfil':'Complete seu perfil','Seus dados e sua foto, organizados em um só lugar.')+card+profileEditor('Dados pessoais e de treino','Atualize seus dados quando precisar.',!data.complete,editor);bindProfilePhoto(box,data);$('#athlete-profile-form').onsubmit=async e=>{e.preventDefault();const button=$('#save-athlete-profile');button.disabled=true;try{await api('/api/athlete/profile',{method:'PATCH',body:JSON.stringify({gender:$('#profile-gender').value,birthDate:$('#profile-birth-date').value,weightKg:$('#profile-weight').value,heightCm:$('#profile-height').value,healthNotes:$('#profile-health-notes').value,shareProfile:$('#profile-share-consent').checked,trainingGoal:$('#profile-goal').value,goalTargetDate:$('#profile-goal-date').value})});user.gender=$('#profile-gender').value;setUserAvatar($('#top-avatar'),user);setUserAvatar($('#side-avatar'),user);toast('Perfil atualizado.');if(!data.complete)navigate('dashboard');else navigate('profile');}catch(error){toast(error.message,true);button.disabled=false;}};}
async function trainerProfilePage(box){const [data,team,summary]=await Promise.all([api('/api/trainer/profile'),api('/api/trainer/athletes'),api('/api/trainer/overview')]),p=data.profile||{},joined=p.created_at?new Date(p.created_at).toLocaleDateString('pt-BR',{month:'long',year:'numeric'}):'—',active=(team.athletes||[]).filter(a=>a.status==='active').length,card=profileOverviewCard({userId:user.id,name:user.name,role:'Treinador · Vetra',eyebrow:'PERFIL DO TREINADOR',email:user.email,gender:p.gender||user.gender,joined,hasPhoto:data.hasPhoto,focusLabel:'Especialidade',focus:p.specialty||'Conte como você orienta seus atletas',focusMeta:p.bio||'Adicione uma breve apresentação para explicar sua abordagem de treino.',highlight:{value:String(active),label:'Atletas ativos',detail:String(summary.stats.upcoming)+' treinos na semana · '+String(summary.stats.pendingFeedback)+' feedbacks pendentes'}});const editor='<form id="trainer-profile-form" class="trainer-profile-form"><div class="profile-editor-grid"><div class="modal-field"><label for="trainer-gender">Gênero <span>(opcional)</span></label><select id="trainer-gender">'+genderOptions(p.gender||user.gender)+'</select></div><div class="modal-field"><label for="trainer-specialty">Especialidade <span>(opcional)</span></label><input id="trainer-specialty" maxlength="120" placeholder="Ex.: corrida de rua, iniciação, retorno gradual" value="'+esc(p.specialty||'')+'"></div></div><div class="modal-field"><label for="trainer-bio">Apresentação e abordagem <span>(opcional)</span></label><textarea id="trainer-bio" maxlength="1200" placeholder="Conte brevemente como você planeja os treinos e acompanha a evolução dos atletas.">'+esc(p.bio||'')+'</textarea><small class="profile-hint">Até 1.200 caracteres.</small></div><div class="modal-actions"><button class="primary-button" id="save-trainer-profile">Salvar perfil</button></div></form>';box.innerHTML=heading('Meu perfil','Apresente sua foto, especialidade e forma de orientar os treinos.')+card+profileEditor('Dados do treinador','Edite suas informações e preferências.',false,editor);bindProfilePhoto(box,data);$('#trainer-profile-form').onsubmit=async e=>{e.preventDefault();const button=$('#save-trainer-profile');button.disabled=true;try{await api('/api/trainer/profile',{method:'PATCH',body:JSON.stringify({gender:$('#trainer-gender').value,specialty:$('#trainer-specialty').value,bio:$('#trainer-bio').value})});user.gender=$('#trainer-gender').value;setUserAvatar($('#top-avatar'),user);setUserAvatar($('#side-avatar'),user);toast('Perfil atualizado.');navigate('profile');}catch(error){toast(error.message,true);button.disabled=false;}};}function wearableActivityCard(a){const start=new Date(a.started_at),distance=a.distance_meters==null?"":(Number(a.distance_meters)/1000).toLocaleString("pt-BR",{maximumFractionDigits:2})+" km",minutes=a.duration_seconds==null?"":Math.round(Number(a.duration_seconds)/60)+" min";return '<article class="wearable-activity"><div class="wearable-activity-icon">↗</div><div class="wearable-activity-main"><div class="wearable-activity-title"><b>'+esc(a.title)+'</b><span class="status-pill '+(a.linked_workout_id?"completed":"released")+'">'+(a.linked_workout_id?"Treino associado":"Atividade importada")+'</span></div><small>'+esc(a.sport_type)+' · '+start.toLocaleDateString("pt-BR",{day:"2-digit",month:"short"})+' · '+start.toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"})+'</small><div class="workout-meta">'+(minutes?'<span>◷ '+minutes+'</span>':"")+(distance?'<span>↗ '+distance+'</span>':"")+(a.average_heart_rate?'<span>♡ '+Math.round(a.average_heart_rate)+' bpm médios</span>':"")+(a.calories?'<span>⚡ '+Math.round(a.calories)+' kcal</span>':"")+'</div></div>'+(a.linked_workout_id?"":'<button class="secondary-button link-activity" data-id="'+esc(a.id)+'">Associar treino</button>')+'</article>';}
function integrationNotice(){const status=new URLSearchParams(location.search).get("integration");if(!status)return "";history.replaceState(null,"",location.pathname+"#integrations");return ({strava_connected:"Conta Strava conectada. Sincronize para buscar suas atividades recentes.",cancelled:"A conexão com Strava foi cancelada.",invalid_state:"A solicitação expirou. Tente conectar novamente.",account_in_use:"Esta conta Strava já está vinculada a outro usuário Vetra.",session_expired:"Entre novamente para conectar o Strava.",failed:"Não foi possível conectar ao Strava. Tente novamente."})[status]||"";}
async function athleteIntegrationsPage(box){const d=await api("/api/athlete/integrations");const notice=integrationNotice();box.innerHTML=heading("Relógio e apps","Traga suas atividades para a Vetra e associe cada sessão ao treino prescrito.")+(notice?'<div class="integration-notice">'+esc(notice)+'</div>':"")+'<section class="surface-card integration-provider"><div class="integration-provider-head"><div class="strava-mark">S</div><div class="integration-provider-copy"><span class="eyebrow">PONTE DE SINCRONIZAÇÃO</span><h2>Strava</h2><p>Conecte sua conta para importar atividades sincronizadas por seus relógios e aplicativos.</p></div><span class="integration-state '+(d.connection?"is-connected":"")+'">'+(d.connection?"Conectado":"Desconectado")+'</span></div>'+(d.connection?'<div class="integration-account"><span>Conta conectada</span><b>'+esc(d.connection.displayName||"Strava")+'</b><span>Última sincronização: '+(d.connection.lastSyncAt?new Date(d.connection.lastSyncAt).toLocaleString("pt-BR"):"ainda não sincronizado")+'</span><span>'+d.connection.activitiesCount+' atividades importadas</span></div><div class="integration-actions"><button class="primary-button" id="sync-strava">↻ Sincronizar atividades</button><button class="secondary-button" id="disconnect-strava">Desconectar conta</button></div>':'<div class="integration-actions"><button class="primary-button" id="connect-strava" '+(!d.stravaConfigured?"disabled":"")+'>Conectar ao Strava <span>→</span></button>'+(d.stravaConfigured?"":'<span class="integration-config-note">A integração será liberada após configurar as credenciais Strava da Vetra.</span>')+'</div>')+'</section><section class="surface-card integration-compat"><div class="surface-head"><h2>Compatibilidade</h2><span class="week-title">Via Strava</span></div><p>Relógios e apps que enviam atividades para sua conta Strava podem aparecer aqui, incluindo Garmin, Apple Watch, COROS, Polar, Suunto, Wahoo e Samsung Health. A sincronização depende de cada serviço estar conectado ao Strava.</p><div class="integration-chips"><span>Garmin</span><span>Apple Watch</span><span>COROS</span><span>Polar</span><span>Suunto</span><span>Wahoo</span><span>Samsung Health</span></div><small>Você autoriza o acesso, inicia cada sincronização e pode desconectar quando quiser. Importamos resumos de atividade, sem rotas ou mapas.</small></section><section class="surface-card integration-activities"><div class="surface-head"><div><h2>Atividades sincronizadas</h2><p>Associe uma atividade ao treino do mesmo dia para registrar a conclusão.</p></div><span class="week-title">'+d.activities.length+' recentes</span></div><div class="wearable-activity-list">'+(d.activities.map(wearableActivityCard).join("")||'<div class="empty-state"><div class="empty-icon">⌚</div><strong>Nenhuma atividade sincronizada ainda</strong>Conecte o Strava e sincronize para ver suas sessões aqui.</div>')+'</div></section>';
 const connect=$("#connect-strava",box);if(connect)connect.onclick=()=>location.assign("/api/athlete/integrations/strava");const sync=$("#sync-strava",box);if(sync)sync.onclick=async()=>{sync.disabled=true;sync.textContent="Sincronizando…";try{const result=await api("/api/athlete/integrations",{method:"POST",body:JSON.stringify({action:"sync",provider:"strava"})});toast(result.synced+" atividades sincronizadas.");navigate("integrations");}catch(err){toast(err.message,true);sync.disabled=false;sync.textContent="↻ Sincronizar atividades";}};const disconnect=$("#disconnect-strava",box);if(disconnect)disconnect.onclick=async()=>{if(!confirm("Desconectar o Strava e remover as atividades importadas da Vetra?"))return;disconnect.disabled=true;try{await api("/api/athlete/integrations",{method:"POST",body:JSON.stringify({action:"disconnect",provider:"strava"})});toast("Conta desconectada e dados importados removidos.");navigate("integrations");}catch(err){toast(err.message,true);disconnect.disabled=false;}};$$('.link-activity',box).forEach(b=>b.onclick=()=>openActivityLink(b.dataset.id));}
async function openActivityLink(activityId){const {activities}=await api("/api/athlete/integrations"),activity=activities.find(a=>a.id===activityId);if(!activity){toast("Atividade não encontrada. Atualize a lista.",true);return;}const date=String(activity.started_at).slice(0,10),{workouts}=await api("/api/athlete/workouts?view=matchable&date="+encodeURIComponent(date));if(!workouts.length){toast("Não há treino liberado nesse mesmo dia para associar.",true);return;}modal("Associar atividade","Escolha o treino prescrito para o mesmo dia. A associação registra a conclusão para seu treinador.",'<form class="modal-form" id="activity-link-form"><div class="modal-field"><label for="activity-link-workout">Treino do dia</label><select id="activity-link-workout" required>'+workouts.map(w=>'<option value="'+esc(w.id)+'">'+esc(w.title)+' · '+fmt(w.workout_date)+' · '+esc(w.modality)+'</option>').join("")+'</select></div><div class="modal-actions"><button type="button" class="secondary-button" id="cancel-modal">Cancelar</button><button class="primary-button">Associar e concluir treino</button></div></form>');$("#cancel-modal").onclick=closeModal;$("#activity-link-form").onsubmit=async e=>{e.preventDefault();const b=e.submitter;b.disabled=true;try{await api("/api/athlete/integrations",{method:"POST",body:JSON.stringify({action:"link-activity",provider:"strava",activityId,workoutId:$("#activity-link-workout").value})});closeModal();toast("Atividade associada e treino concluído.");navigate("integrations");}catch(err){toast(err.message,true);b.disabled=false;}};}
function athleteCoachDetails(a){if(!a.profile_completed_at)return '<p class="profile-pending">Aguardando o aluno preencher o perfil.</p>';if(!a.profile_shared)return '<p class="profile-pending">O aluno retirou a autorização para compartilhar os dados do perfil.</p>';const focus=a.training_goal?'<div class="health-notes"><b>Objetivo atual</b><p>'+esc(a.training_goal)+(a.goal_target_date?' · meta para '+localDate(a.goal_target_date).toLocaleDateString("pt-BR"):'')+'</p></div>':'<p class="profile-pending">O aluno ainda não definiu um objetivo de treino.</p>';const training=[a.primary_modality,a.training_group].filter(Boolean).map(esc).join(' · ');return '<details class="athlete-health-details"><summary>Jornada e dados compartilhados</summary>'+focus+(training?'<p class="profile-pending">'+training+'</p>':'')+'<div class="health-facts"><span><b>Nascimento</b>'+localDate(a.birth_date).toLocaleDateString("pt-BR")+'</span><span><b>Peso</b>'+Number(a.weight_kg).toLocaleString("pt-BR")+' kg</span><span><b>Altura</b>'+Number(a.height_cm).toLocaleString("pt-BR")+' cm</span></div>'+(a.health_notes?'<div class="health-notes"><b>Observações compartilhadas</b><p>'+esc(a.health_notes).replace(/\n/g,"<br>")+'</p></div>':'<p class="profile-pending">Sem observações de saúde cadastradas.</p>')+'</details>';}
async function teamPage(box){const data=await api("/api/trainer/athletes");athletes=data.athletes;const invitations=data.invitations||[];box.innerHTML=heading("Meus atletas","Convide por e-mail ou link e acompanhe os perfis que os atletas escolheram compartilhar.",'<button class="primary-button" id="add-athlete">＋ Convidar atleta</button>')+(data.emailConfigured?"":'<div class="integration-notice">Sem e-mail automático configurado, gere um link e compartilhe o convite diretamente com o atleta.</div>')+'<div class="filter-bar"><input class="search-input" id="athlete-search" placeholder="⌕  Buscar atleta por nome ou e-mail"><select class="filter-select" id="athlete-status"><option value="">Todos os status</option><option value="active">Ativos</option></select><span class="week-title">'+athletes.length+' atletas</span></div>'+(invitations.length?'<section class="surface-card pending-invitations"><div class="surface-head"><h2>Convites aguardando aceite</h2><span class="week-title">'+invitations.length+'</span></div><div class="pending-invite-list">'+invitations.map(i=>'<div class="pending-invite-row"><span class="avatar">✉</span><div><b>'+esc(i.email)+'</b><small>Vence em '+new Date(i.expires_at).toLocaleDateString("pt-BR")+'</small></div><button class="text-action resend-invite" data-email="'+esc(i.email)+'">Reenviar</button></div>').join("")+'</div></section>':"")+'<div class="athlete-grid" id="athlete-grid"></div>';
 const draw=()=>{const q=$("#athlete-search").value.toLowerCase(),rows=athletes.filter(a=>(!q||(a.name+" "+a.email).toLowerCase().includes(q))&&(!$("#athlete-status").value||a.status===$("#athlete-status").value));$("#athlete-grid").innerHTML=rows.map(a=>'<article class="athlete-card"><div class="athlete-card-top"><div class="avatar"><img class="avatar-photo" src="/api/profile/photo?userId="'+encodeURIComponent(a.id)+'" alt="Foto de '+esc(a.name)+'" onerror="this.onerror=null;this.src=\''+avatarAsset(a.gender)+'\'"></div><div><h3>'+esc(a.name)+'</h3><p>'+esc(a.email)+'</p></div><i class="athlete-status"></i></div><div class="athlete-metrics"><div><b>'+(a.completed||0)+'</b><small>Treinos concluídos</small></div><div><b>'+(a.next_workout?fmt(a.next_workout):"—")+'</b><small>Próximo treino</small></div></div>'+(a.status==='active'?'<a class="secondary-button panel-roster-action" href="'+esc(panelLink("athlete-profile",{id:a.id}))+'">Ver perfil</a>':'')+athleteCoachDetails(a)+'</article>').join("")||'<div class="surface-card empty-state"><div class="empty-icon">♧</div><strong>Nenhum atleta vinculado</strong>Convide um atleta pelo e-mail para começar.</div>';};
 draw();$("#athlete-search").oninput=draw;$("#athlete-status").onchange=draw;$("#add-athlete").onclick=()=>openAthlete();$$(".resend-invite",box).forEach(b=>b.onclick=()=>openAthlete(b.dataset.email));}
async function administrationPage(box){const query=activeAssessmentId?"?assessmentId="+encodeURIComponent(activeAssessmentId):"",d=await api("/api/trainer/administration"+query);activeAssessmentId=d.assessment.id;const owner=d.isOwner,roster=d.trainers;
 const assessmentPicker=d.assessments.length>1?'<label class="assessment-picker-label" for="assessment-switcher">Assessoria</label><select class="filter-select" id="assessment-switcher">'+d.assessments.map(a=>'<option value="'+esc(a.id)+'" '+(a.id===d.assessment.id?"selected":"")+'>'+esc(a.name)+'</option>').join("")+'</select>':"";
 box.innerHTML=heading("Gestão da assessoria","Gerencie os dados da assessoria, os treinadores e a distribuição dos atletas.",owner?'<div class="admin-head-actions">'+assessmentPicker+'<button class="primary-button" id="add-trainer">＋ Adicionar treinador</button></div>':assessmentPicker)+
 '<div class="stats-grid admin-stats">'+stat("Treinadores ativos",d.stats.trainers,"♧","Responsável e equipe")+stat("Atletas ativos",d.stats.athletes,"↗","Acompanhados pela equipe")+stat("Treinos pendentes",d.stats.workouts,"▤","Planejados ou liberados")+stat("Feedbacks novos",d.stats.pendingFeedback,"◌","Aguardando leitura")+'</div>'+ 
  '<div class="admin-layout"><section class="surface-card admin-profile"><div class="surface-head"><div><h2>Perfil da assessoria</h2><p>Informações exibidas para organizar sua operação.</p></div></div>'+ (owner?'<form id="assessment-form" class="admin-form"><div class="modal-field"><label for="assessment-name">Nome da assessoria</label><input id="assessment-name" maxlength="120" required value="'+esc(d.assessment.name)+'"></div><div class="modal-field"><label for="assessment-specialty">Especialidade</label><input id="assessment-specialty" maxlength="120" value="'+esc(d.assessment.specialty)+'" placeholder="Ex.: Corrida e triatlo"></div><div class="modal-field"><label for="assessment-description">Apresentação</label><textarea id="assessment-description" maxlength="2000" placeholder="Descreva a proposta da sua assessoria">'+esc(d.assessment.description)+'</textarea></div><button class="primary-button" id="save-assessment">Salvar dados</button></form>':'<div class="settings-list"><div class="settings-row"><b>Nome</b><span>'+esc(d.assessment.name)+'</span></div><div class="settings-row"><b>Especialidade</b><span>'+esc(d.assessment.specialty||"Não informada")+'</span></div><p class="admin-description">'+esc(d.assessment.description||"Sem apresentação cadastrada.")+'</p><p class="provider-note">Somente o responsável pode editar estes dados.</p></div>')+'</section><section class="surface-card admin-team"><div class="surface-head"><div><h2>Treinadores e atletas</h2><p>Cada treinador acompanha seus próprios atletas.</p></div><span class="week-title">'+roster.length+' treinadores</span></div><div class="admin-trainer-list">'+roster.map(t=>'<article class="admin-trainer-card '+(t.status==="inactive"?"is-inactive":"")+'"><div class="admin-trainer-head"><div class="avatar">'+initials(t.name)+'</div><div class="admin-trainer-identity"><b>'+esc(t.name)+(t.id===user.id?' <small>Você</small>':"")+'</b><span>'+esc(t.email)+'</span></div><span class="status-pill '+(t.status==="active"?"released":"missed")+'">'+(t.member_role==="owner"?"Responsável":t.status==="active"?"Ativo":"Inativo")+'</span>'+(owner&&t.member_role!=="owner"?'<button class="text-action member-toggle" data-id="'+esc(t.id)+'" data-status="'+(t.status==="active"?"inactive":"active")+'">'+(t.status==="active"?"Desativar":"Reativar")+'</button>':"")+'</div><div class="admin-athlete-summary"><b>'+t.athletes.filter(a=>a.status==="active").length+'</b> atletas ativos</div>'+(t.athletes.length?'<div class="admin-athletes">'+t.athletes.map(a=>'<div class="admin-athlete-row"><span class="avatar">'+initials(a.name)+'</span><span><b>'+esc(a.name)+'</b><small>'+esc(a.email)+'</small></span><small>'+(a.completed||0)+' concluídos'+(a.next_workout?' · próximo '+fmt(a.next_workout):"")+'</small></div>').join("")+'</div>':t.status==="inactive"?'<div class="admin-empty">Vínculo inativo. Os registros históricos permanecem salvos.</div>':'<div class="admin-empty">Este treinador ainda não vinculou atletas.</div>')+'</article>').join("")||'<div class="empty-state"><strong>Nenhum treinador cadastrado</strong>Adicione treinadores para formar sua equipe.</div>'+'</div></section></div>';
 if(d.assessments.length>1){$("#assessment-switcher").onchange=()=>{activeAssessmentId=$("#assessment-switcher").value;navigate("administration");};}
 if(owner){$("#add-trainer").onclick=()=>openTrainer(d.assessment.id);$("#assessment-form").onsubmit=async e=>{e.preventDefault();const b=$("#save-assessment");b.disabled=true;try{await api("/api/trainer/administration",{method:"PATCH",body:JSON.stringify({action:"update-assessment",assessmentId:d.assessment.id,name:$("#assessment-name").value,specialty:$("#assessment-specialty").value,description:$("#assessment-description").value})});toast("Dados da assessoria salvos.");navigate("administration");}catch(err){toast(err.message,true);}finally{b.disabled=false;}};}
 $$(".member-toggle",box).forEach(button=>button.onclick=async()=>{button.disabled=true;try{await api("/api/trainer/administration",{method:"PATCH",body:JSON.stringify({action:"set-trainer-status",assessmentId:d.assessment.id,trainerId:button.dataset.id,status:button.dataset.status})});toast(button.dataset.status==="active"?"Treinador reativado.":"Vínculo do treinador desativado.");navigate("administration");}catch(err){toast(err.message,true);button.disabled=false;}});
}
async function workoutsPage(box){const pair=await Promise.all([api("/api/trainer/athletes"),api("/api/trainer/plans")]);athletes=pair[0].athletes;const d=await api("/api/trainer/workouts?start="+iso(start));box.innerHTML=heading("Planos e treinos","Organize ciclos e prescreva sessões para seus atletas.",'<button class="primary-button" id="new-workout">＋ Novo treino</button>')+'<div class="tabs"><button class="tab-button active" data-tab="week">Treinos da semana</button><button class="tab-button" data-tab="plans">Ciclos ('+pair[1].plans.length+')</button></div><div id="workout-tab"></div>';
 const week=()=>{$("#workout-tab").innerHTML='<section class="surface-card"><div class="surface-head"><span class="week-title">'+fmt(iso(start))+' — '+fmt(iso(new Date(start.getTime()+6*86400000)))+'</span><div class="week-nav"><button id="prev-week">‹</button><button id="next-week">›</button></div></div><div class="upcoming-list">'+(d.workouts.map(w=>workoutRow(w)+(w.status==="planned"?'<button class="text-action release-button" data-id="'+w.id+'">Liberar</button>':"")).join("")||'<div class="empty-state"><strong>Nenhum treino nesta semana</strong>Prescreva uma sessão para montar a rotina.</div>')+'</div></section>';$("#prev-week").onclick=()=>{start.setDate(start.getDate()-7);navigate("workouts");};$("#next-week").onclick=()=>{start.setDate(start.getDate()+7);navigate("workouts");};$$(".release-button").forEach(b=>b.onclick=()=>release(b.dataset.id));};
 const plans=()=>{$("#workout-tab").innerHTML='<div class="surface-head"><span class="week-title">Ciclos e objetivos de treinamento</span><button class="secondary-button" id="new-plan">＋ Novo ciclo</button></div><div class="athlete-grid">'+(pair[1].plans.map(p=>'<article class="athlete-card"><div class="athlete-card-top"><div class="stat-icon">▤</div><div><h3>'+esc(p.title)+'</h3><p>'+esc(p.athlete_name)+' · Início '+fmt(p.start_date)+'</p></div><span class="status-pill '+p.status+'">'+(p.status==="released"?"Liberado":"Rascunho")+'</span></div><div class="athlete-metrics"><div><b>'+p.workout_count+'</b><small>Treinos vinculados</small></div></div></article>').join("")||'<div class="surface-card empty-state"><strong>Nenhum ciclo criado</strong>Organize o período de treinamento dos atletas.</div>')+'</div>';$("#new-plan").onclick=openPlan;};
 week();$$(".tab-button").forEach(b=>b.onclick=()=>{$$(".tab-button").forEach(x=>x.classList.toggle("active",x===b));b.dataset.tab==="week"?week():plans();});$("#new-workout").onclick=openWorkout;}
let trainerAgendaAthlete = "";

async function calendarPage(box) {
  const context = panelCalendarContext();
  const weekStart = context.week || monday(start);
  const days = Array.from({ length: 7 }, (_, index) => {
    const day = new Date(weekStart);
    day.setDate(day.getDate() + index);
    return day;
  });
  const { workouts, athletes } = await api("/api/trainer/workouts?view=agenda&start=" + iso(weekStart));
  const workoutsById = new Map(workouts.map(workout => [workout.id, workout]));
  const status = { planned: "Rascunho", released: "Liberado", completed: "Concluído", missed: "Não realizado" };
  box.innerHTML = panelCalendarBack(context, weekStart) + heading("Agenda", "Treinos da semana organizados por dia e aluno.",
    '<button class="primary-button" id="new-workout">＋ Prescrever treino</button>') +
    '<section class="surface-card"><div class="surface-head">' +
    '<span class="week-title">' + fmt(iso(weekStart)) + " — " + fmt(iso(days[6])) + '</span>' +
    '<div class="week-nav"><button id="prev-week" aria-label="Semana anterior">‹</button>' +
    '<button id="next-week" aria-label="Próxima semana">›</button></div></div>' +
    '<div class="trainer-agenda-filter"><label for="agenda-athlete">Aluno</label>' +
    '<select class="filter-select" id="agenda-athlete"><option value="">Todos os alunos</option>' +
    athletes.map(athlete => '<option value="' + esc(athlete.id) + '">' + esc(athlete.name) + '</option>').join("") +
    '</select></div><div id="trainer-agenda-days" class="athlete-calendar-list"></div></section>';
  const filter = $("#agenda-athlete", box);
  const selected = context.week ? context.athlete : trainerAgendaAthlete;
  filter.value = athletes.some(athlete => athlete.id === selected) ? selected : "";
  context.athlete = filter.value;
  const week = $("#trainer-agenda-days", box);

  function draw() {
    trainerAgendaAthlete = filter.value;
    const visible = workouts.filter(workout => !filter.value || workout.athlete_id === filter.value);
    if (!visible.length) {
      const message = !athletes.length ? "Vincule um aluno para começar a montar a agenda." :
        filter.value ? "Este aluno ainda não tem treinos na semana selecionada." : "Nenhum treino nesta semana.";
      week.innerHTML = '<div class="empty-state"><p role="status">' + esc(message) + '</p></div>';
      return;
    }

    week.innerHTML = days.map(day => {
      const date = iso(day);
      const sessions = visible.filter(workout => workout.workout_date === date);
      return '<section class="athlete-calendar-day ' + (date === iso(new Date()) ? "today" : "") + '">' +
        '<div class="athlete-day-date"><small>' + esc(day.toLocaleDateString("pt-BR", { weekday: "long" })) +
        '</small><b>' + esc(fmt(date)) + '</b></div><div class="athlete-day-workouts">' +
        (sessions.length ? sessions.map(workout =>
          '<button type="button" class="calendar-workout athlete-calendar-workout" data-workout-id="' +
          esc(workout.id) + '" aria-haspopup="dialog"><span><b>' + esc(workout.title) + '</b>' +
          '<small>' + esc(workout.athlete_name) + ' · ' + esc(status[workout.status] || "Treino") +
          '</small></span><span class="workout-open-icon" aria-hidden="true">›</span></button>'
        ).join("") : '<div class="calendar-empty">Sem treinos</div>') + '</div></section>';
    }).join("");
  }

  week.onclick = event => {
    const button = event.target.closest("[data-workout-id]");
    if (button) openWorkoutDetails(workoutsById.get(button.dataset.workoutId), button);
  };
  filter.onchange = () => {
    context.athlete = filter.value;
    const params = viewParams();
    params.set("week", iso(weekStart));
    if (filter.value) params.set("athlete", filter.value);
    else params.delete("athlete");
    history.replaceState(null, "", panelLink("calendar", params));
    const back = $(".panel-back", box);
    if (back) back.href = panelIndicatorRoute("week", true, iso(weekStart), filter.value);
    draw();
  };
  $("#new-workout", box).onclick = () => openWorkout();
  $("#prev-week", box).onclick = () => changeCalendarWeek(context, weekStart, -7);
  $("#next-week", box).onclick = () => changeCalendarWeek(context, weekStart, 7);
  draw();
}
async function feedbackPage(box){const d=await api("/api/trainer/feedback");$("#feedback-count").style.display=d.feedback.some(f=>!f.coach_seen_at)?"block":"none";box.innerHTML=heading("Feedbacks","Acompanhe a percepção dos atletas e devolva orientação para a próxima sessão.")+'<section class="surface-card"><div class="surface-head"><h2>Comentários recentes</h2><span class="week-title">'+d.feedback.filter(f=>!f.coach_seen_at).length+' sem leitura</span></div><div class="feedback-list">'+(d.feedback.map(f=>'<article class="feedback-row"><div class="avatar">'+initials(f.athlete_name)+'</div><div><b>'+esc(f.athlete_name)+' · '+esc(f.title)+'</b><small>'+fmt(f.workout_date)+(f.effort?" · esforço "+f.effort+"/10":"")+'</small><p>'+esc(f.body)+'</p>'+(f.coach_reply?'<div class="coach-reply"><b>Sua resposta</b><p>'+esc(f.coach_reply)+'</p><small>Atualizada em '+fmt(f.coach_reply_at)+'</small></div>':"")+'</div><div class="feedback-row-actions"><button class="secondary-button reply-feedback" data-id="'+esc(f.id)+'" data-athlete="'+esc(f.athlete_name)+'" data-title="'+esc(f.title)+'" data-date="'+esc(f.workout_date)+'" data-body="'+esc(f.body)+'" data-reply="'+esc(f.coach_reply||"")+'">'+(f.coach_reply?"Editar resposta":"Responder")+'</button>'+(!f.coach_seen_at?'<button class="text-action seen-button" data-id="'+esc(f.id)+'">Marcar como lido</button>':"")+'</div></article>').join("")||'<div class="empty-state"><div class="empty-icon">◌</div><strong>Seus feedbacks aparecem aqui</strong>Os comentários dos atletas ficam reunidos nesta página.</div>')+'</div></section>';
 $$(".seen-button").forEach(b=>b.onclick=async()=>{try{await api("/api/trainer/feedback",{method:"POST",body:JSON.stringify({id:b.dataset.id})});navigate("feedback");}catch(e){toast(e.message,true);}});$$(".reply-feedback",box).forEach(b=>b.onclick=()=>openCoachReply(b.dataset));}
async function reportsPage(box){const d=await api("/api/trainer/overview");box.innerHTML=heading("Relatórios","Indicadores para acompanhar o ritmo da sua assessoria.")+'<div class="stats-grid">'+stat("Atletas ativos",d.stats.athletes,"♧","Dados da equipe")+stat("Treinos na semana",d.stats.upcoming,"▤","Planejados e liberados")+stat("Treinos concluídos",d.stats.completed,"✓","Últimos 7 dias")+stat("Distância registrada",Number(d.stats.km).toLocaleString("pt-BR")+" km","↗","Últimos 7 dias")+'</div><section class="surface-card"><div class="surface-head"><h2>Visão da equipe</h2><span class="week-title">Indicadores atuais</span></div><div class="settings-row"><b>Atletas vinculados</b><span>'+d.stats.athletes+'</span></div><div class="settings-row"><b>Treinos concluídos</b><span>'+d.stats.completed+'</span></div><div class="settings-row"><b>Distância registrada</b><span>'+Number(d.stats.km).toLocaleString("pt-BR")+' km</span></div></section>';}
function settingsPage(box){const athlete=user.role==="atleta";box.innerHTML=heading("Configurações","Gerencie seus dados de acesso.")+'<section class="surface-card settings-list"><div class="surface-head"><h2>Meu perfil</h2></div><div class="settings-row"><b>Nome</b><span>'+esc(user.name)+'</span></div><div class="settings-row"><b>E-mail</b><span>'+esc(user.email)+'</span></div><div class="settings-row"><b>Tipo de conta</b><span>'+(athlete?"Atleta":"Treinador(a)")+'</span></div><button class="secondary-button" id="settings-logout">Sair da conta</button></section>';$("#settings-logout").onclick=logout;}
function modal(title,desc,form){$("#modal-root").innerHTML='<div class="modal-backdrop" id="backdrop"><section class="modal" role="dialog" aria-modal="true"><div class="modal-head"><div><h2>'+esc(title)+'</h2><p>'+esc(desc)+'</p></div><button class="modal-close" id="close-modal" aria-label="Fechar">×</button></div>'+form+'</section></div>';$("#close-modal").onclick=closeModal;$("#backdrop").onclick=e=>{if(e.target.id==="backdrop")closeModal();};}
function closeModal(){$("#modal-root").innerHTML="";}
function openCompletion(id){modal("Concluir treino","Registre seus resultados para atualizar seu histórico.",'<form class="modal-form" id="completion-form"><div class="modal-field"><label for="completed-duration">Duração real (minutos)</label><input id="completed-duration" type="number" min="1" max="1440" placeholder="Opcional"></div><div class="modal-field"><label for="completed-distance">Distância realizada (km)</label><input id="completed-distance" type="number" min="0" max="1000" step="0.1" placeholder="Opcional"></div><p class="provider-note" style="text-align:left">Você pode deixar os campos em branco se não quiser registrar métricas.</p><div class="modal-actions"><button type="button" class="secondary-button" id="cancel-modal">Cancelar</button><button class="primary-button">Salvar conclusão</button></div></form>');$("#cancel-modal").onclick=closeModal;$("#completion-form").onsubmit=async e=>{e.preventDefault();const b=e.submitter;b.disabled=true;try{await api("/api/athlete/workouts",{method:"PATCH",body:JSON.stringify({id,action:"complete",durationMinutes:$("#completed-duration").value,distanceKm:$("#completed-distance").value})});closeModal();toast("Treino concluído. Parabéns pela consistência!");navigate("workouts");}catch(err){toast(err.message,true);}finally{b.disabled=false;}};}
function openAthleteFeedback(workoutId,title){modal("Como foi seu treino?",title||"Conte ao treinador como você se sentiu.",'<form class="modal-form" id="athlete-feedback-form"><div class="modal-field"><label for="athlete-effort">Esforço percebido (1 a 10)</label><input id="athlete-effort" type="number" min="1" max="10" placeholder="Opcional"></div><div class="modal-field"><label for="athlete-feedback-body">Seu comentário</label><textarea id="athlete-feedback-body" required minlength="3" maxlength="1200" placeholder="Como foi o treino? Alguma observação importante?"></textarea></div><div class="modal-actions"><button type="button" class="secondary-button" id="cancel-modal">Cancelar</button><button class="primary-button">Enviar feedback</button></div></form>');$("#cancel-modal").onclick=closeModal;$("#athlete-feedback-form").onsubmit=async e=>{e.preventDefault();const b=e.submitter;b.disabled=true;try{await api("/api/athlete/feedback",{method:"POST",body:JSON.stringify({workoutId,effort:$("#athlete-effort").value,body:$("#athlete-feedback-body").value})});closeModal();toast("Feedback enviado ao seu treinador.");navigate("feedback");}catch(err){toast(err.message,true);}finally{b.disabled=false;}};}
function openAthlete(email=""){modal("Convidar atleta","Enviaremos um link seguro por e-mail ou você poderá compartilhá-lo diretamente.",'<form class="modal-form" id="athlete-form"><div class="modal-field"><label for="athlete-email">E-mail do atleta</label><input id="athlete-email" type="email" required maxlength="254" value="'+esc(email)+'" placeholder="atleta@exemplo.com"></div><p class="provider-note invite-email-note" style="text-align:left">O convite vence em sete dias. Os dados de saúde só serão compartilhados após o aceite do atleta.</p><div class="modal-actions"><button type="button" class="secondary-button" id="cancel-modal">Cancelar</button><button class="primary-button">Gerar convite</button></div></form>');$("#cancel-modal").onclick=closeModal;$("#athlete-form").onsubmit=async e=>{e.preventDefault();const b=e.submitter;b.disabled=true;try{const result=await api("/api/trainer/athletes",{method:"POST",body:JSON.stringify({email:$("#athlete-email").value})});closeModal();await navigate("athletes");if(result.sent){toast("Convite enviado por e-mail.");return;}modal("Link de convite pronto","O envio automático de e-mail não está disponível. Compartilhe este link com o atleta para ele entrar na sua equipe.",'<form class="modal-form" id="share-invite-form"><div class="modal-field"><label for="invite-url">Link seguro · válido por sete dias</label><input id="invite-url" type="url" readonly value="'+esc(result.inviteUrl)+'"></div><div class="modal-actions"><button type="button" class="secondary-button" id="done-invite">Concluir</button><button type="button" class="primary-button" id="copy-invite">Copiar link</button></div></form>');$("#invite-url").onclick=e=>e.currentTarget.select();$("#done-invite").onclick=closeModal;$("#copy-invite").onclick=async()=>{try{await navigator.clipboard.writeText(result.inviteUrl);toast("Link copiado. Envie para o atleta.");}catch{$("#invite-url").focus();$("#invite-url").select();toast("Selecione e copie o link para compartilhar.",true);}};}catch(err){toast(err.message,true);}finally{b.disabled=false;}};}
function openTrainer(assessmentId){modal("Adicionar treinador","Vincule um treinador com conta já cadastrada na Vetra. Ele passará a fazer parte desta assessoria e poderá acompanhar seus próprios atletas.",'<form class="modal-form" id="trainer-form"><div class="modal-field"><label for="trainer-email">E-mail do treinador</label><input id="trainer-email" type="email" required placeholder="treinador@exemplo.com"></div><div class="modal-actions"><button type="button" class="secondary-button" id="cancel-modal">Cancelar</button><button class="primary-button">Adicionar à assessoria</button></div></form>');$("#cancel-modal").onclick=closeModal;$("#trainer-form").onsubmit=async e=>{e.preventDefault();const b=e.submitter;b.disabled=true;try{await api("/api/trainer/administration",{method:"POST",body:JSON.stringify({assessmentId,email:$("#trainer-email").value})});closeModal();toast("Treinador adicionado à assessoria.");navigate("administration");}catch(err){toast(err.message,true);}finally{b.disabled=false;}};}
function openWorkout(){if(!athletes.length){toast("Adicione primeiro um atleta à equipe.",true);navigate("athletes");return;}modal("Prescrever treino","Crie uma sessão para um atleta vinculado à sua assessoria.",'<form class="modal-form" id="workout-form"><div class="modal-field"><label>Atleta</label><select id="w-athlete">'+athletes.map(a=>'<option value="'+a.id+'">'+esc(a.name)+'</option>').join("")+'</select></div><div class="detail-card"><div class="modal-field"><label>Data</label><input id="w-date" type="date" value="'+iso(new Date())+'" required></div><div class="modal-field"><label>Modalidade</label><select id="w-mod"><option>Corrida</option><option>Ciclismo</option><option>Natação</option><option>Musculação</option><option>Outro</option></select></div></div><div class="modal-field"><label>Nome do treino</label><input id="w-title" required maxlength="120" placeholder="Ex.: Corrida leve + educativos"></div><div class="modal-field"><label>Orientações</label><textarea id="w-prescription" maxlength="2000" placeholder="Aquecimento, séries, ritmo e desaquecimento"></textarea></div><div class="detail-card"><div class="modal-field"><label>Duração (min)</label><input id="w-duration" type="number" min="1" max="1440"></div><div class="modal-field"><label>Distância (km)</label><input id="w-distance" type="number" min="0.1" max="1000" step="0.1"></div></div><div class="modal-actions"><button type="button" class="secondary-button" id="cancel-modal">Cancelar</button><button class="primary-button">Salvar treino</button></div></form>');$("#cancel-modal").onclick=closeModal;$("#workout-form").onsubmit=async e=>{e.preventDefault();const b=e.submitter;b.disabled=true;try{await api("/api/trainer/workouts",{method:"POST",body:JSON.stringify({athleteId:$("#w-athlete").value,date:$("#w-date").value,modality:$("#w-mod").value,title:$("#w-title").value,prescription:$("#w-prescription").value,duration:$("#w-duration").value,distance:$("#w-distance").value})});closeModal();toast("Treino salvo como rascunho.");navigate(page);}catch(err){toast(err.message,true);}finally{b.disabled=false;}};}
function openPlan(){if(!athletes.length){toast("Adicione primeiro um atleta à equipe.",true);return;}modal("Criar ciclo de treinamento","Defina o período e o objetivo principal.",'<form class="modal-form" id="plan-form"><div class="modal-field"><label>Atleta</label><select id="p-athlete">'+athletes.map(a=>'<option value="'+a.id+'">'+esc(a.name)+'</option>').join("")+'</select></div><div class="modal-field"><label>Título do ciclo</label><input id="p-title" required maxlength="120" placeholder="Ex.: Base para meia maratona"></div><div class="detail-card"><div class="modal-field"><label>Início</label><input id="p-start" type="date" value="'+iso(new Date())+'" required></div><div class="modal-field"><label>Fim</label><input id="p-end" type="date"></div></div><div class="modal-field"><label>Objetivo e observações</label><textarea id="p-notes" maxlength="2000"></textarea></div><div class="modal-actions"><button type="button" class="secondary-button" id="cancel-modal">Cancelar</button><button class="primary-button">Criar ciclo</button></div></form>');$("#cancel-modal").onclick=closeModal;$("#plan-form").onsubmit=async e=>{e.preventDefault();const b=e.submitter;b.disabled=true;try{await api("/api/trainer/plans",{method:"POST",body:JSON.stringify({athleteId:$("#p-athlete").value,title:$("#p-title").value,startDate:$("#p-start").value,endDate:$("#p-end").value,notes:$("#p-notes").value})});closeModal();toast("Ciclo criado.");navigate("workouts");}catch(err){toast(err.message,true);}finally{b.disabled=false;}};}
async function release(id){try{await api("/api/trainer/workouts",{method:"PATCH",body:JSON.stringify({id:id,action:"release"})});toast("Treino liberado para o atleta.");navigate("workouts");}catch(e){toast(e.message,true);}}
async function logout(){try{await api("/api/auth/logout",{method:"POST",body:"{}"});}catch{}user=null;location.hash="";auth("login","Você saiu da sua conta.");loadProviders();}
function setSidebarOpen(open){const side=$("#sidebar"),toggle=$("#mobile-menu");side.classList.toggle("open",open);toggle.setAttribute("aria-expanded",String(open));toggle.setAttribute("aria-label",open?"Fechar menu":"Abrir menu");$("#sidebar-backdrop").setAttribute("aria-hidden",String(!open));}
$("#sidebar").addEventListener("click",e=>{if(e.target.closest("#close-sidebar")){setSidebarOpen(false);$("#mobile-menu").focus();return;}const b=e.target.closest(".nav-item[data-page]");if(b)location.hash=b.dataset.page;});
$("#mobile-menu").onclick=()=>setSidebarOpen(!$("#sidebar").classList.contains("open"));$("#sidebar-backdrop").onclick=()=>{setSidebarOpen(false);$("#mobile-menu").focus();};document.addEventListener("keydown",e=>{if(e.key==="Escape"&&$("#sidebar").classList.contains("open")){setSidebarOpen(false);$("#mobile-menu").focus();}});$("#top-avatar").onclick=()=>navigate("profile");$("#logout").onclick=logout;
window.addEventListener("hashchange",()=>{if(user)navigate(location.hash.slice(1));});
async function initialize(){
 restoreOAuthPage();
 setupAuth();await loadProviders();let msg=callbackMessage();
 const hashParams=new URLSearchParams(location.hash.slice(1));
 const incomingToken=hashParams.get("convite");
 if(incomingToken){
  sessionStorage.setItem("vetra_invite_token",incomingToken);
  history.replaceState(null,"",location.pathname+location.search+"#signup");
 }
 const token=sessionStorage.getItem("vetra_invite_token");
 if(token){
  try{
   pendingInvitation=await api("/api/auth/athlete-invitation",{method:"POST",body:JSON.stringify({token})});
   pendingInviteToken=token;role="atleta";
  }catch(err){
   sessionStorage.removeItem("vetra_invite_token");sessionStorage.removeItem("vetra_invite_consent");
   pendingInvitation=null;pendingInviteToken="";msg=err.message||"Este convite não é válido ou expirou.";
  }
 }
 try{const session=await api("/api/auth/me");user=session.user;if(user){await enter();return;}}catch{}
 const requestedScreen=location.hash.slice(1);auth(pendingInvitation?(pendingInvitation.hasAccount?"login":"signup"):pendingSocialRegistration?"signup":requestedScreen==="login"||isAppRoute(requestedScreen)?"login":"signup",msg);
}
initialize();
installPwa();

function openCoachReply(data){const returnPage=page;modal("Responder ao atleta",esc(data.athlete)+" · "+esc(data.title)+" · "+fmt(data.date),'<div class="reply-context"><b>Relato do atleta</b><p>'+esc(data.body)+'</p></div><form class="modal-form" id="coach-reply-form"><div class="modal-field"><label for="coach-reply-body">Sua orientação</label><textarea id="coach-reply-body" required minlength="3" maxlength="1200" placeholder="Reconheça o relato e oriente a próxima sessão.">'+esc(data.reply||"")+'</textarea></div><small class="reply-hint">Esta resposta ficará visível para o atleta na área Feedbacks.</small><div class="modal-actions"><button type="button" class="secondary-button" id="cancel-modal">Cancelar</button><button class="primary-button">Enviar resposta</button></div></form>');$("#cancel-modal").onclick=closeModal;$("#coach-reply-form").onsubmit=async e=>{e.preventDefault();const b=e.submitter;b.disabled=true;try{await api("/api/trainer/feedback",{method:"POST",body:JSON.stringify({action:"reply",id:data.id,body:$("#coach-reply-body").value})});closeModal();toast("Orientação enviada ao atleta.");navigate(returnPage);}catch(err){toast(err.message,true);b.disabled=false;}};}
function confirmRelease(data){modal("Liberar treino","Confirme a sessão de "+esc(data.athlete)+" para "+fmt(data.date)+". O atleta poderá ver e registrar este treino.",'<div class="release-confirmation"><b>'+esc(data.title)+'</b><small>Treino para '+esc(data.athlete)+' · '+fmt(data.date)+'</small></div><div class="modal-actions"><button type="button" class="secondary-button" id="cancel-modal">Voltar</button><button class="primary-button" id="confirm-release">Liberar treino</button></div>');$("#cancel-modal").onclick=closeModal;$("#confirm-release").onclick=async e=>{const b=e.currentTarget;b.disabled=true;try{await api("/api/trainer/workouts",{method:"PATCH",body:JSON.stringify({id:data.id,action:"release"})});closeModal();toast("Treino liberado para o atleta.");navigate("dashboard");}catch(err){toast(err.message,true);b.disabled=false;}};}
