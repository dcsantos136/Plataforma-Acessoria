const $=(s,root=document)=>root.querySelector(s), $$=(s,root=document)=>Array.from(root.querySelectorAll(s));
try { document.documentElement.dataset.theme=localStorage.getItem("vetra_theme")==="light"?"light":"dark"; } catch { document.documentElement.dataset.theme="dark"; }
const api=async(path,opts={})=>{const r=await fetch(path,Object.assign({credentials:"same-origin",headers:{"content-type":"application/json"}},opts));const d=await r.json().catch(()=>({}));if(!r.ok)throw Object.assign(new Error(d.error||"Não foi possível concluir."),{status:r.status});return d;};
const esc=x=>String(x==null?"":x).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const initials=n=>String(n||"V").trim().split(/\s+/).slice(0,2).map(x=>x[0]||"").join("").toUpperCase()||"V";
const avatarAsset=gender=>"/assets/avatar-"+(gender==="feminino"?"feminine":gender==="masculino"?"masculine":"neutral")+".svg";
function setUserAvatar(node,account){if(!node||!account)return;node.replaceChildren();const img=document.createElement("img");img.className="avatar-photo";img.alt="Foto de "+account.name;img.src="/api/profile/photo";img.onerror=()=>{img.onerror=null;img.src=avatarAsset(account.gender);};node.append(img);}
function installPwa(){
 if ("serviceWorker" in navigator) {
  const register = () => navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {});
  if (document.readyState === "complete") register();
  else window.addEventListener("load", register, { once: true });
 }
 let promptEvent=null;const button=$("#pwa-install"),ios=/iphone|ipad|ipod/i.test(navigator.userAgent),standalone=matchMedia("(display-mode: standalone)").matches||navigator.standalone===true;if(standalone)return;window.addEventListener("beforeinstallprompt",event=>{event.preventDefault();promptEvent=event;button.hidden=false;});window.addEventListener("appinstalled",()=>{promptEvent=null;button.hidden=true;toast("Vetra instalada no dispositivo.");});if(ios)button.hidden=false;button.onclick=async()=>{if(promptEvent){promptEvent.prompt();const choice=await promptEvent.userChoice;if(choice?.outcome==="accepted")button.hidden=true;promptEvent=null;return;}toast(ios?"No Safari, toque em Compartilhar e depois em Adicionar à Tela de Início.":"Abra o menu do navegador e escolha Instalar Vetra ou Adicionar à tela inicial.");};}
