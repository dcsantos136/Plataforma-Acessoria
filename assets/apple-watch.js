const appleBase="/api/integrations/apple-health/";
let appleAvailable;
function applePilot(){
  return appleAvailable??=api(appleBase+"availability").then(d=>d.enabled===true).catch(()=>{appleAvailable=null;return false;});
}
const applePost=(action,body)=>api(appleBase+action,{method:"POST",body:JSON.stringify(body)});
const appleLink="#integrations?provider=apple-health";
const appleShortcut="shortcuts://run-shortcut?name="+encodeURIComponent("Vetra — Sincronizar Apple Watch");
const appleValue=(v,u)=>v==null?"Não informado":v.toLocaleString("pt-BR",{maximumFractionDigits:2})+" "+u;
function appleMeasurement(a){
  const pace=a.paceSecondsKm==null?"Não informado":Math.floor(a.paceSecondsKm/60)+":"+String(a.paceSecondsKm%60).padStart(2,"0")+" /km";
  return '<p>Distância · '+appleValue(a.distanceMeters,"m")+' · Duração · '+appleValue(a.durationSeconds==null?null:a.durationSeconds/60,"min")+'</p><p>Ritmo · '+pace+' · FC média · '+appleValue(a.averageHeartRate,"bpm")+'</p>';
}
const applePlan=p=>esc(p.title)+" · "+appleValue(p.minutes,"min")+" · "+appleValue(p.km,"km");
function appleHistory(d,editable=false){
  const weeks=Object.entries(d.weeks||{}).map(([date,w])=>'<p>Semana de '+date.split("-").reverse().join("/")+' · '+w.count+' corrida(s) · '+appleValue(w.meters,"m")+" · Ritmo "+appleValue(w.paceSecondsKm,"s/km")+'</p>').join("");
  return '<p>'+(d.connected?"Conectado":d.pending?"Pareamento pendente":d.expired?"Autorização expirada":"Desconectado")+' · '+d.total+' atividade(s) · Última sincronização · '+(d.lastSync?new Date(d.lastSync*1000).toLocaleString("pt-BR"):"Ainda não realizada")+'</p>'+
    (d.total?'<details><summary>Volume semanal das últimas 100 atividades</summary>'+weeks+'<p>Possíveis duplicatas ficam fora deste resumo. A consistência usa os registros de execução.</p></details>':'<p>Ainda não há corridas importadas.</p>')+
    d.activities.map(a=>'<details class="apple-run"><summary>'+new Date(a.startedAt).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"})+' · '+({running:"Corrida",indoorRunning:"Corrida interna",outdoorRunning:"Corrida externa"})[a.type]+' · '+appleValue(a.distanceMeters,"m")+'</summary>'+
    (a.duplicate?'<p>Possível duplicata de outra integração.</p>':'')+appleMeasurement(a)+
    '<p>FC máxima · '+appleValue(a.maxHeartRate,"bpm")+' · Energia ativa · '+appleValue(a.activeCalories,"kcal")+'</p><p>Cadência · '+appleValue(a.cadenceSpm,"passos/min")+' · Subida · '+appleValue(a.ascentMeters,"m")+' · Potência · '+appleValue(a.averagePowerWatts,"W")+'</p>'+
    (a.target?'<p>'+(a.target==="extra"?"Atividade extra":a.options.length?"Prescrito · "+applePlan(a.options[0]):"Associação histórica")+'</p>':editable?
      '<form data-run="'+esc(a.id)+'"><label>Associar sem concluir o treino<select required><option value="">Selecionar</option>'+a.options.map(p=>'<option value="'+esc(p.target)+'">'+(a.suggested?"Sugestão · ":"")+applePlan(p)+'</option>').join("")+'<option value="extra">Atividade extra</option></select></label> <button class="secondary" type="submit">Confirmar</button><p role="status"></p></form>':"")+'</details>').join("");
}
async function appleWatchView(root,notice="",code=""){
  const back='<a class="back" href="#integrations">← Voltar à galeria</a>';
  root.innerHTML=back+'<p role="status">Consultando Apple Watch…</p>';
  try{
    const d=await api(appleBase+"status");
    root.innerHTML=back+'<section class="panel"><p class="eyebrow">DISPOSITIVOS E INTEGRAÇÕES · PILOTO</p><h1 tabindex="-1">Apple Watch</h1><p>Importe corridas do Saúde no iPhone. O relógio não registra a conclusão de uma prescrição automaticamente.</p>'+
      '<p role="status" class="notice">'+esc(notice)+'</p>'+
      (code?'<p>Código pessoal de uso único · válido por 10 minutos</p><code>'+esc(code)+'</code>':'')+
      '<ol class="steps"><li><div><strong>Prepare o iPhone</strong>Use iOS 26 ou posterior. Instale <a href="https://apps.apple.com/br/app/actions/id1586435171">Actions</a> gratuitamente. Abra o app.</div></li>'+
      '<li><div><strong>Configure o atalho</strong>O link oficial do iCloud aguarda teste físico. <a href="/apple-watch.html">Veja como montar o atalho de teste</a>.</div></li>'+
      '<li><div><strong>Pareie com a Vetra</strong>Gere um código abaixo e digite-o no atalho. Permita a leitura dos exercícios desejados no Saúde.</div></li>'+
      '<li><div><strong>Sincronize</strong>Abra o atalho com o iPhone desbloqueado. Se a corrida ainda não chegou ao Saúde, repita depois. A janela padrão é de sete dias.</div></li>'+
      '<li><div><strong>Automação experimental</strong>Em Atalhos → Automação → Exercício do Apple Watch → Ao terminar, execute o atalho. Verifique o resultado nesta página.</div></li></ol>'+
      '<form id="apple-consent"><p><label><input type="checkbox" required> Autorizo a Vetra a guardar minhas corridas, origem, horários, distância, duração, FC, calorias, cadência, subida e potência disponíveis para acompanhamento esportivo até eu excluir os dados ou a conta. Sem publicidade ou IA externa. <a href="/privacidade.html#apple">Privacidade</a></label></p>'+
      '<p><label><input type="checkbox" name="share"> Compartilhar o histórico com meus treinadores com vínculo ativo, inclusive futuros, enquanto autorizado.</label></p>'+
      '<button class="secondary">'+(d.connected?"Substituir chave e rever permissões":"Conectar")+'</button></form>'+
      (d.connected?'<p>'+(d.sharing?"Compartilhamento ativo":"Histórico privado")+' · Substituir a chave exige novo pareamento.</p>':'')+
      '<div class="actions">'+(d.connected?'<a class="primary" href="'+appleShortcut+'">Sincronizar agora</a>':'')+'<button class="secondary" data-op="refresh">Atualizar histórico</button>'+
      (d.connected||d.pending||d.expired?'<button class="secondary" data-op="disconnect">Desconectar</button>':'')+(d.total?'<button class="secondary" data-op="delete">Excluir dados importados</button>':'')+'</div>'+
      '<p>Desconectar revoga o acesso e o compartilhamento. Excluir também apaga os dados importados. Remova o token do Keychain e as permissões no Saúde.</p></section>'+
      '<section class="panel"><h2>Histórico · Apple Watch</h2>'+appleHistory(d,true)+'</section>';
    root.querySelector("h1").focus();
    if(code){
      const node=root.querySelector("code");
      const clear=()=>{node.textContent="Código oculto. Gere outro se necessário.";};
      setTimeout(clear,600000);
      window.addEventListener("pagehide",clear,{once:true});
    }
    async function submit(op,body,el){
      const status=el.closest("[data-run]")?.querySelector("[role=status]")||root.querySelector("[role=status]");
      el.disabled=true;status.textContent="Salvando…";
      try{
        const res=await applePost(op,body);
        await appleWatchView(root,res.code?"Digite o código no atalho.":op==="match"?"Associação salva. Registre a execução separadamente.":"Alteração salva.",res.code);
      }catch(e){el.disabled=false;status.textContent=e.message+" Tente novamente.";}
    }
    root.querySelector("#apple-consent").onsubmit=e=>{
      e.preventDefault();
      if(d.connected&&!confirm("Revogar a chave atual e iniciar outro pareamento?"))return;
      submit(d.connected?"rotate":"connect",{consent:true,share:e.target.elements.share.checked},e.submitter||e.target.querySelector("button"));
    };
    for(const b of root.querySelectorAll("[data-op]"))b.onclick=()=>{
      const op=b.dataset.op;
      if(op==="refresh")return appleWatchView(root);
      if(confirm(op==="delete"?"Excluir definitivamente os dados importados do Apple Watch e desconectar?":"Revogar a conexão e o compartilhamento?"))submit(op,{confirm:true},b);
    };
    for(const form of root.querySelectorAll("[data-run]"))form.onsubmit=e=>{
      e.preventDefault();submit("match",{id:form.dataset.run,target:form.querySelector("select").value},form.querySelector("button"));
    };
  }catch(e){
    root.innerHTML=back+'<p role="alert">'+esc(e.message)+'</p><button class="secondary">Tentar novamente</button>';
    root.querySelector("button").onclick=()=>appleWatchView(root);
  }
}
async function applePageSection(box,which,athlete,route){
  if(!(athlete?["settings","workouts","reports","records"].includes(which):["dashboard","athlete-profile"].includes(which)))return;
  if(!await applePilot()||location.hash!==route)return;
  const el=document.createElement("section");
  el.className="surface-card";
  if(which==="dashboard"){
    try{
      const {athletes}=await api(appleBase+"roster");
      if(!athletes.length||location.hash!==route)return;
      el.innerHTML='<h2>Apple Watch · Atletas que compartilham</h2>'+athletes.map(a=>'<p><a href="#athlete-profile?id='+encodeURIComponent(a.id)+'">'+esc(a.name)+'</a> · '+(a.connected?"Conectado":"Reconectar")+' · '+(a.last_sync?new Date(a.last_sync*1000).toLocaleString("pt-BR"):"Aguardando dados")+'</p>').join("");
    }catch{return;}
  }else if(which==="settings"){
    el.innerHTML='<h2>Dispositivos e integrações</h2><a class="secondary-button" href="#integrations">Gerenciar relógios e apps</a>';
  }else{
    const id=viewParams().get("id");
    if(!athlete&&!id)return;
    try{
      const d=await api(appleBase+"status"+(athlete?"":"?athlete="+encodeURIComponent(id)));
      if(location.hash!==route||(!d.total&&!d.connected))return;
      el.innerHTML='<h2>Apple Watch</h2>'+appleHistory(d)+(athlete?'<a href="'+appleLink+'">Gerenciar e associar corridas</a>':'');
    }catch{return;}
  }
  box.append(el);
}
async function appleExecution(target,workout,prefix){
  const coach=user.role==="treinador(a)";
  const original=target.firstElementChild;
  if((coach&&!workout.athlete_id)||!await applePilot())return;
  const anchor=document.createElement("div");
  try{
    const d=await api(appleBase+"status"+(coach?"?athlete="+encodeURIComponent(workout.athlete_id):""));
    const a=d.activities.find(r=>r.target===prefix+workout.id);
    if(a&&target.isConnected&&target.firstElementChild===original){target.append(anchor);anchor.innerHTML='<h4>Apple Watch · atividade associada</h4>'+appleMeasurement(a);}
  }catch{anchor.remove();}
}
