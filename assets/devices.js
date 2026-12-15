async function athleteIntegrationsPage(box) {
  const providers = {
    strava: {
      name: "Strava", device: "App de atividades", service: "Strava",
      description: "Receba as atividades registradas na sua conta Strava.",
      steps: [
        ["Autorize o Strava", "Entre na sua conta e autorize a Vetra a acessar as atividades."],
        ["Confira a atividade no Strava", "Abra o app e confirme que a atividade aparece na sua conta."],
        ["Sincronize na Vetra", "Volte a esta tela e selecione Sincronizar dados."]
      ],

    },
    garmin: {
      name: "Garmin Connect", device: "Relógios Garmin", service: "Garmin Connect",
      description: "Receba as atividades do seu relógio pelo Garmin Connect.",
      steps: [
        ["Autorize o Garmin Connect", "Entre na sua conta Garmin e autorize a Vetra a receber atividades."],
        ["Sincronize o relógio com o Connect", "Abra o Garmin Connect e confirme que a atividade registrada no relógio aparece no app."],
        ["Confira os dados na Vetra", "Volte a esta tela e selecione Sincronizar dados para atualizar a lista."]
      ],

    },
    zepp: {
      name: "Zepp (Amazfit)", device: "Relógios Amazfit", service: "Zepp",
      description: "Consulte as atividades dos últimos 7 dias registradas pelo seu Amazfit.",
      steps: [
        ["Conecte o Zepp", "Entre na conta usada no celular e autorize a Vetra a receber atividades."],
        ["Sincronize o Amazfit", "Confira se a atividade do relógio já aparece no aplicativo Zepp."],
        ["Atualize a Vetra", "Selecione Sincronizar dados para solicitar as atividades de hoje e dos seis dias anteriores."]
      ],
    },
    polar: {
      name: "Polar Flow", device: "Relógios Polar", service: "Polar Flow",
      description: "Importe os exercícios gravados no relógio e sincronizados com o Polar Flow.",
      steps: [
        ["Conecte sua conta Polar", "Entre no Polar Flow e autorize a Vetra a ler seus exercícios."],
        ["Sincronize o relógio", "Confirme que o exercício aparece no Polar Flow."],
        ["Atualize a Vetra", "Selecione Sincronizar dados para importar os exercícios disponíveis."]
      ]
    }
  };
  function art(id) {
    return '<div class="device-art" aria-hidden="true">' + (id === "strava"
      ? '<span class="strava-app"></span>'
      : '<span class="device"><span class="device-screen">08:42<small>' +
        ({garmin:"GARMIN",zepp:"AMAZFIT",polar:"POLAR"}[id]) + "</small></span></span>") + "</div>";
  }

  const root = document.createElement("div");
  root.className = "watch-hub";
  box.replaceChildren(root);
  const params = new URLSearchParams(location.search);
  const callback = ["garmin","zepp","polar","integration"].find(key=>params.has(key));
  const id = callback ? (callback==="integration"?"strava":callback) : new URLSearchParams(location.hash.split("?")[1]).get("provider");
  const base = "/api/athlete/integrations";
  const endpoint = key => key==="strava"?base:base+"/"+key;
  const back = '<a class="back" href="#integrations">← Voltar à galeria</a>';
  let message = "";
  if(callback){
    history.replaceState(history.state,"",location.pathname+"#integrations?provider="+id);
    const result=params.get(callback);
    if(callback==="zepp"){
      message=({connected:"Conta Zepp conectada.",different:"Esta conta Zepp já possui outro vínculo.",cancelled:"Conexão cancelada.",invalid:"Autorização expirada. Conecte novamente.",session:"Entre novamente na Vetra."})[result]||
        (/^failed-[a-z0-9-]{1,30}$/.test(result) ? "A conexão com a Zepp falhou. Informe ao suporte o código ZEPP-"+result.slice(7).toUpperCase()+"." : "Não foi possível autorizar o Zepp. Tente novamente.");
    }else if(callback==="polar"){
      message=({connected:"Conta Polar conectada.",cancelled:"Autorização Polar cancelada.",
        origin:"Abra a integração Polar pelo endereço principal da Vetra.",
        invalid:"A autorização expirou. Inicie a conexão novamente.",
        different:"Esta conta Polar está vinculada a outro perfil, ou seu perfil já tem uma conta Polar.",
        session:"Entre na Vetra e inicie a conexão Polar novamente.",
        unavailable:"A conexão Polar ainda não está disponível.",
        "failed-token-invalid_grant":"A Polar recusou o código de autorização. Inicie uma nova conexão.",
        "failed-registration-http-403":"Confira os consentimentos obrigatórios no Polar Flow e tente conectar novamente."})[result]||
        (/^failed-(token|registration|storage)(?:-[a-z0-9_-]+)?$/.test(result)
          ? "A conexão Polar falhou. Informe ao suporte o código " + result.replace("failed-","POLAR-").toUpperCase() + "."
          : "A Polar não confirmou a conexão. Tente novamente.");
    }else message=({connected:"Conta conectada.",strava_connected:"Conta conectada.",cancelled:"Autorização cancelada.",invalid:"O retorno da Garmin expirou ou não corresponde ao pedido. Inicie a conexão novamente.","invalid-config":"A integração Garmin está incompleta na Vetra. Fale com o suporte.","invalid-origin":"O retorno veio por um endereço diferente do aprovado para a Vetra.","invalid-state-missing":"O navegador não devolveu o estado da autorização. Tente novamente pelo Chrome.","invalid-state-expired":"O estado OAuth não foi encontrado ou expirou. Inicie a conexão novamente e conclua sem demora.","invalid-athlete":"A conta Vetra que iniciou a conexão não está disponível como atleta.","failed-token":"A Garmin não confirmou a autorização. Tente conectar novamente.","failed-token-storage":"A Vetra recebeu a autorização, mas não conseguiu proteger as credenciais. Informe o código GARMIN-STORAGE ao suporte.","failed-token-network":"A Vetra não conseguiu alcançar a Garmin. Tente novamente em alguns minutos (GARMIN-NETWORK).","failed-token-response":"A Garmin retornou uma resposta de autorização incompleta (GARMIN-RESPONSE).","failed-token-invalid_client":"A Garmin recusou as credenciais do app. Confira a configuração do cliente Garmin.","failed-token-invalid_grant":"O código temporário expirou ou não corresponde à autorização. Inicie a conexão novamente pela Vetra.","failed-token-invalid_request":"A Garmin recusou os parâmetros do pedido. Verifique callback e PKCE do app.","failed-token-unauthorized_client":"O cliente Garmin não está autorizado para esse fluxo OAuth.","failed-permission-missing":"Atividades não consta nas permissões concedidas. Conecte novamente e permita compartilhar atividades com a Vetra. Se essa opção não aparecer, informe ao suporte.","failed-permission":"A permissão Atividades não foi confirmada pela Garmin.","failed-identity":"A Garmin não retornou a identificação da conta.","failed-save":"A conta Garmin já está associada a outra conexão ou não pôde ser salva.","failed-session":"A autorização foi salva, mas a sessão da Vetra não pôde ser restabelecida."})[result]||(/^failed-permission-(http-[0-9]{3}|network|format)$/.test(result)?"Falha ao consultar as permissões na Garmin. Código para suporte: GARMIN-PERM-"+result.slice("failed-permission-".length).toUpperCase()+".":/failed-token-/.test(result)?"Falha na troca do token ("+result.slice("failed-token-".length)+"). Informe esse código ao suporte.":"Não foi possível autorizar a conta. Tente novamente.");
  }
  const missing="Não informado";
  const pad=n=>String(n).padStart(2,"0");
  const clock=n=>Math.floor(n/60)+":"+pad(n%60);
  function fitDetails(fit){
    if(!fit)return "";
    const labels={avgHeartRate:"FC média (bpm)",maxHeartRate:"FC máxima (bpm)",minHeartRate:"FC mínima (bpm)",
      avgCadence:"Cadência média (ciclos/min)",maxCadence:"Cadência máxima (ciclos/min)",totalCalories:"Calorias (kcal)",
      totalAscent:"Subida (m)",totalDescent:"Descida (m)",avgPower:"Potência média (W)",maxPower:"Potência máxima (W)",
      totalElapsedTime:"Tempo decorrido (s)",totalCycles:"Ciclos",avgSpeed:"Velocidade média (m/s)",maxSpeed:"Velocidade máxima (m/s)",
      avgTemperature:"Temperatura média (°C)",avgStepLength:"Passo médio (mm)"};
    const metrics=Object.entries(labels).filter(([key])=>Number.isFinite(fit.session[key]))
      .map(([key,label])=>label+" · "+fit.session[key].toLocaleString("pt-BR"));
    const sources=Object.entries(fit.coverage).map(([group,fields])=>'<p>'+esc(group)+' ('+fit.counts[group]+') · '+
      Object.entries(fields).map(([name,count])=>esc(name)+' × '+count).join(", ")+'</p>').join("");
    return '<details style="grid-column:1/-1;overflow-wrap:anywhere"><summary>Dados do relógio</summary>'+
      metrics.map(v=>'<p>'+v+'</p>').join("")+(fit.truncated?"<p>Série parcial</p>":"")+
      '<details><summary>Campos FIT e amostras</summary>'+sources+'</details></details>';
  }
  function row(a,i){
    const m=a.distance_meters, s=a.duration_seconds;
    const distance=m==null?missing:(m/1000).toLocaleString("pt-BR",{minimumFractionDigits:2})+" km";
    const duration=s==null?missing:Math.floor(Math.round(s)/3600)+":"+pad(Math.floor(Math.round(s)/60)%60)+":"+pad(Math.round(s)%60);
    const pace=m>0&&s!=null?clock(Math.round(s*1000/m))+" /km":missing;
    const date=a.started_at&&Number.isFinite(Date.parse(a.started_at))?new Date(a.started_at).toLocaleDateString("pt-BR",{timeZone:id==="strava"?"UTC":"America/Sao_Paulo"}):missing;
    const link=["garmin","polar","zepp"].includes(id)?"":a.linked_workout_id||a.workout_id?"Treino associado":'<button class="link-activity" data-link="'+i+'">Associar a treino</button>';
    return '<li class="activity-row"><div><strong>'+esc(a.title||({running:"Corrida",cycling:"Ciclismo",swimming:"Natação",walking:"Caminhada"})[a.sport]||a.sport||missing)+'</strong><time>'+date+'</time>'+link+'</div><div class="activity-values">'+
      [distance,duration,pace].map((v,j)=>'<span><span class="metric-label">'+["Distância","Duração","Ritmo"][j]+' </span>'+v+'</span>').join("")+'</div>'+(id==="zepp"?fitDetails(a.fit):"")+'</li>';
  }
  const load=async key=>{
    const d=await api(endpoint(key));
    if(key==="strava")return {...d,connected:!!d.connection,configured:d.stravaConfigured,lastSyncAt:d.connection?.lastSyncAt};
    return d;
  };
  const pill=d=>'<span class="pill '+(d.connected&&!d.expired?"connected":"")+'">'+(d.failed?"Falha na consulta":d.expired?"Autorização expirada":d.connected?"✓ Conectado":"Não conectado")+'</span>';
  root.innerHTML='<p role="status">Carregando conexões…</p>';
  if(id==="apple-health")return appleWatchView(root);
  if(!Object.hasOwn(providers,id)){
    const cards=await Promise.all(Object.entries(providers).map(async ([key,p])=>{
      const d=await load(key).catch(()=>({failed:true}));
      const pending=key==="polar"&&d.configured===false;
      const status=pending?'<span class="pill">Em preparação</span>':pill(d);
      const action=pending?"Ver integração":d.failed?"Tentar novamente":d.connected?"Gerenciar sincronia":"Configurar conexão";
      return '<a class="provider provider-card '+key+'" href="#integrations?provider='+key+'">'+art(key)+'<div class="card-copy"><h3>'+p.name+'</h3><p>'+p.device+'</p>'+status+'</div><span class="card-action">'+action+' <span aria-hidden="true">→</span></span></a>';
    }));
    if(await applePilot()){
      const d=await api(appleBase+"status").catch(()=>({failed:true}));
      cards.push('<a class="provider provider-card" href="#integrations?provider=apple-health"><div class="device-art" aria-hidden="true"><span class="device"><span class="device-screen">08:42<small>WATCH</small></span></span></div><div class="card-copy"><h3>Apple Watch</h3><p>Saúde e Atalhos · Piloto</p>'+pill(d)+'</div><span class="card-action">'+(d.connected?"Gerenciar sincronia":"Configurar conexão")+' →</span></a>');
    }
    root.innerHTML='<header class="page-title"><p class="eyebrow">MEU ESPAÇO</p><h1>Relógios e apps</h1><p>Escolha a origem das suas atividades para conectar, sincronizar e conferir os últimos registros.</p></header><header class="variant-intro"><h2>Escolha seu relógio ou app</h2><p>Cada ícone abre a página de instruções e atividades daquela conexão.</p></header><div class="provider-grid">'+cards.join("")+'</div>';
    return;
  }
  const p=providers[id];
  let data;
  async function render(){
    try{data=await load(id);}
    catch{
      root.innerHTML=back+'<p role="alert">Não foi possível consultar '+p.name+'.</p><button class="secondary">Tentar novamente</button>';
      root.querySelector("button").onclick=()=>athleteIntegrationsPage(box);
      return;
    }
    const {connected,configured,expired,lastSyncAt}=data;
    const activities=connected&&!expired?(id==="zepp"?data.activities||[]:(data.activities||[]).slice(0,5)):[];
    const action=(key,text)=>'<button type="button" class="'+(key==="disconnect"?"secondary":"primary")+'" data-action="'+key+'">'+text+'</button>';
    const actions=(configured?(connected&&!expired?(id==="zepp"&&!data.fitEnabled?'<button class="primary" disabled aria-describedby="zepp-fit">Sincronizar dados</button>':action("sync","Sincronizar dados")):'<a class="primary" href="'+base+'/'+id+'?connect=1">'+(expired?"Renovar autorização":"Conectar "+p.service)+'</a>'):"")+
      (connected?action("disconnect","Desconectar"):"");
    const empty=expired?"Renove a autorização para consultar as atividades.":!connected?"Conecte sua conta para ver as atividades.":id==="strava"?"Nenhuma atividade encontrada. Confira o Strava e sincronize novamente.":id==="polar"?
      "Nenhum exercício importado. Sincronize um novo exercício no Polar Flow e atualize a Vetra.":"Aguardando atividades";
    root.innerHTML=back+'<header class="integration-hero panel provider '+id+'">'+art(id)+'<div class="detail-identity"><p class="eyebrow">INTEGRAÇÃO POR API</p><h1 tabindex="-1">'+p.name+'</h1><p>'+p.description+'</p></div><div class="actions">'+actions+'</div></header>'+
      '<div class="detail-grid"><section class="panel"><h2>Como sincronizar</h2><ol class="steps">'+p.steps.map(([t,c])=>'<li><div><strong>'+t+'</strong>'+c+'</div></li>').join("")+'</ol><div class="connection-state">'+pill(data)+'<span>Última atualização · '+(lastSyncAt?new Date(lastSyncAt).toLocaleString("pt-BR"):missing)+'</span></div>'+
      (!configured?'<p>Conexão indisponível no momento. Tente novamente mais tarde.</p>':"")+
      '<div role="status" class="notice">'+esc(message)+'</div>'+
      '</section><section class="panel"><h2>'+(id==="zepp"?"Atividades dos últimos 7 dias":"Últimas 5 atividades")+'</h2><p>Origem: '+p.name+'</p>'+
      (id==="zepp"&&connected&&!expired&&!data.fitEnabled?'<p id="zepp-fit">Sincronização indisponível. A Vetra precisa concluir a configuração para receber atividades do Zepp.</p>':"")+
      (activities.length?'<ul class="activity-list">'+activities.map(row).join("")+'</ul>':id==="zepp"&&connected&&!expired&&!data.fitEnabled?'':'<p>'+empty+'</p>')+'</section></div>';
    root.querySelector("h1").focus({preventScroll:true});
    for(const btn of root.querySelectorAll("[data-link]"))btn.onclick=()=>{
      const a=activities[btn.dataset.link];
      openActivityLink(a.id).catch(e=>toast(e.message,true));
    };
    for(const btn of root.querySelectorAll("[data-action]"))btn.onclick=async()=>{
      const action=btn.dataset.action;
      if(action==="disconnect"&&!confirm("Desconectar "+p.name+"? As atividades desta conexão sairão da lista. Os treinos registrados serão preservados."))return;
      const status=root.querySelector(".notice");
      const controls=root.querySelectorAll("button");
      controls.forEach(b=>b.disabled=true);
      status.textContent=action==="sync"?"Consultando atividades…":"Desconectando…";
      try{
        const result=await api(endpoint(id),{method:"POST",body:JSON.stringify({provider:id,action})});
        message=action==="disconnect"?"Conta desconectada.":result.pending?(id==="zepp"?"Solicitação recebida pelo Zepp. Aguardando atividades. Volte a esta tela em alguns minutos.":"Aguardando atividades"):"Consulta atualizada.";
        await render();
      }catch(e){
        if(e.status===409&&/autoriza/i.test(e.message)){
          message=e.message;
          await render();
          return;
        }
        controls.forEach(b=>b.disabled=false);
        status.textContent=e.message+" ";
        const retry=document.createElement("button");
        retry.className="secondary";
        retry.textContent="Tentar novamente";
        retry.onclick=()=>btn.click();
        status.append(retry);
        retry.focus();
      }
    };
  }
  await render();
}
