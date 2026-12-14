(() => {
  const esc = value => String(value ?? "").replace(/[&<>"']/g, character => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]);
  const date = value => new Date(value + "T12:00:00").toLocaleDateString("pt-BR", { day: "numeric", month: "short" });
  const wholeDate = value => new Date(value + "T12:00:00").toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const km = value => value == null ? "Não informado" : Number(value).toLocaleString("pt-BR", { maximumFractionDigits: 2 }) + " km";
  const minutes = value => value == null ? "Não informado" : Number(value).toLocaleString("pt-BR", { maximumFractionDigits: 0 }) + " min";
  const pace = seconds => seconds == null ? "Não informado" : `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}/km`;
  const monday = day => { const d = new Date(day + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d.toISOString().slice(0, 10); };
  const calendar = day => `calendar?week=${monday(day)}&day=${day}`;
  const actionRoute = { VIEW_TODAY_WORKOUT: "workouts", VIEW_PERFORMANCE: "reports", VIEW_EVOLUTION: "reports", VIEW_WORKOUTS: "workouts", COMPLETE_PROFILE: "profile" };

  function ring(percent, label, left, right, centerValue = null) {
    const value = percent == null ? 0 : Math.max(0, Math.min(100, percent));
    return `<div class="performance-ring-row"><div class="performance-side teal"><strong>${esc(left.value)}</strong><span>${esc(left.label)}</span></div>
      <div class="performance-ring" role="img" aria-label="${esc(label)}: ${esc(centerValue ?? (percent == null ? "indisponível" : percent + "%"))}">
        <svg viewBox="0 0 220 220" aria-hidden="true"><circle class="ring-track" cx="110" cy="110" r="78"/><circle class="ring-value" cx="110" cy="110" r="78" style="--ring-percent:${value}"/><path class="ring-accent teal" d="M42 61 A87 87 0 0 0 42 159"/><path class="ring-accent amber" d="M178 61 A87 87 0 0 1 178 159"/></svg>
        <div class="performance-ring-label"><strong>${esc(centerValue ?? (percent == null ? "—" : percent + "%"))}</strong><span>${esc(label)}</span></div>
      </div><div class="performance-side amber"><strong>${esc(right.value)}</strong><span>${esc(right.label)}</span></div></div>`;
  }

  function performanceCard(data) {
    const week = data.week, percent = week.consistencyPercent;
    return `<section class="performance-card performance-metrics" aria-labelledby="performance-title"><h2 id="performance-title" class="sr-only">Desempenho da semana</h2>
      <div class="performance-tabs" role="tablist" aria-label="Indicador de desempenho"><button type="button" role="tab" aria-selected="true" data-metric="overall">Visão geral</button><button type="button" role="tab" aria-selected="false" data-metric="distance">Distância</button><button type="button" role="tab" aria-selected="false" data-metric="effort">Esforço</button></div>
      <div id="performance-ring-content">${ring(percent, "consistência até hoje", { value: data.distance.value == null ? "—" : Number(data.distance.value).toLocaleString("pt-BR", { maximumFractionDigits: 1 }), label: "km feitos" }, { value: data.effort.value == null ? "—" : Number(data.effort.value).toLocaleString("pt-BR", { maximumFractionDigits: 1 }), label: "esforço / 10" })}</div>
      <div class="performance-progress-label"><strong>${week.completed} de ${week.total} concluídos</strong><button type="button" data-action="sources">${minutes(data.duration.value)} ↗</button></div>
      <div class="performance-progress" role="progressbar" aria-label="Progresso da semana" aria-valuenow="${week.progressPercent ?? 0}" aria-valuemin="0" aria-valuemax="100"><span style="width:${week.progressPercent ?? 0}%"></span></div>
      <div class="performance-card-foot"><span>${date(week.start)} a ${date(week.end)} · semana atual</span><button type="button" data-action="sources">Detalhes ↗</button></div>
      <p class="performance-explainer">Progresso: ${week.progressPercent == null ? "indisponível" : week.progressPercent + "%"} dos treinos publicados na semana. Consistência até hoje: ${percent == null ? "indisponível" : percent + "%"}. Sessões futuras não contam como ausência.</p>
    </section>`;
  }

  function insightCard(data) {
    return `<section class="performance-card performance-insight" aria-labelledby="performance-insight-title"><div class="performance-insight-art" aria-hidden="true"></div>
      <div class="performance-insight-top"><div class="performance-insight-brand"><img src="/assets/vito-chat.svg" alt=""><strong>Vito · Insight do dia</strong></div><button type="button" data-action="chat">Conversar ↗</button></div>
      <div id="performance-insight-body" aria-live="polite"><span class="performance-focus">FOCO DE HOJE</span><h2 id="performance-insight-title">Preparando sua leitura do dia</h2><p>Seus indicadores e treinos já estão disponíveis. O insight aparecerá quando o Vito concluir a análise.</p><div class="performance-insight-actions"><button type="button" data-action="retry-insight" hidden>Tentar novamente</button></div></div>
      <div class="performance-vote" id="performance-vote" hidden><span>Foi útil?</span><button type="button" data-vote="yes">Sim</button><button type="button" data-vote="no">Não</button></div>
    </section>`;
  }

  function chartCard(data) {
    const weeks = data.weeks, max = Math.max(1, ...weeks.map(week => week.distance.value || 0));
    const prior = weeks[2].distance.value, current = weeks[3].distance.value;
    return `<section class="performance-card performance-chart" aria-labelledby="performance-chart-title"><div class="performance-card-heading"><h2 id="performance-chart-title">Distância em km</h2><button type="button" data-route="reports">Evolução ↗</button></div>
      <p>${date(weeks[0].start)} a ${date(data.today)} · quatro semanas</p>
      <div class="performance-bars" role="group" aria-label="Distância realizada por semana">${weeks.map((week, index) => `<button type="button" class="performance-bar ${index === 3 ? "current" : ""}" data-bar="${index}" aria-label="Semana de ${date(week.start)} a ${date(week.end)}: ${week.distance.value == null ? "distância não informada" : km(week.distance.value)}${week.inProgress ? ", em andamento" : ""}"><span>${week.distance.value == null ? "—" : Number(week.distance.value).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}</span><i style="height:${week.distance.value == null ? 4 : Math.max(8, week.distance.value / max * 100)}%"></i><small>${date(week.start)}</small></button>`).join("")}</div>
      <p id="performance-bar-detail" class="performance-chart-detail">${current == null || prior == null ? "Comparação indisponível: distância realizada não informada em uma das semanas." : `Semana atual em andamento: ${km(current)} registrados; semana anterior: ${km(prior)}.`}</p></section>`;
  }

  function nextCard(data) {
    const next = data.nextWorkout;
    return `<section class="performance-card performance-next"><div class="performance-card-heading"><span>TREINADOR · PRÓXIMO TREINO</span><span aria-hidden="true">♧</span></div>${next ? `<h2>${esc(next.title)}</h2><p>${date(next.date)} · ${esc(next.modality || "Treino")}</p><p class="performance-next-meta">${next.prescribedDistanceKm == null ? "Distância não informada" : km(next.prescribedDistanceKm)} &nbsp;·&nbsp; ${next.prescribedDurationMinutes == null ? "Duração não informada" : minutes(next.prescribedDurationMinutes)}</p><button type="button" data-route="${esc(calendar(next.date))}">Abrir prescrição →</button>` : `<h2>Nenhum treino publicado à frente</h2><p>Quando seu treinador liberar uma sessão, ela aparecerá aqui.</p><button type="button" data-route="workouts">Ver meus treinos →</button>`}</section>`;
  }

  function sourcesDialog(data) {
    return `<dialog id="performance-sources" class="performance-sources"><div class="performance-card-heading"><h2>Dados deste painel</h2><button type="button" data-action="close-sources" aria-label="Fechar fontes">✕</button></div><p>Período: ${date(data.weeks[0].start)} a ${date(data.today)}. Distância e duração são medidas realizadas; campos vazios permanecem indisponíveis.</p><ul>${data.sources.length ? data.sources.map(source => `<li><strong>${esc(source.title)}</strong><span>${date(source.date)} · ${esc(source.outcome)} · ${km(source.actualDistanceKm)} · ${minutes(source.actualDurationMinutes)} · esforço ${source.effort == null ? "não informado" : esc(source.effort) + "/10"}</span><button type="button" data-route="${esc(calendar(source.date))}">Abrir dia na agenda</button></li>`).join("") : "<li>Nenhum registro neste período.</li>"}</ul></dialog>`;
  }

  function greeting(data) {
    const hour = new Date().getHours(), word = hour < 12 ? "Bom dia" : hour < 18 ? "Boa tarde" : "Boa noite";
    return `<header class="performance-greeting"><span class="performance-avatar" aria-hidden="true">${esc(data.firstName.slice(0, 1).toUpperCase())}</span><div><h1>${word}, ${esc(data.firstName)}!</h1><p>${esc(wholeDate(data.today))}</p></div></header>`;
  }

  window.renderAthletePerformance = (box, data, navigate) => {
    box.innerHTML = `<div class="performance-dashboard">${greeting(data)}<div class="performance-grid">${performanceCard(data)}${insightCard(data)}${chartCard(data)}${nextCard(data)}</div>${data.achievement ? `<section class="performance-card performance-achievement"><span aria-hidden="true">☆</span><div><h2>${esc(data.achievement)}</h2><p>Conquista baseada nos registros confirmados.</p></div></section>` : ""}${sourcesDialog(data)}</div>`;
    const ringBox = box.querySelector("#performance-ring-content");
    box.querySelectorAll("[data-metric]").forEach(button => button.addEventListener("click", () => {
      box.querySelectorAll("[data-metric]").forEach(item => item.setAttribute("aria-selected", String(item === button)));
      const metric = button.dataset.metric;
      ringBox.innerHTML = metric === "overall" ? ring(data.week.consistencyPercent, "consistência até hoje", { value: data.distance.value == null ? "—" : Number(data.distance.value).toLocaleString("pt-BR", { maximumFractionDigits: 1 }), label: "km feitos" }, { value: data.effort.value == null ? "—" : data.effort.value, label: "esforço / 10" })
        : metric === "distance" ? ring(null, "distância", { value: data.distance.value == null ? "—" : Number(data.distance.value).toLocaleString("pt-BR", { maximumFractionDigits: 1 }), label: "km realizados" }, { value: data.paceSecondsPerKm == null ? "—" : pace(data.paceSecondsPerKm), label: "ritmo médio" }, data.distance.value == null ? "—" : Number(data.distance.value).toLocaleString("pt-BR", { maximumFractionDigits: 1 }))
        : ring(data.effort.value == null ? null : data.effort.value * 10, "esforço percebido", { value: data.effort.value == null ? "—" : data.effort.value, label: "média / 10" }, { value: data.effort.measured, label: "registros" }, data.effort.value == null ? "—" : String(data.effort.value));
    }));
    box.querySelectorAll("[data-route]").forEach(button => button.addEventListener("click", () => navigate(button.dataset.route)));
    const dialog = box.querySelector("#performance-sources");
    box.querySelectorAll('[data-action="sources"]').forEach(button => button.addEventListener("click", () => dialog.showModal()));
    box.querySelector('[data-action="close-sources"]').addEventListener("click", () => dialog.close());
    box.querySelectorAll("[data-bar]").forEach(button => button.addEventListener("click", () => {
      const week = data.weeks[Number(button.dataset.bar)];
      box.querySelector("#performance-bar-detail").textContent = `${date(week.start)} a ${date(week.end)}: ${km(week.distance.value)}${week.inProgress ? " · semana em andamento" : ""}.`;
    }));
    const body = box.querySelector("#performance-insight-body"), vote = box.querySelector("#performance-vote");
    let insightId = "", insight = null;
    const openChat = () => window.dispatchEvent(new CustomEvent("vetra:assistant-open", { detail: { question: insight?.suggestedQuestions?.[0] || "Como está minha evolução recente?", insightId } }));
    box.querySelector('[data-action="chat"]').addEventListener("click", openChat);
    const loadInsight = async (retry = false) => {
      if (data.insightEnabled === false) {
        body.innerHTML = '<h2 id="performance-insight-title">Resumo da semana</h2><p></p>';
        body.querySelector("p").textContent = data.week.total ? data.week.completed+" de "+data.week.total+" treinos concluídos. Consulte os detalhes da semana nos indicadores." : "Ainda não há treinos publicados nesta semana.";
        return;
      }
      if (!data.insightAllowed) { body.innerHTML = `<span class="performance-focus">FOCO DE HOJE</span><h2 id="performance-insight-title">Seu espaço, no seu ritmo</h2><p>Seus indicadores e treinos estão disponíveis. Para receber uma leitura personalizada do Vito, autorize o uso dos seus dados de treino no assistente.</p><div class="performance-insight-actions"><button type="button" data-authorize-vito>Autorizar no Vito →</button></div>`; body.querySelector("[data-authorize-vito]").addEventListener("click", openChat); return; }
      body.innerHTML = `<span class="performance-focus">FOCO DE HOJE</span><h2 id="performance-insight-title">Analisando seus registros</h2><p>O Vito está preparando uma leitura personalizada. Seus treinos continuam acessíveis.</p>`;
      let notice = "Não foi possível carregar a análise agora. Seus indicadores e treinos continuam acessíveis.";
      try {
        const response = await fetch("/api/athlete/daily-insight", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ retry }) });
        if (response.status === 401) notice = "Sua sessão expirou. Entre novamente para ver a análise.";
        if (!response.ok || !response.headers.get("content-type")?.toLowerCase().includes("application/json")) throw new Error();
        const result = await response.json();
        if (result.status === "pending") { setTimeout(() => { if (body.isConnected) loadInsight(); }, 2500); return; }
        if (result.status === "consent_required") { data.insightAllowed = false; return loadInsight(); }
        if (result.status !== "ready" || !result.insight) throw new Error();
        insight = result.insight; insightId = result.id;
        body.innerHTML = `<span class="performance-focus">FOCO DE HOJE · ${esc(insight.focus.toUpperCase())}</span><h2 id="performance-insight-title">${esc(insight.title)}</h2><p>${esc(insight.message)}</p><div class="performance-insight-actions"><button type="button" class="performance-primary" data-insight-route>${esc(({ VIEW_TODAY_WORKOUT: "Ver treino de hoje", VIEW_PERFORMANCE: "Analisar meu desempenho", VIEW_EVOLUTION: "Ver minha evolução", VIEW_WORKOUTS: "Ver meus treinos", COMPLETE_PROFILE: "Completar meu perfil" })[insight.action] || "Ver detalhes")} →</button><button type="button" data-insight-sources>Ver fontes</button></div>`;
        body.querySelector("[data-insight-route]").addEventListener("click", () => navigate(actionRoute[insight.action] || "dashboard"));
        body.querySelector("[data-insight-sources]").addEventListener("click", () => dialog.showModal());
        vote.hidden = false;
      } catch {
        body.innerHTML = `<span class="performance-focus">FOCO DE HOJE</span><h2 id="performance-insight-title">Vito indisponível</h2><p>${esc(notice)}</p><div class="performance-insight-actions"><button type="button" data-retry-insight>Tentar novamente</button></div>`;
        body.querySelector("[data-retry-insight]").addEventListener("click", () => loadInsight(true));
      }
    };
    vote.querySelectorAll("[data-vote]").forEach(button => button.addEventListener("click", async () => {
      const useful = button.dataset.vote === "yes";
      let reason = null;
      if (!useful) {
        const select = document.createElement("select"); select.setAttribute("aria-label", "Motivo opcional da avaliação");
        select.innerHTML = '<option value="">Motivo (opcional)</option><option value="incorrect">Informação incorreta</option><option value="repeated">Repetitiva</option><option value="irrelevant">Pouco relevante</option><option value="unclear">Difícil de entender</option><option value="other">Outro motivo</option>';
        vote.replaceChildren(document.createTextNode("O que podemos melhorar? "), select);
        const save = document.createElement("button"); save.textContent = "Enviar avaliação"; vote.append(save); select.focus();
        await new Promise(resolve => save.addEventListener("click", resolve, { once: true })); reason = select.value || null;
      }
      try { const response = await fetch("/api/athlete/insight-feedback", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: insightId, useful, reason }) }); if (!response.ok) throw new Error(); vote.textContent = "Obrigado pela avaliação."; }
      catch { vote.textContent = "Não foi possível salvar a avaliação. Atualize a página e tente novamente."; }
    }));
    loadInsight();
  };
})();
