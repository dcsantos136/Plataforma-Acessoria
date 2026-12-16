import {coachRequest, continueReply as coachReply, remember as coachMemory} from "./vito-coach-101.mjs";
import {continueReply, remember} from "./vito-conversation.mjs?v=105";
import { renderVeraMarkdown } from "./vera-markdown.mjs";
(() => {
  if (document.querySelector("#vetra-assistant-widget")) return;
  const conversations = [];
  let current = makeConversation();
  let busy = false, activeRequest;
  let expanded = false;
  let currentInsightId = "";
  const icon = (name) => ({
    vito: '<path d="M3 5L10 20L21 4M9 5L12 11L16 5"/>',
    shield: '<path d="M12 2L20 5V11Q20 18 12 22Q4 18 4 11V5Z"/>',
    more: '<path stroke-width="4" d="M4 12h.1M12 12h.1M20 12h.1"/>',
    chat: '<path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8A8.5 8.5 0 0 1 8.7 3.9a8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5Z"/><path d="M8 12h8M8 8h5"/>',
    history: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2M3 4v4h4"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    expand: '<path d="M8 3H5a2 2 0 0 0-2 2v3m13-5h3a2 2 0 0 1 2 2v3M3 16v3a2 2 0 0 0 2 2h3m13-5v3a2 2 0 0 1-2 2h-3"/>',
    shrink: '<path d="M8 3v5H3m13-5v5h5M3 16h5v5m13-5h-5v5"/>',
    close: '<path d="m18 6-12 12M6 6l12 12"/>',
    send: '<path d="M12 20V4M5 11l7-7 7 7"/>',
    trend: '<path d="m3 17 6-6 4 4 8-9"/><path d="M15 6h6v6"/>',
    calendar: '<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
    guide: '<circle cx="12" cy="12" r="10"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3m.1 4h.01"/>'
  }[name] || '');
  const svg = name => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icon(name)}</svg>`;
  function makeConversation() { return { id: `${Date.now()}-${Math.random()}`, title: "Nova conversa com Vito", messages: [] }; }

  const launcher = document.createElement("button");
  launcher.className = "vetra-chat-launcher";
  launcher.type = "button";
  launcher.setAttribute("aria-label", "Conversar com Vito");
  launcher.setAttribute("aria-expanded", "false");
  launcher.setAttribute("aria-controls", "vetra-assistant-widget");
  launcher.innerHTML = '<span class="vito-caption" aria-hidden="true">Vito</span>' + svg("vito");

  const widget = document.createElement("section");
  widget.className = "vetra-chat-widget";
  widget.id = "vetra-assistant-widget";
  widget.dataset.open = "false";
  widget.setAttribute("role", "dialog");
  widget.setAttribute("aria-label", "Vito, assistente de inteligência artificial da Vetra");
  widget.innerHTML = `
    <header class="vetra-chat-header"><button type="button" class="vetra-chat-avatar" data-action="about" aria-label="Sobre o Vito" title="Sobre o Vito">${svg("vito")}</button>
      <div class="vetra-chat-title"><strong>Vito</strong><small>IA da Vetra</small></div>
      <button type="button" data-action="data" hidden>${svg("shield")}<span>Dados</span></button>
      <button type="button" class="vetra-chat-icon" data-action="more" aria-label="Mais opções" aria-haspopup="dialog">${svg("more")}</button>
      <dialog class="vito-modal" data-options aria-label="Opções do Vito">
        <button type="button" data-dismiss>Voltar</button>
        <button class="vetra-chat-icon" type="button" data-action="history" aria-label="Ver conversas desta sessão" title="Conversas desta sessão">${svg("history")}Histórico</button>
        <button class="vetra-chat-icon" type="button" data-action="new" aria-label="Nova conversa com Vito" title="Nova conversa com Vito">${svg("plus")}Nova conversa</button>
        <button class="vetra-chat-icon" type="button" data-action="expand" aria-label="Expandir painel" title="Expandir painel">${svg("expand")}Expandir painel</button>
        <button class="vetra-chat-icon" type="button" data-action="close" aria-label="Fechar assistente" title="Fechar">${svg("close")}Fechar chat</button>
      </dialog>
      <dialog class="vito-modal" data-about aria-label="Sobre o Vito">
        <h3>Sobre o Vito</h3>
        <p>O Vito usa Gemma 4 na Cloudflare. Evite nomes e dados de saúde na pergunta. Confira as respostas com seu treinador.</p>
        <button type="button" data-dismiss>Entendi</button>
      </dialog>
      <dialog class="vito-modal" data-permissions aria-labelledby="vito-permission-title">
        <h3 id="vito-permission-title"></h3>
        <p>O Vito pode usar resumos de até <strong>90 dias de treinos</strong> e <strong>14 dias de agenda</strong> para responder a você e ao treinador vinculado e gerar análises diárias.</p>
        <details><summary>Como funciona</summary>O processamento ocorre no Cloudflare Workers AI. Treinos ligados a dispositivos e comentários ficam de fora. Você pode revogar o acesso em Dados quando quiser.</details>
        <p role="alert"></p>
        <button type="button" data-save></button>
        <button type="button" data-dismiss autofocus></button>
      </dialog>
    </header>
    <div class="vetra-chat-intro"><strong data-vera-greeting>Olá! Sou o Vito, assistente de IA da Vetra.</strong><p data-vera-intro>Posso orientar sobre corrida e os recursos da Vetra. Dados de treino só entram quando você autorizar.</p></div>
    <dialog class="vito-modal" data-trainer-context aria-labelledby="vito-coach-title">
      <h3 id="vito-coach-title">Dados do atleta</h3>
      <p data-context-coach-note id="vito-coach-note"></p>
      <label for="vetra-chat-athlete">Atleta autorizado</label>
      <select id="vetra-chat-athlete" data-context-athlete aria-describedby="vito-coach-note"></select>
      <button type="button" data-coach-confirm>Usar na próxima pergunta</button>
      <button type="button" data-dismiss>Cancelar</button>
    </dialog>
    <div class="vetra-chat-section" data-suggestions><p class="vetra-chat-section-label">Sugestões para começar</p>
      <div class="vetra-chat-cards">
        <button class="vetra-chat-card" type="button" data-prompt="Como funciona o acompanhamento na Vetra?">${svg("trend")}<span><strong>Acompanhamento</strong><small>Conheça o ciclo da Vetra.</small></span></button>
        <button class="vetra-chat-card" type="button" data-prompt="Como consulto minha agenda de treinos?">${svg("calendar")}<span><strong>Agenda de treinos</strong><small>Encontre a agenda no app.</small></span></button>
        <button class="vetra-chat-card" type="button" data-prompt="Como registro a execução de um treino?">${svg("guide")}<span><strong>Registro de treino</strong><small>Entenda como registrar.</small></span></button>
        <button class="vetra-chat-card" type="button" data-prompt="Como treinador e atleta trocam feedback?">${svg("chat")}<span><strong>Feedback</strong><small>Conheça as devolutivas.</small></span></button>
      </div>
    </div>
    <div class="vetra-chat-messages" role="log" aria-live="polite" aria-relevant="additions text"></div>
    <div class="vetra-chat-composer">
      <p class="vetra-chat-status" role="status" aria-atomic="true"></p>
      <form class="vetra-chat-input-wrap"><label class="vetra-chat-sr-only" for="vetra-chat-input">Escreva sua pergunta</label><textarea id="vetra-chat-input" class="vetra-chat-input" rows="1" maxlength="1200" placeholder="Pergunte ao Vito..." required></textarea><button class="vetra-chat-send" type="submit" aria-label="Enviar pergunta" disabled>${svg("send")}</button></form>
    </div>
    <div class="vetra-chat-history" hidden><strong>Conversas desta sessão</strong><div data-history-list></div></div>`;
  document.body.append(launcher, widget);
  const input = widget.querySelector(".vetra-chat-input");
  const send = widget.querySelector(".vetra-chat-send");
  const messages = widget.querySelector(".vetra-chat-messages");
  const status = widget.querySelector(".vetra-chat-status");
  const historyPanel = widget.querySelector(".vetra-chat-history");
  const suggestions = widget.querySelector("[data-suggestions]");
  const greeting = widget.querySelector("[data-vera-greeting]");
  const introText = widget.querySelector("[data-vera-intro]");
  const coachView = document.querySelector("#coach-view");
  const historyButton = widget.querySelector('[data-action="history"]');
  const focusInput = () => input.focus({ preventScroll: true });
  const dataButton = widget.querySelector('[data-action="data"]');
  const permissions = widget.querySelector("[data-permissions]");
  const options = widget.querySelector("[data-options]");
  const about = widget.querySelector("[data-about]");
  const saveConsent = permissions.querySelector("[data-save]");
  const dismiss = permissions.querySelector("[data-dismiss]");
  const permissionError = permissions.querySelector("[role=alert]");
  let pendingQuestion = null, saving = false, generation = 0;
  function updateDataButton() {
    const coach = contextSettings?.role === "treinador(a)";
    dataButton.hidden = !coach && !(contextSettings?.role === "atleta" && contextSettings.contextEnabled);
    dataButton.disabled = busy || saving || contextSettingsLoading;
    dataButton.querySelector("span").textContent = (coach ? confirmedAthlete : contextSettings?.contextConsent) ? "Dados ativos" : "Dados";
  }
  function reviewConsent(question = null) {
    if (contextSettings?.role !== "atleta" || dataButton.hidden || permissions.open || saving) return;
    const active = contextSettings.contextConsent;
    pendingQuestion = question;
    permissionError.textContent = "";
    permissions.querySelector("details").open = false;
    permissions.querySelector("h3").textContent = active ? "Acesso aos treinos ativo" : "Usar seus dados de treino?";
    saveConsent.textContent = active ? "Revogar acesso" : "Permitir acesso";
    dismiss.textContent = active ? "Manter acesso" : "Continuar sem dados";
    permissions.showModal();
  }
  function cancelConsent() {
    if (pendingQuestion) {
      current.messages.push({role:"assistant",text:"Não consultei seus dados. Posso responder perguntas gerais sobre corrida ou explicar como usar a Vetra."});
      drawMessages();
    }
    pendingQuestion = null;
    permissions.close();
  }
  permissions.addEventListener("cancel", event => {
    event.preventDefault();
    if (!saving) cancelConsent();
  });
  const trainerContextPanel = widget.querySelector("[data-trainer-context]");
  const contextAthlete = widget.querySelector("[data-context-athlete]");
  const coachConfirm = widget.querySelector("[data-coach-confirm]");
  let confirmedAthlete = "";
  const contextCoachNote = widget.querySelector("[data-context-coach-note]");
  let contextSettings = null;
  let requestedAthlete="", dayReference="";
  function isAuthorized(id) {
    return Boolean(id && contextSettings?.role === "treinador(a)" && contextSettings.contextEnabled
      && contextSettings.athletes?.some(athlete => String(athlete.id) === id));
  }
  function clearCoachSelection() {
    confirmedAthlete = "";
    contextAthlete.value = "";
    if (trainerContextPanel.open) trainerContextPanel.close();
    updateDataButton();
  }
  window.addEventListener("vetra:coach-reset", () => {
    if (!requestedAthlete && !trainerContextPanel.open && !confirmedAthlete && !current.messages.some(m=>m.executionPeriod || m.pendingExecution)) return;
    requestedAthlete = dayReference = "";
    close();
    resetSession();
  });
  let contextSettingsLoading = false;
  function currentPage() {
    const visibleDetail = document.querySelector("dialog.workout-details[open]");
    if (visibleDetail?.dataset.workoutId) return { key: "workout-detail", workoutId: visibleDetail.dataset.workoutId };
    const hash = location.hash.slice(1);
    const key = hash.split("?")[0].slice(0, 40);
    return { key, workoutId: "" };
  }
  function starterQuestions(role, page) {
    if (role === "treinador(a)" && page === "dashboard") return [
      { title: "Pendências", note: "Consultar registros e retornos.", prompt: "Como consulto os registros pendentes dos atletas?", icon: "guide" },
      { title: "Analisar execuções", note: "Consulte um atleta ou a equipe.", prompt: "Quero ver as execuções dos treinos dos últimos 7 dias.", icon: "trend" },
      { title: "Agenda", note: "Abrir a agenda semanal.", route: "calendar", icon: "calendar" },
    ];
    if (role === "atleta" && ["dashboard", "running-week"].includes(page)) return [
      { title: "Próximo treino", note: "Consultar a próxima sessão.", prompt: "Qual é meu próximo treino?", icon: "guide" },
      { title: "Minha semana", note: "Rever sessões registradas.", prompt: "Como foi minha semana?", icon: "trend" },
      { title: "Meus treinos", note: "Ver sessões publicadas.", prompt: "Qual a minha agenda da semana?", icon: "calendar" },
    ];
    if (page === "reports") return [
      { title: "Comparar períodos", note: "Verificar se há dados suficientes.", prompt: "Compare meus registros dos últimos 28 dias com os 28 dias anteriores.", icon: "trend" },
      { title: "Período analisado", note: "Entender a janela dos dados.", prompt: "Qual período e quais fontes estão disponíveis para minha evolução?", icon: "calendar" },
    ];
    if (page === "workout-detail") return [
      { title: "Detalhar o treino", note: "Ver objetivo e etapas registradas.", prompt: "Detalhe este treino e organize as etapas da prescrição.", icon: "guide" },
      { title: "Agenda", note: "Voltar à agenda de treinos.", route: "calendar", icon: "calendar" },
    ];
    if (page === "calculator") return [
      { title: "Zonas de corrida", note: "Entender estimativas e limites.", prompt: "Como interpretar as zonas estimadas na Calculadora?", icon: "trend" },
      { title: "Planejamento", note: "Conhecer o fluxo semanal.", prompt: "Como reviso e publico um planejamento semanal?", icon: "calendar" },
    ];
    if (page === "integrations") return [
      { title: "Sincronização", note: "Entender como chegam as atividades.", prompt: "Como sincronizo atividades do meu relógio com a Vetra?", icon: "guide" },
      { title: "Agenda", note: "Ver os treinos publicados.", route: "calendar", icon: "calendar" },
    ];
    return [
      { title: "Acompanhamento", note: "Conhecer o ciclo da Vetra.", prompt: "Como funciona o acompanhamento na Vetra?", icon: "trend" },
      { title: "Agenda de treinos", note: "Consultar os recursos de agenda.", prompt: "Como consulto a agenda de treinos?", icon: "calendar" },
      { title: "Registro de treino", note: "Entender como registrar uma sessão.", prompt: "Como registro a execução de um treino?", icon: "guide" },
    ];
  }
  function followUpQuestions(role, page) {
    if (role === "treinador(a)") return page === "athlete-profile"
      ? [{ label: "Abrir registros", route: "records" }, { label: "Voltar à carteira", route: "athletes" }]
      : [{ label: "Consultar pendências", route: "records" }, { label: "📅 Abrir agenda", route: "calendar" }];
    if (page === "reports") return [{ label: "📅 Abrir agenda", route: "calendar" }, { label: "Ver meus treinos", route: "workouts" }];
    if (page === "workout-detail") return [{ label: "Ver agenda", route: "calendar" }, { label: "Ver meus treinos", route: "workouts" }];
    if (page === "integrations") return [{ label: "📅 Abrir agenda", route: "calendar" }, { label: "Ver meus treinos", route: "workouts" }];
    return [{ label: "📅 Abrir agenda", route: "calendar" }, { label: "📊 Consultar evolução", route: "reports" }];
  }
  function renderStarterSuggestions() {
    if (!contextSettings) return;
    const grid = suggestions.querySelector(".vetra-chat-cards");
    const { key } = currentPage();
    const role = contextSettings.role;
    grid.replaceChildren();
    for (const item of starterQuestions(role, key)) {
      const button = document.createElement("button"); button.type = "button"; button.className = "vetra-chat-card";
      if (item.prompt) button.dataset.prompt = item.prompt;
      if (item.route) button.dataset.suggestRoute = item.route;
      const iconNode = document.createElement("span"); iconNode.className = "vetra-chat-suggestion-icon"; iconNode.setAttribute("aria-hidden", "true");
      iconNode.textContent = ({ trend: "↗", calendar: "▦", guide: "?" })[item.icon] || "•";
      const copy = document.createElement("span"), title = document.createElement("strong"), note = document.createElement("small");
      title.textContent = item.title; note.textContent = item.note; copy.append(title, note); button.append(iconNode, copy); grid.append(button);
    }
  }
  function renderDataTable(body,data) {

    const wrap=document.createElement("div")

    wrap.className="vetra-chat-table-wrap"

    const table=document.createElement("table")
    if(data.caption==="Execuções de treino"){table.className="vito-team";wrap.tabIndex=0;wrap.setAttribute("aria-label","Execuções de treino. Role para ver todas as colunas.")}

    if(data.headers[0]==="Data")table.className="vito-sessions"

    table.createCaption().textContent=data.caption
    if(data.caption.startsWith("📈")) table.className="vito-example"

    const header=table.createTHead().insertRow()

    for(const title of data.headers){

      const th=document.createElement("th")

      th.scope="col"; th.textContent=title; header.append(th)

    }

    const rows=table.createTBody()

    for(const values of data.rows){

      const row=rows.insertRow()

      for(const value of values) row.insertCell().textContent=value

    }

    wrap.append(table)
    const anchor=body.querySelector("blockquote") || null
    body.insertBefore(wrap,anchor)

    if(data.note){

      const note=document.createElement("em")

      note.textContent=data.note; body.insertBefore(note,anchor)

    }

  }

  async function loadContextSettings(force = false) {
    if (saving || contextSettingsLoading || (contextSettings && !force)) return;
    const session = generation;
    contextSettingsLoading = true;
    updateDataButton();
    try {
      const response = await fetch("/api/assistant/context", { credentials: "same-origin", cache: "no-store" });
      const data = await response.json().catch(() => ({}));
      if (session !== generation) return;
      if (!response.ok) throw new Error(data.error || "Não foi possível carregar as permissões de contexto.");
      contextSettings = data;
      if (data.role === "atleta") data.contextConsent = data.contextConsent === true;
      greeting.textContent = `Oi${data.firstName ? ", "+data.firstName : ""}! Eu sou o Vito, assistente da Vetra.`;
      introText.textContent = data.role === "treinador(a)"
        ? "Posso ajudar você a acompanhar seus atletas, analisar indicadores e organizar sua rotina de treinos. O que vamos analisar hoje?"
        : "Posso ajudar você a entender seus treinos, acompanhar sua evolução e revisar sua semana. Como posso ajudar hoje?";
      clearCoachSelection();
      contextAthlete.replaceChildren();
      if (data.role === "treinador(a)") {
        const general = document.createElement("option");
        general.value = "";
        general.textContent = "Sem dados de atleta";
        contextAthlete.append(general);
        for (const athlete of data.athletes || []) {
          const option = document.createElement("option");
          option.value = athlete.id;
          option.textContent = athlete.name;
          contextAthlete.append(option);
        }
        contextCoachNote.textContent = (data.athletes || []).length
          ? "Somente atletas vinculados que autorizaram o Vito aparecem aqui. A confirmação vale para uma pergunta e envia os indicadores autorizados ao Cloudflare Workers AI."
          : data.contextEnabled
            ? "Nenhum atleta vinculado autorizou o uso de contexto no Vito. Você ainda pode fazer perguntas gerais sem dados pessoais."
            : "O uso de contexto pessoal está desabilitado neste ambiente. Você ainda pode fazer perguntas gerais sem consultar dados de atletas.";
        contextAthlete.disabled = !data.contextEnabled || !data.athletes?.length;
        if (requestedAthlete && !isAuthorized(requestedAthlete)) {
          requestedAthlete = dayReference = "";
          resetSession();
        }
      }
      renderStarterSuggestions();
    } catch (error) {
      if (session !== generation) return;
      contextSettings = null;
      clearCoachSelection();
      contextAthlete.replaceChildren();
      status.textContent = error.message || "Não foi possível carregar as permissões de contexto.";
    } finally {
      if (session === generation) {
        contextSettingsLoading = false;
        updateDataButton();
      }
    }
  }
  saveConsent.addEventListener("click", async () => {
    if (saving || busy || !permissions.open || dataButton.hidden) return;
    const session = generation;
    const requested = !contextSettings.contextConsent;
    saving = saveConsent.disabled = dismiss.disabled = true;
    permissionError.textContent = "Salvando…";
    try {
      const response = await fetch("/api/assistant/context", {
        method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" },
        signal: AbortSignal.timeout(15000),
        body: JSON.stringify({ allowContext: requested, version:"cf1" })
      });
      const data = await response.json().catch(() => ({}));
      if (session !== generation) return;
      if (!response.ok || data.contextConsent !== requested) throw new Error(data.error || "Não foi possível confirmar a alteração. Tente novamente.");
      for (const item of [...conversations, current]) {
        item.turns = [];
        item.scope = null;
        const last = item.messages.at(-1);
        if (last) last.endContext = true;
      }
      contextSettings.contextConsent = requested;
      const resume = pendingQuestion;
      pendingQuestion = null;
      permissions.close();
      status.textContent = requested ? "Acesso permitido." : "Acesso revogado.";
      if (requested && resume) ask(resume, true);
      else drawMessages();
    } catch (error) {
      if (session === generation) permissionError.textContent = error.message || "Falha ao salvar. Tente novamente.";
    } finally {
      if (session === generation) {
        saving = saveConsent.disabled = dismiss.disabled = false;
        updateDataButton();
      }
    }
  });
  function updateCoachChoice() {
    const id = contextAthlete.value;
    coachConfirm.disabled = id ? !isAuthorized(id) : !requestedAthlete;
    coachConfirm.textContent = id ? "Usar na próxima pergunta" : "Continuar sem dados";
  }
  function reviewCoachData() {
    if (busy || contextSettingsLoading || trainerContextPanel.open) return;
    contextAthlete.value = isAuthorized(requestedAthlete) ? requestedAthlete : "";
    updateCoachChoice();
    trainerContextPanel.showModal();
  }
  contextAthlete.addEventListener("change", updateCoachChoice);
  coachConfirm.addEventListener("click", () => {
    const id = contextAthlete.value;
    if (!trainerContextPanel.open || busy || contextSettings?.role !== "treinador(a)" || (id && !isAuthorized(id))) return;
    const draft = input.value;
    trainerContextPanel.close();
    if (id !== requestedAthlete) {
      resetSession();
      dayReference = "";
      requestedAthlete = id;
      input.value = draft;
      send.disabled = !draft.trim();
    }
    confirmedAthlete = id;
    updateDataButton();
    focusInput();
  });
  function showHistory(visible) {
    historyPanel.hidden = !visible;
    historyButton.setAttribute("aria-expanded", String(visible));
    if (visible) {
      renderHistory();
      historyPanel.querySelector("button")?.focus();
    }
  }
  function resetSession() {
    status.classList.remove("is-writing");
    activeRequest?.abort();
    activeRequest = null;
    clearCoachSelection();
    conversations.length = 0;
    busy = false;
    input.readOnly = false;
    historyButton.disabled = widget.querySelector('[data-action="new"]').disabled = false;
    widget.querySelector("[data-history-list]").replaceChildren();
    current = makeConversation();
    input.value = status.textContent = "";
    send.disabled = true;
    drawMessages();
  }
  function syncVisibility() {
    launcher.hidden = !coachView || coachView.hidden;
    if (launcher.hidden) {
      generation++;
      contextSettingsLoading = saving = saveConsent.disabled = dismiss.disabled = false;
      dataButton.hidden = true;
      requestedAthlete=dayReference=contextAthlete.value=""; close(); resetSession(); contextSettings = null; contextAthlete.replaceChildren(); dataButton.hidden = true; }
    else if (!contextSettings) loadContextSettings();
  }
  if (coachView) new MutationObserver(syncVisibility).observe(coachView, { attributes: true, attributeFilter: ["hidden"] });
  syncVisibility();

  function drawMessages() {
    messages.replaceChildren();
    widget.querySelector(".vetra-chat-intro").hidden = Boolean(current.messages.length);
    if (!current.messages.length) {
      const empty = document.createElement("div");
      empty.className = "vetra-chat-empty";
      empty.innerHTML = "<strong>Pergunte sem sair da tela.</strong><p>Quando a base não tiver uma resposta, vou avisar.</p>";
      messages.append(empty);
      suggestions.hidden = false;
    } else {
      suggestions.hidden = true;
      for (const message of current.messages) {
        const node = document.createElement("article");
        node.className = `vetra-chat-message ${message.role}`;
        const label = document.createElement("strong");
        label.textContent = message.role === "user" ? "Você" : "Vito";
        if (message.role === "assistant") label.textContent = "✨ Vito";
        const body = document.createElement("div"); body.className = "vetra-chat-answer";
        if (message.role === "assistant") renderVeraMarkdown(body, message.text, { role: contextSettings?.role || "atleta" });
        else body.textContent = message.text;
        node.append(label, body);
        if (message === current.messages.at(-1) && message.role === "assistant" && !message.retry && contextSettings?.role === "atleta" && contextSettings.contextEnabled && !contextSettings.contextConsent) {
          const analyze = document.createElement("button");
          analyze.className = "vetra-chat-followup";
          analyze.type = "button";
          analyze.dataset.prompt = "Analise meus treinos e minha evolução.";
          analyze.textContent = "Analisar meus treinos";
          node.append(analyze);
        }
        if(message.table) renderDataTable(body,message.table);
        if(message.indicators?.length){
          const grid=document.createElement("dl");
          grid.className="vito-stats";
          grid.setAttribute("aria-label","Sessões concluídas nos registros consultados");
          for(const [title,count] of message.indicators){
            const cell=document.createElement("div"),dt=document.createElement("dt"),dd=document.createElement("dd");
            dt.textContent=title;
            dd.textContent=count>0 ? count+(count===1?" treino concluído":" treinos concluídos") : "Sem conclusões registradas";
            cell.append(dt,dd); grid.append(cell);
          }
          body.prepend(grid);
        }
        const details=document.createElement("details");
        if(message.analysisPeriod || message.sources?.length || message.contextWasTruncated){
          const summary=document.createElement("summary");
          summary.textContent="Ver dados utilizados";
          details.append(summary);node.append(details);
        }
        if (message.analysisPeriod) {
          const period = document.createElement("small"); period.className = "vetra-chat-period";
          period.textContent = `Período consultado · ${message.analysisPeriod}`; details.append(period);
        }
        if (message.contextWasTruncated) {
          const notice = document.createElement("small"); notice.className = "vetra-chat-period";
          notice.textContent = "Listas limitadas aos registros mais recentes por categoria; os resumos do período foram consultados separadamente.";
          details.append(notice);
        }
        if (message.sources?.length) {
          const sourceLabel = document.createElement("span"); sourceLabel.className = "vetra-chat-source-label"; sourceLabel.textContent = "Fontes consultadas";
          const list = document.createElement("ul"); list.className = "vetra-chat-sources";
          for (const source of message.sources) { const item = document.createElement("li"); item.textContent = source.title; list.append(item); }
          details.append(sourceLabel, list);
        }
        if (message.suggestions?.length) {
          const actions = document.createElement("div"); actions.className = "vetra-chat-followups"; actions.setAttribute("aria-label", "Próximas ações");
          for (const suggestion of message.suggestions) {
            const button = document.createElement("button"); button.type = "button"; button.className = "vetra-chat-followup"; button.textContent = suggestion.label;
            if (suggestion.route) button.dataset.suggestRoute = suggestion.route;
            if (suggestion.closeChat) button.dataset.closeChat = "true";
            if (suggestion.prompt) button.dataset.prompt = suggestion.prompt;
            actions.append(button);
          }
          node.append(actions);
        }
        if (message.retry) { const retry = document.createElement("button"); retry.type = "button"; retry.className = "vetra-chat-retry"; retry.textContent = "Tentar novamente"; retry.addEventListener("click", () => ask(message.retryQuestion, true)); node.append(retry); }
        messages.append(node);
      }
    }
    messages.scrollTop = messages.scrollHeight;
    const last=messages.lastElementChild;
    if(last?.classList.contains("assistant") && last.offsetHeight>messages.clientHeight)
      messages.scrollTop+=last.getBoundingClientRect().top-messages.getBoundingClientRect().top-8;
  }
  function renderHistory() {
    const list = widget.querySelector("[data-history-list]"); list.replaceChildren();
    const items = [...conversations, ...(current.messages.length && !conversations.includes(current) ? [current] : [])].reverse();
    if (!items.length) { const empty = document.createElement("p"); empty.textContent = "Nenhuma conversa anterior nesta sessão."; list.append(empty); return; }
    for (const conversation of items) {
      const button = document.createElement("button"); button.type = "button"; button.textContent = conversation.title;
      button.addEventListener("click", () => { clearCoachSelection(); current = conversation; input.value = status.textContent = ""; send.disabled = true; showHistory(false); drawMessages(); focusInput(); });
      list.append(button);
    }
  }
  // O teclado pode reduzir só a área visível, mantendo 100dvh inalterado.
  const viewport = window.visualViewport;
  function fitChat() {
    if (!viewport || widget.dataset.open !== "true") return;
    const bottom = Math.max(0, document.documentElement.clientHeight - viewport.height - viewport.offsetTop);
    widget.style.setProperty("--chat-bottom", bottom + "px");
    widget.style.setProperty("--chat-height", viewport.height + "px");
    widget.toggleAttribute("data-compact", viewport.height < 540);
    widget.toggleAttribute("data-short", viewport.height < 360);
  }
  viewport?.addEventListener("resize", fitChat);
  viewport?.addEventListener("scroll", fitChat);
  window.addEventListener("resize", fitChat);
  function open() { widget.dataset.open = "true"; launcher.setAttribute("aria-expanded", "true"); loadContextSettings(true); fitChat(); focusInput(); }
  function close() {
    clearCoachSelection();
    pendingQuestion = null;
    for (const dialog of [options, permissions, about]) if (dialog.open) dialog.close();
    widget.dataset.open = "false"; showHistory(false); launcher.setAttribute("aria-expanded", "false"); if (!launcher.hidden) launcher.focus({ preventScroll: true }); }
  function newConversation() { clearCoachSelection(); if (current.messages.length && !conversations.includes(current)) conversations.push(current); current = makeConversation(); currentInsightId = ""; status.textContent = ""; showHistory(false); drawMessages(); input.value = ""; send.disabled = true; focusInput(); }
  // A pergunta anterior fica no navegador. Uma resposta curta não concede acesso a dados.
  function navigationReply(previous, text, role) {
    if (previous?.role !== "assistant" || previous.retry || !previous.text) return null;
    const normalize = value => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .toLowerCase().replace(/[*_`]/g, "").replace(/\s+/g, " ").trim();
    const reply = normalize(text).replace(/[.!?…]+$/, "");
    const negative = /^(?:ainda )?(?:nao(?: (?:consegui|achei|encontrei|localizei|vi|aparece|sei|abri|entendi))?|nao consegui (?:achar|encontrar|localizar|abrir)|nao achei ainda|nao encontrei ainda|onde fica|como faco)$/.test(reply);
    const positive = /^(?:sim(?:,? (?:ja )?(?:achei|consegui|encontrei|abri))?|(?:ja )?(?:achei|consegui|encontrei|abri|localizei|sim))$/.test(reply);
    if (!negative && !positive) return null;
    const clean = previous.text.replace(/^>.*$/gm,"").replace(/\[([^\]]+)\]\(#[^)]+\)/g, "$1").trim();
    const last = clean.split(/[.!;\n?]+/).map(s=>normalize(s)).filter(Boolean).at(-1);
    if (!last || !/\?[*_\s]*$/.test(clean) || !/\b(?:localizar|localizou|encontrar|encontrou|achar|achou|abrir|abriu|acessar|acessou|visualizar|visualizou|ver|viu)\b/.test(last)) return null;
    const coach = role === "treinador(a)";
    const screens = [
      [/\bagenda\b/, "Agenda", "calendar", "Escolha o dia do treino e toque na sessão para ver os detalhes."],
      [/\bmeus treinos\b/, "Meus treinos", "workouts", "Selecione o treino para abrir os detalhes da sessão."],
      [/\brelatorios\b/, "Relatórios", "reports", "Escolha o período que você quer acompanhar."],
      [/\bfeedbacks?\b/, "Feedbacks", "feedback", "Abra a conversa referente ao treino."],
      [/\bmeu perfil\b/, "Meu perfil", "profile", "Confira os dados do seu perfil."],
      ...(coach ? [[/\bmeus atletas\b/, "Meus atletas", "athletes", "Escolha o atleta que você quer acompanhar."]] : [])
    ];
    const match = screens.filter(([pattern])=>pattern.test(last));
    if (match.length !== 1 || /\b(?:quer|gostaria|prefere|posso|ou)\b/.test(last)) return null;
    const [,name,route,next] = match[0];
    const answer = positive ? "Ótimo! " + next
      : "Toque em **Abrir " + name + "** abaixo para ir direto à tela. Se preferir, abra o menu da Vetra e selecione **" + name + "**. " + next;
    return {role:"assistant",text:answer,suggestions:[{label:"Abrir " + name,route,closeChat:true}]};
  }
  async function ask(question, retry = false) {
    const text = String(question || "").trim(); if (!text || busy || permissions.open || trainerContextPanel.open) return;
    const pageState = currentPage();
    const previous = current.messages.at(-1)?.endContext ? null : current.messages.at(-1);
    const role = contextSettings?.role;
    const trainer = role === "treinador(a)";
    const follow = !retry && (trainer
      ? navigationReply(previous, text, role) || coachReply(previous, text, role)
      : continueReply(previous, text, role));
    const questionText = follow?.requestText || text;
    const coach = role === "treinador(a)" && contextSettings.contextEnabled && !follow?.text
      ? coachRequest(previous, questionText, confirmedAthlete, contextSettings.athletes || []) : null;
    const execution = coach?.request;
    const navigation = coach?.local || (follow?.text ? follow : null);
    showHistory(false);
    if (navigation) {
      if (!conversations.includes(current)) conversations.push(current);
      if (!current.messages.length) current.title = text.slice(0,54);
      current.messages.push({role:"user", text}, navigation);
      current.turns = [];
      current.scope = null;
      clearCoachSelection();
      input.value = status.textContent = input.style.height = "";
      send.disabled = true;
      drawMessages();
      focusInput();
      return;
    }
    if (!conversations.includes(current)) conversations.push(current);
    busy = true; updateDataButton(); input.style.height = ""; input.value = ""; input.readOnly = true; focusInput(); send.disabled = true;
    widget.querySelectorAll('[data-action="new"],[data-action="history"]').forEach(button => { button.disabled = true; });
    if (!retry) { current.messages.push({ role: "user", text }); if (current.title === "Nova conversa com Vito") current.title = text.slice(0, 54); }
    current.messages = current.messages.filter(message => !message.retry);
    drawMessages();
    messages.scrollTop = messages.scrollHeight;
    const controller = activeRequest = new AbortController(); const timer = window.setTimeout(() => controller.abort(), 30000);
    try {
      const includeContext = contextSettings?.contextEnabled && contextSettings?.role === "atleta"
        ? contextSettings?.contextConsent
        : isAuthorized(confirmedAthlete);
      status.textContent = "✨ Vito está escrevendo";
      status.classList.add("is-writing");
      const requestBody = { message: questionText, includeContext, pageContext: pageState.key };
      if (!trainer && follow?.continuation) requestBody.continuation=follow.continuation;
      if (currentInsightId && contextSettings?.role === "atleta" && includeContext) requestBody.insightId = currentInsightId;
      if (pageState.workoutId) requestBody.focusedWorkoutId = pageState.workoutId;
      if (contextSettings?.role === "treinador(a)" && includeContext) {
        requestBody.athleteId = confirmedAthlete;
        if (dayReference && requestedAthlete === confirmedAthlete) requestBody.message += " (Resumo do dia: " + dayReference + ")";
        clearCoachSelection();
      }
      if (execution) {
        // Only the explicit selection is used for this one request, never a previous athlete.
        clearCoachSelection();
        delete requestBody.athleteId;
        delete requestBody.focusedWorkoutId;
        requestBody.includeContext = true;
        requestBody.execution = execution;
        requestBody.message = "Execuções de treino";
      }
      const scope=includeContext && !execution ? JSON.stringify([contextSettings.role,requestBody.athleteId||"",pageState.workoutId||""]) : null;
      if (!scope || current.scope!==scope) current.turns=[];
      current.scope=scope;
      if(scope) requestBody.topics=current.turns?.slice(-6)||[];
      const response = await fetch("/api/assistant/chat", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify(requestBody), signal: controller.signal });
      const result = await response.json().catch(() => ({}));
      if (activeRequest !== controller) return;
      if (response.status === 401 || response.status === 403) resetSession();
      if (!response.ok) throw new Error(result.error || "Não foi possível responder agora.");
      if (typeof result.answer !== "string" || !result.answer.trim() || !Array.isArray(result.sources)) throw new Error("A resposta ficou indisponível. Tente novamente.");
      if (result.consentRequired && contextSettings?.role === "atleta" && !dataButton.hidden && widget.dataset.open === "true" && !saving && !contextSettingsLoading && !widget.querySelector("dialog[open]")) {
        contextSettings.contextConsent = false;
        current.turns = [];
        status.textContent = "";
        reviewConsent(questionText);
        return;
      }
      current.turns=scope && result.topic ? [...(current.turns||[]),result.topic].slice(-6) : [];
      current.messages.push({
        role: "assistant", memory:(trainer ? coachMemory : remember)(result,questionText), planDate:result.planDate,
        pendingExecution:result.askExecutionTarget ? execution?.period : null,
        executionPeriod:execution && result.table ? execution.period : null,
        table:result.table, indicators:result.indicators, text: result.answer, sources: result.sources || [], analysisPeriod: result.analysisPeriod || "",
        contextWasTruncated: Boolean(result.contextWasTruncated),
        suggestions: result.askExecutionTarget ? [{label:"Todos os atletas",prompt:"Todos os atletas"},{label:"Cancelar",prompt:"Cancelar"}]
          : !trainer && result.planDate ? [{label:"Abrir Agenda",route:"calendar",closeChat:true}]
          : execution ? [] : result.goal==="ritmo" ? [
          {label:"⚡ Ganhar velocidade",prompt:"Como posso acompanhar minha velocidade em percursos semelhantes?"},
          {label:"🏃 Manter o ritmo",prompt:"Como manter o ritmo até o fim da corrida?"},
          {label:"🎯 Melhorar nos 5 km",prompt:"Como avaliar meu progresso nos 5 km?"}
        ] : result.goal==="evolucao" ? [
          {label:"⚡ Correr mais rápido",prompt:"Quero correr mais rápido. Como avaliar meu pace?"},
          {label:"🏃 Correr mais longe",prompt:"Quero correr mais longe. Como acompanhar minha distância?"},
          {label:"🎯 Menos esforço",prompt:"Quero terminar a corrida com menos esforço."}
        ] : (result.sources || []).length ? followUpQuestions(contextSettings?.role || "atleta", pageState.key) : []
      });
      status.textContent = result.mode==="local" ? "Preparei um resumo local. Você pode tentar a análise por IA novamente em instantes." : "";
    } catch (error) {
      if (activeRequest !== controller) {
        if (!activeRequest && !launcher.hidden) status.textContent = error.message;
        return;
      }
      const unavailable = error.name === "AbortError" ? "A resposta demorou demais. Verifique sua conexão e tente novamente." : (error.message || "Não foi possível responder agora. Tente novamente.");
      status.textContent = "";
      current.messages.push({ role: "assistant", text: unavailable, retry: !execution, retryQuestion: questionText, pendingExecution:execution?.period });
    } finally {
      window.clearTimeout(timer);
      if (activeRequest !== controller) return;
      activeRequest = null;
      status.classList.remove("is-writing");
      drawMessages();
      busy = false; updateDataButton(); input.readOnly = false; send.disabled = !input.value.trim();
      widget.querySelectorAll('[data-action="new"],[data-action="history"]').forEach(button => { button.disabled = false; });

    }
  }
  launcher.addEventListener("click", open);
  window.addEventListener("vetra:assistant-open", event => {
    if (launcher.hidden || permissions.open || trainerContextPanel.open) return;
    if(event.detail?.athleteId){
      resetSession();
      requestedAthlete=event.detail.athleteId;
      dayReference=event.detail.reference||"";
    }
    currentInsightId = typeof event.detail?.insightId === "string" ? event.detail.insightId.slice(0, 80) : "";
    open();
    if (event.detail?.question) { input.value = String(event.detail.question).slice(0, 1200); send.disabled = !input.value.trim(); focusInput(); }
  });
  input.addEventListener("input", () => { input.style.height = "auto"; input.style.height = Math.min(120, input.scrollHeight) + "px"; send.disabled = busy || !input.value.trim(); });
  input.addEventListener("keydown", event => { if (event.key === "Enter" && !event.isComposing && !event.shiftKey) { event.preventDefault(); widget.querySelector("form").requestSubmit(); } });
  widget.querySelector("form").addEventListener("submit", event => { event.preventDefault(); ask(input.value); });
  widget.addEventListener("click", event => {
    const prompt = event.target.closest("[data-prompt]");
    if (prompt) { historyPanel.hidden = true; ask(prompt.dataset.prompt); return; }
    const route = event.target.closest("[data-suggest-route]")?.dataset.suggestRoute;
    if (route) {
      if (event.target.closest("[data-suggest-route]").dataset.closeChat === "true") close();
      location.hash = route;
      return;
    }
    const action = event.target.closest("[data-action]")?.dataset.action;
    if (event.target.closest("[data-dismiss]")) {
      if (permissions.open) cancelConsent();
      else event.target.closest("dialog").close();
      return;
    }
    if (action && options.open) options.close();
    if (action === "more") options.showModal();
    if (action === "about") about.showModal();
    if (action === "data") {
      if (contextSettings?.role === "treinador(a)") reviewCoachData();
      else reviewConsent();
    }
    if (action === "close") close();
    if (action === "new") newConversation();
    if (action === "history") { showHistory(historyPanel.hidden); }
    if (action === "expand") { expanded = !expanded; widget.dataset.expanded = String(expanded); const button = widget.querySelector('[data-action="expand"]'); button.innerHTML = svg(expanded ? "shrink" : "expand"); button.setAttribute("aria-label", expanded ? "Reduzir painel" : "Expandir painel"); button.title = expanded ? "Reduzir painel" : "Expandir painel"; button.append(button.title); }
  });
  window.addEventListener("hashchange", renderStarterSuggestions);
  widget.addEventListener("keydown", event => {
    if (event.target.closest("dialog")) { event.stopPropagation(); return; }
    if (event.key === "Escape") {
      event.stopPropagation();
      if (historyPanel.hidden) close();
      else { showHistory(false); widget.querySelector('[data-action="more"]').focus(); }
    }
    if (event.key === "Tab") {
      const controls = [...widget.querySelectorAll("button:enabled, textarea, select:enabled, input:enabled, summary, a[href]")].filter(el => el.getClientRects().length);
      const first = controls[0], last = controls.at(-1);
      if (event.shiftKey ? event.target === first : event.target === last) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      }
    }
  });
  widget.addEventListener("focusin", event => {
    if (!historyPanel.contains(event.target) && event.target !== historyButton) showHistory(false);
  });
  drawMessages();
})();