const iso=d=>{d=new Date(d);return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");};
const localDate=s=>new Date(String(s).slice(0,10)+"T12:00:00");
const fmt=s=>localDate(s).toLocaleDateString("pt-BR",{day:"2-digit",month:"short"});
const monday=d=>{d=new Date(d);d.setHours(12,0,0,0);d.setDate(d.getDate()-(d.getDay()+6)%7);return d;};
let user=null,screen="signup",role="treinador(a)",providers={},page="dashboard",start=monday(new Date()),athletes=[],overview=null,activeAssessmentId=null,pendingInviteToken="",pendingInvitation=null,notificationCount=0,notificationPoll=null,conversationPoll=null,pendingPasswordResetToken="";
let pageTransitionSequence=0,renderedPageName=null;
function beginPageTransition(label) {
 const sequence=++pageTransitionSequence,overlay=$("#page-transition-loading"),status=$("#page-transition-status"),title=label||"a página";
 overlay.querySelector(".pista-title").textContent="Carregando "+title.toLocaleLowerCase("pt-BR");
 status.textContent="Carregando "+title+".";
 const timer=setTimeout(()=>{if(sequence===pageTransitionSequence)overlay.hidden=false;},180);
 return message=>{clearTimeout(timer);if(sequence!==pageTransitionSequence)return;overlay.hidden=true;status.textContent=message||"Página carregada.";};
}
let pendingSocialRegistration=new URLSearchParams(location.search).get("auth")==="role-required"||sessionStorage.getItem("vetra_social_role_required")==="1";
if(new URLSearchParams(location.search).get("auth")==="role-required")sessionStorage.setItem("vetra_social_role_required","1");
function toast(msg,bad){const el=document.createElement("div");el.className="toast"+(bad?" error":"");el.setAttribute("role",bad?"alert":"status");el.textContent=msg;document.body.append(el);setTimeout(()=>el.remove(),3500);}
function showAppView(view) {
  const completingStartup = view !== "loading" && !$("#app-loading").hidden;
  $("#app-loading").hidden = view !== "loading";
  $("#auth-view").hidden = view !== "auth";
  $("#coach-view").hidden = view !== "app";
  $("#password-reset-view").hidden = view !== "reset";
  const themeToggle = $("#theme-toggle");
  if (themeToggle) themeToggle.hidden = view === "auth";
  if (view === "auth") {
    document.documentElement.dataset.theme = "dark";
  } else if (view === "app") {
    try { document.documentElement.dataset.theme = localStorage.getItem("vetra_theme") === "light" ? "light" : "dark"; } catch { document.documentElement.dataset.theme = "dark"; }
  }
  document.body.dataset.appView = view;
  if (completingStartup) $("#app-transition-status").textContent = "Página carregada.";
}
function showStartupLoading() {
  showAppView("loading");
  $("#app-loading-message").textContent = "Carregando a Vetra…";
  $("#app-loading-retry").hidden = true;
}
function showStartupError() {
  showAppView("loading");
  $("#app-loading-message").textContent = "Não foi possível abrir a Vetra. Verifique sua conexão e tente novamente.";
  $("#app-loading-retry").hidden = false;
}
function setPasswordVisibility(visible) {
 const toggle = $("#toggle-password");
 $("#password").type = visible ? "text" : "password";
 toggle.setAttribute("aria-pressed", String(visible));
 toggle.setAttribute("aria-label", visible ? "Ocultar senha" : "Mostrar senha");
 toggle.textContent = $("#auth-view").classList.contains("central") ? (visible ? "Ocultar" : "Mostrar") : "◉";
}
function clearCredentialError(input) {
 input.removeAttribute("aria-invalid");
 input.closest(".field").classList.remove("invalid");
 $("#" + input.id + "-error").textContent = "";
}
function auth(screenName,msg){
 showAppView("auth");
 screen=screenName;
 const invite=Boolean(pendingInvitation),inviteSignup=invite&&screen==="signup",socialSignup=pendingSocialRegistration&&screen==="signup"&&!invite;
 const simpleSignup=screen==="signup"&&!invite&&!socialSignup;
 const central = screen === "login" && !invite;
 $("#auth-view").classList.toggle("central", central);
 setPasswordVisibility(false);
 clearCredentialError($("#email"));
 clearCredentialError($("#password"));
 $("#auth-form").classList.remove("is-hidden");$("#email-sent").classList.add("is-hidden");$("#registration-profile").classList.add("is-hidden");
 if(socialSignup){role="treinador(a)";$(".role[data-role='treinador(a)']").classList.add("active");$(".role[data-role='treinador(a)']").setAttribute("aria-selected","true");$(".role[data-role='atleta']").classList.remove("active");$(".role[data-role='atleta']").setAttribute("aria-selected","false");}
 $("#auth-eyebrow").textContent=socialSignup?"CADASTRO SOCIAL":invite?"CONVITE DA ASSESSORIA":screen==="signup"?"COMECE SUA JORNADA":"ACESSO À PLATAFORMA";
 $("#auth-title").textContent=socialSignup?"Como você vai usar a Vetra?":invite?(inviteSignup?"Concluir meu cadastro":"Aceitar convite"):(screen==="signup"?"Criar sua conta":"Entre na sua conta");
 $("#auth-subtitle").textContent=socialSignup?"Sua identidade foi confirmada. Escolha seu perfil para concluir o cadastro.":invite?pendingInvitation.trainerName+" convidou você para treinar com a Vetra.":screen==="signup"?"É rápido e gratuito. Vamos nessa?":"Informe seu e-mail e sua senha para continuar.";
 $("#signup-role").classList.toggle("is-hidden",screen!=="signup"||simpleSignup);$$(".signup-only").forEach(x=>x.classList.toggle("is-hidden",screen!=="signup"));
 $("#name-field").classList.toggle("is-hidden",!inviteSignup);$("#gender-field").classList.toggle("is-hidden",screen!=="signup"||simpleSignup);$("#email-field").classList.toggle("is-hidden",socialSignup);$("#password-field").classList.toggle("is-hidden",socialSignup);
 $("#invite-consent-wrap").classList.toggle("is-hidden",!invite);$("#invite-trainer-name").textContent=invite?pendingInvitation.trainerName:"meu treinador";
 $("#social-actions").classList.toggle("is-hidden",socialSignup||invite&&!pendingInvitation.hasAccount);$("#auth-divider").classList.toggle("is-hidden",socialSignup||invite&&!pendingInvitation.hasAccount);$("#provider-note").classList.toggle("is-hidden",socialSignup||invite&&!pendingInvitation.hasAccount);
 $("#auth-submit").innerHTML=socialSignup?"Concluir cadastro <span>→</span>":screen==="signup"?"Criar minha conta <span>→</span>":"Entrar <span>→</span>";
 $("#password").autocomplete=screen==="signup"?"new-password":"current-password";$("#name").required=inviteSignup;$("#password").minLength=screen==="signup"?8:0;
 $("#auth-switch").innerHTML=invite?"":screen==="signup"?'Já tem uma conta? <button type="button" data-screen="login">Entrar</button>':'Ainda não tem acesso? <button type="button" data-screen="signup">Criar minha conta</button>';
 $("#auth-switch").classList.toggle("is-hidden",invite||socialSignup);$("#auth-form").reset();
 if(invite){$("#email").value=pendingInvitation.email;$("#email").readOnly=true;$("#invite-consent").checked=sessionStorage.getItem("vetra_invite_consent")==="1";}
 else $("#email").readOnly=false;
 $("#auth-feedback").textContent=msg||"";$("#auth-feedback").classList.toggle("error",!!msg);$$(".field").forEach(x=>x.classList.remove("invalid"));
}
function showEmailSent(email){showAppView("auth");screen="signup";$("#auth-form").classList.add("is-hidden");$("#signup-role").classList.add("is-hidden");$("#email-sent").classList.remove("is-hidden");$("#registration-profile").classList.add("is-hidden");$("#auth-divider").classList.add("is-hidden");$("#social-actions").classList.add("is-hidden");$("#provider-note").classList.add("is-hidden");$("#auth-switch").classList.add("is-hidden");$("#auth-eyebrow").textContent="QUASE LÁ";$("#auth-title").textContent="Confirme seu e-mail";$("#auth-subtitle").textContent="Só falta confirmar seu endereço para continuar.";$("#verification-email").textContent=email;}
function showRegistrationProfile(email){showAppView("auth");screen="profile-setup";$("#auth-form").classList.add("is-hidden");$("#email-sent").classList.add("is-hidden");$("#signup-role").classList.add("is-hidden");$("#registration-profile").classList.remove("is-hidden");$("#registration-email").textContent=email||"confirmado";$("#auth-divider").classList.add("is-hidden");$("#social-actions").classList.add("is-hidden");$("#provider-note").classList.add("is-hidden");$("#auth-switch").classList.add("is-hidden");$("#auth-eyebrow").textContent="E-MAIL CONFIRMADO";$("#auth-title").textContent="Complete seu perfil";$("#auth-subtitle").textContent="Agora conte um pouco sobre você. Gênero é opcional.";$("#registration-profile-feedback").textContent="";$("#registration-profile-form").reset();}
async function loadProviders(){try{providers=await api("/api/auth/providers");}catch{providers={google:false,apple:false};}
 $$(".social-button").forEach(b=>{b.disabled=!providers[b.dataset.provider];b.setAttribute("aria-disabled",String(!providers[b.dataset.provider]));});
 const absent=[];if(!providers.google)absent.push("Google");if(!providers.apple)absent.push("Apple");$("#provider-note").textContent=absent.length?"Configure as credenciais de "+absent.join(" e ")+" no Cloudflare para ativar estes botões.":"Escolha Google ou Apple para continuar.";
}
function callbackMessage(){const q=new URLSearchParams(location.search),a=q.get("auth");if(!a)return "";history.replaceState(null,"",location.pathname+location.hash);return ({success:"Acesso confirmado. Bem-vindo à Vetra.","role-required":"","provider-unavailable":"Este login social aguarda a configuração das credenciais do provedor.","terms-required":"Aceite os termos antes de criar sua conta.","invalid-state":"A autenticação expirou. Tente novamente.","google-error":"Não foi possível entrar com Google. Tente novamente.","apple-error":"Não foi possível entrar com Apple. Tente novamente."})[a]||"Não foi possível concluir o acesso. Tente novamente.";}
function social(p){if(!providers[p]){toast("Configure as credenciais do provedor no Cloudflare para ativar o login.",true);return;}if(pendingInvitation){if(!$("#terms").checked&&screen==="signup"){$("#auth-feedback").textContent="Aceite os termos para criar a conta.";$("#auth-feedback").classList.add("error");return;}if(!$("#invite-consent").checked){$("#auth-feedback").textContent="Confirme o compartilhamento do perfil para aceitar o convite.";$("#auth-feedback").classList.add("error");return;}sessionStorage.setItem("vetra_invite_consent","1");}const intent=pendingInvitation&&screen==="signup"?"signup":"login",q=new URLSearchParams({intent,screen});if(intent==="signup"){q.set("role","atleta");q.set("termsAccepted","1");}const destination=location.hash.slice(1);if(!pendingInvitation&&isAppRoute(destination))sessionStorage.setItem(oauthPageKey,destination);else sessionStorage.removeItem(oauthPageKey);location.assign("/api/auth/"+p+"?"+q.toString());}
const appPages = new Set(["dashboard","administration","athletes","workouts","calendar","integrations","feedback","reports","profile","settings","indicator","coaches","athlete-profile","records","notifications","calculator","running-week","conversations"]);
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
 $(".login-skip").addEventListener("click",()=>$("#email").focus());
 $$(".role").forEach(b=>b.addEventListener("click",()=>{$$(".role").forEach(x=>{x.classList.toggle("active",x===b);x.setAttribute("aria-selected",String(x===b));});role=b.dataset.role;}));
 $("#auth-switch").addEventListener("click",e=>{const b=e.target.closest("[data-screen]");if(b)auth(b.dataset.screen);});
 $("#email-sent").addEventListener("click",e=>{const b=e.target.closest("[data-screen]");if(b)auth(b.dataset.screen);});
 $$(".social-button").forEach(b=>b.addEventListener("click",()=>social(b.dataset.provider)));
 $("#toggle-password").addEventListener("click",()=>setPasswordVisibility($("#password").type==="password"));
 $("#forgot-password").addEventListener("click",()=>{
   const email=$("#email").value.trim();
   if(!email||!$("#email").checkValidity()){$("#auth-feedback").textContent="Informe seu e-mail para receber o link de redefinição.";$("#auth-feedback").classList.add("error");$("#email").focus();return;}
   const button=$("#forgot-password");button.disabled=true;$("#auth-feedback").classList.remove("error");$("#auth-feedback").textContent="Enviando solicitação…";
   api("/api/auth/password-reset-request",{method:"POST",body:JSON.stringify({email})}).then(result=>{$("#auth-feedback").textContent=result.message;}).catch(error=>{$("#auth-feedback").textContent=error.message;$("#auth-feedback").classList.add("error");}).finally(()=>button.disabled=false);
 });
 for (const input of [$("#email"),$("#password")]) {
   input.addEventListener("input",()=>clearCredentialError(input));
 }
 $("#auth-form").addEventListener("submit",async e=>{e.preventDefault();
 if ($("#auth-submit").disabled) return;
 $("#auth-feedback").textContent="";
 const socialSignup=pendingSocialRegistration&&screen==="signup"&&!pendingInvitation,data={email:$("#email").value.trim(),password:$("#password").value};let ok=true;
 if(screen==="signup"&&!socialSignup){data.termsAccepted=$("#terms").checked;if(pendingInvitation){data.name=$("#name").value.trim();data.gender=$("#gender").value;data.role="atleta";if(data.name.length<2){$("#name").closest(".field").classList.add("invalid");$(".field-error",$("#name").closest(".field")).textContent="Informe seu nome completo.";ok=false;}}if(!data.termsAccepted){$("#auth-feedback").textContent="Aceite os termos para continuar.";$("#auth-feedback").classList.add("error");ok=false;}}
 if(socialSignup){data.role=role;data.gender=$("#gender").value;data.termsAccepted=$("#terms").checked;if(!data.termsAccepted){$("#auth-feedback").textContent="Aceite os termos para continuar.";$("#auth-feedback").classList.add("error");ok=false;}}
 if(pendingInvitation){if(!$("#invite-consent").checked){$("#auth-feedback").textContent="Confirme o compartilhamento do perfil para aceitar o convite.";$("#auth-feedback").classList.add("error");ok=false;}else{sessionStorage.setItem("vetra_invite_consent","1");if(screen==="signup"){data.role="atleta";data.invitationToken=pendingInviteToken;data.shareProfile=true;}}}
 if(!socialSignup&&!$("#email").checkValidity()){$("#email").setAttribute("aria-invalid","true");const f=$("#email").closest(".field");f.classList.add("invalid");$(".field-error",f).textContent="Informe um e-mail válido.";ok=false;}
 if(!socialSignup&&(!data.password||(screen==="signup"&&new TextEncoder().encode(data.password).length<8))){$("#password").setAttribute("aria-invalid","true");const f=$("#password").closest(".field");f.classList.add("invalid");$(".field-error",f).textContent=screen==="login"?"Informe sua senha.":"A senha precisa ter pelo menos 8 caracteres.";ok=false;}if(!ok){$("#auth-form .invalid input")?.focus();return;}
 const central = $("#auth-view").classList.contains("central");
 if (central) {
   $("#auth-feedback").classList.remove("error");
   $("#auth-feedback").textContent="Entrando…";
   $$("#auth-switch button, #forgot-password, .social-button:not(:disabled)").forEach(button=>button.disabled=true);
 }
 const btn=$("#auth-submit");btn.disabled=true;try{const r=await api(socialSignup?"/api/auth/complete-social":screen==="signup"?"/api/auth/register":"/api/auth/login",{method:"POST",body:JSON.stringify(socialSignup?{role,gender:$("#gender").value,termsAccepted:$("#terms").checked}:data)});if(r.verificationRequired){showEmailSent(data.email);return;}if(socialSignup){pendingSocialRegistration=false;sessionStorage.removeItem("vetra_social_role_required");}user=r.user;await enter();}
 catch(err){if(socialSignup&&err.message.toLowerCase().includes("expirou")){pendingSocialRegistration=false;sessionStorage.removeItem("vetra_social_role_required");auth("login",err.message);}else{$("#auth-feedback").textContent=central && (!err.status || err.status>=500)?"Não foi possível entrar. Tente novamente.":err.message;$("#auth-feedback").classList.add("error");}}finally{btn.disabled=false;
 if (central) {
   $("#forgot-password").disabled=false;
   $("#auth-switch button").disabled=false;
   $$(".social-button").forEach(button=>button.disabled=!providers[button.dataset.provider]);
   if ($("#auth-feedback").textContent==="Entrando…") $("#auth-feedback").textContent="";
 }
 }
 });
 $("#registration-profile-form").addEventListener("submit",async e=>{e.preventDefault();const form=e.currentTarget,button=form.querySelector("button[type='submit']"),name=$("#registration-name").value.trim(),roleValue=$("#registration-role").value,gender=$("#registration-gender").value;if(name.length<2){$("#registration-name").closest(".field").classList.add("invalid");$(".field-error",$("#registration-name").closest(".field")).textContent="Informe seu nome completo.";return;}if(!roleValue){$("#registration-profile-feedback").textContent="Escolha se você é treinador(a) ou atleta.";$("#registration-profile-feedback").classList.add("error");return;}button.disabled=true;try{const result=await api("/api/auth/registration-profile",{method:"POST",body:JSON.stringify({name,role:roleValue,gender})});user=result.user;await enter();}catch(error){$("#registration-profile-feedback").textContent=error.message;$("#registration-profile-feedback").classList.add("error");}finally{button.disabled=false;}});

 $("#password-reset-form").addEventListener("submit",async event=>{event.preventDefault();const password=$("#reset-password").value,confirm=$("#reset-password-confirm").value,button=$("#password-reset-submit"),status=$("#password-reset-feedback");if(password!==confirm){status.textContent="As senhas não coincidem.";status.classList.add("error");$("#reset-password-confirm").focus();return;}button.disabled=true;status.classList.remove("error");status.textContent="Salvando nova senha…";try{const result=await api("/api/auth/password-reset-complete",{method:"POST",body:JSON.stringify({token:pendingPasswordResetToken,password})});pendingPasswordResetToken="";status.textContent=result.message;button.type="button";button.textContent="Voltar para entrar";button.disabled=false;button.onclick=()=>{history.replaceState(null,"",location.pathname+location.search+"#login");auth("login",result.message);};}catch(error){status.textContent=error.message;status.classList.add("error");button.disabled=false;}});

}
function stat(label,value,icon,foot){return '<article class="stat-card"><div class="stat-top"><span>'+label+'</span><span class="stat-icon">'+icon+'</span></div><b class="stat-value">'+value+'</b><div class="stat-foot">'+foot+'</div></article>';}
function heading(title,desc,action){return '<div class="page-head"><div><h1>'+title+'</h1><p>'+desc+'</p></div>'+(action||"")+'</div>';}
function workoutRow(w){const date=String(w.workout_date||"").slice(0,10),label={planned:"Rascunho",released:"Liberado",completed:"Concluído",missed:"Não realizado"}[w.status]||"Planejado";return '<div class="workout-row"><div class="date-chip"><b>'+localDate(date).getDate()+'</b><small>'+localDate(date).toLocaleDateString("pt-BR",{weekday:"short"}).replace(".","")+'</small></div><div class="workout-info"><b>'+esc(w.title)+'</b><small>'+esc(w.athlete_name||"Atleta")+' · '+esc(w.modality||"Treino")+(w.distance_km?" · "+Number(w.distance_km).toLocaleString("pt-BR")+" km":"")+'</small></div><span class="status-pill '+w.status+'">'+label+'</span></div>';}
async function enter(){
 showStartupLoading();
 const athlete = user.role === "atleta";
 const token = athlete && sessionStorage.getItem("vetra_invite_token");
 const consent = sessionStorage.getItem("vetra_invite_consent") === "1";
 const needsInviteConsent = Boolean(token && pendingInvitation && !consent);
 let destination;
 if (needsInviteConsent) {
   destination = "dashboard";
 } else if (athlete) {
   if (token && consent) {
     try {
       await api("/api/athlete/invitations/accept", { method: "POST", body: JSON.stringify({token,shareProfile:true}) });
       toast("Convite aceito. Seu treinador agora está vinculado à sua conta.");
     } catch (error) {
       toast(error.message, true);
     } finally {
       sessionStorage.removeItem("vetra_invite_token");
       sessionStorage.removeItem("vetra_invite_consent");
       pendingInviteToken = "";
       pendingInvitation = null;
     }
   }
   try {
     const profile = await api("/api/athlete/profile");
     if (!profile.complete) destination = "profile";
   } catch {
     showStartupError();
     return;
   }
 }
 $("#side-name").textContent=user.name;setUserAvatar($("#side-avatar"),user);setUserAvatar($("#top-avatar"),user);
 document.body.dataset.role=athlete?"athlete":"trainer";
 $("#workspace-label").textContent=athlete?"MINHA ROTINA":"ASSESSORIA";$("#user-role-label").textContent=athlete?"Atleta Vetra":"Treinador Vetra";
 $("#profile-nav").classList.remove("is-hidden");
 $("#main-nav").innerHTML=athlete?'<button class="nav-item active" data-page="dashboard"><span>⌂</span>Meu espaço</button><button class="nav-item" data-page="workouts"><span>▤</span>Meus treinos</button><button class="nav-item" data-page="running-week"><span>◷</span>Minha semana</button><button class="nav-item" data-page="calendar"><span>▦</span>Agenda</button><button class="nav-item" data-page="records"><span>◷</span>Registros</button><button class="nav-item" data-page="coaches"><span>♙</span>Meu treinador</button><button class="nav-item" data-page="conversations"><span>▤</span>Conversas <i id="conversations-count"></i></button><button class="nav-item" data-page="integrations"><span>⌚</span>Relógios e apps</button><button class="nav-item" data-page="feedback"><span>◌</span>Feedbacks</button><button class="nav-item" data-page="reports"><span>↗</span>Minha evolução</button>':'<button class="nav-item active" data-page="dashboard"><span>⌂</span>Próximas ações</button><button class="nav-item" data-page="administration"><span>⚙</span>Gestão da assessoria</button><button class="nav-item" data-page="athletes"><span>♧</span>Meus atletas</button><button class="nav-item" data-page="workouts"><span>▤</span>Planos e treinos</button><button class="nav-item" data-page="calculator"><span>⌗</span>Calculadora</button><button class="nav-item" data-page="calendar"><span>▦</span>Agenda</button><button class="nav-item" data-page="records"><span>◷</span>Registros</button><button class="nav-item" data-page="conversations"><span>▤</span>Conversas <i id="conversations-count"></i></button><button class="nav-item" data-page="feedback"><span>◌</span>Feedbacks <i id="feedback-count"></i></button><button class="nav-item" data-page="reports"><span>↗</span>Relatórios</button>';
 $("#today-label").textContent=new Date().toLocaleDateString("pt-BR",{weekday:"long",day:"2-digit",month:"long"});
 prepareSidebar();
 showAppView("app");
 if (notificationPoll) clearInterval(notificationPoll);
 refreshNotificationBell();
 notificationPoll = setInterval(refreshNotificationBell, 60000);
 await navigate(destination || location.hash.slice(1) || "dashboard", { replace: true });
 if (needsInviteConsent) promptInviteAcceptance();
}
async function navigate(destination, { replace = false } = {}) {
  const athlete=user?.role==="atleta",allowed=athlete?["dashboard","workouts","running-week","calendar","integrations","feedback","reports","profile","settings","indicator","coaches","records","notifications","conversations"]:["dashboard","administration","athletes","workouts","calculator","calendar","feedback","reports","profile","settings","indicator","athlete-profile","records","notifications","conversations"];
  const current = location.hash.slice(1);
  let which = appPageName(destination);
  if (!allowed.includes(which)) which = destination = "dashboard";
  // Recarregar a tela atual após salvar também preserva os filtros da rota.
  if (destination === which && appPageName(current) === which) destination = current;
  if(conversationPoll&&which!=="conversations"){clearInterval(conversationPoll);conversationPoll=null;}
  const route = "#" + destination;
  if (route !== location.hash) {
    history[replace ? "replaceState" : "pushState"](history.state, "", route);
  }
  page = which;
  document.body.dataset.page = which;
  $("#mobile-task-nav").innerHTML=taskNavigation(which, "task-navigation-mobile");
  const labels=athlete?{dashboard:"Meu espaço",workouts:"Meus treinos","running-week":"Minha semana",calendar:"Agenda",integrations:"Relógios e apps",feedback:"Feedbacks",reports:"Minha evolução",profile:"Meu perfil",settings:"Configurações",notifications:"Notificações",conversations:"Conversas"}:{dashboard:"Próximas ações",administration:"Gestão da assessoria",athletes:"Meus atletas",workouts:"Planos e treinos",calculator:"Calculadora",calendar:"Agenda",records:"Registros",feedback:"Feedbacks",reports:"Relatórios",profile:"Meu perfil",settings:"Configurações",notifications:"Notificações",conversations:"Conversas"};
 $("#page-crumb").textContent=labels[which] || ({indicator:"Indicadores",coaches:"Meu treinador","athlete-profile":"Perfil do atleta",records:"Registros"})[which];$$(".nav-item[data-page]").forEach(b=>b.classList.toggle("active",b.dataset.page===which));setSidebarOpen(false);const box=$("#page-content"),isPageTransition=renderedPageName!==which,finishTransition=isPageTransition?beginPageTransition(labels[which]||"Página"):()=>{};box.setAttribute("aria-busy","true");
 let transitionMessage="";
 try{if(which==="dashboard")await (athlete?athleteDashboard(box):dashboard(box));else if(which==="administration")await administrationPage(box);else if(which==="athletes")await teamPage(box);else if(which==="indicator")await indicatorPage(box);else if(which==="coaches")await coachesPage(box);else if(which==="athlete-profile")await athleteSharedProfilePage(box);else if(which==="integrations")await athleteIntegrationsPage(box);else if(which==="profile")await (athlete?athleteProfilePage(box):trainerProfilePage(box));else if(which==="workouts")await (athlete?athleteWorkoutsPage(box):workoutsPage(box));else if(which==="calculator")await calculatorPage(box);else if(which==="running-week")await runningWeekPage(box);else if(which==="calendar")await weekAgendaPage(box);else if(which==="records")await recordsPage(box);else if(which==="feedback")await (athlete?athleteFeedbackPage(box):feedbackPage(box));else if(which==="notifications")await notificationsPage(box);else if(which==="conversations")await conversationsPage(box);else if(which==="reports")await (athlete?athleteReportsPage(box):reportsPage(box));else await settingsPage(box);}
 catch(err){if(route!==location.hash)return;transitionMessage="Não foi possível carregar "+(labels[which]||"a página")+".";box.innerHTML=heading("Não foi possível carregar a página",esc(err.message),'<button class="secondary-button" id="retry">Tentar novamente</button>');$("#retry").onclick=()=>navigate(which);}
 finally{box.setAttribute("aria-busy","false");finishTransition(transitionMessage);if(route===location.hash)renderedPageName=which;}
  if (route === location.hash && ["reports","indicator","coaches","athlete-profile","calendar","records","notifications","conversations","profile","settings"].includes(which)) {
    const title = $("h1", box);
    if (title && !box.contains(document.activeElement)) {
      title.tabIndex = -1;
      title.focus({ preventScroll: true });
    }
  }
}
function bindGo(box){$$("[data-go]",box).forEach(b=>b.onclick=()=>navigate(b.dataset.go));}
function promptInviteAcceptance(){modal("Aceitar convite de treinador",pendingInvitation.trainerName+" convidou você para acompanhar seus treinos. Confirme para vincular as contas.",'<form class="modal-form" id="accept-invite-form"><label class="profile-consent"><input id="accept-invite-consent" type="checkbox" required><span>Autorizo compartilhar meu perfil e as observações de saúde que eu cadastrar com este treinador para orientar meus treinos.</span></label><div class="modal-actions"><button type="button" class="secondary-button" id="cancel-modal">Agora não</button><button class="primary-button">Aceitar convite</button></div></form>');$("#cancel-modal").onclick=()=>{closeModal();sessionStorage.removeItem("vetra_invite_token");pendingInviteToken="";pendingInvitation=null;};$("#accept-invite-form").onsubmit=async e=>{e.preventDefault();const b=e.submitter;b.disabled=true;try{await api("/api/athlete/invitations/accept",{method:"POST",body:JSON.stringify({token:sessionStorage.getItem("vetra_invite_token"),shareProfile:true})});closeModal();sessionStorage.removeItem("vetra_invite_token");sessionStorage.removeItem("vetra_invite_consent");pendingInviteToken="";pendingInvitation=null;toast("Convite aceito.");const profile=await api("/api/athlete/profile");navigate(profile.complete?"dashboard":"profile");}catch(err){toast(err.message,true);b.disabled=false;}};}
const panelMetrics = {
  active: { label: "Atletas ativos", icon: "♧", period: "Hoje" },
  week: { label: "Treinos nesta semana", icon: "▤", period: "Agenda" },
  routine: { label: "Treinos na rotina", icon: "▤", period: "Próximos 7 dias" },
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
function notificationDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleString("pt-BR",{day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit"});
}
const availabilityNotice = "weekly-availability";
function setAvailabilityRead(account, read) {
  const key = "vetra:availability-read:" + account.id;
  try {
    if (read) localStorage.setItem(key, "1");
    else localStorage.removeItem(key);
  } catch {}
}

async function notificationList(limit, filter = "all") {
  const account = user;
  const [data, availability, conversations] = await Promise.all([
    api("/api/notifications?limit=" + limit + "&offset=0&filter=" + filter),
    account.role === "atleta" ? api("/api/athlete/availability").catch(() => null) : null,
    api("/api/conversations").catch(() => null)
  ]);
  if(account===user)updateConversationBadge(conversations?.unreadCount||0);
  if (account !== user || !Array.isArray(availability?.days)) return data;
  if (availability.days.length) {
    setAvailabilityRead(account, false);
    return data;
  }
  let read = false;
  try { read = localStorage.getItem("vetra:availability-read:" + account.id) === "1"; } catch {}
  if (!read) data.unreadCount = (data.unreadCount || 0) + 1;
  if (!read || filter === "all") {
    data.notifications = [{
      id: availabilityNotice, title: "Defina sua disponibilidade semanal",
      body: "Você ainda não informou os dias em que pode treinar. Selecione os dias na Agenda.",
      resource_id: "", read_at: read
    }, ...(data.notifications || [])];
  }
  return data;
}

function notificationItemsMarkup(items) {
  return items.map(item => {
    const role = item.type === "workout_activity" ? "Aluno" : item.type==="conversation_message" ? (item.actor_role==="atleta"?"Atleta":"Treinador") : "Treinador";
    const sender = item.actor_name ? role + " · " + item.actor_name : "Vetra";
    const date = item.created_at ? notificationDate(item.created_at) : "Agenda";
    return `<button type="button" class="notification-item ${item.read_at ? "is-read" : "is-unread"}"
      data-notification-id="${esc(item.id)}" data-notification-date="${esc(item.context_date)}"
      data-notification-workout="${esc(item.resource_id)}"
      data-notification-conversation="${esc(item.resource_type==="conversation"?item.resource_id:"")}"
      aria-label="${esc(sender + ". " + item.title + ". " + item.body + (item.read_at ? ". Lida" : ". Não lida"))}">
      <span class="notification-status" aria-hidden="true"></span>
      <span class="notification-item-copy"><strong>${esc(sender)}</strong><b>${esc(item.title)}</b>
        <span>${esc(item.body)}</span><small>${esc(date)}</small></span></button>`;
  }).join("");
}
function notificationEmptyMarkup(filter) {
  return '<div class="notification-empty"><span aria-hidden="true">♧</span><b>'+(filter==="unread"?"Tudo em dia":"Nenhuma notificação ainda")+'</b><small>'+(filter==="unread"?"Não há avisos pendentes de leitura.":"Novos treinos e retornos aparecerão aqui.")+'</small></div>';
}
function renderNotificationPopover(items) {
  const popover=$("#notification-popover");
  popover.innerHTML='<header class="notification-popover-head"><div><b>Notificações</b><small>'+notificationCount+' não lidas</small></div><button type="button" class="text-action notification-read-all" '+(notificationCount?"":"disabled")+'>Marcar todas como lidas</button></header><div class="notification-items">'+(items.length?notificationItemsMarkup(items):notificationEmptyMarkup("all"))+'</div><footer><button type="button" class="notification-see-all">Ver todas</button></footer>';
}
async function refreshNotificationBell() {
  if(!user)return;
  try{
    const data=await notificationList(8);
    notificationCount=data.unreadCount||0;
    const badge=$("#notification-badge"),button=$("#notifications-button");
    badge.textContent=notificationCount>99?"99+":String(notificationCount);badge.hidden=notificationCount===0;
    button.setAttribute("aria-label",notificationCount?"Notificações, "+notificationCount+" não lidas":"Notificações");
    if(button.getAttribute("aria-expanded")==="true")renderNotificationPopover(data.notifications||[]);
  }catch(error){if(error.status===401)notificationCount=0;if($("#notifications-button").getAttribute("aria-expanded")==="true")$("#notification-popover").innerHTML='<div class="notification-error" role="status"><b>Não foi possível carregar as notificações.</b><button type="button" class="secondary-button notification-retry">Tentar novamente</button></div>';}
}
async function openNotification(item) {
  $("#notification-popover").hidden=true;$("#notifications-button").setAttribute("aria-expanded","false");
  if (item.dataset.notificationId === availabilityNotice && panelIsAthlete()) {
    setAvailabilityRead(user, true);
    refreshNotificationBell();
    const params = page === "calendar" ? viewParams() : new URLSearchParams();
    params.set("availability","edit");
    await navigate("calendar?" + params);
    return;
  }
  if(item.dataset.notificationConversation){
    try{await api("/api/notifications",{method:"POST",body:JSON.stringify({action:"read",id:item.dataset.notificationId})});await refreshNotificationBell();location.hash=panelLink("conversations",{id:item.dataset.notificationConversation});}
    catch(error){toast(error.message,true);}return;
  }
  try{
    await api("/api/notifications",{method:"POST",body:JSON.stringify({action:"read",id:item.dataset.notificationId})});
    const date=item.dataset.notificationDate,workout=item.dataset.notificationWorkout;
    await refreshNotificationBell();
    if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!workout){location.hash="records";return;}
    const week=iso(monday(localDate(date)));
    location.hash=panelLink("calendar",{week,day:date,workout});
  }catch(error){toast(error.message,true);}
}
async function notificationsPage(box) {
  const filter=viewParams().get("filter")==="unread"?"unread":"all";
  const data=await notificationList(50, filter);
  notificationCount=data.unreadCount||0;
  const badge=$("#notification-badge"),button=$("#notifications-button");badge.textContent=notificationCount>99?"99+":String(notificationCount);badge.hidden=notificationCount===0;button.setAttribute("aria-label",notificationCount?"Notificações, "+notificationCount+" não lidas":"Notificações");
  const filters='<div class="notification-page-actions"><div class="tabs notification-filters" role="group" aria-label="Filtrar notificações"><button type="button" class="tab-button '+(filter==="all"?"active":"")+'" data-notification-filter="all" aria-pressed="'+String(filter==="all")+'">Todas</button><button type="button" class="tab-button '+(filter==="unread"?"active":"")+'" data-notification-filter="unread" aria-pressed="'+String(filter==="unread")+'">Não lidas'+(notificationCount?' ('+notificationCount+')':'')+'</button></div><button type="button" class="secondary-button notification-read-all" '+(notificationCount?"":"disabled")+'>Marcar todas como lidas</button></div>';
  box.innerHTML=heading("Notificações","Treinos publicados, registros e retornos da sua equipe.")+filters+'<section class="surface-card notification-center"><div class="notification-items">'+((data.notifications||[]).length?notificationItemsMarkup(data.notifications):notificationEmptyMarkup(filter))+'</div></section>'+(data.hasMore?'<div class="notification-load-more-wrap"><button type="button" class="secondary-button notification-load-more" data-offset="'+data.nextOffset+'" data-filter="'+filter+'">Carregar mais</button></div>':'');
}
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

function taskNavigation(selected, extraClass = "") {
  const athlete = panelIsAthlete(), nav = [
    ["dashboard", "Ações", "▤"], ["calendar", athlete ? "Treinos" : "Semana", "▦"], ["records", "Registros", "◷"],
  ];
  return '<nav class="task-navigation ' + extraClass + '" aria-label="Ações, treinos e registros">' +
    nav.map(([key,label,icon]) => '<a href="#' + key + '"' + (selected === key ? ' aria-current="page"' : '') +
      '><span aria-hidden="true">' + icon + '</span>' + label + '</a>').join("") + '</nav>';
}

async function recordsPage(box) {
  const route = location.hash;
  const { workouts, period } = await api("/api/records");
  if (location.hash !== route) return;
  const athlete = panelIsAthlete();
  const context = workout => workout.has_reply ? "Feedback enviado" : workout.feedback_id ? "Aguardando retorno" :
    workout.status === "released" ? "Registro pendente" : workout.status === "missed" ? "Não realizado" : workoutStatus(workout);
  const groups = [
    [athlete ? "Aguardando retorno" : "Registros para revisar", "Nenhum relato aguardando devolutiva.", workout => workout.feedback_id && !workout.has_reply],
    ["Registros pendentes", "Nenhum treino com prazo de registro vencido.", workout => workout.status === "released"],
    [athlete ? "Registros e retornos" : "Histórico de execução", "Os registros concluídos aparecerão aqui.", workout =>
      (workout.status === "completed" || workout.status === "missed") && (!workout.feedback_id || workout.has_reply)],
  ];
  box.innerHTML = panelHeading(athlete ? "Minha rotina" : "Carteira da assessoria", "Registros",
    (athlete ? "Seus treinos, relatos e retornos" : "Acompanhe registros e devolutivas") + " · " + panelRange(period)) +
    taskNavigation("records","task-navigation-inline") + groups.map(([title,empty,filter]) => {
      const rows = workouts.filter(filter);
      return '<section class="surface-card records-group"><header><h2>' + title +
        '</h2><span class="filter-count">' + rows.length + '</span></header>' +
        (rows.length ? '<div class="panel-workouts">' + rows.map(workout =>
          panelWorkout(workout, '<span class="record-state">' + esc(context(workout)) + '</span>')).join("") + '</div>' :
          '<p>' + empty + '</p>') + '</section>';
    }).join("");
  bindPanelWorkouts(box, workouts, "Voltar aos registros");
}

function panelDashboardHead(data, description, action = "") {
  const firstName = (user.name || "").split(" ")[0];
  return panelHeading(panelIsAthlete() ? "Painel do aluno" : "Painel do treinador",
    "Olá, " + firstName + ".", description,
    '<div class="panel-head-tools"><span class="panel-date-chip">Agenda · ' +
      esc(panelRange(data.periods.week)) + '</span>' + action + '</div>') + taskNavigation("dashboard","task-navigation-inline");
}

function panelCards(data) {
  const { week, history } = data.periods;
  const { completed, duration, distance } = data.execution;
  const first = panelIsAthlete()
    ? panelStat("routine", data.routine.length, panelRange(data.periods.routine))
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

function panelHeading(context, title, description, actions = "") {
  return '<div class="page-head panel-heading"><div><p class="panel-kicker">' + esc(context) + '</p><h1>' +
    esc(title) + '</h1><p>' + esc(description) + '</p></div>' + actions + '</div>';
}

function panelQuickNav(selected) {
  const person = panelIsAthlete() ? ["coaches", "Meu treinador"] : ["athletes", "Meus atletas"];
  return '<nav class="panel-quick-nav" aria-label="Atalhos principais">' + [["dashboard","Painel"],["calendar","Agenda"],person]
    .map(([key,label]) => '<a href="#' + key + '"' + (selected === key ? ' aria-current="page"' : '') + '>' +
      label + '</a>').join("") + '</nav>';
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
  return '<button type="button" class="calendar-workout panel-workout" data-panel-workout="' + esc(workout.id) + '" data-workout-source="' + esc(workout.source || "") +
    '" aria-haspopup="dialog"><span><b>' + esc(workout.title) + '</b><small>' +
    esc([date, panelIsAthlete() ? workout.trainer_name : workout.athlete_name, workout.modality].filter(Boolean).join(" · ")) +
    '</small></span><span class="panel-workout-value">' + (value ??
      workoutBadge(workout)) +
    '<span class="workout-open-icon" aria-hidden="true">›</span></span></button>';
}

function bindPanelWorkouts(box, workouts, label) {
  const byId = new Map(workouts.map(workout => [workout.id, workout]));
  $$("[data-panel-workout]", box).forEach(button => {
    button.onclick = () => {
      const workout = byId.get(button.dataset.panelWorkout);
      if (workout?.source === "running_planner") {
        const params = new URLSearchParams({ week: iso(monday(localDate(workout.workout_date))), day: workout.workout_date, from: "routine", workout: workout.id });
        location.hash = panelLink("calendar", params);
        return;
      }
      openWorkoutDetails(workout, button, label);
    };
  });
}

function panelIndicatorRoute(key, weekly, date, athlete) {
  const params = new URLSearchParams({ metric: key });
  if (date) params.set(key === "routine" ? "routineDate" : weekly ? "week" : "end", date);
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
    day: params.get("day") || "",
    athlete: params.get("athlete") || "",
  };
}

function panelCalendarBack(context, weekStart) {
  const source = panelIsAthlete() ? "routine" : "week";
  if (context.source !== source) return "";
  return panelBack(esc(panelIndicatorRoute(source, true, source === "routine" && context.day ? context.day : iso(weekStart), context.athlete)), "Voltar ao indicador");
}

async function indicatorPage(box) {
  const params = viewParams(), key = params.get("metric");
  const allowed = panelIsAthlete() ? ["routine", "completed", "duration", "distance"] : ["active", "week", "completed", "distance"];
  if (!allowed.includes(key)) {
    box.innerHTML = panelBack("#dashboard", "Voltar ao painel") + heading("Indicador indisponível", "Escolha um indicador no painel.");
    return;
  }
  const metric = panelMetric(key), weekly = key === "week" || key === "routine";
  const dateKey = key === "routine" ? "routineDate" : weekly ? "week" : "end";
  const requestedDate = params.get(dateKey);
  const filters = new URLSearchParams();
  if (requestedDate) filters.set(dateKey, requestedDate);
  if (params.get("athlete") && !panelIsAthlete()) filters.set("athlete", params.get("athlete"));
  const route = location.hash;
  const data = await api("/api/panel" + (filters.size ? "?" + filters : ""));
  if (route !== location.hash) return;
  const back = panelBack("#dashboard", "Voltar ao painel");
  if (key === "active") {
    box.innerHTML = back + panelHeading("Detalhes do indicador", metric.label, "Atletas com vínculo ativo na sua assessoria.", '<a class="secondary-button" href="#athletes">Meus atletas</a>') +
      (data.athletes.length ? '<div class="panel-people">' + data.athletes.map(person =>
        panelPerson(person, "Atleta · " + rosterCaption(person), panelLink("athlete-profile", { id: person.id, from: "active" }))).join("") +
        '</div>' : panelEmpty("Nenhum atleta ativo", "Convide um atleta em Meus atletas."));
    return;
  }

  const period = key === "routine" ? data.periods.routine : weekly ? data.periods.week : data.periods.history;
  const date = weekly ? period.start : period.end;
  const selected = data.athletes.some(person => person.id === params.get("athlete")) ? params.get("athlete") : "";
  const workouts = key === "routine" ? data.routine : weekly ? data.week : key === "completed" ? data.history.filter(workout => workout.execution_outcome !== "partial") : data.history;
  const measure = key === "duration" ? "duration_minutes" : key === "distance" ? "distance_km" : null;
  const measureSummary = measure ? data.execution[key] : null;
  const total = measureSummary ? measureSummary.total : workouts.length;
  const filter = personFilters(data.athletes, selected, "panel-filter-chips");
  const next = panelDateShift(date, 7), previous = panelDateShift(date, -7);
  const endLimit = weekly ? "2100-12-27" : period.current;
  const dayBefore = weekly ? "1900-01-01" : "1900-01-07";
  const advance = next <= endLimit;
  const prevLink = previous >= dayBefore ? '<a href="' + esc(panelIndicatorRoute(key, weekly, previous, selected)) +
    '" aria-label="Período anterior">‹</a>' : '<span aria-disabled="true">‹</span>';
  const nextDate = advance ? next : (!weekly && date < endLimit ? endLimit : "");
  const nextLink = nextDate ? '<a href="' + esc(panelIndicatorRoute(key, weekly, nextDate, selected)) +
    '" aria-label="Próximo período">›</a>' : '<span aria-disabled="true">›</span>';
  const agendaParams = { week: key === "routine" ? iso(monday(localDate(period.start))) : period.start, from: key };
  if (key === "routine") agendaParams.day = period.start;
  if (selected) agendaParams.athlete = selected;
  const agenda = weekly ? '<section class="surface-card panel-context"><div><h2>'+(key==="routine"?"Consulte o período na agenda":"Veja a semana no calendário")+'</h2>' +
    '<p>'+(key==="routine"?"O período de sete dias começa hoje e pode atravessar duas semanas do calendário.":"Consulte dia a dia os treinos deste indicador.")+'</p></div><a class="panel-lime-button" href="' +
    esc(panelLink("calendar", agendaParams)) + '">Abrir agenda da semana</a></section>' : "";
  const caption = measureSummary ? measureSummary.measured + " com medida · " + (workouts.length - measureSummary.measured) + " sem medida" : "Treinos no período";
  const summary = '<section class="panel-total" aria-label="Resumo do indicador"><div><span>' + metric.label +
    '</span><strong>' + panelValue(total, metric.unit) + '</strong><small>' + caption + '</small></div></section>';
  const results = workouts.length ? '<div class="panel-workouts">' + workouts.map(workout =>
    panelWorkout(workout, measure ? (Number.isFinite(workout[measure]) ? panelValue(workout[measure], metric.unit) : "Não informado") : null)
  ).join("") + '</div>' : panelEmpty(key==="routine"?"Nenhum treino nos próximos 7 dias":weekly ? "Nenhum treino na semana" : "Nenhum treino concluído no período",
    selected ? "Altere o filtro ou selecione outro período." : "Selecione outro período para consultar seus treinos.");
  const notes = key === "distance" ? '<p class="panel-notice">Só entram no total os treinos com distância registrada. “Não informado” indica medida ausente.</p>' : "";
  box.innerHTML = back + panelHeading("Detalhes do indicador", metric.label, weekly ? "Abra uma prescrição ou consulte a agenda por dia." :
    "Treinos concluídos pela data da sessão. O período atual termina ontem.") +
    '<div class="panel-controls"><div><span class="panel-control-label">Período</span><strong>' + esc(panelRange(period)) +
    '</strong></div><nav class="week-nav panel-week-nav" aria-label="Selecionar período">' + prevLink + nextLink + '</nav></div>' +
    filter + summary + results + notes + agenda;
  bindPersonFilters(box, id => {
    const destination = panelIndicatorRoute(key, weekly, date, id);
    history.replaceState(null, "", destination);
    navigate("indicator").then(() => {
      if (location.hash === destination) $('[data-person-filter][aria-pressed="true"],select[data-person-filter]', box)?.focus();
    });
  });
  bindPanelWorkouts(box, workouts, "Voltar ao indicador");
}

async function athleteSharedProfilePage(box) {
  const params = viewParams();
  const rosterParams = new URLSearchParams();
  for (const key of ["q","group","coach","status","view","assessmentId"]) if (params.get(key)) rosterParams.set(key, params.get(key));
  const back = params.get("back") ? "#"+params.get("back") : params.get("from") === "active" ? panelLink("indicator", { metric: "active" }) : panelLink("athletes", rosterParams);
  const route = location.hash;
  const athleteId = params.get("id") || "";
  const days = params.get("days") === "30" ? "30" : "7";
  box.innerHTML = '<p role="status">Carregando perfil do aluno…</p>';
  const data = await api("/api/trainer/athlete-profile?id=" + encodeURIComponent(athleteId) + "&days=" + days + (params.get("assessmentId") ? "&assessmentId="+encodeURIComponent(params.get("assessmentId")) : ""))
    .catch(error => {
      if (error.status !== 404) throw error;
      return null;
    });
  if (route !== location.hash) return;
  if (!data) {
    box.innerHTML = panelBack(back, "Voltar aos atletas") + heading("Perfil indisponível", "Consultas estão disponíveis para atletas com vínculo ativo.");
    return;
  }
  const { profile, next, week, recent, lastRecord, eligible, period, weekPeriod } = data;
  const workoutsLink = panelLink("calendar", { week: weekPeriod.start, athlete: athleteId, from: "week" });
  const feedbackParams = { athlete: athleteId, days };
  for (const key of ["from","q","group","coach","status","view","assessmentId","back"]) if (params.get(key)) feedbackParams[key] = params.get(key);
  const feedbackLink = panelLink("feedback", feedbackParams);
  const periodLabel = days === "7" ? "Últimos 7 dias" : "Últimos 30 dias";
  const engagement = eligible > 0 ?
    '<strong>' + recent.completed + " de " + eligible + " treinos publicados concluídos</strong>" :
    '<span class="athlete-profile-placeholder">Os registros aparecerão aqui quando houver treinos publicados.</span>';
  const goal = profile.shared && profile.training_goal?.trim() ?
    '<p class="panel-copy">' + esc(profile.training_goal) + '</p><span class="status-pill completed">Objetivo compartilhado</span>' :
    '<p class="athlete-profile-empty athlete-profile-placeholder">' + (profile.shared ? "Objetivo ainda não compartilhado." : "O aluno ainda não compartilhou um objetivo.") + '</p>';
  const latestState = lastRecord?.status === "missed" ? "Não realizado" : lastRecord?.execution_outcome === "partial" ? "Parcial" : "Concluído";
  const latest = lastRecord ? '<strong>' + esc(lastRecord.title) + '</strong><small>' + esc(fmt(lastRecord.workout_date)) + ' · ' + latestState + '</small>' :
    '<strong class="athlete-profile-placeholder">Sem registro recente</strong><small class="athlete-profile-placeholder">Os treinos concluídos aparecerão aqui.</small>';
  const upcoming = next ? panelWorkout(next) : '<p class="athlete-profile-empty athlete-profile-placeholder">Nenhum treino futuro publicado.</p>';
  const daysOfWeek = Array.from({length:7}, (_, index) => {
    const date = panelDateShift(weekPeriod.start, index);
    const sessions = week.filter(workout => workout.workout_date === date);
    const dayTitle = dateText(date, { weekday:"long", day:"numeric", month:"short" });
    const content = sessions.length ? sessions.map(workout => '<div class="athlete-week-session"><span class="athlete-week-state ' +
      (workout.status === "missed" ? "missed" : workout.status === "released" ? "pending" : workout.status === "planned" ? "planned" : workout.execution_outcome === "partial" ? "partial" : "completed") + '">' +
      esc(workout.status === "missed" ? "Não realizado" : workout.status === "released" ? "Pendente" : workout.status === "planned" ? "Não publicado" : workout.execution_outcome === "partial" ? "Parcial" : "Concluído") +
      '</span>' + panelWorkout(workout) + '</div>').join("") :
      '<p class="athlete-profile-rest"><strong>Descanso</strong><span>Sem treino atribuído para este dia.</span></p>';
    return '<article class="athlete-week-day"><h3>' + esc(dayTitle) + '</h3>' + content + '</article>';
  }).join("");
  box.innerHTML = panelBack(back, "Voltar aos atletas") + panelHeading("Perfil do aluno", "Perfil do atleta", "Acompanhamento do vínculo ativo.",
    '<div class="panel-head-tools"><a class="secondary-button" href="' + esc(workoutsLink) + '">Ver treinos</a><a class="primary-button" href="' + esc(panelLink("conversations", {startAthlete:athleteId})) + '">Enviar mensagem</a><a class="primary-button" href="' + esc(feedbackLink) + '">Enviar feedback</a><a class="primary-button" href="#calculator?athlete=' + encodeURIComponent(athleteId) + '">Avaliação de corrida</a></div>') +
    '<section class="surface-card panel-profile-hero athlete-profile-identity">' + panelAvatar(profile) +
    '<div><h2>' + esc(profile.name) + '</h2><p>' + esc(profile.shared ? (profile.training_group || "Turma não informada") : "Turma não compartilhada") +
    '</p><p>Treinador responsável: ' + esc(profile.trainer_name||"Não definido") +
    '</p><span class="status-pill completed">Vínculo ativo</span></div></section>' +
    '<section class="athlete-profile-summary" aria-label="Resumo recente"><article class="surface-card"><h2>Engajamento</h2>' +
    engagement + '<small>' + esc(periodLabel + " · " + panelRange(period)) + '</small></article>' +
    '<article class="surface-card"><h2>Último registro</h2>' + latest + '</article>' +
    '<article class="surface-card"><h2>Próximo treino</h2>' + upcoming + '</article></section>' +
    '<div class="athlete-profile-columns"><section class="surface-card"><p class="panel-kicker">OBJETIVO PESSOAL</p><h2>Objetivo compartilhado</h2>' + goal +
    '</section><section class="surface-card"><div class="athlete-profile-week-head"><div><p class="panel-kicker">PRESCRIÇÕES E REGISTROS</p><h2>Resumo da semana</h2></div>' +
    '<span class="week-title">' + esc(panelRange(weekPeriod)) + '</span></div><div class="athlete-profile-week">' + daysOfWeek + '</div></section></div>' +
    '<p class="panel-profile-note athlete-profile-privacy">Esta ficha mostra dados básicos autorizados e treinos atribuídos pelo treinador. Não inclui dados de saúde, contato privado ou notas internas.</p>';
  const periodSelect = document.createElement("select");
  periodSelect.className = "filter-select athlete-profile-period";
  periodSelect.setAttribute("aria-label", "Período do resumo recente");
  periodSelect.innerHTML = '<option value="7">Últimos 7 dias</option><option value="30">Últimos 30 dias</option>';
  periodSelect.value = days;
  const summaryHeading = $(".athlete-profile-summary", box);
  const periodLabelNode = document.createElement("label");
  periodLabelNode.className = "athlete-profile-period-label";
  periodLabelNode.append("Período do resumo recente", periodSelect);
  summaryHeading.before(periodLabelNode);
  periodSelect.onchange = () => {
    const destination = panelLink("athlete-profile", { id: athleteId, days: periodSelect.value,
      ...Object.fromEntries(["from","q","group","coach","status","view","assessmentId","back"].filter(key=>params.get(key)).map(key=>[key,params.get(key)])) });
    history.replaceState(null, "", destination);
    navigate("athlete-profile");
  };
  bindPanelWorkouts(box, [...week, ...(next ? [next] : [])], "Voltar ao perfil do aluno");
}

async function coachesPage(box) {
  const route = location.hash;
  const { coaches } = await api("/api/athlete/coaches");
  if (route !== location.hash) return;
  const id = viewParams().get("id");
  const coach = id ? coaches.find(profile => profile.id === id) : null;
  if (id) {
    box.innerHTML = panelBack("#coaches", "Voltar aos treinadores") + (coach ?
      panelHeading("Meu treinador", "Perfil do treinador", "Ficha profissional",
      '<a class="primary-button" href="' + esc(panelLink("conversations", {startTrainer:coach.id})) + '">Enviar mensagem</a>') + '<section class="surface-card panel-profile-hero">' + panelAvatar(coach) +
      '<div><h2>' + esc(coach.name) + '</h2><p>' + (coach.is_primary ? "Treinador responsável" : "Vínculo ativo") + '</p></div></section>' +
      panelProfileFields([["Assessoria", coach.organization || null], ["Especialidade", coach.specialty || null], ["Apresentação", coach.bio || null], ["Vínculo atual", coach.is_primary ? "Responsável pelo acompanhamento" : "Treinador vinculado"], ["Meu nível com este treinador", trainingLevels[coach.training_level]]]) :
      heading("Perfil indisponível", "Consultas estão disponíveis para treinadores com vínculo ativo."));
    return;
  }
  const preferred = coaches.find(person => person.is_primary);
  const select = coaches.length ? '<form class="surface-card panel-context coach-preference" id="primary-coach-form"><div><h2>Treinador responsável</h2>' +
    '<p>Escolha quem coordena seu acompanhamento.</p></div><label class="panel-filter" for="primary-coach">Responsável<select class="filter-select" id="primary-coach">' +
    '<option value="">Sem responsável definido</option>' + coaches.map(person => '<option value="' + esc(person.id) + '"' +
      (person.id === preferred?.id ? " selected" : "") + '>' + esc(person.name) + '</option>').join("") +
    '</select></label><button class="secondary-button">Salvar</button></form>' : "";
  box.innerHTML = panelBack("#dashboard", "Voltar ao painel") +
    panelHeading("Vínculos da assessoria", "Meu treinador", "Consulte os profissionais que acompanham seus treinos.") +
    panelQuickNav("coaches") +
    (coaches.length ? '<div class="panel-people">' + coaches.map(person => panelPerson(person,
      "Treinador · " + (person.is_primary ? "Responsável" : person.specialty || person.organization || "Vínculo ativo"),
      panelLink("coaches", { id: person.id }))).join("") + '</div>' + select :
      panelEmpty("Você ainda não tem treinador vinculado", "Peça à assessoria um convite para acompanhar seus treinos."));
  const form = $("#primary-coach-form", box);
  if (form) form.onsubmit = async event => {
    event.preventDefault();
    event.submitter.disabled = true;
    try {
      await api("/api/athlete/coaches", { method:"PATCH",body:JSON.stringify({ id:$("#primary-coach").value || null }) });
      toast("Treinador responsável atualizado.");
      if (location.hash === route) navigate("coaches");
    } catch (error) {
      toast(error.message,true);
      event.submitter.disabled = false;
    }
  };
}


async function dashboard(box){const [d,team,feed,panel]=await Promise.all([api("/api/trainer/overview"),api("/api/trainer/athletes"),api("/api/trainer/feedback"),api("/api/panel")]);overview=d;athletes=team.athletes;const unseen=feed.feedback.filter(f=>!f.coach_seen_at);$("#feedback-count").style.display=unseen.length?"block":"none";
 const actionFeedback=unseen.slice(0,4).map(f=>'<article class="next-action feedback-action"><div class="action-mark">◌</div><div class="next-action-copy"><div class="next-action-top"><span class="action-kind">FEEDBACK DO ATLETA</span><span class="status-pill released">Aguardando retorno</span></div><b>'+esc(f.athlete_name)+' · '+esc(f.title)+'</b><small>'+fmt(f.workout_date)+(f.trainer_name?' · '+esc(f.trainer_name):'')+(f.effort!=null?' · esforço percebido '+f.effort+'/10':"")+'</small><p>'+esc(f.body)+'</p><button class="primary-button reply-feedback" data-id="'+esc(f.id)+'" data-athlete="'+esc(f.athlete_name)+'" data-title="'+esc(f.title)+'" data-date="'+esc(f.workout_date)+'" data-body="'+esc(f.body)+'" data-reply="'+esc(f.coach_reply||"")+'">'+(f.coach_reply?"Editar resposta":"Responder ao atleta")+'</button></div></article>').join("");
 const actionRecords=d.needsRecord.slice(0,4).map(w=>'<article class="next-action"><div class="action-mark pending">◷</div><div class="next-action-copy"><div class="next-action-top"><span class="action-kind">REGISTRO PENDENTE</span><span class="week-title">'+fmt(w.workout_date)+'</span></div><b>'+esc(w.athlete_name)+' · '+esc(w.title)+'</b><small>'+esc(w.modality)+' · treino liberado sem registro até agora</small><button class="text-action" data-go="records">Ver registros →</button></div></article>').join("");
 const actionDrafts=d.drafts.slice(0,4).map(w=>'<article class="next-action"><div class="action-mark draft">▤</div><div class="next-action-copy"><div class="next-action-top"><span class="action-kind">TREINO NÃO LIBERADO</span><span class="week-title">'+fmt(w.workout_date)+'</span></div><b>'+esc(w.athlete_name)+' · '+esc(w.title)+'</b><small>'+esc(w.modality)+' · rascunho planejado para esta semana</small><button class="secondary-button release-draft" data-id="'+esc(w.id)+'" data-athlete="'+esc(w.athlete_name)+'" data-title="'+esc(w.title)+'" data-date="'+esc(w.workout_date)+'">Revisar e liberar</button></div></article>').join("");
 const actionCount=unseen.length+d.needsRecord.length+d.drafts.length;
 const darkLayout=document.documentElement.dataset.theme==="dark";
 const recentActivity='<section class="surface-card trainer-recent-activity"><div class="surface-head"><div><h2>Atividade recente</h2><p>Treinos concluídos pelos atletas da sua carteira.</p></div><button class="text-action" data-go="records">Ver registros →</button></div><div class="trainer-activity-list">'+(panel.history.length?panel.history.slice(0,5).map(w=>'<a class="trainer-activity-row" href="#athlete-profile?id='+encodeURIComponent(w.athlete_id)+'"><span class="avatar">'+initials(w.athlete_name)+'</span><span class="trainer-activity-copy"><b>'+esc(w.athlete_name)+'</b><small>'+esc(w.title)+' · '+fmt(w.workout_date)+'</small></span><span class="trainer-activity-state">Concluído</span><span class="trainer-activity-arrow" aria-hidden="true">›</span></a>').join(""):'<div class="empty-state"><strong>Nenhuma atividade recente</strong>Os treinos concluídos pelos atletas vinculados aparecerão aqui.</div>')+'</div></section>';
 box.innerHTML=panelDashboardHead(panel, "Acompanhe seus atletas e o que precisa de retorno.",
  '<button class="primary-button" id="new-workout">＋ Prescrever treino</button>') +
 panelCards(panel) +
 '<div class="electric-grid"><section class="surface-card"><div class="surface-head"><div><h2>Meus atletas</h2></div><button class="text-action" data-go="athletes">Ver todos →</button></div><div class="focus-list">'+(athletes.slice(0,5).map(a=>'<a class="focus-item" href="#athlete-profile?id='+encodeURIComponent(a.id)+'">'+panelAvatar(a)+'<div><b>'+esc(a.name)+'</b><small>Atleta · '+esc(a.training_group||"Vínculo ativo")+'</small></div><span class="focus-open">Ver ficha <span aria-hidden="true">›</span></span></a>').join("")||'<div class="empty-state"><strong>Nenhum atleta vinculado</strong>Convide um atleta para começar.</div>')+'</div></section><div><section class="return-banner"><h2>'+ (unseen.length ? unseen.length+(unseen.length===1?" retorno pendente":" retornos pendentes"):"Retornos em dia") +'</h2><p>Confira os relatos da sua carteira.</p><button class="primary-button" data-go="feedback">Revisar registros</button></section><section class="surface-card"><div class="surface-head"><div><h2>Agenda</h2><p>Prescrições da carteira ativa.</p></div><button class="text-action" data-go="calendar">Abrir agenda →</button></div><div class="upcoming-list">'+(panel.week.length?panel.week.slice(0,6).map(workoutRow).join(""):'<div class="empty-state"><div class="empty-icon">▤</div><strong>Sua semana começa aqui</strong>Adicione atletas e prescreva os primeiros treinos.</div>')+'</div></section></div></div>' + (darkLayout ? recentActivity : "") +
 '<section class="surface-card next-actions-card"><div class="surface-head"><div><h2>Próximas ações</h2><p>Feedbacks, registros pendentes e treinos para liberar.</p></div><span class="action-total">'+actionCount+' '+(actionCount===1?"ação":"ações")+'</span></div><div class="next-actions-list">'+(actionFeedback+actionRecords+actionDrafts||'<div class="empty-state"><div class="empty-icon">✓</div><strong>Tudo em dia</strong>Quando um atleta enviar feedback, um treino ficar sem registro ou uma sessão precisar de liberação, ela aparecerá aqui.</div>')+'</div>'+((unseen.length>4||d.needsRecord.length>4||d.drafts.length>4)?'<button class="text-action all-actions" data-go="feedback">Ver todos os feedbacks e pendências →</button>':"")+'</section>';
 $("#new-workout").onclick=()=>openWorkout();bindGo(box);$$('.reply-feedback',box).forEach(b=>b.onclick=()=>openCoachReply(b.dataset));$$('.release-draft',box).forEach(b=>b.onclick=()=>confirmRelease(b.dataset));}
function athleteWorkoutCard(w,actions=true){
  const status=workoutStatus(w),date=String(w.workout_date||"").slice(0,10);
  const contextButton='<button type="button" class="secondary-button workout-conversation" data-id="'+esc(w.id)+'" '+(w.source==="running_planner"?'data-session="true"':'')+' aria-label="Conversar sobre '+esc(w.title)+'">Conversar sobre este treino</button>';
  const completeButton=actions&&w.status==="released"?'<button class="secondary-button complete-workout" data-id="'+esc(w.id)+'" data-trainer-name="'+esc(w.trainer_name||"")+'">Concluir treino</button>':'';
  return '<article class="athlete-workout"><div class="date-chip"><b>'+localDate(date).getDate()+'</b><small>'+localDate(date).toLocaleDateString("pt-BR",{weekday:"short"}).replace(".","")+'</small></div><div class="athlete-workout-main"><div class="athlete-workout-title"><div><b>'+esc(w.title)+'</b><small>'+esc(w.modality||"Treino")+' · '+fmt(date)+(w.trainer_name?' · '+esc(w.trainer_name):"")+'</small></div><span class="status-pill '+esc(w.status)+'">'+status+'</span></div>'+(w.prescription?'<p class="workout-prescription">'+esc(w.prescription)+'</p>':"")+'<div class="workout-meta">'+(w.duration_minutes?'<span>◷ '+Number(w.duration_minutes)+' min</span>':"")+(w.distance_km?'<span>↗ '+Number(w.distance_km).toLocaleString("pt-BR")+' km</span>':"")+'</div><div class="athlete-workout-actions">'+completeButton+contextButton+'</div></div></article>';
}
async function athleteDashboard(box){
 const route = location.hash;
 const [d,panel,records]=await Promise.all([api("/api/athlete/overview"),api("/api/panel"),api("/api/records")]);
 if (route !== location.hash) return;
 const next=d.nextWorkout;
 if(document.documentElement.dataset.theme==="dark"){
  box.innerHTML=athleteDarkDashboard(panel,d,next,records.workouts);bindGo(box);$$(".complete-workout",box).forEach(b=>b.onclick=()=>openCompletion(b.dataset.id,undefined,null,{trainerName:b.dataset.trainerName}));return;
 }
 box.innerHTML=panelDashboardHead(panel,"Sua semana, seus registros e seu progresso.") +panelCards(panel)+'<section class="surface-card panel-context"><div>'+(d.trainerName?'<h2>Acompanhamento com '+esc(d.trainerName)+'</h2><p>Treinador responsável</p>':'<h2>Perfil do treinador</h2><p>Consulte quem acompanha seus treinos.</p>')+'</div><a class="panel-navy-button" href="#coaches">Meu treinador</a></section>'+athleteActionQueue(next,records.workouts)+'<div class="dashboard-grid athlete-dashboard-grid"><section class="surface-card"><div class="surface-head"><h2>Seu próximo treino</h2><button class="text-action" data-go="workouts">Ver todos →</button></div>'+(next?athleteWorkoutCard(next):'<div class="empty-state"><div class="empty-icon">▤</div><strong>Nenhum treino liberado ainda</strong>'+(d.trainerName?'Aguarde o próximo treino de '+esc(d.trainerName)+'.':'Quando seu treinador liberar um treino, ele aparecerá aqui.')+'</div>')+'</section><section class="surface-card"><div class="surface-head"><h2>Atalhos</h2></div><div class="athlete-shortcuts"><button class="shortcut-card" data-go="calendar"><span>▦</span><b>Abrir agenda</b><small>Veja sua semana</small></button><button class="shortcut-card" data-go="feedback"><span>◌</span><b>Enviar feedback</b><small>Conte como foi o treino</small></button><button class="shortcut-card" data-go="integrations"><span>⌚</span><b>Relógios e apps</b><small>Sincronize atividades</small></button></div><p class="trainer-note">'+(d.trainerName?'Acompanhamento com <b>'+esc(d.trainerName)+'</b>':'Você ainda não está vinculado a uma assessoria.')+'</p></section></div><section class="surface-card recent-workouts"><div class="surface-head"><h2>Atividade recente</h2><button class="text-action" data-go="reports">Minha evolução →</button></div><div class="upcoming-list">'+(d.recent.length?d.recent.map(w=>athleteWorkoutCard(w,false)).join(""):'<div class="empty-state"><strong>Seus treinos concluídos aparecerão aqui</strong>Conclua o primeiro treino para começar seu histórico.</div>')+'</div></section>';bindGo(box);$$(".complete-workout",box).forEach(b=>b.onclick=()=>openCompletion(b.dataset.id,undefined,null,{trainerName:b.dataset.trainerName}));}
function athleteDarkDashboard(panel,d,next,workouts){
 const nextCard='<section class="surface-card"><div class="surface-head"><h2>Próximo treino</h2><button class="text-action" data-go="workouts">Ver agenda →</button></div>'+(next?athleteWorkoutCard(next):'<div class="empty-state"><div class="empty-icon">▤</div><strong>Nenhum treino liberado</strong>'+(d.trainerName?'Aguarde o próximo treino de '+esc(d.trainerName)+'.':'Quando seu treinador liberar uma sessão, ela aparecerá aqui.')+'</div>')+'</section>';
 const coachCard='<section class="surface-card athlete-trainer-card"><div class="surface-head"><div><h2>Seu treinador</h2><p>'+(d.trainerName?'Acompanhamento ativo':'Vínculo com treinador')+'</p></div>'+(d.trainerName?'<span class="trainer-status-label">Vínculo ativo</span>':'')+'</div>'+(d.trainerName?'<a class="athlete-trainer-person" href="#coaches"><span class="avatar">'+initials(d.trainerName)+'</span><span><b>'+esc(d.trainerName)+'</b><small>Treinador responsável</small></span><span class="trainer-card-arrow" aria-hidden="true">›</span></a>':'<div class="empty-state"><strong>Nenhum treinador vinculado</strong>Quando houver um vínculo ativo, as informações aparecerão aqui.</div>')+'</section>';
 const shortcuts='<section class="surface-card athlete-shortcuts-card"><div class="surface-head"><h2>Acessos rápidos</h2></div><div class="athlete-shortcuts"><button class="shortcut-card" data-go="calendar"><span>▦</span><b>Abrir agenda</b><small>Veja sua semana</small></button><button class="shortcut-card" data-go="feedback"><span>◌</span><b>Enviar feedback</b><small>Conte como foi o treino</small></button><button class="shortcut-card" data-go="integrations"><span>⌚</span><b>Relógios e apps</b><small>Sincronize atividades</small></button></div></section>';
 return panelDashboardHead(panel,"Sua semana de treinos e seu progresso recente.")+panelCards(panel)+'<div class="dashboard-grid athlete-dashboard-grid athlete-primary-grid">'+nextCard+coachCard+'</div>'+athleteActionQueue(next,workouts)+shortcuts+'<section class="surface-card recent-workouts"><div class="surface-head"><h2>Atividade recente</h2><button class="text-action" data-go="reports">Minha evolução →</button></div><div class="upcoming-list">'+(d.recent.length?d.recent.map(w=>athleteWorkoutCard(w,false)).join(""):'<div class="empty-state"><strong>Seus treinos concluídos aparecerão aqui</strong>Conclua o primeiro treino para começar seu histórico.</div>')+'</div></section>';
}
async function athleteWorkoutsPage(box){
  const [upcoming,history]=await Promise.all([api("/api/athlete/workouts?view=upcoming"),api("/api/athlete/workouts?view=history")]);
  box.innerHTML=heading("Meus treinos",upcoming.trainerName?"Sessões publicadas por "+upcoming.trainerName+" e seu histórico recente.":"Sessões publicadas pela sua assessoria e seu histórico recente.")+'<div class="tabs athlete-tabs"><button class="tab-button active" data-tab="upcoming">Próximos ('+upcoming.workouts.length+')</button><button class="tab-button" data-tab="history">Histórico ('+history.workouts.length+')</button></div><section class="surface-card"><div id="athlete-workout-list" class="upcoming-list"></div></section>';
  const draw=mode=>{const rows=mode==="history"?history.workouts:upcoming.workouts;$("#athlete-workout-list").innerHTML=rows.length?rows.map(w=>athleteWorkoutCard(w,mode!=="history")).join(""):'<div class="empty-state"><div class="empty-icon">▤</div><strong>'+(mode==="history"?"Seu histórico está vazio":"Nenhum treino liberado no momento")+'</strong>'+(mode==="history"?"Os treinos concluídos ficarão disponíveis aqui.":"Quando "+(upcoming.trainerName?esc(upcoming.trainerName):"seu treinador")+" liberar uma sessão, você a encontrará nesta página.")+'</div>';
    $$(".complete-workout",box).forEach(button=>button.onclick=()=>openCompletion(button.dataset.id,undefined,null,{trainerName:button.dataset.trainerName}));
    $$(".workout-conversation",box).forEach(button=>button.onclick=()=>navigate("conversations?"+(button.dataset.session?"startSession=":"startWorkout=")+encodeURIComponent(button.dataset.id)));
  };
  draw("upcoming");$$(".athlete-tabs .tab-button",box).forEach(button=>button.onclick=()=>{$$(".athlete-tabs .tab-button",box).forEach(item=>item.classList.toggle("active",item===button));draw(button.dataset.tab);});
}
function updateConversationBadge(total){const badge=$("#conversations-count",$("#main-nav"));if(!badge)return;badge.textContent=total>99?"99+":String(total||"");badge.hidden=!total;}
async function conversationsPage(box){
  const route=location.hash,params=viewParams();box.innerHTML='<p class="roster-loading" role="status">Carregando conversas…</p>';
  let data=await api("/api/conversations");if(location.hash!==route)return;
  const startWorkout=params.get("startWorkout"),startSession=params.get("startSession"),startAthlete=params.get("startAthlete"),startTrainer=params.get("startTrainer");
  if(startWorkout||startSession||startAthlete||startTrainer){const payload=startWorkout?{contextType:"workout",workoutId:startWorkout}:startSession?{contextType:"running_session",sessionId:startSession}:startTrainer?{contextType:"general",trainerId:startTrainer}:{contextType:"general",athleteId:startAthlete};const result=await api("/api/conversations",{method:"POST",body:JSON.stringify(payload)});if(location.hash!==route)return;history.replaceState(history.state,"",panelLink("conversations",{id:result.conversation.id}));return conversationsPage(box);}
  let activeId=params.get("id");if(!data.conversations.some(item=>item.id===activeId))activeId=data.conversations[0]?.id||"";
  box.innerHTML=heading("Conversas",user.role==="atleta"?"Fale com seu treinador sobre um treino ou inicie uma conversa geral.":"Acompanhe as mensagens dos atletas vinculados à sua equipe.")+
    '<div class="conversation-toolbar"><span class="conversation-unread-summary" role="status"></span><button type="button" class="primary-button" id="new-conversation" '+(data.contacts.length?"":"disabled")+'>＋ Nova conversa geral</button></div>'+
    '<div class="conversation-layout '+(activeId?"":"show-list")+'"><aside class="conversation-list" aria-label="Lista de conversas"><label class="conversation-search-label" for="conversation-search">Buscar conversa<input id="conversation-search" type="search" placeholder="Nome ou treino" autocomplete="off"></label><div id="conversation-items" aria-live="polite"></div></aside><section class="conversation-panel" aria-label="Mensagens da conversa" id="conversation-panel"></section></div>'+
    '<dialog class="conversation-dialog" id="conversation-dialog"><form id="conversation-create-form"><button type="button" class="modal-close" id="conversation-dialog-close" aria-label="Fechar">×</button><p class="eyebrow">NOVA CONVERSA GERAL</p><h2>Escolha com quem conversar</h2><label for="conversation-contact">'+(user.role==="atleta"?"Treinador":"Atleta")+'</label><select id="conversation-contact" required>'+data.contacts.map(person=>'<option value="'+esc(person.id)+'">'+esc(person.name)+'</option>').join("")+'</select><p>Esta conversa é separada do feedback formal e não altera treinos.</p><p id="conversation-create-status" role="status"></p><button class="primary-button" id="conversation-create-submit">Iniciar conversa</button></form></dialog>';
  const layout=$(".conversation-layout",box),list=$("#conversation-items",box),panel=$("#conversation-panel",box),search=$("#conversation-search",box),dialog=$("#conversation-dialog",box);
  let token=0,currentMessages=[],currentHasMore=false,localPending=null,requestBusy=false,historyBusy=false;
  const draftKey=id=>"vetra:conversation-draft:"+user.id+":"+id;
  const readDraft=id=>{try{return JSON.parse(sessionStorage.getItem(draftKey(id))||"null");}catch{return null;}};
  const saveDraft=(id,value)=>{try{if(value?.body)sessionStorage.setItem(draftKey(id),JSON.stringify(value));else sessionStorage.removeItem(draftKey(id));}catch{}};
  const routeThread=id=>history.replaceState(history.state,"",panelLink("conversations",id?{id}:{}));
  function drawList(){const q=search.value.trim().toLocaleLowerCase("pt-BR"),rows=data.conversations.filter(item=>[item.participant_name,item.context_label,item.last_message].some(value=>String(value||"").toLocaleLowerCase("pt-BR").includes(q)));list.innerHTML=rows.length?rows.map(item=>{const time=new Date(item.last_message_at||item.updated_at).toLocaleString("pt-BR",{day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit"});return '<button type="button" class="conversation-item" data-conversation="'+esc(item.id)+'" aria-current="'+String(item.id===activeId)+'"><span class="conversation-avatar" aria-hidden="true">'+esc(initials(item.participant_name))+'</span><span class="conversation-item-copy"><strong>'+esc(item.participant_name)+'</strong><small>'+esc(item.context_label)+'</small><span>'+esc(item.last_message||"Conversa iniciada")+'</span></span><span class="conversation-item-meta">'+(item.unread_count?'<b class="conversation-unread" aria-label="'+item.unread_count+' mensagens não lidas">'+item.unread_count+'</b>':'')+'<time>'+esc(time)+'</time></span></button>';}).join(""):'<p class="conversation-empty-list">'+(data.conversations.length?"Nenhuma conversa corresponde à busca.":"Você ainda não tem conversas. Inicie uma conversa geral ou abra um treino para falar sobre ele.")+'</p>';$$("[data-conversation]",list).forEach(button=>button.onclick=()=>openThread(button.dataset.conversation));}
  function updateUnread(){const total=data.conversations.reduce((sum,item)=>sum+Number(item.unread_count||0),0);$(".conversation-unread-summary",box).textContent=total?total+" conversa(s) não lida(s)":"Conversas atualizadas";updateConversationBadge(total);}
  function renderMessages(keepScroll=false){const log=$("#conversation-messages",panel);if(!log)return;const oldHeight=log.scrollHeight,oldTop=log.scrollTop;log.innerHTML=(currentHasMore?'<button type="button" class="text-action conversation-load-older" '+(historyBusy?"disabled":"")+'>'+(historyBusy?"Carregando…":"Carregar mensagens anteriores")+'</button>':"")+currentMessages.map(message=>{const mine=message.sender_id===user.id,stamp=new Date(message.created_at),time=stamp.toLocaleString("pt-BR",{day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit"});return '<article class="conversation-message '+(mine?"is-mine":"")+'"><strong>'+esc(mine?"Você":message.sender_name)+'</strong><p>'+esc(message.body)+'</p><time datetime="'+esc(message.created_at)+'">'+esc(time)+'</time>'+(mine?'<small class="conversation-delivery">'+(message.delivery_state==="read"?"Lida":"Enviada")+'</small>':"")+'</article>';}).join("");const older=$(".conversation-load-older",log);if(older)older.onclick=loadEarlierMessages;log.scrollTop=keepScroll?oldTop+log.scrollHeight-oldHeight:log.scrollHeight;}
  async function loadEarlierMessages(){if(historyBusy||!currentHasMore||!currentMessages.length)return;historyBusy=true;renderMessages(true);const firstSeq=currentMessages[0].seq,oldHeight=$("#conversation-messages",panel).scrollHeight,expected=token;try{const earlier=await api("/api/conversations/"+encodeURIComponent(activeId)+"/messages?before="+encodeURIComponent(firstSeq));if(expected!==token)return;currentMessages=(earlier.messages||[]).concat(currentMessages);currentHasMore=Boolean(earlier.hasMore);}catch(error){toast(error.message,true);}finally{historyBusy=false;renderMessages(true);}}
  async function loadMessages(expected=token){if(!activeId)return;const response=await api("/api/conversations/"+encodeURIComponent(activeId)+"/messages");if(expected!==token||!panel.isConnected)return;const log=$("#conversation-messages",panel),preserve=Boolean(currentMessages.length&&log&&log.scrollTop+log.clientHeight<log.scrollHeight-80),hadHistory=currentMessages.length>0;const snapshot=JSON.parse(response.conversation.context_snapshot_json||"{}");$("#conversation-context",panel).innerHTML='<strong>'+esc(response.conversation.context_label)+'</strong><span>'+(response.conversation.context_type==="general"?"Conversa geral · separada do feedback formal.":esc([snapshot.workoutDate,snapshot.durationMinutes?snapshot.durationMinutes+" min":"",response.conversation.context_type==="running_session"?"Publicação v"+response.conversation.context_version:"Prescrição v"+response.conversation.context_version.slice(0,10)].filter(Boolean).join(" · ")))+'</span>'+(snapshot.prescription||snapshot.blocks?'<p>'+esc(snapshot.prescription||snapshot.blocks)+'</p>':"");const merged=new Map([...currentMessages,...(response.messages||[])].map(message=>[message.seq,message]));currentMessages=[...merged.values()].sort((a,b)=>a.seq-b.seq);if(!hadHistory)currentHasMore=Boolean(response.hasMore);renderMessages(preserve);const row=data.conversations.find(item=>item.id===activeId);if(row)row.unread_count=0;drawList();updateUnread();refreshNotificationBell();}
  async function openThread(id){activeId=id;token++;const expected=token;currentMessages=[];currentHasMore=false;localPending=null;routeThread(id);layout.classList.remove("show-list");drawList();const row=data.conversations.find(item=>item.id===id);if(!row)return;const draft=readDraft(id);localPending=draft?.failed?draft:null;panel.innerHTML='<header class="conversation-thread-header"><button type="button" class="conversation-back" aria-label="Voltar à lista de conversas">‹</button><span class="conversation-avatar" aria-hidden="true">'+esc(initials(row.participant_name))+'</span><div><h2>'+esc(row.participant_name)+'</h2><p>Vínculo ativo · '+(row.context_type==="general"?"conversa geral":"conversa sobre treino")+'</p></div></header><section class="conversation-context" id="conversation-context"></section><div class="conversation-messages" id="conversation-messages" role="log" aria-live="polite" aria-relevant="additions text"><p role="status">Carregando histórico…</p></div><div class="conversation-composer-wrap"><p class="conversation-composer-hint">Mensagens não alteram o treino nem registram execução.</p><form class="conversation-composer" id="conversation-composer"><label class="panel-sr" for="conversation-input">Escreva uma mensagem</label><textarea id="conversation-input" maxlength="1500" rows="2" placeholder="Escreva sua mensagem…"></textarea><button type="submit" id="conversation-send" aria-label="Enviar mensagem" disabled>Enviar</button></form><small>Não envie informações sensíveis. Para mudanças no plano, aguarde a confirmação do treinador.</small><p id="conversation-send-status" role="status"></p></div>';
    $(".conversation-back",panel).onclick=()=>{layout.classList.add("show-list");routeThread("");search.focus();};
    try{await loadMessages(expected);}catch(error){if(expected===token)$("#conversation-messages",panel).innerHTML='<div class="conversation-error" role="alert"><b>Não foi possível carregar o histórico.</b><button type="button" class="secondary-button" id="conversation-load-retry">Tentar novamente</button></div>';const retry=$("#conversation-load-retry",panel);if(retry)retry.onclick=()=>loadMessages(expected).catch(err=>toast(err.message,true));}
    const input=$("#conversation-input",panel),button=$("#conversation-send",panel);if(!input||expected!==token)return;const saved=readDraft(id);if(saved)input.value=saved.body;button.disabled=!input.value.trim();if(localPending)$("#conversation-send-status",panel).textContent="Falha no envio. O texto foi mantido; tente novamente.";
    input.oninput=()=>{button.disabled=!input.value.trim();const text=input.value.trim(),prior=readDraft(activeId);if(!text){saveDraft(activeId,null);localPending=null;$("#conversation-send-status",panel).textContent="";return;}const draft={body:text,clientMessageId:prior?.body===text?prior.clientMessageId:crypto.randomUUID()};saveDraft(activeId,draft);if(localPending&&localPending.body!==text){localPending=null;$("#conversation-send-status",panel).textContent="";}};
    input.onkeydown=event=>{if(event.key==="Enter"&&!event.shiftKey){event.preventDefault();$("#conversation-composer",panel).requestSubmit();}};$("#conversation-composer",panel).onsubmit=event=>{event.preventDefault();sendMessage(false);};
  }
  async function sendMessage(retry){if(!activeId||requestBusy)return;const input=$("#conversation-input",panel),button=$("#conversation-send",panel);if(!input)return;const text=(retry&&localPending?localPending.body:input.value).trim();if(!text)return;const saved=readDraft(activeId),clientMessageId=retry&&localPending?localPending.clientMessageId:saved?.body===text?saved.clientMessageId:crypto.randomUUID();localPending={body:text,clientMessageId,failed:false};saveDraft(activeId,localPending);requestBusy=true;button.disabled=true;$("#conversation-send-status",panel).textContent="Enviando…";
    try{await api("/api/conversations/"+encodeURIComponent(activeId)+"/messages",{method:"POST",body:JSON.stringify({body:text,clientMessageId})});saveDraft(activeId,null);localPending=null;input.value="";$("#conversation-send-status",panel).textContent="Mensagem enviada.";await loadMessages();const latest=await api("/api/conversations");data.conversations=latest.conversations;data.contacts=latest.contacts;drawList();updateUnread();}
    catch(error){localPending={body:text,clientMessageId,failed:true};saveDraft(activeId,localPending);$("#conversation-send-status",panel).textContent="Não foi possível enviar. Seu texto está salvo neste aparelho.";const retryButton=document.createElement("button");retryButton.type="button";retryButton.className="text-action conversation-retry";retryButton.textContent="Tentar novamente";retryButton.onclick=()=>sendMessage(true);$("#conversation-send-status",panel).append(" ",retryButton);toast(error.message,true);}
    finally{requestBusy=false;if($("#conversation-send",panel))$("#conversation-send",panel).disabled=!$("#conversation-input",panel)?.value.trim();}}
  async function refresh(){try{const latest=await api("/api/conversations");if(page!=="conversations")return;data.conversations=latest.conversations;data.contacts=latest.contacts;drawList();updateUnread();if(activeId&&!data.conversations.some(item=>item.id===activeId)){activeId="";token++;currentMessages=[];currentHasMore=false;layout.classList.add("show-list");routeThread("");panel.innerHTML='<div class="conversation-error" role="alert">Esta conversa não está mais disponível. Verifique se o vínculo continua ativo.</div>';return;}if(activeId&&!requestBusy){try{await loadMessages();}catch(error){if(error.status===404){activeId="";token++;currentMessages=[];panel.innerHTML='<div class="conversation-error" role="alert">Esta conversa não está mais disponível. Verifique se o vínculo continua ativo.</div>';layout.classList.add("show-list");routeThread("");}}}}catch{}}
  drawList();updateUnread();if(activeId)openThread(activeId);else panel.innerHTML='<div class="conversation-empty-panel"><span aria-hidden="true">✉</span><h2>Suas conversas</h2><p>Escolha uma conversa ou inicie uma mensagem geral.</p></div>';search.oninput=drawList;
  $("#new-conversation",box).onclick=()=>dialog.showModal();$("#conversation-dialog-close",dialog).onclick=()=>dialog.close();
  $("#conversation-create-form",dialog).onsubmit=async event=>{event.preventDefault();const button=$("#conversation-create-submit",dialog),status=$("#conversation-create-status",dialog),personId=$("#conversation-contact",dialog).value;button.disabled=true;status.textContent="Iniciando conversa…";try{const payload=user.role==="atleta"?{contextType:"general",trainerId:personId}:{contextType:"general",athleteId:personId};const result=await api("/api/conversations",{method:"POST",body:JSON.stringify(payload)});dialog.close();const latest=await api("/api/conversations");data.conversations=latest.conversations;data.contacts=latest.contacts;openThread(result.conversation.id);}catch(error){status.textContent=error.message;button.disabled=false;}};
  if(conversationPoll)clearInterval(conversationPoll);conversationPoll=setInterval(()=>{if(page==="conversations")refresh();},15000);
}

const sessionStatus = { planned: "Rascunho", released: "Publicado", completed: "Concluído", missed: "Não realizado" };
const localToday = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format();
const dateText = (date, options) => localDate(date).toLocaleDateString("pt-BR", options);
const workoutStatus = workout => workout.cancelled_at ? (workout.replacement_id ? "Substituído" : "Cancelado") : workout.execution_outcome === "partial" ? "Parcial" : sessionStatus[workout.status] || "Treino";
const workoutBadge = workout => '<span class="status-pill ' + esc(workout.cancelled_at ? "missed" : workout.status) + '">' + esc(workoutStatus(workout)) + '</span>';

function personFilters(people, selected, style, sessions) {
  if (!people.length) return "";
  const options = [{ id: "", name: "Todos os alunos" }, ...people];
  if (people.length > 6) return '<label class="panel-filter">Filtrar por aluno<select class="filter-select" data-person-filter>' +
    options.map(person => '<option value="' + esc(person.id) + '"' + (person.id === selected ? " selected" : "") + '>' +
      esc(person.name) + '</option>').join("") + '</select></label>';
  const counts = new Map();
  sessions?.forEach(workout => counts.set(workout.athlete_id, (counts.get(workout.athlete_id) || 0) + 1));
  return '<div class="' + style + '" role="group" aria-label="Filtrar por aluno">' + options.map(person => {
    const count = person.id ? counts.get(person.id) || 0 : sessions?.length;
    return '<button type="button" data-person-filter="' + esc(person.id) + '" aria-pressed="' + String(person.id === selected) + '">' +
      esc(person.name) + (sessions ? '<span class="filter-count">' + count + '</span>' : '') + '</button>';
  }).join("") + '</div>';
}

function bindPersonFilters(box, change) {
  $$("[data-person-filter]", box).forEach(control => {
    if (control.tagName === "SELECT") control.onchange = () => change(control.value);
    else control.onclick = () => {
      if (control.getAttribute("aria-pressed") !== "true") change(control.dataset.personFilter);
    };
  });
}

function agendaWorkoutRow(workout, athlete, selectedId) {
  return '<button type="button" class="agenda-workout-row" data-agenda-workout="' + esc(workout.id) + '" ' +
    (athlete ? 'aria-expanded="' + String(workout.id === selectedId) + '" aria-controls="agenda-inline-detail"' : 'aria-haspopup="dialog"') + '>' +
    '<span class="agenda-date-box"><b>' + dateText(workout.workout_date,{day:"2-digit"}) + '</b><small>' +
    dateText(workout.workout_date,{month:"short"}).replace(".","") + '</small></span>' +
    '<span class="agenda-workout-title"><strong>' + esc(workout.title) + '</strong><small>' +
    esc([athlete ? workout.trainer_name : workout.athlete_name, workout.modality,
      workout.duration_minutes != null ? panelNumber(workout.duration_minutes) + " min" : ""].filter(Boolean).join(" · ")) +
    '</small></span>' + workoutBadge(workout) + '</button>';
}

function releaseAgendaWeek(first, selected, drafts, refresh) {
  const end = panelDateShift(first,6);
  const names = [...new Set(drafts.map(workout => workout.athlete_name))];
  modal("Publicar semana", panelRange({ start:first,end }), '<form class="modal-form" id="release-week-form">' +
    '<p>' + drafts.length + (drafts.length === 1 ? " treino para " : " treinos para ") +
    names.length + (names.length === 1 ? " aluno" : " alunos") + '.</p><details><summary>Conferir treinos e destinatários</summary><ul class="release-week-list">' +
    drafts.map(w => '<li>' + esc(fmt(w.workout_date) + " · " + w.athlete_name + " · " + w.title) + '</li>').join("") +
    '</ul></details><div class="modal-actions"><button type="button" class="secondary-button" id="cancel-modal">Voltar</button>' +
    '<button class="primary-button">Publicar treinos</button></div></form>');
  $("#cancel-modal").onclick = closeModal;
  $("#release-week-form").onsubmit = async event => {
    event.preventDefault();
    event.submitter.disabled = true;
    try {
      const { published } = await api("/api/trainer/workouts", { method:"PATCH",body:JSON.stringify({
        action:"release-week", week:first, athleteId:selected || null, ids:drafts.map(workout => workout.id),
      }) });
      closeModal();
      toast(published === 0 ? "Nenhum novo treino publicado." : published + (published === 1 ? " treino publicado." : " treinos publicados."));
      refresh();
    } catch (error) {
      toast(error.message,true);
      event.submitter.disabled = false;
    }
  };
}

function athleteActionQueue(next, records) {
  const button = (title, description, route) => '<button type="button" class="shortcut-card" data-go="' + route +
    '"><b>' + title + '</b><small>' + description + '</small></button>';
  const pending = records.filter(item => item.status === "released").length;
  const replies = records.filter(item => item.has_reply).length;
  return '<section class="surface-card records-group athlete-action-queue"><header><h2>Próximas ações</h2></header><div class="athlete-shortcuts">' +
    button("Treinos publicados", next ? "Consulte sua próxima sessão." : "Nenhum treino futuro por enquanto.", "calendar") +
    button("Registros pendentes", pending ? pending + (pending === 1 ? " treino sem registro" : " treinos sem registro") : "Seus registros estão em dia.", "records") +
    button("Retornos do treinador", replies ? replies + (replies === 1 ? " retorno no período" : " retornos no período") : "Acompanhe os seus retornos.", "records") +
    '</div></section>';
}

function runningAgendaDetail(workout, athlete) {
  const person=athlete?workout.trainer_name:workout.athlete_name;
  return '<article class="workout-full-detail running-calendar-detail"><header><div><p>'+
    esc(dateText(workout.workout_date,{dateStyle:"long"})+" · "+person)+'</p><h3 tabindex="-1">'+esc(workout.title)+
    '</h3><p>Corrida · '+esc(workout.duration_minutes)+' min · publicação v'+esc(workout.publication_version)+
    '</p></div>'+workoutBadge(workout)+'</header><section class="workout-detail-block prescription"><h4>Blocos prescritos</h4><p class="workout-message">'+
    esc(workout.blocks_text||"")+'</p><p>'+esc(workout.intensity_text||"")+'</p>'+
    (workout.notes?'<p>'+esc(workout.notes)+'</p>':"")+'</section>'+
    (athlete?'<button type="button" class="primary-button" data-running-week-open>Registrar execução</button>':"")+(workout.status!=="planned"?'<button type="button" class="secondary-button" data-conversation-session>Conversar sobre esta sessão</button>':"")+'</article>';
}

async function weekAgendaPage(box) {
  const route = location.hash;
  const context = panelCalendarContext();
  const today = localToday();
  const first = context.week ? iso(context.week) : iso(monday(localDate(today)));
  const days = Array.from({ length: 7 }, (_, day) => panelDateShift(first, day));
  const requestedDay = viewParams().get("day");
  const athlete = panelIsAthlete();
  const url = athlete ? "/api/athlete/workouts?view=calendar&start=" : "/api/trainer/workouts?view=agenda&start=";
  const { workouts, athletes = [] } = await api(url + first);
  if (location.hash !== route) return;
  const selected = athletes.some(person => person.id === context.athlete) ? context.athlete : "";
  const all = workouts.filter(workout => !selected || selected === workout.athlete_id);
  const day = days.includes(requestedDay) ? requestedDay :
    days.includes(today) ? today : all[0]?.workout_date || first;
  const sessions = all.filter(workout => workout.workout_date === day);
  const drafts = athlete ? [] : all.filter(workout => workout.status === "planned");
  const selectedWorkout = sessions.find(w => w.id === viewParams().get("workout")) || (athlete ? sessions[0] : null);
  const agendaRoute = (week, date, person, workout = "") => {
    const params = new URLSearchParams({ week });
    if (date) params.set("day", date);
    if (context.source) params.set("from", context.source);
    if (person) params.set("athlete", person);
    if (workout) params.set("workout", workout);
    return panelLink("calendar", params);
  };
  const previous = agendaRoute(panelDateShift(first,-7), "", selected);
  const next = agendaRoute(panelDateShift(first,7), "", selected);
  const dayStrip = '<div class="agenda-day-strip" role="group" aria-label="Escolher dia da semana">' + days.map(date => {
    const count = all.filter(w => w.workout_date === date).length;
    return '<button type="button" data-agenda-day="' + date + '" aria-pressed="' + String(date === day) +
      '" aria-label="' + esc(dateText(date,{weekday:"long",day:"numeric",month:"long"}) + (count ? " · " + count + (count === 1 ? " treino" : " treinos") : " · sem treinos")) +
      '"><small>' + dateText(date,{weekday:"short"}).replace(".","") + '</small><strong>' + dateText(date,{day:"numeric"}) +
      '</strong><i class="' + (count ? "has-session" : "") + '" aria-hidden="true"></i></button>';
  }).join("") + '</div>';
  const rows = sessions.length ? sessions.map(workout => agendaWorkoutRow(workout, athlete, selectedWorkout?.id)).join("") :
    '<p class="agenda-empty">' + (athlete ? "Nenhum treino previsto para este dia." : "Nenhum treino prescrito para este dia.") + '</p>';
  const back = panelCalendarBack({ ...context, athlete: selected }, localDate(first));
  box.innerHTML = back + panelHeading(athlete ? "Minha agenda" : "Agenda da turma", "Agenda da semana",
    athlete ? "Escolha um dia para consultar a sua programação." : "Veja as prescrições por dia e filtre por aluno.",
    athlete ? '<button type="button" class="secondary-button" id="agenda-availability">Selecionar dias de treino</button>' : '<div class="panel-head-tools">' + (drafts.length ? '<button class="secondary-button" id="release-week">Publicar semana</button>' : '') +
    '<button class="primary-button" id="new-workout">＋ Prescrever treino</button></div>') + taskNavigation("calendar","task-navigation-inline") +
    '<section class="surface-card agenda-week"><header class="agenda-week-head"><div><h2>' +
    esc(panelRange({ start: first, end: days[6] })) + '</h2><p>' +
    esc(athlete ? "Minha rotina" : selected ? athletes.find(person => person.id === selected).name : "Todos os alunos") +
    '</p></div><nav class="week-nav panel-week-nav" aria-label="Selecionar semana"><a href="' + esc(previous) +
    '" aria-label="Semana anterior">‹</a><a href="' + esc(next) + '" aria-label="Próxima semana">›</a></nav></header>' +
    dayStrip + personFilters(athletes, selected, "agenda-filters", workouts) +
    '<div class="agenda-current"><header><h2>' + esc(dateText(day,{weekday:"long"})) + '</h2><p>' +
    esc(dateText(day,{day:"numeric",month:"long"}) + (athlete ? "" : " · " + sessions.length + (sessions.length === 1 ? " prescrição" : " prescrições"))) +
    '</p></header><div class="agenda-workouts">' + rows +
    '<div id="agenda-inline-detail"></div>' + '</div></div></section>' +
    (athlete ? availabilityCard : "");

  if (athlete) {
    const params = viewParams();
    const editDays = params.get("availability") === "edit";
    if (editDays) {
      params.delete("availability");
      history.replaceState(history.state, "", panelLink("calendar", params));
    }
    loadAvailability(box, false, editDays);
    $("#agenda-availability",box).onclick = () => {
      const card = $(".availability-editor-card",box);
      $("[data-edit]",card)?.click();
      card.scrollIntoView({block:"center"});
      $("input, [data-retry]",card)?.focus();
    };
  }

  const showInline = async (workout, button) => {
    const target = $("#agenda-inline-detail", box);
    const detailRoute = location.hash;
    target.innerHTML = '<p role="status" class="agenda-empty">Carregando a prescrição…</p>';
    $$("[data-agenda-workout]", box).forEach(control => control.setAttribute("aria-expanded", String(control.dataset.agendaWorkout === workout.id)));
    if (workout.source === "running_planner") {
      target.innerHTML=runningAgendaDetail(workout,athlete);
      $$("[data-running-week-open]",target).forEach(control=>control.onclick=()=>navigate("running-week"));
      $("[data-conversation-session]",target)?.addEventListener("click",()=>navigate("conversations?startSession="+encodeURIComponent(workout.id)));
      if(button)$("h3",target)?.focus({preventScroll:true});
      return;
    }
    try {
      const data = await fetchWorkoutDetail(workout.id);
      if (location.hash !== detailRoute || !target.isConnected) return;
      target.innerHTML = workoutDetailBody(data.workout, data.today, data.previousRevisions);
      bindWorkoutDetailActions(target, data.workout, () => navigate("calendar"));
      if (button) $("h3", target)?.focus({ preventScroll: true });
    } catch (error) {
      if (target.isConnected && location.hash === detailRoute) target.textContent = error.message;
    }
  };
  $$("[data-agenda-day]", box).forEach(button => {
    button.onclick = () => { if (button.dataset.agendaDay !== day) location.hash = agendaRoute(first, button.dataset.agendaDay, selected); };
  });
  bindPersonFilters(box, id => { location.hash = agendaRoute(first, day, id); });
  $$("[data-agenda-workout]", box).forEach(button => {
    const workout = sessions.find(item => item.id === button.dataset.agendaWorkout);
    button.onclick = () => {
      if (!athlete && workout.source !== "running_planner") return openWorkoutDetails(workout, button);
      history.replaceState(null, "", agendaRoute(first, day, selected, workout.id));
      showInline(workout, button);
    };
  });
  if (selectedWorkout) {
    if (athlete) showInline(selectedWorkout);
    else {
      const trigger=$$('[data-agenda-workout]',box).find(button=>button.dataset.agendaWorkout===selectedWorkout.id);
      if(trigger){if(selectedWorkout.source==="running_planner")showInline(selectedWorkout,trigger);else openWorkoutDetails(selectedWorkout,trigger,"Voltar à agenda");}
    }
  }
  const publish = $("#release-week", box);
  if (publish) publish.onclick = () => releaseAgendaWeek(first, selected, drafts, () => navigate("calendar"));
  const prescriber = $("#new-workout", box);
  if (prescriber) prescriber.onclick = () => openWorkout(athletes, day);
}

function fetchWorkoutDetail(id) {
  return api("/api/workout-detail?id=" + encodeURIComponent(id));
}

function workoutDetailBody(workout, today, previousRevisions = []) {
  const athlete = panelIsAthlete();
  const pending = !workout.cancelled_at && workout.status === "released" && workout.workout_date <= panelDateShift(today,-3);
  const person = athlete ? workout.trainer_name : workout.athlete_name;
  const measure = (value, unit) => value == null ? "Não informado" : panelNumber(value) + " " + unit;
  const measurements = (duration, distance) => '<div class="workout-measures"><span>Duração <strong>' +
    measure(duration, "min") + '</strong></span><span>Distância <strong>' + measure(distance, "km") + '</strong></span></div>';
  const record = ["completed","missed"].includes(workout.status) ?
    '<section class="workout-detail-block"><h4>Registro do aluno</h4>' +
      (workout.activity_provider === "strava" ? '<p class="workout-origin">Atividade vinculada do Strava</p>' :
        workout.activity_provider === "garmin" ? '<p class="workout-origin">Atividade vinculada do Garmin Connect</p>' : '') +
      (workout.import_source === "zepp" ? '<p class="workout-origin">Atividade sincronizada do Zepp</p>' : workout.import_format ? '<p class="workout-origin">Arquivo associado: '+esc(workout.import_format.toUpperCase())+'</p>' : '') +
      (workout.status === "missed" ? "<p>Treino não realizado.</p>" : measurements(workout.recorded_duration, workout.recorded_distance)) +
      (workout.effort != null ? '<p>Esforço percebido <strong>' + workout.effort + '/10</strong></p>' : '') +
      (workout.athlete_comment ? '<p class="workout-message">' + esc(workout.athlete_comment) + '</p>' : "") +
      '</section>' :
    (pending ? '<section class="workout-detail-block pending"><h4>Registro do aluno</h4><p>Registro pendente</p></section>' : "");
  const feedback = workout.coach_reply ?
    '<section class="workout-detail-block feedback"><h4>Feedback do treinador</h4><p class="workout-message">' +
      esc(workout.coach_reply) + '</p></section>' : (workout.feedback_id ?
    '<section class="workout-detail-block feedback"><h4>Feedback do treinador</h4><p>Aguardando retorno do treinador.</p></section>' : "");
  const history = previousRevisions.length ? '<details class="workout-detail-block"><summary>Histórico de revisões</summary>' +
    previousRevisions.map(entry => '<section class="workout-detail-block"><h4>' +
      (entry.revision ? "Revisão " + entry.revision : "Registro anterior") + '</h4>' +
      (entry.execution_result ? '<p>' + esc({ completed:"Concluído",partial:"Parcial",missed:"Não realizado" }[entry.execution_result] || "") + '</p>' : '') +
      (entry.execution_duration != null || entry.execution_distance != null ? measurements(entry.execution_duration,entry.execution_distance) : '') +
      (entry.effort != null ? '<p>Esforço <strong>' + entry.effort + '/10</strong></p>' : '') +
      (entry.athlete_comment ? '<p class="workout-message">' + esc(entry.athlete_comment) + '</p>' : '') +
      (entry.coach_reply ? '<p><strong>Feedback do treinador</strong></p><p class="workout-message">' + esc(entry.coach_reply) + '</p>' : '') +
      '</section>').join("") + '</details>' : "";
  let action = "";
  if (athlete && workout.status === "released" && !workout.cancelled_at) action = "Registrar execução";
  if (athlete && workout.can_correct && ["completed","missed"].includes(workout.status)) action = "Corrigir registro";
  else if (athlete && workout.status === "completed" && !workout.feedback_id) action = "Enviar feedback";
  if (!athlete && workout.feedback_id) action = workout.coach_reply ? "Editar feedback" : "Responder ao aluno";
  const changes = workout.cancelled_at ? '<p class="workout-detail-block pending">' +
    (workout.replacement_id ? "Treino substituído. Consulte a nova sessão na agenda." : "Treino cancelado pelo treinador.") +
    '</p>' : (!athlete && workout.status === "released" ?
      '<button type="button" class="secondary-button workout-detail-action" data-workout-change>Cancelar ou substituir</button>' : "");
  const sendGarmin = workout.garmin_sent_at && workout.status === "released" && !workout.cancelled_at
    ? '<p class="workout-origin">Agendado no Garmin Connect</p>'
    : !athlete && workout.status === "released" && !workout.cancelled_at &&
    ["Corrida","Ciclismo","Musculação"].includes(workout.modality)
    ? '<button type="button" class="secondary-button workout-detail-action" data-send-garmin>Enviar ao Garmin Connect</button><p data-garmin-send-status role="status"></p>' : "";
  const conversation = !workout.cancelled_at && ["released","completed","missed"].includes(workout.status)
    ? '<button type="button" class="secondary-button workout-detail-action" data-conversation-workout="'+esc(workout.id)+'">Conversar sobre este treino</button>' : "";
  return '<article class="workout-full-detail"><header><div><p>' +
    esc([dateText(workout.workout_date, { dateStyle: "long" }), person, workout.training_group].filter(Boolean).join(" · ")) +
    '</p><h3 tabindex="-1">' + esc(workout.title) + '</h3><p>' + esc(workout.modality || "Treino") + '</p></div>' +
    workoutBadge(workout) + '</header><section class="workout-detail-block prescription"><h4>Prescrição do treinador</h4>' +
    measurements(workout.prescribed_duration, workout.prescribed_distance) +
    '<p class="workout-message">' + esc(workout.prescription?.trim() || "Nenhuma instrução registrada para este treino.") +
    '</p></section>' + record + feedback + history + changes + sendGarmin + conversation +
    (action ? '<button type="button" class="primary-button workout-detail-action" data-workout-action>' + action + '</button>' : "") + '</article>';
}

function bindWorkoutDetailActions(root, workout, refresh, dismiss = () => {}, replacements = []) {
  const sendGarmin = $("[data-send-garmin]", root);
  if (sendGarmin) sendGarmin.onclick = async () => {
    const status = $("[data-garmin-send-status]", root);
    sendGarmin.disabled = true;
    status.textContent = "Enviando treino ao Garmin Connect…";
    try {
      await api("/api/trainer/workouts", {method:"PATCH",body:JSON.stringify({id:workout.id,action:"send-garmin"})});
      status.textContent = "Treino agendado no Garmin Connect. O aluno pode sincronizá-lo com o relógio.";
    } catch (error) {
      status.textContent = error.message;
      sendGarmin.disabled = false;
    }
  };
  const change = $("[data-workout-change]", root);
  if (change) change.onclick = async () => {
    await dismiss();
    openWorkoutChange(workout, replacements, refresh);
  };
  const conversation=$("[data-conversation-workout]",root);
  if(conversation)conversation.onclick=async()=>{await dismiss();navigate("conversations?startWorkout="+encodeURIComponent(conversation.dataset.conversationWorkout));};
  const action = $("[data-workout-action]", root);
  if (!action) return;
  action.onclick = async () => {
    await dismiss();
    if (panelIsAthlete()) {
      if (workout.status === "released") openCompletion(workout.id, refresh);
      else if (workout.can_correct) openCompletion(workout.id, refresh, workout);
      else openAthleteFeedback(workout.id, workout.title, refresh);
    } else {
      openCoachReply({ id: workout.feedback_id, athlete: workout.athlete_name, title: workout.title,
        date: workout.workout_date, body: workout.athlete_comment, reply: workout.coach_reply }, refresh);
    }
  };
}


function openWorkoutChange(workout, replacements, refresh) {
  modal("Alterar treino publicado", workout.title,
    '<form class="modal-form" id="workout-change-form"><div class="modal-field"><label for="workout-replacement">O que deseja fazer?</label>' +
    '<select id="workout-replacement"><option value="">Cancelar este treino</option>' +
    replacements.map(item => '<option value="' + esc(item.id) + '">Substituir por ' + esc(item.title) + ' · ' +
      esc(fmt(item.workout_date)) + '</option>').join("") + '</select></div>' +
    '<p>O treino original continuará na agenda. Ao escolher um rascunho, ele será publicado para o mesmo atleta.</p>' +
    '<p id="workout-change-message" role="status"></p>' +
    '<div class="modal-actions"><button type="button" class="secondary-button" id="cancel-modal">Voltar</button>' +
    '<button class="primary-button">Confirmar alteração</button></div></form>');
  $("#cancel-modal").onclick = closeModal;
  $("#workout-change-form").onsubmit = async event => {
    event.preventDefault();
    const button = event.submitter;
    const replacementId = $("#workout-replacement").value || null;
    button.disabled = true;
    try {
      await api("/api/trainer/workout-changes", { method:"POST",body:JSON.stringify({ id:workout.id,replacementId }) });
      closeModal();
      toast(replacementId ? "Treino substituído. A nova sessão foi publicada." : "Treino cancelado.");
      refresh();
    } catch (error) {
      $("#workout-change-message").textContent = error.message;
      button.disabled = false;
    }
  };
}
function openWorkoutDetails(workout, trigger, returnLabel = "Voltar à agenda") {
  if (!workout) return;
  const root = $("#modal-root");
  root.innerHTML = '<dialog class="modal workout-details" aria-labelledby="workout-details-title">' +
    '<div class="modal-head"><h2 id="workout-details-title">Detalhe do treino</h2><form method="dialog">' +
    '<button class="modal-close" aria-label="Fechar detalhe" autofocus>×</button></form></div>' +
    '<div data-workout-body><p role="status">Carregando a prescrição…</p></div>' +
    '<form method="dialog" class="modal-actions"><button class="secondary-button">' + esc(returnLabel) + '</button></form></dialog>';
  const dialog = $("dialog", root);
  dialog.dataset.workoutId = workout.id;
  const target = $("[data-workout-body]", dialog);
  history.pushState({ workoutDialog: workout.id }, "");
  function onBack() { if (dialog.open) dialog.close(); }
  window.addEventListener("popstate", onBack);
  dialog.addEventListener("close", () => {
    window.removeEventListener("popstate", onBack);
    if (history.state?.workoutDialog === workout.id) history.back();
    dialog.remove();
    if (trigger.isConnected) trigger.focus({ preventScroll: true });
  }, { once: true });
  dialog.showModal();

  async function load() {
    try {
      const data = await fetchWorkoutDetail(workout.id);
      if (!dialog.open) return;
      $("#workout-details-title", dialog).textContent = data.workout.title;
      target.innerHTML = workoutDetailBody(data.workout, data.today, data.previousRevisions);
      bindWorkoutDetailActions(target, data.workout, () => navigate(page), () => new Promise(resolve => {
        const restore = new Promise(done => window.addEventListener("popstate", done, { once: true }));
        dialog.addEventListener("close", () => {
          if (history.state?.workoutDialog === workout.id) restore.then(resolve);
          else resolve();
        }, { once: true, capture: true });
        dialog.close();
      }), data.replacements);
    } catch (error) {
      if (!dialog.open) return;
      target.textContent = error.message;
      const retry = document.createElement("button");
      retry.type = "button";
      retry.className = "secondary-button";
      retry.textContent = "Tentar novamente";
      retry.onclick = load;
      target.append(retry);
    }
  }
  load();
}

async function athleteFeedbackPage(box){const d=await api("/api/athlete/feedback"),pending=d.feedback.filter(f=>!f.feedback_id),sent=d.feedback.filter(f=>f.feedback_id);box.innerHTML=heading("Feedbacks",d.trainerName?"Registre como você se sentiu e ajude "+d.trainerName+" a acompanhar sua evolução.":"Registre como você se sentiu e ajude sua assessoria a acompanhar sua evolução.")+'<section class="surface-card"><div class="surface-head"><h2>Treinos para avaliar</h2><span class="week-title">'+pending.length+' pendentes</span></div><div class="feedback-list">'+(pending.map(w=>'<article class="feedback-row athlete-feedback-row"><div class="stat-icon">◌</div><div><b>'+esc(w.title)+'</b><small>'+fmt(w.workout_date)+' · '+esc(w.modality)+(w.trainer_name?' · '+esc(w.trainer_name):'')+'</small></div><button class="secondary-button send-feedback" data-id="'+esc(w.workout_id)+'" data-title="'+esc(w.title)+'">Enviar feedback</button></article>').join("")||'<div class="empty-state"><strong>Você está em dia</strong>Quando concluir um treino, poderá deixar seu feedback aqui.</div>')+'</div></section><section class="surface-card athlete-sent-feedback"><div class="surface-head"><h2>Feedbacks enviados</h2><span class="week-title">'+sent.length+' registros</span></div><div class="feedback-list">'+(sent.map(f=>'<article class="feedback-row"><div class="avatar">✓</div><div><b>'+esc(f.title)+'</b><small>'+fmt(f.workout_date)+(f.trainer_name?' · '+esc(f.trainer_name):'')+(f.effort!=null?' · esforço '+f.effort+'/10':"")+'</small><p>'+esc(f.body)+'</p></div></article>').join("")||'<div class="empty-state">Seus comentários enviados aparecerão aqui.</div>')+'</div></section>';
 $$(".send-feedback",box).forEach(b=>b.onclick=()=>openAthleteFeedback(b.dataset.id,b.dataset.title,undefined,pending.find(w=>w.workout_id===b.dataset.id)?.trainer_name||""));sent.forEach((f,i)=>{if(!f.coach_reply)return;const content=$$(".athlete-sent-feedback .feedback-row",box)[i]?.children[1];if(!content)return;const card=document.createElement("div"),title=document.createElement("b"),body=document.createElement("p"),date=document.createElement("small");card.className="coach-reply";title.textContent=f.trainer_name?"Resposta de "+f.trainer_name:"Resposta do treinador";body.textContent=f.coach_reply;date.textContent="Atualizada em "+fmt(f.coach_reply_at);card.append(title,body,date);content.append(card);});}
async function athleteReportsPage(box) {
  const loading = document.createElement("p");
  loading.setAttribute("role", "status");
  loading.textContent = "Carregando sua evolução…";
  box.replaceChildren(loading);
  const data = await api("/api/athlete/workouts?view=evolution&start=" + iso(new Date()));
  if (!box.contains(loading)) return;
  const { current, weeks, change } = data;
  const date = value => new Date(value + "T12:00:00").toLocaleDateString("pt-BR");
  const range = period => date(period.from) + " a " + date(period.to);
  const ratio = period => period.completed + " de " + period.total;
  const composition = [
    current.partial === 1 ? "1 parcial" : current.partial + " parciais",
    current.missed === 1 ? "1 não realizado" : current.missed + " não realizados",
    current.unknown + " sem registro"
  ].join(" · ");
  function metric(label, measure, unit, digits) {
    const { count, value } = measure;
    const shownValue = value ?? 0;
    const number = shownValue.toLocaleString("pt-BR", {
      minimumFractionDigits: shownValue === 0 ? 0 : unit === "/10" ? 1 : 0,
      maximumFractionDigits: digits
    }) + unit;
    return stat(label, number, "", count === 1 ? "1 registro" : count + " registros");
  }
  const scoreValue = current.score ?? 0;
  const score = `<div class="evolution-ring" style="--progress:${scoreValue}%"><strong>${scoreValue}<small>/100</small></strong></div>`;
  const comparison = change === null ? "" : `<p>${change > 0 ? "+" : ""}${change} ${Math.abs(change) === 1 ? "ponto" : "pontos"} em relação aos 28 dias anteriores</p>`;
  const chart = weeks.map(week => `<li>
    <b>${week.score === null ? "0" : ratio(week)}</b>
    <div aria-hidden="true"><span style="height:${week.score ?? 0}%"></span></div>
    <time datetime="${week.from}">${date(week.from).slice(0,5)}</time>
  </li>`).join("");
  box.innerHTML = heading("Minha evolução", "Últimos 28 dias · " + range(current), '<button class="primary-button screen-only" id="export-evolution-pdf" type="button">Exportar relatório em PDF</button>') + `
    <div class="evolution">
      <section class="evolution-score" aria-labelledby="consistency">
        ${score}
        <div><h2 id="consistency">Consistência de treinos</h2>
          <p>${current.total ? ratio(current) + " com conclusão registrada" : "Nenhum treino previsto no período."}</p>
          ${comparison}
        </div>
        <p>${composition}</p>
        <details><summary>Como calculamos</summary>
          <p>Dividimos os treinos concluídos pelos publicados com data já passada e multiplicamos por 100. Arredondamos para o inteiro mais próximo. Excluímos descansos identificados, cancelamentos e treinos substituídos.</p>
          <p>Parciais, não realizados e sem registro entram apenas no total previsto. A falta de registro não comprova que o treino deixou de acontecer. Quando não há resultado informado, exibimos 0 como valor visual; isso não é uma pontuação calculada nem indica ausência de esforço.</p>
        </details>
      </section>
      <div class="stats-grid">
        ${stat("Treinos concluídos", current.completed, "", current.total === 1 ? "1 previsto" : current.total + " previstos")}
        ${metric("Tempo em atividade", data.minutes, " min", 1)}
        ${metric("Distância registrada", data.km, " km", 3)}
        ${metric("Esforço percebido médio", data.effort, "/10", 1)}
      </div>
      <p>Tempo, distância e esforço usam apenas medidas informadas em treinos concluídos ou parciais.</p>
      <section class="surface-card" aria-labelledby="weekly-title">
        <h2 id="weekly-title">Treinos concluídos por semana</h2>
        <p>Cada barra mostra quantos treinos foram concluídos do total previsto. A data indica o início da semana.</p>
        <ol class="evolution-chart">${chart}</ol>
        <details><summary>Ver resumo em texto</summary><ul>${weeks.map(week =>
          `<li>${range(week)} — ${!week.total ? "nenhum treino previsto" : week.score === null ? week.unknown + " sem registro" : ratio(week) + " com conclusão registrada, " + week.unknown + " sem registro"}.</li>`
        ).join("")}</ul></details>
      </section>
      <p>A consistência descreve os registros de treino. Não avalia condicionamento físico, prontidão ou saúde.</p>
    </div>`;
  $("#export-evolution-pdf", box).addEventListener("click", event => {
    const button = event.currentTarget;
    const printWindow = window.open("", "_blank");
    if (!printWindow) {
      showExportError("O navegador bloqueou a janela do relatório. Permita pop-ups para este site e tente novamente.", button);
      return;
    }
    button.disabled = true;
    printWindow.document.write('<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>Preparando relatório</title><body><p role="status" style="font:16px Arial;padding:24px">Preparando seu relatório…</p></body></html>');
    import("/assets/evolution-report.js?v=zero-display-1").then(({ writeEvolutionReport }) => {
      writeEvolutionReport(printWindow, { data, athleteName: user?.name || data.athleteName || "Atleta" });
    }).catch(() => {
      printWindow.close();
      showExportError("Não foi possível gerar o relatório. Tente novamente.", button);
    }).finally(() => { button.disabled = false; });
  });
}

function showExportError(message, button) {
  button.disabled = false;
  let status = button.closest(".page-head")?.querySelector(".evolution-export-error");
  if (!status) {
    status = document.createElement("p");
    status.className = "evolution-export-error";
    status.setAttribute("role", "alert");
    button.closest(".page-head")?.append(status);
  }
  status.replaceChildren(document.createTextNode(message + " "));
  const retry = document.createElement("button");
  retry.type = "button";
  retry.className = "text-button";
  retry.textContent = "Tentar novamente";
  retry.addEventListener("click", () => button.click());
  status.append(retry);
}
function genderOptions(value){return [['prefiro_nao_informar','Prefiro não informar'],['feminino','Feminino'],['masculino','Masculino'],['nao_binario','Não binário']].map(([id,label])=>'<option value="'+id+'" '+(value===id?'selected':'')+'>'+label+'</option>').join('');}
function profileOverviewCard(data){const fallback=avatarAsset(data.gender),photo=data.hasPhoto?'/api/profile/photo?userId='+encodeURIComponent(data.userId):fallback;return '<section class="surface-card overview-profile-card"><div class="overview-cover" aria-hidden="true"></div><div class="overview-main"><div class="overview-avatar-row"><div class="overview-photo-wrap"><img class="overview-photo" src="'+esc(photo)+'" alt="Foto de '+esc(data.name)+'" onerror="this.onerror=null;this.src=\''+fallback+'\'"><button type="button" class="overview-photo-edit" id="change-profile-photo" aria-label="Alterar foto do perfil">＋</button><input id="profile-photo-input" class="profile-photo-input" type="file" accept="image/*" aria-label="Escolher foto do perfil"></div></div><div class="overview-header"><div class="overview-identity"><span class="eyebrow">'+esc(data.eyebrow)+'</span><h2>'+esc(data.name)+'</h2><p>'+esc(data.role)+'</p></div><span class="overview-verified" title="Perfil ativo" aria-label="Perfil ativo">●</span></div><p class="overview-meta-line"><span>'+esc(data.email)+'</span><span>Na Vetra desde <strong>'+esc(data.joined)+'</strong></span></p><div class="overview-divider"></div><p class="overview-section-label">'+esc(data.focusLabel)+'</p><div class="overview-level-row"><span class="overview-level-pill"><i></i>'+esc(data.focus||'Ainda não informado')+'</span><span class="overview-level-caption">'+esc(data.focusMeta||'')+'</span></div><div class="overview-divider"></div><div class="overview-engagement"><div class="overview-ring"><span>'+esc(data.highlight.value)+'</span></div><div class="overview-engagement-copy"><strong>'+esc(data.highlight.label)+'</strong><span>'+esc(data.highlight.detail)+'</span></div></div><div class="overview-photo-actions">'+(data.hasPhoto?'<button type="button" class="text-action" id="remove-profile-photo">Remover foto</button>':'<span class="profile-photo-note">Use uma foto quadrada; ela será ajustada automaticamente.</span>')+'</div></div></section>';}
function profileEditor(title,description,open,content){return '<details class="surface-card profile-editor-card" '+(open?'open':'')+'><summary class="profile-editor-summary"><span><b>'+title+'</b><small>'+description+'</small></span><i aria-hidden="true">⌄</i></summary><div class="profile-editor-body">'+content+'</div></details>';}
async function encodeProfileImage(file){if(!file||!file.type.startsWith('image/'))throw Error('Escolha um arquivo de imagem.');if(file.size>12*1024*1024)throw Error('A imagem original precisa ter até 12 MB.');const bitmap=await createImageBitmap(file);if(bitmap.width>10000||bitmap.height>10000){bitmap.close();throw Error('A imagem tem dimensões muito grandes.');}const canvas=document.createElement('canvas');canvas.width=512;canvas.height=512;const ctx=canvas.getContext('2d',{alpha:false}),side=Math.min(bitmap.width,bitmap.height),sx=(bitmap.width-side)/2,sy=(bitmap.height-side)/2;ctx.fillStyle='#e5f1ed';ctx.fillRect(0,0,512,512);ctx.drawImage(bitmap,sx,sy,side,side,0,0,512,512);bitmap.close();for(const quality of [.86,.74,.62,.5]){const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',quality));if(blob&&blob.size<=350*1024)return blob;}throw Error('Não foi possível compactar a foto para até 350 KB. Escolha outra imagem.');}
function bindProfilePhoto(box,data){const input=$('#profile-photo-input',box),button=$('#change-profile-photo',box);button.onclick=()=>input.click();input.onchange=async()=>{const file=input.files?.[0];if(!file)return;button.disabled=true;try{const image=await encodeProfileImage(file),response=await fetch('/api/profile/photo',{method:'POST',credentials:'same-origin',headers:{'content-type':'image/webp'},body:image}),result=await response.json().catch(()=>({}));if(!response.ok)throw Error(result.error||'Não foi possível salvar a foto.');toast('Foto de perfil atualizada.');setUserAvatar($('#top-avatar'),user);setUserAvatar($('#side-avatar'),user);navigate('profile');}catch(error){toast(error.message,true);button.disabled=false;}finally{input.value='';}};const remove=$('#remove-profile-photo',box);if(remove)remove.onclick=async()=>{remove.disabled=true;try{await api('/api/profile/photo',{method:'DELETE',body:'{}'});toast('Foto removida.');setUserAvatar($('#top-avatar'),user);setUserAvatar($('#side-avatar'),user);navigate('profile');}catch(error){toast(error.message,true);remove.disabled=false;}};}
const availabilityCard = '<section class="surface-card availability-editor-card" aria-label="Disponibilidade semanal"></section>';
const trainingDays = ["Segunda-feira","Terça-feira","Quarta-feira","Quinta-feira","Sexta-feira","Sábado","Domingo"];

async function loadAvailability(box, firstAccess = false, openEditor = false) {
  const card = $(".availability-editor-card", box);
  const later = '<button type="button" class="secondary-button" data-later>Definir depois</button>';
  card.innerHTML = '<p role="status">Carregando disponibilidade semanal…</p>';
  let days;
  try {
    ({days} = await api("/api/athlete/availability"));
  } catch {
    card.innerHTML = '<p role="alert">Não foi possível carregar a disponibilidade.</p><div class="availability-actions"><button class="secondary-button" data-retry>Tentar novamente</button>' + (firstAccess ? later : '') + '</div>';
    $("[data-retry]",card).onclick = () => loadAvailability(box, firstAccess, openEditor);
    if (firstAccess) $("[data-later]",card).onclick = () => navigate("dashboard");
    return;
  }
  if (!card.isConnected) return;

  function summary(saved, returnFocus = false) {
    const pills = days.map(day => '<span>' + trainingDays[day-1] + '</span>').join("");
    card.innerHTML = `
      <h2 tabindex="-1">${saved ? "Disponibilidade salva" : "Minha disponibilidade"}</h2>
      <div class="availability-pills">${pills || "Disponibilidade ainda não informada"}</div>
      <p>Mudanças valem para novas prescrições. Treinos já publicados mantêm suas datas.</p>
      <div class="availability-actions">
        <button type="button" class="secondary-button" data-edit>${days.length ? "Editar disponibilidade" : "Definir disponibilidade"}</button>
        ${firstAccess ? '<button type="button" class="primary-button" data-continue>Continuar</button>' : ""}
      </div>`;
    $("[data-edit]",card).onclick = edit;
    if (firstAccess) $("[data-continue]",card).onclick = () => navigate("dashboard");
    if (saved || firstAccess) $("h2",card).focus();
    else if (returnFocus) $("[data-edit]",card).focus({preventScroll:true});
  }

  function edit() {
    card.innerHTML = `
      <h2 tabindex="-1">${firstAccess ? "Em quais dias você pode treinar?" : "Editar disponibilidade"}</h2>
      <p>Escolha os dias em que pode treinar. Seus treinadores vinculados verão essa preferência semanal.</p>
      <form id="athlete-availability-form">
        <fieldset class="availability-day-grid"><legend>Selecione os dias da semana</legend>
          ${trainingDays.map((name,index) => `<label class="availability-day">
            <input type="checkbox" name="availability-day" value="${index+1}" ${days.includes(index+1) ? "checked" : ""}>
            <span>${name}</span><small aria-hidden="true">${name.slice(0,3)}</small>
          </label>`).join("")}
        </fieldset>
        <p role="status" aria-live="polite"></p>
        <div class="availability-actions">
          ${firstAccess ? later : '<button type="button" class="secondary-button" data-cancel>Cancelar</button>'}
          <button type="submit" class="primary-button">${firstAccess ? "Salvar e continuar" : "Salvar dias"}</button>
        </div>
      </form>`;
    const form = $("form",card);
    const submit = $("button[type=submit]",form);
    const status = $("[role=status]",form);
    const selected = () => new FormData(form).getAll("availability-day").map(Number);
    form.onchange = () => {
      const count = selected().length;
      submit.disabled = firstAccess && !count;
      status.textContent = count ? (count === 1 ? "1 dia selecionado" : count + " dias selecionados") :
        firstAccess ? "Escolha pelo menos um dia ou use Definir depois." : "Sem dias selecionados. Ao salvar, a disponibilidade ficará como não informada.";
    };
    form.onchange();
    $("button[type=button]",form).onclick = () => firstAccess ? navigate("dashboard") : summary(false,true);
    form.onsubmit = async event => {
      event.preventDefault();
      if (submit.disabled) return;
      const chosen = selected();
      for (const control of form.elements) control.disabled = true;
      status.textContent = "Salvando…";
      try {
        ({days} = await api("/api/athlete/availability",{method:"PATCH",body:JSON.stringify({days:chosen})}));
        if (card.isConnected) summary(true);
        refreshNotificationBell();
      } catch {
        for (const control of form.elements) control.disabled = false;
        status.textContent = "Não foi possível salvar. Sua seleção foi mantida. Tente novamente.";
        submit.focus();
      }
    };
    if (openEditor) card.scrollIntoView({block:"start"});
    $("h2",card).focus();
  }

  if (openEditor || (firstAccess && !days.length)) edit();
  else summary(false);
}
async function athleteProfilePage(box){
 const route = location.hash;
 const [data,overview]=await Promise.all([api('/api/athlete/profile'),api('/api/athlete/overview')]);
 if (route !== location.hash) return;
 const p=data.profile||{},coaches=data.coaches||[],joined=p.created_at?new Date(p.created_at).toLocaleDateString('pt-BR',{month:'long',year:'numeric'}):'—',goalDate=p.goal_target_date?localDate(p.goal_target_date).toLocaleDateString('pt-BR'):'Data não definida',trainerNames=coaches.map(c=>c.name).join(', ')||overview.trainerName||'Sem vínculo ativo',weekLabel='Últimos 7 dias',card=profileOverviewCard({userId:user.id,name:user.name,role:'Aluno'+(p.primary_modality?' · '+p.primary_modality:''),eyebrow:'PERFIL DO ALUNO',email:user.email,gender:data.gender,joined,hasPhoto:data.hasPhoto,focusLabel:'Objetivo atual',focus:p.training_goal||'Defina o que deseja alcançar com os treinos',focusMeta:(p.training_goal?'Meta para '+goalDate:'Seu objetivo poderá ser compartilhado com sua assessoria.')+' · '+(p.training_group||'Turma não definida')+' · Treinadores: '+trainerNames,highlight:{value:String(overview.stats.completed),label:'Treinos concluídos',detail:weekLabel+' · '+Number(overview.stats.km).toLocaleString('pt-BR')+' km'}});const editor='<form id="athlete-profile-form" class="athlete-profile-form"><div class="profile-editor-grid"><div class="modal-field"><label for="profile-gender">Gênero <span>(opcional)</span></label><select id="profile-gender">'+genderOptions(data.gender)+'</select></div><div class="modal-field"><label for="profile-goal">Objetivo atual <span>(opcional)</span></label><input id="profile-goal" maxlength="200" placeholder="Ex.: completar minha primeira prova de 10 km" value="'+esc(p.training_goal||'')+'"></div><div class="modal-field"><label for="profile-goal-date">Data da meta <span>(opcional)</span></label><input id="profile-goal-date" type="date" value="'+esc(p.goal_target_date||'')+'"></div><div class="modal-field"><label for="profile-birth-date">Data de nascimento</label><input id="profile-birth-date" type="date" required max="'+iso(new Date())+'" value="'+esc(p.birth_date||'')+'"></div><div class="modal-field"><label for="profile-weight">Peso (kg)</label><input id="profile-weight" type="number" required min="20" max="350" step="0.1" inputmode="decimal" placeholder="Ex.: 68,5" value="'+(p.weight_kg==null?'':esc(p.weight_kg))+'"></div><div class="modal-field"><label for="profile-height">Altura (cm)</label><input id="profile-height" type="number" required min="100" max="250" step="0.1" inputmode="decimal" placeholder="Ex.: 172" value="'+(p.height_cm==null?'':esc(p.height_cm))+'"></div></div><div class="modal-field"><label for="profile-health-notes">Observações sobre saúde e limitações <span>(opcional)</span></label><textarea id="profile-health-notes" maxlength="1200" placeholder="Descreva somente o que seu treinador precisa saber para adaptar os treinos.">'+esc(p.health_notes||'')+'</textarea><small class="profile-hint">As observações só serão exibidas ao treinador se você autorizar o compartilhamento.</small></div><label class="profile-consent"><input id="profile-share-consent" type="checkbox" '+(p.health_data_consent_at?'checked':'')+' '+(!data.complete?'required':'')+'><span>Autorizo compartilhar meu perfil e as observações informadas com os treinadores vinculados à minha conta, para orientar meus treinos. Posso retirar essa autorização depois.</span></label><p class="profile-hint">Se retirar a autorização, seus dados deixarão de aparecer para os treinadores e as observações de saúde serão apagadas.</p><div class="modal-actions"><button class="primary-button" id="save-athlete-profile">Salvar perfil</button></div></form>';box.innerHTML=heading(data.complete?'Meu perfil':'Complete seu perfil','Seus dados e sua foto, organizados em um só lugar.')+card+profileEditor('Dados pessoais e de treino','Atualize seus dados quando precisar.',!data.complete,editor)+availabilityCard;bindProfilePhoto(box,data);$('#athlete-profile-form').onsubmit=async e=>{e.preventDefault();const button=$('#save-athlete-profile');button.disabled=true;try{await api('/api/athlete/profile',{method:'PATCH',body:JSON.stringify({gender:$('#profile-gender').value,birthDate:$('#profile-birth-date').value,weightKg:$('#profile-weight').value,heightCm:$('#profile-height').value,healthNotes:$('#profile-health-notes').value,shareProfile:$('#profile-share-consent').checked,trainingGoal:$('#profile-goal').value,goalTargetDate:$('#profile-goal-date').value})});user.gender=$('#profile-gender').value;setUserAvatar($('#top-avatar'),user);setUserAvatar($('#side-avatar'),user);toast('Perfil atualizado.');if(!data.complete){if(box.isConnected && route===location.hash){box.innerHTML=availabilityCard;loadAvailability(box,true);}}else navigate('profile');}catch(error){toast(error.message,true);button.disabled=false;}};
 if(data.complete) loadAvailability(box);
 else $(".availability-editor-card",box).remove();
}
async function trainerProfilePage(box){const [data,team,summary]=await Promise.all([api('/api/trainer/profile'),api('/api/trainer/athletes'),api('/api/trainer/overview')]),p=data.profile||{},joined=p.created_at?new Date(p.created_at).toLocaleDateString('pt-BR',{month:'long',year:'numeric'}):'—',active=(team.athletes||[]).filter(a=>a.status==='active').length,card=profileOverviewCard({userId:user.id,name:user.name,role:'Treinador · Vetra',eyebrow:'PERFIL DO TREINADOR',email:user.email,gender:p.gender||user.gender,joined,hasPhoto:data.hasPhoto,focusLabel:'Especialidade',focus:p.specialty||'Conte como você orienta seus atletas',focusMeta:p.bio||'Adicione uma breve apresentação para explicar sua abordagem de treino.',highlight:{value:String(active),label:'Atletas ativos',detail:String(summary.stats.upcoming)+' treinos na semana · '+String(summary.stats.pendingFeedback)+' feedbacks pendentes'}});const editor='<form id="trainer-profile-form" class="trainer-profile-form"><div class="profile-editor-grid"><div class="modal-field"><label for="trainer-gender">Gênero <span>(opcional)</span></label><select id="trainer-gender">'+genderOptions(p.gender||user.gender)+'</select></div><div class="modal-field"><label for="trainer-specialty">Especialidade <span>(opcional)</span></label><input id="trainer-specialty" maxlength="120" placeholder="Ex.: corrida de rua, iniciação, retorno gradual" value="'+esc(p.specialty||'')+'"></div></div><div class="modal-field"><label for="trainer-bio">Apresentação e abordagem <span>(opcional)</span></label><textarea id="trainer-bio" maxlength="1200" placeholder="Conte brevemente como você planeja os treinos e acompanha a evolução dos atletas.">'+esc(p.bio||'')+'</textarea><small class="profile-hint">Até 1.200 caracteres.</small></div><div class="modal-actions"><button class="primary-button" id="save-trainer-profile">Salvar perfil</button></div></form>';box.innerHTML=heading('Meu perfil','Apresente sua foto, especialidade e forma de orientar os treinos.')+card+profileEditor('Dados do treinador','Edite suas informações e preferências.',false,editor);bindProfilePhoto(box,data);$('#trainer-profile-form').onsubmit=async e=>{e.preventDefault();const button=$('#save-trainer-profile');button.disabled=true;try{await api('/api/trainer/profile',{method:'PATCH',body:JSON.stringify({gender:$('#trainer-gender').value,specialty:$('#trainer-specialty').value,bio:$('#trainer-bio').value})});user.gender=$('#trainer-gender').value;setUserAvatar($('#top-avatar'),user);setUserAvatar($('#side-avatar'),user);toast('Perfil atualizado.');navigate('profile');}catch(error){toast(error.message,true);button.disabled=false;}};}function wearableActivityCard(a, timeZone){const start=new Date(a.started_at),distance=a.distance_meters==null?"":(Number(a.distance_meters)/1000).toLocaleString("pt-BR",{maximumFractionDigits:2})+" km",minutes=a.duration_seconds==null?"":Math.round(Number(a.duration_seconds)/60)+" min";return '<article class="wearable-activity"><div class="wearable-activity-icon">↗</div><div class="wearable-activity-main"><div class="wearable-activity-title"><b>'+esc(a.title)+'</b><span class="status-pill '+(a.linked_workout_id?"completed":"released")+'">'+(a.linked_workout_id?"Treino associado":"Atividade importada")+'</span></div><small>'+esc(a.sport_type)+' · '+start.toLocaleDateString("pt-BR",{day:"2-digit",month:"short",timeZone})+' · '+start.toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit",timeZone})+'</small><div class="workout-meta">'+(minutes?'<span>◷ '+minutes+'</span>':"")+(distance?'<span>↗ '+distance+'</span>':"")+(a.average_heart_rate?'<span>♡ '+Math.round(a.average_heart_rate)+' bpm médios</span>':"")+(a.calories?'<span>⚡ '+Math.round(a.calories)+' kcal</span>':"")+'</div></div>'+(a.linked_workout_id?"":'<button class="secondary-button link-activity" data-id="'+esc(a.id)+'">Associar treino</button>')+'</article>';}
async function linkZeppActivity(section,activity,zone) {
  const day = new Intl.DateTimeFormat("sv-SE",{timeZone:zone}).format(new Date(activity.started_at));
  const {workouts} = await api("/api/athlete/workouts?view=matchable&source=file&date="+encodeURIComponent(day));
  if (!workouts.length) {
    toast("Você não tem um treino liberado e pendente no dia da atividade.",true);
    return;
  }
  const trainerNames=[...new Set(workouts.map(workout=>workout.trainer_name).filter(Boolean))];
  modal("Associar treino do Zepp","Ao confirmar, "+(trainerNames.length===1?trainerNames[0]:"o treinador responsável")+" recebe o registro com a duração e a distância disponíveis.",
    '<form class="modal-form" id="zepp-link-form"><div class="modal-field"><label for="zepp-workout">Treino prescrito</label>'+
    '<select id="zepp-workout" required><option value="">Selecione o treino</option>'+workouts.map(workout =>
      '<option value="'+esc(workout.id)+'">'+esc(workout.title)+' · '+esc(workout.modality)+'</option>').join("")+'</select></div>'+
    '<div class="modal-actions"><button type="button" class="secondary-button" id="zepp-link-cancel">Cancelar</button>'+
    '<button class="primary-button">Associar e concluir treino</button></div></form>');
  $("#zepp-link-cancel").onclick = closeModal;
  $("#zepp-link-form").onsubmit = async event => {
    event.preventDefault();
    const button = event.submitter;
    button.disabled = true;
    try {
      const workoutId=$("#zepp-workout").value;
      const assigned=workouts.find(workout=>workout.id===workoutId)?.trainer_name;
      await api("/api/athlete/workout-imports",{method:"POST",body:JSON.stringify({
        zeppActivityId:activity.id,workoutId,
      })});
      closeModal();
      toast("Atividade do Zepp associada ao treino de "+(assigned||"seu treinador")+".");
      if(section.isConnected) await athleteIntegrationsPage(section.parentElement);
    } catch (error) { toast(error.message,true); button.disabled = false; }
  };
}

async function openActivityLink(activityId){const {activities}=await api("/api/athlete/integrations"),activity=activities.find(a=>a.id===activityId);if(!activity){toast("Atividade não encontrada. Atualize a lista.",true);return;}const date=String(activity.started_at).slice(0,10),{workouts}=await api("/api/athlete/workouts?view=matchable&date="+encodeURIComponent(date));if(!workouts.length){toast("Não há treino liberado nesse mesmo dia para associar.",true);return;}const assignedTrainerNames=[...new Set(workouts.map(w=>w.trainer_name).filter(Boolean))];modal("Associar atividade","Escolha o treino prescrito para o mesmo dia. "+(assignedTrainerNames.length===1?"A associação registra a conclusão para "+assignedTrainerNames[0]+".":"A associação registra a conclusão para o treinador responsável pelo treino."),'<form class="modal-form" id="activity-link-form"><div class="modal-field"><label for="activity-link-workout">Treino do dia</label><select id="activity-link-workout" required>'+workouts.map(w=>'<option value="'+esc(w.id)+'">'+esc(w.title)+' · '+fmt(w.workout_date)+' · '+esc(w.modality)+(w.trainer_name?' · '+esc(w.trainer_name):'')+'</option>').join("")+'</select></div><div class="modal-actions"><button type="button" class="secondary-button" id="cancel-modal">Cancelar</button><button class="primary-button">Associar e concluir treino</button></div></form>');$("#cancel-modal").onclick=closeModal;$("#activity-link-form").onsubmit=async e=>{e.preventDefault();const b=e.submitter;b.disabled=true;try{await api("/api/athlete/integrations",{method:"POST",body:JSON.stringify({action:"link-activity",provider:"strava",activityId,workoutId:$("#activity-link-workout").value})});closeModal();toast("Atividade associada e treino concluído.");navigate("integrations");}catch(err){toast(err.message,true);b.disabled=false;}};}
const trainingLevels = { beginner: "Iniciante", intermediate: "Intermediário", advanced: "Avançado" };
const rosterCaption = person => person.training_group || (person.profile_shared ? "Resumo compartilhado" : "Visibilidade limitada");

async function teamPage(box) {
  const route = location.hash;
  const saved = viewParams();
  box.innerHTML = '<p class="roster-loading" role="status">Carregando carteira de atletas…</p>';
  const assessmentId = saved.get("assessmentId") || activeAssessmentId || "";
  const data = await api("/api/trainer/athletes?view=roster" + (assessmentId ? "&assessmentId=" + encodeURIComponent(assessmentId) : ""));
  if (location.hash !== route) return;
  const invitations = data.invitations || [], athletes = data.athletes || [], coaches = data.coaches || [];
  if (data.assessments?.length > 1) activeAssessmentId = data.assessment.id;
  const inviteRows = invitations.map(invite => ({...invite,id:invite.id,name:invite.email,status:"invitation_pending",
    trainer_name:invite.trainer_name,training_group:"Convite pendente",can_manage_invitation:invite.trainer_id===user.id,is_invitation:true}));
  const allRows = [...athletes,...inviteRows];
  const options = (items,value,label) => '<option value="">'+label+'</option>' + items.map(item =>
    '<option value="'+esc(value(item))+'">'+esc(item.name)+'</option>').join("");
  const selectedView = "cards";
  const coachPicker = data.assessments?.length > 1 ? '<label for="roster-assessment">Assessoria<select class="filter-select" id="roster-assessment">'+
    data.assessments.map(item=>'<option value="'+esc(item.id)+'" '+(item.id===data.assessment.id?"selected":"")+'>'+esc(item.name)+'</option>').join("")+'</select></label>' : '';
  box.innerHTML = '<div class="roster-page">' + panelBack("#dashboard", "Voltar ao painel") +
    panelHeading("ASSESSORIA · ATLETAS", "Conheça sua turma.", "Localize atletas, confira os vínculos com turmas e treinadores e abra os perfis autorizados.",
      '<button class="primary-button" id="add-athlete">＋ Convidar atleta</button>') + panelQuickNav("athletes") +
    (!data.emailConfigured ? '<div class="integration-notice">O envio de e-mail não está configurado. Você poderá copiar o link do convite.</div>' : '') +
    '<div class="roster-summary" id="roster-summary" aria-live="polite"></div>'+
    '<div class="filter-bar roster-filters">'+coachPicker+
      '<label for="athlete-search">Buscar por nome ou e-mail<input class="search-input" id="athlete-search" type="search" autocomplete="off"></label>'+
      '<label for="athlete-group">Turma<select class="filter-select" id="athlete-group">'+options([...new Set(athletes.map(person=>person.training_group).filter(Boolean))].sort().map(name=>({name})),item=>item.name,"Todas as turmas")+'</select></label>'+
      '<label for="athlete-coach">Treinador responsável<select class="filter-select" id="athlete-coach">'+options(coaches,item=>item.id,"Todos os treinadores")+'</select></label>'+
      '<label for="athlete-status">Situação<select class="filter-select" id="athlete-status"><option value="">Todas</option><option value="active">Vínculo ativo</option><option value="pending">Vínculo pendente</option><option value="invitation_pending">Convite aguardando aceite</option><option value="inactive">Vínculo inativo</option></select></label></div>'+
    '<nav class="roster-view-tabs" aria-label="Visualização da carteira">'+
      '<button type="button" data-roster-view="cards" aria-pressed="true">2 · Cards de perfil</button></nav>'+
    '<section class="roster-mode" id="athlete-grid" aria-live="polite"></section></div>';
  const search = $("#athlete-search", box), group = $("#athlete-group", box), coach = $("#athlete-coach", box), status = $("#athlete-status", box), grid = $("#athlete-grid", box), summary = $("#roster-summary", box);
  search.value = saved.get("q") || ""; group.value=saved.get("group")||""; coach.value=saved.get("coach")||""; status.value=saved.get("status")||"";
  if($("#roster-assessment",box)) $("#roster-assessment",box).onchange=event=>{
    const next=new URLSearchParams(saved);next.set("assessmentId",event.target.value);navigate("athletes?"+next.toString());
  };
  const profilePath = person => {
    const context = new URLSearchParams();
    for(const [key,value] of [["q",search.value.trim()],["group",group.value],["coach",coach.value],["status",status.value],["view",selectedView],["assessmentId",data.assessment.id]]) if(value)context.set(key,value);
    return panelLink("athlete-profile",{id:person.id,assessmentId:data.assessment.id,back:"athletes?"+context.toString()});
  };
  const personStatus = person => ({active:"Vínculo ativo",pending:"Vínculo pendente",inactive:"Vínculo inativo",invitation_pending:"Convite aguardando aceite"})[person.status]||"Situação não informada";
  const statusPill = person => '<span class="status-pill '+(person.status==="active"?"released":person.status==="invitation_pending"||person.status==="pending"?"pending":"missed")+'">'+personStatus(person)+'</span>';
  const profileAction = (person,label="Abrir perfil") => person.status==="active"
    ? '<a class="secondary-button roster-open-profile" href="'+esc(profilePath(person))+'">'+label+'</a>'
    : person.is_invitation&&person.can_manage_invitation?'<span class="roster-invite-actions" data-invite="'+esc(person.id)+'"><button class="text-action" data-action="resend">Reenviar</button><button class="text-action" data-action="edit">Editar</button></span>':'';
  function draw() {
    const q = search.value.trim().toLocaleLowerCase("pt-BR");
    const rows = allRows.filter(person => (!status.value || person.status===status.value) &&
      (!group.value || person.training_group===group.value) && (!coach.value || person.trainer_id===coach.value) &&
      (!q || (person.name||"").toLocaleLowerCase("pt-BR").includes(q) || (person.email||"").toLocaleLowerCase("pt-BR").includes(q)));
    const params = new URLSearchParams();
    if (q) params.set("q",search.value.trim()); if(group.value)params.set("group",group.value);
    if(coach.value)params.set("coach",coach.value);if(status.value)params.set("status",status.value);
    if(selectedView!=="table")params.set("view",selectedView);if(data.assessment.id)params.set("assessmentId",data.assessment.id);
    const rosterRoute = panelLink("athletes", params);
    history.replaceState(null, "", rosterRoute);
    summary.innerHTML='<span><strong>'+athletes.filter(item=>item.status==="active").length+'</strong> atletas ativos</span><span><strong>'+new Set(athletes.filter(item=>item.training_group).map(item=>item.training_group)).size+'</strong> turmas compartilhadas</span><span><strong>'+invitations.length+'</strong> convites pendentes</span><span>'+rows.length+' resultados</span>';
    const noResults=panelEmpty(q||group.value||coach.value||status.value?"Nenhum resultado encontrado":"Nenhum atleta nesta carteira",
      q||group.value||coach.value||status.value?"Ajuste a busca ou os filtros para ampliar a consulta.":"Convide um atleta ou confira a assessoria selecionada.");
    const cards=()=>'<h2 class="roster-section-title">Cards de perfil</h2><div class="roster-card-grid">'+rows.map(person=>'<article class="surface-card roster-athlete-card"><div class="roster-athlete-identity">'+panelAvatar(person)+'<div><h3>'+esc(person.name)+'</h3><p>'+esc(person.training_group||"Turma não compartilhada")+' · '+esc(person.trainer_name||"Treinador não definido")+'</p></div></div><div class="roster-card-footer">'+statusPill(person)+profileAction(person,"Perfil")+'</div></article>').join("")+'</div>';
    grid.innerHTML=rows.length?cards():noResults;
    $$('.roster-invite-actions button',box).forEach(button=>button.onclick=()=>{const invite=invitations.find(item=>item.id===button.parentElement.dataset.invite);if(invite)openAthlete(invite,button.dataset.action);});
  }
  search.oninput = draw;group.onchange=draw;coach.onchange=draw;status.onchange=draw;
  $("#add-athlete", box).onclick = () => openAthlete();
  draw();
}

function editAthleteLevel(person, saved) {
  modal("Nível de treino", person.name, '<form class="modal-form" id="athlete-level-form"><div class="modal-field">' +
    '<label for="athlete-level">Nível atribuído pelo treinador</label><select id="athlete-level"><option value="">Não informado</option>' +
    Object.entries(trainingLevels).map(([id,label]) => '<option value="' + id + '"' + (id === person.training_level ? " selected" : "") +
      '>' + label + '</option>').join("") + '</select></div><div class="modal-actions">' +
    '<button type="button" class="secondary-button" id="cancel-modal">Cancelar</button><button class="primary-button">Salvar nível</button></div></form>');
  $("#cancel-modal").onclick = closeModal;
  $("#athlete-level-form").onsubmit = async event => {
    event.preventDefault();
    event.submitter.disabled = true;
    try {
      await api("/api/trainer/athlete-level", { method: "PATCH", body: JSON.stringify({ id: person.id, trainingLevel: $("#athlete-level").value || null }) });
      closeModal();
      toast("Nível de treino atualizado.");
      saved();
    } catch (error) {
      toast(error.message, true);
      event.submitter.disabled = false;
    }
  };
}

async function administrationPage(box){
 const query=activeAssessmentId?"?assessmentId="+encodeURIComponent(activeAssessmentId):"";
 const d=await api("/api/trainer/administration"+query);
 activeAssessmentId=d.assessment.id;
 const owner=d.isOwner,roster=d.trainers;
 const assessmentPicker=d.assessments.length>1?'<label class="assessment-picker-label" for="assessment-switcher">Assessoria</label><select class="filter-select" id="assessment-switcher">'+d.assessments.map(a=>'<option value="'+esc(a.id)+'" '+(a.id===d.assessment.id?"selected":"")+'>'+esc(a.name)+'</option>').join("")+'</select>':"";
 const assessmentDetails='<div class="settings-list"><div class="settings-row"><b>Nome</b><span>'+esc(d.assessment.name)+'</span></div><div class="settings-row"><b>Especialidade</b><span>'+esc(d.assessment.specialty||"Não informada")+'</span></div><p class="admin-description">'+esc(d.assessment.description||"Sem apresentação cadastrada.")+'</p></div>';
 const editAssessment=owner?'<button class="secondary-button" id="edit-assessment" type="button">Editar dados</button>':'<p class="provider-note">Somente o responsável pode editar estes dados.</p>';
 const trainerCards=roster.map(t=>'<article class="admin-trainer-card '+(t.status==="inactive"?"is-inactive":"")+'"><div class="admin-trainer-head"><div class="avatar">'+initials(t.name)+'</div><div class="admin-trainer-identity"><b>'+esc(t.name)+(t.id===user.id?' <small>Você</small>':"")+'</b><span>'+esc(t.email)+'</span></div><span class="status-pill '+(t.status==="active"?"released":"missed")+'">'+(t.member_role==="owner"?"Responsável":t.status==="active"?"Ativo":"Inativo")+'</span>'+(owner&&t.member_role!=="owner"?'<button class="text-action member-toggle" data-id="'+esc(t.id)+'" data-status="'+(t.status==="active"?"inactive":"active")+'">'+(t.status==="active"?"Desativar":"Reativar")+'</button>':"")+'</div><div class="admin-athlete-summary"><b>'+t.athletes.filter(a=>a.status==="active").length+'</b> atletas ativos</div>'+(t.athletes.length?'<div class="admin-athletes">'+t.athletes.map(a=>'<div class="admin-athlete-row"><span class="avatar">'+initials(a.name)+'</span><span><b>'+esc(a.name)+'</b><small>'+esc(a.email)+'</small></span><small>'+(a.completed||0)+' concluídos'+(a.next_workout?' · próximo '+fmt(a.next_workout):"")+'</small></div>').join("")+'</div>':t.status==="inactive"?'<div class="admin-empty">Vínculo inativo. Os registros históricos permanecem salvos.</div>':'<div class="admin-empty">Este treinador ainda não vinculou atletas.</div>')+'</article>').join("");
 const assessmentForm='<form id="assessment-form" class="modal-form"><div class="modal-field"><label for="assessment-name">Nome da assessoria</label><input id="assessment-name" maxlength="120" required value="'+esc(d.assessment.name)+'"></div><div class="modal-field"><label for="assessment-specialty">Especialidade</label><input id="assessment-specialty" maxlength="120" value="'+esc(d.assessment.specialty)+'" placeholder="Ex.: Corrida e triatlo"></div><div class="modal-field"><label for="assessment-description">Apresentação</label><textarea id="assessment-description" maxlength="2000" placeholder="Descreva a proposta da sua assessoria">'+esc(d.assessment.description)+'</textarea></div><div class="modal-actions"><button type="button" class="secondary-button" id="cancel-modal">Cancelar</button><button class="primary-button" id="save-assessment">Salvar dados</button></div></form>';
 box.innerHTML=heading("Gestão da assessoria","Gerencie os dados da assessoria, os treinadores e a distribuição dos atletas.",owner?'<div class="admin-head-actions">'+assessmentPicker+'<button class="primary-button" id="add-trainer">＋ Adicionar treinador</button></div>':assessmentPicker)+
  '<div class="stats-grid admin-stats">'+stat("Treinadores ativos",d.stats.trainers,"♧","Responsável e equipe")+stat("Atletas ativos",d.stats.athletes,"↗","Acompanhados pela equipe")+stat("Treinos pendentes",d.stats.workouts,"▤","Planejados ou liberados")+stat("Feedbacks novos",d.stats.pendingFeedback,"◌","Aguardando leitura")+'</div>'+
  '<div class="admin-layout"><section class="surface-card admin-profile"><div class="surface-head"><div><h2>Perfil da assessoria</h2><p>Informações exibidas para organizar sua operação.</p></div></div>'+assessmentDetails+editAssessment+'</section><section class="surface-card admin-team"><div class="surface-head"><div><h2>Treinadores e atletas</h2><p>Cada treinador acompanha seus próprios atletas.</p></div><span class="week-title">'+roster.length+' treinadores</span></div><div class="admin-trainer-list">'+(trainerCards||'<div class="empty-state"><strong>Nenhum treinador cadastrado</strong>Adicione treinadores para formar sua equipe.</div>')+'</div></section></div>';
 if(d.assessments.length>1){$("#assessment-switcher").onchange=()=>{activeAssessmentId=$("#assessment-switcher").value;navigate("administration");};}
 if(owner){
  $("#add-trainer").onclick=()=>openTrainer(d.assessment.id);
  $("#edit-assessment").onclick=()=>{modal("Editar dados da assessoria","Atualize as informações que identificam sua equipe.",assessmentForm);$("#cancel-modal").onclick=closeModal;$("#assessment-form").onsubmit=async e=>{e.preventDefault();const button=$("#save-assessment");button.disabled=true;try{await api("/api/trainer/administration",{method:"PATCH",body:JSON.stringify({action:"update-assessment",assessmentId:d.assessment.id,name:$("#assessment-name").value,specialty:$("#assessment-specialty").value,description:$("#assessment-description").value})});closeModal();toast("Dados da assessoria salvos.");navigate("administration");}catch(err){toast(err.message,true);button.disabled=false;}};};
 }
 $$(".member-toggle",box).forEach(button=>button.onclick=async()=>{button.disabled=true;try{await api("/api/trainer/administration",{method:"PATCH",body:JSON.stringify({action:"set-trainer-status",assessmentId:d.assessment.id,trainerId:button.dataset.id,status:button.dataset.status})});toast(button.dataset.status==="active"?"Treinador reativado.":"Vínculo do treinador desativado.");navigate("administration");}catch(err){toast(err.message,true);button.disabled=false;}});
}
async function workoutsPage(box){const pair=await Promise.all([api("/api/trainer/athletes"),api("/api/trainer/plans")]);athletes=pair[0].athletes;const d=await api("/api/trainer/workouts?start="+iso(start));box.innerHTML=heading("Planos e treinos","Organize ciclos e prescreva sessões para seus atletas.",'<button class="primary-button" id="new-workout">＋ Novo treino</button>')+'<div class="tabs"><button class="tab-button active" data-tab="week">Treinos da semana</button><button class="tab-button" data-tab="plans">Ciclos ('+pair[1].plans.length+')</button></div><div id="workout-tab"></div>';
 const week=()=>{$("#workout-tab").innerHTML='<section class="surface-card"><div class="surface-head"><span class="week-title">'+fmt(iso(start))+' — '+fmt(iso(new Date(start.getTime()+6*86400000)))+'</span><div class="week-nav"><button id="prev-week">‹</button><button id="next-week">›</button></div></div><div class="upcoming-list">'+(d.workouts.map(w=>workoutRow(w)+(w.status==="planned"?'<button class="text-action release-button" data-id="'+w.id+'">Liberar</button>':"")).join("")||'<div class="empty-state"><strong>Nenhum treino nesta semana</strong>Prescreva uma sessão para montar a rotina.</div>')+'</div></section>';$("#prev-week").onclick=()=>{start.setDate(start.getDate()-7);navigate("workouts");};$("#next-week").onclick=()=>{start.setDate(start.getDate()+7);navigate("workouts");};$$(".release-button").forEach(b=>b.onclick=()=>release(b.dataset.id));};
 const plans=()=>{$("#workout-tab").innerHTML='<div class="surface-head"><span class="week-title">Ciclos e objetivos de treinamento</span><button class="secondary-button" id="new-plan">＋ Novo ciclo</button></div><div class="athlete-grid">'+(pair[1].plans.map(p=>'<article class="athlete-card"><div class="athlete-card-top"><div class="stat-icon">▤</div><div><h3>'+esc(p.title)+'</h3><p>'+esc(p.athlete_name)+' · Início '+fmt(p.start_date)+'</p></div><span class="status-pill '+p.status+'">'+(p.status==="released"?"Liberado":"Rascunho")+'</span></div><div class="athlete-metrics"><div><b>'+p.workout_count+'</b><small>Treinos vinculados</small></div></div></article>').join("")||'<div class="surface-card empty-state"><strong>Nenhum ciclo criado</strong>Organize o período de treinamento dos atletas.</div>')+'</div>';$("#new-plan").onclick=openPlan;};
 week();$$(".tab-button").forEach(b=>b.onclick=()=>{$$(".tab-button").forEach(x=>x.classList.toggle("active",x===b));b.dataset.tab==="week"?week():plans();});$("#new-workout").onclick=()=>openWorkout();}

async function feedbackPage(box) {
  const params = viewParams();
  const athleteId = params.get("athlete");
  const data = await api("/api/trainer/feedback" + (athleteId ? "?athlete=" + encodeURIComponent(athleteId) : ""));
  const feedback = data.feedback;
  $("#feedback-count").style.display = data.feedback.some(item => !item.coach_seen_at) ? "block" : "none";
  const profileParams = { id: athleteId, days: params.get("days") === "30" ? "30" : "7" };
  for (const key of ["from","q","status"]) if (params.get(key)) profileParams[key] = params.get(key);
  const back = athleteId ? panelBack(panelLink("athlete-profile", profileParams), "Voltar ao perfil do aluno") : "";
  const cards = feedback.map(item => '<article class="feedback-row"><div class="avatar">' + initials(item.athlete_name) +
    '</div><div><b>' + esc(item.athlete_name) + ' · ' + esc(item.title) + '</b><small>' + fmt(item.workout_date) +
    (item.effort != null ? " · esforço " + item.effort + "/10" : "") + '</small><p>' + esc(item.body) + '</p>' +
    (item.coach_reply ? '<div class="coach-reply"><b>Sua resposta</b><p>' + esc(item.coach_reply) + '</p><small>Atualizada em ' + fmt(item.coach_reply_at) + '</small></div>' : "") +
    '</div><div class="feedback-row-actions"><button class="secondary-button reply-feedback" data-id="' + esc(item.id) +
    '" data-athlete="' + esc(item.athlete_name) + '" data-title="' + esc(item.title) + '" data-date="' + esc(item.workout_date) +
    '" data-body="' + esc(item.body) + '" data-reply="' + esc(item.coach_reply || "") + '">' +
    (item.coach_reply ? "Editar resposta" : "Responder") + '</button>' + (!item.coach_seen_at ?
      '<button class="text-action seen-button" data-id="' + esc(item.id) + '">Marcar como lido</button>' : "") +
    '</div></article>').join("");
  box.innerHTML = back + heading(athleteId ? "Feedback do aluno" : "Feedbacks",
    athleteId ? "Acompanhe os relatos deste aluno e responda no treino correspondente." :
      "Acompanhe a percepção dos atletas e devolva orientação para a próxima sessão.") +
    '<section class="surface-card"><div class="surface-head"><h2>' + (athleteId ? "Relatos deste aluno" : "Comentários recentes") +
    '</h2><span class="week-title">' + feedback.filter(item => !item.coach_seen_at).length + ' sem leitura</span></div><div class="feedback-list">' +
    (cards || '<div class="empty-state"><div class="empty-icon">◌</div><strong>' +
      (athleteId ? "Este aluno ainda não enviou feedback" : "Seus feedbacks aparecem aqui") +
      '</strong><p>' + (athleteId ? "Quando o aluno enviar um relato em um treino atribuído, ele aparecerá aqui para resposta." :
        "Os comentários dos atletas ficam reunidos nesta página.") + '</p></div>') + '</div></section>';
  $$(".seen-button", box).forEach(button => button.onclick = async () => {
    try { await api("/api/trainer/feedback", { method:"POST", body:JSON.stringify({ id:button.dataset.id }) }); navigate("feedback"); }
    catch (error) { toast(error.message, true); }
  });
  $$(".reply-feedback", box).forEach(button => button.onclick = () => openCoachReply(button.dataset));
}
async function reportsPage(box){const d=await api("/api/trainer/overview");box.innerHTML=heading("Relatórios","Indicadores para acompanhar o ritmo da sua assessoria.")+'<div class="stats-grid">'+stat("Atletas ativos",d.stats.athletes,"♧","Dados da equipe")+stat("Treinos na semana",d.stats.upcoming,"▤","Planejados e liberados")+stat("Treinos concluídos",d.stats.completed,"✓","Últimos 7 dias")+stat("Distância registrada",Number(d.stats.km).toLocaleString("pt-BR")+" km","↗","Últimos 7 dias")+'</div><section class="surface-card"><div class="surface-head"><h2>Visão da equipe</h2><span class="week-title">Indicadores atuais</span></div><div class="settings-row"><b>Atletas vinculados</b><span>'+d.stats.athletes+'</span></div><div class="settings-row"><b>Treinos concluídos</b><span>'+d.stats.completed+'</span></div><div class="settings-row"><b>Distância registrada</b><span>'+Number(d.stats.km).toLocaleString("pt-BR")+' km</span></div></section>';}
async function settingsPage(box){const athlete=user.role==="atleta";box.innerHTML=heading("Configurações da conta","Gerencie seus dados de acesso e notificações deste dispositivo.")+'<section class="surface-card settings-list"><div class="surface-head"><h2>Meu perfil</h2></div><div class="settings-row"><b>Nome</b><span>'+esc(user.name)+'</span></div><div class="settings-row"><b>E-mail</b><span>'+esc(user.email)+'</span></div><div class="settings-row"><b>Tipo de conta</b><span>'+(athlete?"Atleta":"Treinador(a)")+'</span></div><div class="settings-actions"><button class="secondary-button" id="settings-reset-password" type="button">Enviar link para redefinir senha</button><small id="settings-reset-status" role="status" aria-live="polite"></small></div><hr><h2>Notificações neste dispositivo</h2><p id="push-status" role="status" aria-live="polite">Verificando suporte…</p><div class="settings-actions"><button class="secondary-button" id="push-enable" type="button">Ativar notificações</button><button class="secondary-button" id="push-disable" type="button">Desativar neste dispositivo</button></div><button class="secondary-button" id="settings-logout">Sair da conta</button></section>';
 $("#settings-logout").onclick=logout;
 $("#settings-reset-password").onclick=async event=>{const button=event.currentTarget,status=$("#settings-reset-status");button.disabled=true;status.textContent="Enviando solicitação…";try{const result=await api("/api/auth/password-reset-request",{method:"POST",body:JSON.stringify({})});status.textContent=result.message;}catch(error){status.textContent=error.message;}finally{button.disabled=false;}};
 const status=$("#push-status"),enable=$("#push-enable"),disable=$("#push-disable");let currentSubscription=null;
 try { const config=await api("/api/push-subscriptions");if(!("serviceWorker" in navigator)||!("PushManager" in window)||!("Notification" in window)){status.textContent="Este navegador não oferece notificações push para o app.";enable.disabled=true;disable.disabled=true;}else{const registration=await navigator.serviceWorker.ready;currentSubscription=await registration.pushManager.getSubscription();status.textContent=!config.configured?"A ativação aguarda configuração de notificações no servidor.":currentSubscription?"Notificações ativadas neste dispositivo.":"Notificações desativadas neste dispositivo.";enable.disabled=!config.configured;disable.disabled=!currentSubscription;}}catch(error){status.textContent=error.message;enable.disabled=true;disable.disabled=true;}
 enable.onclick=async()=>{enable.disabled=true;try{const config=await api("/api/push-subscriptions"),permission=await Notification.requestPermission();if(permission!=="granted")throw new Error("Permissão de notificações não concedida neste dispositivo.");const registration=await navigator.serviceWorker.ready,applicationServerKey=Uint8Array.from(atob(config.publicKey.replaceAll("-","+").replaceAll("_","/")+"=".repeat((4-config.publicKey.length%4)%4)),c=>c.charCodeAt(0));currentSubscription=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey});await api("/api/push-subscriptions",{method:"POST",body:JSON.stringify({subscription:currentSubscription.toJSON()})});status.textContent="Notificações ativadas neste dispositivo.";disable.disabled=false;}catch(error){status.textContent=error.message;}finally{enable.disabled=false;}};
 disable.onclick=async()=>{disable.disabled=true;try{if(currentSubscription){const endpoint=currentSubscription.endpoint;await currentSubscription.unsubscribe();await api("/api/push-subscriptions",{method:"DELETE",body:JSON.stringify({endpoint})});currentSubscription=null;}status.textContent="Notificações desativadas neste dispositivo.";enable.disabled=false;}catch(error){status.textContent=error.message;disable.disabled=false;}};
}
function modal(title,desc,form){$("#modal-root").innerHTML='<div class="modal-backdrop" id="backdrop"><section class="modal" role="dialog" aria-modal="true"><div class="modal-head"><div><h2>'+esc(title)+'</h2><p>'+esc(desc)+'</p></div><button class="modal-close" id="close-modal" aria-label="Fechar">×</button></div>'+form+'</section></div>';$("#close-modal").onclick=closeModal;$("#backdrop").onclick=e=>{if(e.target.id==="backdrop")closeModal();};}
function closeModal(){$("#modal-root").innerHTML="";}
function effortSelector(id) {
  const buttons = Array.from({length:10}, (_,index) =>
    `<button type="button" value="${index+1}" aria-pressed="false">${index+1}</button>`).join("");
  return `<fieldset class="effort-selector">
    <legend>Esforço percebido <span>(opcional)</span></legend>
    <input type="hidden" id="${id}">
    <div class="effort-options">${buttons}</div>
    <small hidden>Esforço registrado anteriormente: 0/10.</small>
  </fieldset>`;
}

function bindEffortSelector(input) {
  const group = input.closest(".effort-selector");
  const buttons = $$("button",group);
  function render() {
    for (const button of buttons) button.setAttribute("aria-pressed",String(button.value === input.value));
    $("small",group).hidden = input.value !== "0";
  }
  for (const button of buttons) {
    button.onclick = () => {
      input.value = input.value === button.value ? "" : button.value;
      render();
      input.dispatchEvent(new Event("input",{bubbles:true}));
    };
  }
  render();
}

function openCompletion(id,afterSave=()=>navigate("workouts"),current=null,options={}) {
  const key = "vetra:execution:" + user.id + ":" + id + (current ? ":revision:" + current.execution_revision : "");
  let draft;
  try { draft = JSON.parse(sessionStorage.getItem(key)); } catch {}
  const outcomes=options.outcomes||[{value:"completed",label:"Concluído"},{value:"partial",label:"Parcial"},{value:"missed",label:"Não realizado"}];
  const measures=options.measurements!==false;
  const canUseGarmin=measures&&!current&&!options.submit&&outcomes.some(option=>option.value==="completed");
  modal(options.title||(current ? "Corrigir registro" : "Registrar treino"),options.description||(current ? "A correção abre uma nova revisão para o treinador." : "Informe o resultado. Medidas, esforço e comentário são opcionais."+(options.trainerName?" O registro será encaminhado a "+options.trainerName+".":"")),
    '<form class="modal-form" id="completion-form">' +
    '<div class="modal-field"><label for="completed-outcome">Resultado</label><select id="completed-outcome">' +
    outcomes.map(option=>'<option value="'+esc(option.value)+'">'+esc(option.label)+'</option>').join("")+'</select></div>' +
    (canUseGarmin?'<div id="completion-garmin" class="modal-field"><button type="button" class="secondary-button" id="load-garmin">Usar atividade do Garmin</button>' +
      '<div id="garmin-picker" hidden><label for="garmin-activity">Atividade do Garmin Connect</label><select id="garmin-activity"></select></div>' +
      '<p id="garmin-status" role="status"></p></div>':'') +
    (measures?'<div id="completion-measures"><div class="modal-field"><label for="completed-duration">Duração real (minutos)</label>' +
    '<input id="completed-duration" inputmode="numeric" type="number" min="1" max="1440"></div>' +
    '<div class="modal-field"><label for="completed-distance">Distância realizada (km)</label>' +
    '<input id="completed-distance" inputmode="decimal" type="number" min="0" max="1000" step="any"></div></div>':'') +
    effortSelector("completed-effort") +
    '<div class="modal-field"><label for="completed-comment">'+esc(options.commentLabel||(options.trainerName?"Comentário para "+options.trainerName:"Comentário para o treinador"))+'</label>' +
    '<textarea id="completed-comment" maxlength="1200" rows="3"></textarea></div>' +
    '<p id="completion-message" role="status"></p>' +
    '<div class="modal-actions"><button type="button" class="secondary-button" id="cancel-modal">Cancelar</button>' +
    '<button class="primary-button">Salvar registro</button></div></form>');
  const form = $("#completion-form");
  const fields = {outcome:$("#completed-outcome"),...(measures?{durationMinutes:$("#completed-duration"),distanceKm:$("#completed-distance")}:{ }),effort:$("#completed-effort"),comment:$("#completed-comment")};
  const message = $("#completion-message");
  const garmin = canUseGarmin ? $("#garmin-activity") : null;
  let selectedGarminId=draft?.garminActivityId||"";
  const submissionId = draft?.submissionId || crypto.randomUUID();
  const original = current ? { outcome: current.execution_outcome || (current.status === "missed" ? "missed" : "completed"),
    durationMinutes: current.recorded_duration, distanceKm: current.recorded_distance,
    effort: current.effort, comment:current.athlete_comment } : null;
  const values = draft || original;
  if (values) {
    for (const [name,control] of Object.entries(fields)) if (values[name] != null) control.value = String(values[name]);
    if (draft) message.textContent = "Rascunho restaurado.";
  }
  bindEffortSelector(fields.effort);
  function adjustResult() {
    if(garmin) $("#completion-garmin").hidden = fields.outcome.value !== "completed";
    if(measures){
      const missed=fields.outcome.value==="missed";
      const imported=fields.outcome.value==="completed"&&Boolean(garmin?.value);
      $("#completion-measures").hidden=missed||imported;
      fields.durationMinutes.disabled=missed||imported;
      fields.distanceKm.disabled=missed||imported;
    }
  }
  function saveDraft() {
    const values = Object.fromEntries(Object.entries(fields).map(([name,field]) => [name,field.value]));
    const data = { ...values, submissionId, ...(fields.outcome.value==="completed"&&garmin?.value?{garminActivityId:garmin.value}:{}) };
    try { sessionStorage.setItem(key, JSON.stringify(data)); } catch {}
    return data;
  }
  if(garmin){
    const load=$("#load-garmin"), status=$("#garmin-status"), picker=$("#garmin-picker");
    load.onclick=async()=>{
      load.disabled=true;
      status.textContent="Consultando atividades do Garmin…";
      try{
        const {activities}=await api("/api/athlete/integrations/garmin?workoutId="+encodeURIComponent(id));
        if(!form.isConnected)return;
        garmin.replaceChildren(new Option("Registrar medidas manualmente",""),...activities.map(activity=>{
          const time=new Date(activity.started_at).toLocaleTimeString("pt-BR",{timeZone:"America/Sao_Paulo",hour:"2-digit",minute:"2-digit"});
          const metrics=[activity.duration_seconds>0?Math.max(1,Math.round(activity.duration_seconds/60))+" min":"",
            activity.distance_meters==null?"":(activity.distance_meters/1000).toLocaleString("pt-BR")+" km"].filter(Boolean);
          return new Option([activity.title||"Atividade Garmin",time,...metrics].join(" · "),activity.id);
        }));
        garmin.value=activities.some(activity=>activity.id===selectedGarminId)?selectedGarminId:"";
        picker.hidden=!activities.length;
        status.textContent=activities.length?"Escolha uma atividade do dia do treino.":"Nenhuma atividade Garmin disponível para este dia.";
        adjustResult();
      }catch(error){
        status.textContent=error.message;
      }finally{
        load.disabled=false;
      }
    };
    garmin.addEventListener("change",()=>{selectedGarminId=garmin.value;});
    if(selectedGarminId) load.click();
  }
  adjustResult();
  form.oninput = () => { adjustResult(); saveDraft(); };
  form.onchange = form.oninput;
  $("#cancel-modal").onclick = closeModal;
  form.onsubmit = async event => {
    event.preventDefault();
    const button = event.submitter;
    const payload = saveDraft();
    button.disabled = true;
    message.textContent = "Enviando registro…";
    try {
      const result = options.submit?await options.submit({...payload,id}):await api("/api/athlete/workouts", { method:"PATCH",body:JSON.stringify({ ...payload,id,action:current ? "correct" : "complete",revision:current?.execution_revision }) });
      try { sessionStorage.removeItem(key); } catch {}
      if (form.isConnected) closeModal();
      toast(options.successMessage||(result.replayed ? "Registro já recebido." : current ? "Correção enviada para revisão." : options.trainerName ? "Registro enviado a "+options.trainerName+"." : "Registro do treino recebido."));
      afterSave();
    } catch (error) {
      message.textContent = error.message + (error.status >= 500 || !error.status ? " O rascunho continua disponível." : "");
    } finally {
      button.disabled = false;
    }
  };
}

function openAthleteFeedback(workoutId,title,afterSave=()=>navigate("feedback"),trainerName=""){modal("Como foi seu treino?",title||"Conte a "+(trainerName||"seu treinador")+" como você se sentiu.",'<form class="modal-form" id="athlete-feedback-form">'+effortSelector("athlete-effort")+'<div class="modal-field"><label for="athlete-feedback-body">Seu comentário</label><textarea id="athlete-feedback-body" required minlength="3" maxlength="1200" placeholder="Como foi o treino? Alguma observação importante?"></textarea></div><div class="modal-actions"><button type="button" class="secondary-button" id="cancel-modal">Cancelar</button><button class="primary-button">Enviar feedback</button></div></form>');bindEffortSelector($("#athlete-effort"));$("#cancel-modal").onclick=closeModal;$("#athlete-feedback-form").onsubmit=async e=>{e.preventDefault();const b=e.submitter;b.disabled=true;try{await api("/api/athlete/feedback",{method:"POST",body:JSON.stringify({workoutId,effort:$("#athlete-effort").value,body:$("#athlete-feedback-body").value})});closeModal();toast("Feedback enviado a "+(trainerName||"seu treinador")+".");afterSave();}catch(err){toast(err.message,true);}finally{b.disabled=false;}};}
function openAthlete(invite = null, action = "create") {
  const deleting = action === "delete";
  const title = {create:"Convidar atleta",edit:"Editar convite",resend:"Reenviar convite",delete:"Excluir convite"}[action];
  const description = deleting ? "O link enviado para " + invite.email + " deixará de funcionar." :
    invite ? "O link anterior perderá a validade. O novo convite valerá por sete dias." :
    "Enviaremos um link seguro por e-mail ou você poderá compartilhá-lo diretamente.";
  const submitLabel = {create:"Gerar convite",edit:"Salvar e reenviar",resend:"Reenviar convite",delete:"Excluir convite"}[action];
  modal(title,description,`<form class="modal-form" id="athlete-form">
    ${deleting ? "" : `<div class="modal-field"><label for="athlete-email">E-mail do atleta</label>
      <input id="athlete-email" type="email" required maxlength="254" value="${esc(invite?.email)}"
        ${action === "resend" ? "readonly" : ""} placeholder="atleta@exemplo.com"></div>
      <p class="provider-note invite-email-note">O convite vence em sete dias. Os dados de saúde só serão compartilhados após o aceite do atleta.</p>`}
    <div class="modal-actions"><button type="button" class="secondary-button" id="cancel-modal">Cancelar</button>
    <button type="submit" class="primary-button">${submitLabel}</button></div></form>`);
  const form = $("#athlete-form");
  $("#cancel-modal").onclick = closeModal;
  $(deleting ? "#cancel-modal" : "#athlete-email").focus();
  form.onsubmit = async event => {
    event.preventDefault();
    const submit = $("button[type=submit]",form);
    if (submit.disabled) return;
    submit.disabled = true;
    try {
      const result = await api("/api/trainer/athletes", {
        method: deleting ? "DELETE" : invite ? "PATCH" : "POST",
        body: JSON.stringify({id:invite?.id, email:$("#athlete-email",form)?.value})
      });
      if (!form.isConnected) return;
      closeModal();
      await navigate("athletes");
      if (deleting) return toast("Convite excluído e link invalidado.");
      if (result.sent) return toast("Convite enviado por e-mail.");
      showInvitationLink(result);
    } catch (error) {
      toast(error.message,true);
    } finally {
      submit.disabled = false;
    }
  };
}

function showInvitationLink(result) {
  modal("Link de convite pronto","O envio automático de e-mail não está disponível. Compartilhe este link com o atleta para ele entrar na sua equipe.",'<form class="modal-form" id="share-invite-form"><div class="modal-field"><label for="invite-url">Link seguro · válido por sete dias</label><input id="invite-url" type="url" readonly value="'+esc(result.inviteUrl)+'"></div><div class="modal-actions"><button type="button" class="secondary-button" id="done-invite">Concluir</button><button type="button" class="primary-button" id="copy-invite">Copiar link</button></div></form>');$("#invite-url").onclick=e=>e.currentTarget.select();$("#done-invite").onclick=closeModal;$("#copy-invite").onclick=async()=>{try{await navigator.clipboard.writeText(result.inviteUrl);toast("Link copiado. Envie para o atleta.");}catch{$("#invite-url").focus();$("#invite-url").select();toast("Selecione e copie o link para compartilhar.",true);}};
}
function openTrainer(assessmentId){modal("Adicionar treinador","Vincule um treinador com conta já cadastrada na Vetra. Ele passará a fazer parte desta assessoria e poderá acompanhar seus próprios atletas.",'<form class="modal-form" id="trainer-form"><div class="modal-field"><label for="trainer-email">E-mail do treinador</label><input id="trainer-email" type="email" required placeholder="treinador@exemplo.com"></div><div class="modal-actions"><button type="button" class="secondary-button" id="cancel-modal">Cancelar</button><button class="primary-button">Adicionar à assessoria</button></div></form>');$("#cancel-modal").onclick=closeModal;$("#trainer-form").onsubmit=async e=>{e.preventDefault();const b=e.submitter;b.disabled=true;try{await api("/api/trainer/administration",{method:"POST",body:JSON.stringify({assessmentId,email:$("#trainer-email").value})});closeModal();toast("Treinador adicionado à assessoria.");navigate("administration");}catch(err){toast(err.message,true);}finally{b.disabled=false;}};}
function openWorkout(eligible = athletes.filter(person => person.status === "active"), selectedDate = iso(new Date())) {
  if (!eligible.length) {
    toast("Adicione primeiro um atleta à equipe.", true);
    navigate("athletes");
    return;
  }
  const options = eligible.map(person => '<option value="' + esc(person.id) + '">' + esc(person.name) + '</option>').join("");
  modal("Prescrever treino", "Crie uma sessão para um atleta vinculado à sua assessoria.", `<form class="modal-form" id="workout-form">
    <div class="prescription-selection">
    <div class="prescription-fields">
    <div class="modal-field">
      <label for="w-athlete">Atleta</label>
      <select id="w-athlete" name="athleteId" required>${options}</select>
    </div>
    <div class="detail-card">
      <div class="modal-field">
        <label for="w-date">Data</label>
        <input id="w-date" name="date" type="date" value="${esc(selectedDate)}" aria-describedby="workout-availability" required>
      </div>
      <div class="modal-field">
        <label for="w-mod">Modalidade</label>
        <select id="w-mod" name="modality"><option>Corrida</option><option>Ciclismo</option><option>Natação</option><option>Musculação</option><option>Outro</option></select>
      </div>
    </div>
    </div>
    <aside class="availability-check" id="workout-availability" aria-live="polite" tabindex="-1"></aside>
    </div>
    <div class="modal-field">
      <label for="w-title">Nome do treino</label>
      <input id="w-title" name="title" required maxlength="120" placeholder="Ex.: Corrida leve + educativos">
    </div>
    <div class="modal-field">
      <label for="w-prescription">Orientações</label>
      <textarea id="w-prescription" name="prescription" maxlength="2000" placeholder="Aquecimento, séries, ritmo e desaquecimento"></textarea>
    </div>
    <div class="detail-card">
      <div class="modal-field">
        <label for="w-duration">Duração (min)</label>
        <input id="w-duration" name="duration" type="number" min="1" max="1440">
      </div>
      <div class="modal-field">
        <label for="w-distance">Distância (km)</label>
        <input id="w-distance" name="distance" type="number" min="0.1" max="1000" step="0.1">
      </div>
    </div>
    <div class="modal-actions">
      <button type="button" class="secondary-button" id="cancel-modal">Cancelar</button>
      <button type="submit" class="primary-button">Salvar treino</button>
    </div>
  </form>`);

  const form = $("#workout-form");
  const save = $("button[type='submit']", form);
  const dateInput = $("#w-date", form), athleteInput = $("#w-athlete", form), availabilityPanel = $("#workout-availability", form);
  let confirmedDate = null;
  const daysFor = person => {
    try {
      const value = typeof person?.weekly_availability === "string" ? JSON.parse(person.weekly_availability) : person?.weekly_availability;
      return Array.isArray(value) ? value.filter(day => Number.isInteger(day) && day >= 1 && day <= 7) : [];
    } catch { return []; }
  };
  const updateAvailability = () => {
    const person = eligible.find(item => String(item.id) === athleteInput.value), days = daysFor(person), date = dateInput.value;
    confirmedDate = confirmedDate === date ? confirmedDate : null;
    const review = '<strong>Revisão antes de publicar</strong><p>' + esc(person?.name || "") +
      (date ? ' · ' + localDate(date).toLocaleDateString("pt-BR",{weekday:"long",day:"numeric",month:"long"}) : "") + '</p>';
    if (!days.length) {
      availabilityPanel.innerHTML = review + '<p>Disponibilidade não informada</p>';
      save.disabled = false;
      return;
    }
    const readableDays = days.slice().sort((a,b)=>a-b).map(day => trainingDays[day-1]);
    const summary = review + '<p><strong>Dias disponíveis:</strong> ' + esc(readableDays.join(" · ")) + '</p>';
    const selected = date ? localDate(date).getDay() || 7 : null;
    if (selected == null || days.includes(selected)) {
      availabilityPanel.innerHTML = summary + (date ? '<p class="availability-ok">Data compatível com a disponibilidade.</p>' : "");
      save.disabled = false;
      return;
    }
    const confirmed = confirmedDate === date;
    if (confirmed) {
      availabilityPanel.innerHTML = summary + '<p class="availability-ok">Data fora da disponibilidade confirmada para esta prescrição.</p>';
      save.disabled = false;
      return;
    }
    const message = '<div class="availability-conflict" role="alert"><strong>Conflito de disponibilidade</strong><p>' +
      'Esta data está fora dos dias indicados pelo atleta.</p>' +
      '<div class="availability-actions"><button type="button" class="secondary-button" id="availability-next-day">Trocar para o próximo dia disponível</button>' +
      '<button type="button" class="text-action" id="availability-confirm-date">Manter a data mesmo assim</button></div></div>';
    availabilityPanel.innerHTML = summary + message;
    save.disabled = true;
    $("#availability-next-day", availabilityPanel).onclick = () => {
      const next = localDate(date);
      for (let offset = 1; offset <= 7; offset++) {
        next.setDate(next.getDate() + 1);
        const nextIso = iso(next);
        if (days.includes(next.getDay() || 7)) { dateInput.value = nextIso; confirmedDate = null; updateAvailability(); dateInput.focus(); break; }
      }
    };
    $("#availability-confirm-date", availabilityPanel).onclick = () => { confirmedDate = date; updateAvailability(); availabilityPanel.focus(); };
  };
  athleteInput.onchange = () => { confirmedDate = null; updateAvailability(); };
  dateInput.onchange = () => { confirmedDate = null; updateAvailability(); };
  updateAvailability();
  $("#cancel-modal", form).onclick = closeModal;
  form.onsubmit = async event => {
    event.preventDefault();
    if (save.disabled) return;
    const route = location.hash;
    const payload = Object.fromEntries(new FormData(form));
    save.disabled = true;
    try {
      await api("/api/trainer/workouts", { method: "POST", body: JSON.stringify(payload) });
      if (form.isConnected) closeModal();
      toast("Treino salvo como rascunho.");
      if (location.hash === route) navigate(page);
    } catch (error) {
      if (form.isConnected) toast(error.message, true);
    } finally {
      save.disabled = false;
    }
  };
}
function openPlan(){if(!athletes.length){toast("Adicione primeiro um atleta à equipe.",true);return;}modal("Criar ciclo de treinamento","Defina o período e o objetivo principal.",'<form class="modal-form" id="plan-form"><div class="modal-field"><label>Atleta</label><select id="p-athlete">'+athletes.map(a=>'<option value="'+a.id+'">'+esc(a.name)+'</option>').join("")+'</select></div><div class="modal-field"><label>Título do ciclo</label><input id="p-title" required maxlength="120" placeholder="Ex.: Base para meia maratona"></div><div class="detail-card"><div class="modal-field"><label>Início</label><input id="p-start" type="date" value="'+iso(new Date())+'" required></div><div class="modal-field"><label>Fim</label><input id="p-end" type="date"></div></div><div class="modal-field"><label>Objetivo e observações</label><textarea id="p-notes" maxlength="2000"></textarea></div><div class="modal-actions"><button type="button" class="secondary-button" id="cancel-modal">Cancelar</button><button class="primary-button">Criar ciclo</button></div></form>');$("#cancel-modal").onclick=closeModal;$("#plan-form").onsubmit=async e=>{e.preventDefault();const b=e.submitter;b.disabled=true;try{await api("/api/trainer/plans",{method:"POST",body:JSON.stringify({athleteId:$("#p-athlete").value,title:$("#p-title").value,startDate:$("#p-start").value,endDate:$("#p-end").value,notes:$("#p-notes").value})});closeModal();toast("Ciclo criado.");navigate("workouts");}catch(err){toast(err.message,true);}finally{b.disabled=false;}};}
async function release(id){try{await api("/api/trainer/workouts",{method:"PATCH",body:JSON.stringify({id:id,action:"release"})});toast("Treino liberado para o atleta.");navigate("workouts");}catch(e){toast(e.message,true);}}
let logoutPending = false;
async function logout(event) {
  if (logoutPending) return;
  const button = event.currentTarget;
  logoutPending = true;
  button.setAttribute("aria-disabled", "true");
  try {
    await api("/api/auth/logout", { method: "POST", body: "{}" });
  } catch {
    toast("Não foi possível sair da conta. Tente novamente.", true);
    return;
  } finally {
    logoutPending = false;
    button.removeAttribute("aria-disabled");
  }

  user = null;
  clearInterval(notificationPoll);
  notificationPoll = null;
  setAccountMenuOpen(false);
  setSidebarOpen(false);
  closeModal();
  $("#page-content").replaceChildren();
  history.replaceState(null, "", location.pathname + location.search + "#login");
  auth("login", "Você saiu da sua conta.");
  $("#auth-feedback").classList.remove("error");
  $("#email").focus();
  loadProviders();
}
function setSidebarOpen(open){const side=$("#sidebar"),toggle=$("#mobile-menu");side.classList.toggle("open",open);toggle.setAttribute("aria-expanded",String(open));toggle.setAttribute("aria-label",open?"Fechar menu":"Abrir menu");$("#sidebar-backdrop").setAttribute("aria-hidden",String(!open));}
function prepareSidebar() {
  const icons = {
    dashboard:"M3 10l9-7 9 7v11h-6v-7H9v7H3z",
    administration:"M3 21h18M5 21V4h10v17m0-12h5v12M9 8h2m-2 4h2m-2 4h2",
    athletes:"M15 20v-2a5 5 0 00-5-5H7a5 5 0 00-5 5v2M8.5 3a4 4 0 100 8 4 4 0 100-8M16 4a4 4 0 010 7m1 3a5 5 0 015 5",
    workouts:"M2 9v6m3-9v12m14-12v12m3-9v6M5 12h14",
    calendar:"M3 5h18v16H3zM7 3v4m10-4v4M3 10h18M7 15h2m4 0h2",
    feedback:"M3 4h18v13H9l-6 4zM7 9h10m-10 4h6",
    reports:"M3 3v18h18M7 16l5-6 3 3 6-8",
    records:"M5 4h14v17H5zM9 3h6v3H9zM9 11h6m-6 5h6",
    coaches:"M12 3L2 8l10 5 10-5zM6 11v6q6 5 12 0v-6M22 8v8",
    integrations:"M10 14l4-4M8 11l-3 3a4 4 0 005 6l4-4M16 13l3-3a4 4 0 00-5-6l-4 4",
    assistant:"M12 3a9 9 0 100 18 9 9 0 000-18m-3 6h.01M15 9h.01M8 12h.01M12 12h.01M16 12h.01M9 15h.01M15 15h.01",
    profile:"M12 3a4 4 0 100 8 4 4 0 100-8M4 21v-2a6 6 0 016-6h4a6 6 0 016 6v2",
    settings:"M3 7h4m4 0h10M3 17h10m4 0h4M9 5a2 2 0 100 4 2 2 0 100-4M15 15a2 2 0 100 4 2 2 0 100-4",
    calculator:"M4 3h16v18H4zM8 7h8M8 11h2m4 0h2M8 15h2m4 0h2M8 19h2m4 0h2",
    "running-week":"M3 5h18v16H3zM7 3v4m10-4v4M3 10h18M7 15h2m4 0h2",
    conversations:"M21 11.5a8.4 8.4 0 01-.9 3.8 8.5 8.5 0 01-7.6 4.7 8.4 8.4 0 01-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 01-.9-3.8 8.5 8.5 0 014.7-7.6 8.4 8.4 0 013.8-.9h.5a8.5 8.5 0 018 8v.5z"
  };
  for (const button of $$("#sidebar .nav-item")) {
    const label = Array.from(button.childNodes).find(node => node.nodeType === Node.TEXT_NODE).textContent.trim();
    button.title = label;
    button.setAttribute("aria-label",label);
    $("span",button).innerHTML = `<svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[button.dataset.page]}"/></svg>`;
  }
  const toggle = $("#sidebar-toggle");
  if (toggle) {
    setDesktopMenu(false);
    toggle.onclick = () => setDesktopMenu(!$("#sidebar").classList.contains("expanded"));
  } else {
    $("#sidebar").classList.add("expanded");
  }
}
function setDesktopMenu(expanded) {
  const toggle = $("#sidebar-toggle");
  $("#sidebar").classList.toggle("expanded",expanded);
  toggle.setAttribute("aria-expanded",String(expanded));
  toggle.title = expanded ? "Recolher menu" : "Expandir menu";
  toggle.setAttribute("aria-label",toggle.title);
}
matchMedia("(max-width:820px)").addEventListener("change",()=>setSidebarOpen(false));
$("#sidebar").addEventListener("click", event => {
  if (event.target.closest("#close-sidebar")) {
    setSidebarOpen(false);
    $("#mobile-menu").focus();
    return;
  }
  const button = event.target.closest(".nav-item[data-page]");
  if (button) navigate(button.dataset.page);
});
$("#mobile-menu").onclick=()=>setSidebarOpen(!$("#sidebar").classList.contains("open"));$("#sidebar-backdrop").onclick=()=>{setSidebarOpen(false);$("#mobile-menu").focus();};
$("#notifications-button").onclick=async()=>{const button=$("#notifications-button"),popover=$("#notification-popover"),open=button.getAttribute("aria-expanded")==="true";button.setAttribute("aria-expanded",String(!open));popover.hidden=open;if(!open)await refreshNotificationBell();};
document.addEventListener("click",async e=>{
 if (!$("#account-menu").contains(e.target)) setAccountMenuOpen(false);
 const routeLink = e.target.closest('a[href^="#"]');
 if (user && routeLink?.hash === location.hash && !e.defaultPrevented && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey) {
   const destination = routeLink.hash.slice(1);
   if (isAppRoute(destination) && appPageName(destination) !== page) {
     e.preventDefault();
     navigate(destination);
     return;
   }
 }
 const item=e.target.closest(".notification-item");
 if(item){await openNotification(item);return;}
 const markAll=e.target.closest(".notification-read-all");
 if(markAll&&!markAll.disabled){try{
   const account = user;
   const hasReminder = $(".notification-item[data-notification-id='weekly-availability']");
   await api("/api/notifications",{method:"POST",body:JSON.stringify({action:"read-all"})});
   if (hasReminder && account.role === "atleta") setAvailabilityRead(account,true);
   await refreshNotificationBell();
   if(page==="notifications")await navigate(location.hash.slice(1));
 }catch(error){toast(error.message,true);}return;}
 if(e.target.closest(".notification-see-all")){$("#notification-popover").hidden=true;$("#notifications-button").setAttribute("aria-expanded","false");location.hash="notifications";return;}
 const filter=e.target.closest("[data-notification-filter]");
 if(filter){location.hash=panelLink("notifications",{filter:filter.dataset.notificationFilter});return;}
 if(e.target.closest(".notification-retry")){await refreshNotificationBell();return;}
 const more=e.target.closest(".notification-load-more");
 if(more){more.disabled=true;try{const data=await api("/api/notifications?limit=50&offset="+encodeURIComponent(more.dataset.offset)+"&filter="+encodeURIComponent(more.dataset.filter)),list=$(".notification-center .notification-items");list.insertAdjacentHTML("beforeend",notificationItemsMarkup(data.notifications||[]));if(data.hasMore)more.dataset.offset=String(data.nextOffset);else more.remove();}catch(error){toast(error.message,true);more.disabled=false;}return;}
 const menu=$("#notification-menu");
 if(menu&&!menu.contains(e.target)&&$("#notifications-button").getAttribute("aria-expanded")==="true"){$("#notification-popover").hidden=true;$("#notifications-button").setAttribute("aria-expanded","false");}
});
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!$("#account-popover").hidden){e.preventDefault();setAccountMenuOpen(false);$("#top-avatar").focus();return;}if(e.key==="Escape"&&$("#notification-popover")&&!$("#notification-popover").hidden){$("#notification-popover").hidden=true;$("#notifications-button").setAttribute("aria-expanded","false");$("#notifications-button").focus();return;}if(e.key==="Escape"&&$("#sidebar").classList.contains("open")){setSidebarOpen(false);$("#mobile-menu").focus();}});
function setAccountMenuOpen(open) {
  const trigger = $("#top-avatar");
  trigger.setAttribute("aria-expanded", String(open));
  $("#account-popover").hidden = !open;
  if (open) {
    $("#notification-popover").hidden = true;
    $("#notifications-button").setAttribute("aria-expanded", "false");
  }
}

$("#top-avatar").onclick = () => setAccountMenuOpen($("#account-popover").hidden);
$("#account-menu").addEventListener("focusout", event => {
  if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) {
    setAccountMenuOpen(false);
  }
});
$("#account-popover").addEventListener("click", event => {
  const link = event.target.closest("a");
  if (!link) return;
  $("#top-avatar").focus();
  setAccountMenuOpen(false);
  if (link.hash === location.hash) navigate(link.hash.slice(1));
});
$("#account-logout").onclick = logout;
$("#logout").onclick = logout;
function syncThemeButton(){const dark=document.documentElement.dataset.theme==="dark",button=$("#theme-toggle");button.setAttribute("aria-label",dark?"Ativar tema claro":"Ativar tema escuro");button.setAttribute("aria-pressed",String(dark));button.title=dark?"Tema claro":"Tema escuro";button.querySelector("span").textContent=dark?"☀":"◐";document.querySelector('meta[name="theme-color"]').content=dark?"#0C1B2A":"#F2F6FC";}
syncThemeButton();
$("#theme-toggle").addEventListener("click",()=>{const next=document.documentElement.dataset.theme==="dark"?"light":"dark";document.documentElement.dataset.theme=next;try{localStorage.setItem("vetra_theme",next);}catch{}syncThemeButton();});
window.addEventListener("hashchange", () => {
  if (user && !$("#coach-view").hidden) navigate(location.hash.slice(1), { replace: true });
});
async function initialize(){
 showStartupLoading();
 restoreOAuthPage();
 const providersReady = loadProviders();
 let msg=callbackMessage();
 const hashParams=new URLSearchParams(location.hash.slice(1));
 const resetToken=hashParams.get("redefinir-senha");
 if(resetToken){pendingPasswordResetToken=resetToken;history.replaceState(null,"",location.pathname+location.search);showAppView("reset");$("#password-reset-feedback").textContent="";$("#password-reset-submit").type="submit";$("#password-reset-submit").textContent="Redefinir senha";$("#reset-password").value="";$("#reset-password-confirm").value="";$("#reset-password").focus();return;}
 const activationToken=hashParams.get("confirmar-email");
 if(activationToken){
  history.replaceState(null,"",location.pathname+location.search);
  try{const verified=await api("/api/auth/verify-email",{method:"POST",body:JSON.stringify({token:activationToken})});showRegistrationProfile(verified.email);return;}
  catch(error){msg=error.message;}
 }else{
  try{const registration=await api("/api/auth/registration-profile");if(registration.profileRequired){showRegistrationProfile(registration.email);return;}}catch{}
 }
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
 let session;
 try {
   session = await api("/api/auth/me");
 } catch (error) {
   if (error.status !== 401) {
     showStartupError();
     return;
   }
 }
 user = session?.user || null;
 if (user) {
   await enter();
   return;
 }
 await providersReady;
 const requestedScreen=location.hash.slice(1);auth(pendingInvitation?(pendingInvitation.hasAccount?"login":"signup"):pendingSocialRegistration?"signup":requestedScreen==="login"||isAppRoute(requestedScreen)?"login":"signup",msg);
}
setupAuth();
$("#app-loading-retry").onclick = initialize;
initialize();
installPwa();

function openCoachReply(data,afterSave){const returnPage=page;modal("Responder ao atleta",esc(data.athlete)+" · "+esc(data.title)+" · "+fmt(data.date),'<div class="reply-context"><b>Relato do atleta</b><p>'+esc(data.body)+'</p></div><form class="modal-form" id="coach-reply-form"><div class="modal-field"><label for="coach-reply-body">Sua orientação</label><textarea id="coach-reply-body" required minlength="3" maxlength="1200" placeholder="Reconheça o relato e oriente a próxima sessão.">'+esc(data.reply||"")+'</textarea></div><small class="reply-hint">Esta resposta ficará visível para o atleta na área Feedbacks.</small><div class="modal-actions"><button type="button" class="secondary-button" id="cancel-modal">Cancelar</button><button class="primary-button">Enviar resposta</button></div></form>');$("#cancel-modal").onclick=closeModal;$("#coach-reply-form").onsubmit=async e=>{e.preventDefault();const b=e.submitter;b.disabled=true;try{await api("/api/trainer/feedback",{method:"POST",body:JSON.stringify({action:"reply",id:data.id,body:$("#coach-reply-body").value})});closeModal();toast("Orientação enviada ao atleta.");if(afterSave)afterSave();else navigate(returnPage);}catch(err){toast(err.message,true);b.disabled=false;}};}
function confirmRelease(data){modal("Liberar treino","Confirme a sessão de "+esc(data.athlete)+" para "+fmt(data.date)+". O atleta poderá ver e registrar este treino.",'<div class="release-confirmation"><b>'+esc(data.title)+'</b><small>Treino para '+esc(data.athlete)+' · '+fmt(data.date)+'</small></div><div class="modal-actions"><button type="button" class="secondary-button" id="cancel-modal">Voltar</button><button class="primary-button" id="confirm-release">Liberar treino</button></div>');$("#cancel-modal").onclick=closeModal;$("#confirm-release").onclick=async e=>{const b=e.currentTarget;b.disabled=true;try{await api("/api/trainer/workouts",{method:"PATCH",body:JSON.stringify({id:data.id,action:"release"})});closeModal();toast("Treino liberado para o atleta.");navigate("dashboard");}catch(err){toast(err.message,true);b.disabled=false;}};}
