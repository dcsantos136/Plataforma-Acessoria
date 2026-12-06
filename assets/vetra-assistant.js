(() => {
  const conversations = [];
  let current = makeConversation();
  let busy = false, activeRequest;
  let expanded = false;
  const icon = (name) => ({
    chat: '<path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8A8.5 8.5 0 0 1 8.7 3.9a8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5Z"/><path d="M8 12h8M8 8h5"/>',
    history: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2M3 4v4h4"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    expand: '<path d="M8 3H5a2 2 0 0 0-2 2v3m13-5h3a2 2 0 0 1 2 2v3M3 16v3a2 2 0 0 0 2 2h3m13-5v3a2 2 0 0 1-2 2h-3"/>',
    shrink: '<path d="M8 3v5H3m13-5v5h5M3 16h5v5m13-5h-5v5"/>',
    close: '<path d="m18 6-12 12M6 6l12 12"/>',
    send: '<path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/>',
    trend: '<path d="m3 17 6-6 4 4 8-9"/><path d="M15 6h6v6"/>',
    calendar: '<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
    guide: '<circle cx="12" cy="12" r="10"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3m.1 4h.01"/>'
  }[name] || '');
  const svg = name => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icon(name)}</svg>`;
  function makeConversation() { return { id: `${Date.now()}-${Math.random()}`, title: "Nova conversa", messages: [] }; }

  const launcher = document.createElement("button");
  launcher.className = "vetra-chat-launcher";
  launcher.type = "button";
  launcher.setAttribute("aria-label", "Abrir Assistente Vetra");
  launcher.setAttribute("aria-expanded", "false");
  launcher.setAttribute("aria-controls", "vetra-assistant-widget");
  launcher.innerHTML = svg("chat");

  const widget = document.createElement("section");
  widget.className = "vetra-chat-widget";
  widget.id = "vetra-assistant-widget";
  widget.dataset.open = "false";
  widget.setAttribute("role", "dialog");
  widget.setAttribute("aria-label", "Assistente Vetra");
  widget.innerHTML = `
    <header class="vetra-chat-header"><div class="vetra-chat-avatar" aria-hidden="true">✳</div>
      <div class="vetra-chat-title"><strong>Assistente Vetra</strong><small>Ajuda sobre a plataforma e sua rotina</small></div>
      <div class="vetra-chat-controls">
        <button class="vetra-chat-icon" type="button" data-action="history" aria-label="Ver conversas desta sessão" title="Conversas desta sessão">${svg("history")}</button>
        <button class="vetra-chat-icon" type="button" data-action="new" aria-label="Nova conversa" title="Nova conversa">${svg("plus")}</button>
        <button class="vetra-chat-icon" type="button" data-action="expand" aria-label="Expandir painel" title="Expandir painel">${svg("expand")}</button>
        <button class="vetra-chat-icon" type="button" data-action="close" aria-label="Fechar assistente" title="Fechar">${svg("close")}</button>
      </div>
    </header>
    <div class="vetra-chat-intro"><strong>Olá! Posso ajudar com informações da Vetra.</strong><p>Posso explicar como usar o app. Não consulto dados da sua conta.</p></div>
    <div class="vetra-chat-section" data-suggestions><p class="vetra-chat-section-label">Sugestões para começar</p>
      <div class="vetra-chat-cards">
        <button class="vetra-chat-card" type="button" data-prompt="Como funciona o acompanhamento na Vetra?">${svg("trend")}<span><strong>Acompanhamento</strong><small>Conheça o ciclo da Vetra.</small></span></button>
        <button class="vetra-chat-card" type="button" data-prompt="Como consulto minha agenda de treinos?">${svg("calendar")}<span><strong>Agenda de treinos</strong><small>Encontre a agenda no app.</small></span></button>
        <button class="vetra-chat-card" type="button" data-prompt="Como registro a execução de um treino?">${svg("guide")}<span><strong>Registro de treino</strong><small>Entenda como registrar.</small></span></button>
        <button class="vetra-chat-card" type="button" data-prompt="Como treinador e atleta trocam feedback?">${svg("chat")}<span><strong>Feedback</strong><small>Conheça as devolutivas.</small></span></button>
      </div>
    </div>
    <div class="vetra-chat-messages" role="log" aria-live="polite" aria-relevant="additions text"></div>
    <p class="vetra-chat-status" role="status" aria-live="polite"></p>
    <div class="vetra-chat-composer"><form class="vetra-chat-input-wrap"><label class="vetra-chat-sr-only" for="vetra-chat-input">Escreva sua pergunta</label><textarea id="vetra-chat-input" class="vetra-chat-input" rows="2" maxlength="1200" placeholder="Pergunte sobre treinos ou recursos..." required></textarea><button class="vetra-chat-send" type="submit" aria-label="Enviar pergunta" disabled>${svg("send")}</button></form>
      <p class="vetra-chat-disclaimer">A pergunta pode ser enviada ao Gemini. Evite dados pessoais ou de saúde. Histórico apenas nesta página.</p></div>
    <div class="vetra-chat-history" hidden><strong>Conversas desta sessão</strong><div data-history-list></div></div>`;
  document.body.append(launcher, widget);
  const input = widget.querySelector(".vetra-chat-input");
  const send = widget.querySelector(".vetra-chat-send");
  const messages = widget.querySelector(".vetra-chat-messages");
  const status = widget.querySelector(".vetra-chat-status");
  const historyPanel = widget.querySelector(".vetra-chat-history");
  const suggestions = widget.querySelector("[data-suggestions]");
  const coachView = document.querySelector("#coach-view");
  const historyButton = widget.querySelector('[data-action="history"]');
  const focusInput = () => input.focus({ preventScroll: true });
  function showHistory(visible) {
    historyPanel.hidden = !visible;
    historyButton.setAttribute("aria-expanded", String(visible));
    if (visible) {
      renderHistory();
      historyPanel.querySelector("button")?.focus();
    }
  }
  function resetSession() {
    activeRequest?.abort();
    activeRequest = null;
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
    if (launcher.hidden) { close(); resetSession(); }
  }
  if (coachView) new MutationObserver(syncVisibility).observe(coachView, { attributes: true, attributeFilter: ["hidden"] });
  syncVisibility();

  function drawMessages() {
    messages.replaceChildren();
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
        label.textContent = message.role === "user" ? "Você" : "Assistente Vetra";
        const body = document.createElement("p"); body.textContent = message.text;
        node.append(label, body);
        if (message.sources?.length) {
          const list = document.createElement("ul"); list.className = "vetra-chat-sources";
          for (const source of message.sources) { const item = document.createElement("li"); item.textContent = source.title; list.append(item); }
          node.append(list);
        }
        if (message.retry) { const retry = document.createElement("button"); retry.type = "button"; retry.className = "vetra-chat-retry"; retry.textContent = "Tentar novamente"; retry.addEventListener("click", () => ask(message.retryQuestion, true)); node.append(retry); }
        messages.append(node);
      }
    }
    messages.scrollTop = messages.scrollHeight;
  }
  function renderHistory() {
    const list = widget.querySelector("[data-history-list]"); list.replaceChildren();
    const items = [...conversations, ...(current.messages.length && !conversations.includes(current) ? [current] : [])].reverse();
    if (!items.length) { const empty = document.createElement("p"); empty.textContent = "Nenhuma conversa anterior nesta sessão."; list.append(empty); return; }
    for (const conversation of items) {
      const button = document.createElement("button"); button.type = "button"; button.textContent = conversation.title;
      button.addEventListener("click", () => { current = conversation; input.value = status.textContent = ""; send.disabled = true; showHistory(false); drawMessages(); focusInput(); });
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
  function open() { widget.dataset.open = "true"; launcher.setAttribute("aria-expanded", "true"); fitChat(); focusInput(); }
  function close() { widget.dataset.open = "false"; showHistory(false); launcher.setAttribute("aria-expanded", "false"); if (!launcher.hidden) launcher.focus({ preventScroll: true }); }
  function newConversation() { if (current.messages.length && !conversations.includes(current)) conversations.push(current); current = makeConversation(); status.textContent = ""; showHistory(false); drawMessages(); input.value = ""; send.disabled = true; focusInput(); }
  async function ask(question, retry = false) {
    const text = String(question || "").trim(); if (!text || busy) return;
    showHistory(false);
    if (!conversations.includes(current)) conversations.push(current);
    busy = true; input.value = ""; input.readOnly = true; focusInput(); send.disabled = true;
    widget.querySelectorAll('[data-action="new"],[data-action="history"]').forEach(button => { button.disabled = true; });
    if (!retry) { current.messages.push({ role: "user", text }); if (current.title === "Nova conversa") current.title = text.slice(0, 54); }
    current.messages = current.messages.filter(message => !message.retry);
    drawMessages(); status.textContent = "Buscando nas orientações da Vetra…";
    const pending = document.createElement("p"); pending.className = "vetra-chat-pending"; pending.textContent = "Preparando resposta…"; messages.append(pending); messages.scrollTop = messages.scrollHeight;
    const controller = activeRequest = new AbortController(); const timer = window.setTimeout(() => controller.abort(), 30000);
    try {
      const response = await fetch("/api/assistant/chat", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ message: text }), signal: controller.signal });
      const result = await response.json().catch(() => ({}));
      if (activeRequest !== controller) return;
      if (response.status === 401 || response.status === 403) resetSession();
      if (!response.ok) throw new Error(result.error || "Não foi possível responder agora.");
      if (typeof result.answer !== "string" || !result.answer.trim() || !Array.isArray(result.sources)) throw new Error("A resposta ficou indisponível. Tente novamente.");
      current.messages.push({ role: "assistant", text: result.answer, sources: result.sources || [] });
      status.textContent = result.answeredFromKnowledge ? "Resposta baseada nas fontes exibidas." : "Não encontrei orientação suficiente; a resposta foi limitada ao material disponível.";
    } catch (error) {
      if (activeRequest !== controller) {
        if (!activeRequest && !launcher.hidden) status.textContent = error.message;
        return;
      }
      const unavailable = error.name === "AbortError" ? "A resposta demorou demais. Verifique sua conexão e tente novamente." : (error.message || "Não foi possível responder agora. Tente novamente.");
      current.messages.push({ role: "assistant", text: unavailable, retry: true, retryQuestion: text }); status.textContent = "A solicitação não foi concluída. Você pode tentar novamente.";
    } finally {
      window.clearTimeout(timer);
      if (activeRequest !== controller) return;
      activeRequest = null;
      messages.querySelector(".vetra-chat-pending")?.remove(); drawMessages();
      busy = false; input.readOnly = false; send.disabled = !input.value.trim();
      widget.querySelectorAll('[data-action="new"],[data-action="history"]').forEach(button => { button.disabled = false; });

    }
  }
  launcher.addEventListener("click", open);
  input.addEventListener("input", () => { send.disabled = busy || !input.value.trim(); });
  input.addEventListener("keydown", event => { if (event.key === "Enter" && !event.isComposing && !event.shiftKey) { event.preventDefault(); widget.querySelector("form").requestSubmit(); } });
  widget.querySelector("form").addEventListener("submit", event => { event.preventDefault(); ask(input.value); });
  widget.addEventListener("click", event => {
    const prompt = event.target.closest("[data-prompt]");
    if (prompt) { historyPanel.hidden = true; ask(prompt.dataset.prompt); return; }
    const action = event.target.closest("[data-action]")?.dataset.action;
    if (action === "close") close();
    if (action === "new") newConversation();
    if (action === "history") { showHistory(historyPanel.hidden); }
    if (action === "expand") { expanded = !expanded; widget.dataset.expanded = String(expanded); const button = widget.querySelector('[data-action="expand"]'); button.innerHTML = svg(expanded ? "shrink" : "expand"); button.setAttribute("aria-label", expanded ? "Reduzir painel" : "Expandir painel"); button.title = expanded ? "Reduzir painel" : "Expandir painel"; }
  });
  widget.addEventListener("keydown", event => {
    if (event.key === "Escape") {
      event.stopPropagation();
      if (historyPanel.hidden) close();
      else { showHistory(false); historyButton.focus(); }
    }
    if (event.key === "Tab") {
      const controls = [...widget.querySelectorAll("button:enabled, textarea")].filter(el => el.getClientRects().length);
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
