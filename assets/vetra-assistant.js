(() => {
  const state = { history: [], busy: false };
  const esc = value => String(value || "").replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));

  function render(box) {
    state.history = [];
    box.innerHTML = `<section class="vetra-assistant">
      <header class="assistant-heading"><div><span class="assistant-eyebrow">CONHECIMENTO DA VETRA</span><h1>Assistente Vetra</h1><p>Pergunte sobre o app, registros de treino e esforço percebido.</p></div><span class="assistant-mark" aria-hidden="true">✳</span></header>
      <aside class="assistant-notice"><b>Orientação com limites claros</b><span>As respostas vêm de materiais da Vetra. Para mudanças no seu plano ou questões de saúde, procure seu treinador e um profissional de saúde.</span></aside>
      <div class="assistant-suggestions" aria-label="Sugestões de perguntas"><button type="button" data-suggest="Como registro um treino na Vetra?">Como registro um treino?</button><button type="button" data-suggest="O que significa esforço percebido?">O que é esforço percebido?</button><button type="button" data-suggest="Como funciona o feedback do treinador?">Como funciona o feedback?</button></div>
      <div class="assistant-thread" id="assistant-thread" role="log" aria-live="polite" aria-relevant="additions text"><div class="assistant-welcome"><b>Olá! Como posso ajudar?</b><p>Estou começando com uma base pequena da Vetra. Quando ela não cobrir uma pergunta, vou avisar.</p></div></div>
      <form class="assistant-form" id="assistant-form"><label class="assistant-visually-hidden" for="assistant-question">Sua pergunta</label><textarea id="assistant-question" maxlength="1200" rows="2" placeholder="Escreva sua pergunta…" required></textarea><button class="primary-button" type="submit">Enviar <span aria-hidden="true">➤</span></button></form>
      <p class="assistant-privacy">Não inclua dados de saúde ou informações pessoais na pergunta. As conversas deste protótipo ficam somente nesta página e não são gravadas no banco da Vetra.</p>
      <p class="assistant-status" id="assistant-status" role="status" aria-live="polite"></p>
    </section>`;
    const thread = box.querySelector("#assistant-thread"), form = box.querySelector("#assistant-form"), input = box.querySelector("#assistant-question"), submit = form.querySelector("button");

    function appendMessage(role, text, sources = []) {
      const node = document.createElement("article");
      node.className = `assistant-message ${role === "user" ? "from-user" : "from-assistant"}`;
      const label = role === "user" ? "Você" : "Assistente Vetra";
      const sourceHtml = sources.length ? `<ul class="assistant-sources">${sources.map(source => `<li>${esc(source.title)}</li>`).join("")}</ul>` : "";
      node.innerHTML = `<b>${label}</b><p>${esc(text)}</p>${sourceHtml}`;
      thread.append(node);
      node.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }

    async function ask(question) {
      const text = question.trim();
      if (!text || state.busy) return;
      state.busy = true;
      appendMessage("user", text);
      input.value = "";
      input.disabled = true;
      submit.disabled = true;
      box.querySelector("#assistant-status").textContent = "Buscando nas orientações da Vetra…";
      try {
        const response = await fetch("/api/assistant/chat", {
          method: "POST",
          credentials: "same-origin",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ message: text, history: state.history.slice(-6) })
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.error || "Não foi possível responder agora.");
        appendMessage("model", result.answer, result.sources || []);
        state.history.push({ role: "user", text }, { role: "model", text: result.answer });
        state.history = state.history.slice(-8);
        box.querySelector("#assistant-status").textContent = result.answeredFromKnowledge ? "Resposta baseada nas fontes exibidas." : "Resposta limitada ao material disponível.";
      } catch (error) {
        appendMessage("model", error.message || "Não foi possível responder agora.");
        box.querySelector("#assistant-status").textContent = "A mensagem não foi salva. Você pode tentar novamente.";
      } finally {
        state.busy = false;
        input.disabled = false;
        submit.disabled = false;
        input.focus();
      }
    }

    form.addEventListener("submit", event => { event.preventDefault(); ask(input.value); });
    box.querySelectorAll("[data-suggest]").forEach(button => button.addEventListener("click", () => ask(button.dataset.suggest)));
    input.addEventListener("keydown", event => {
      if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); form.requestSubmit(); }
    });
  }

  window.VetraAssistantPage = { render };
})();
