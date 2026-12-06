const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, char => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
}[char]));

const dateLabel = value => new Date(`${value}T12:00:00`).toLocaleDateString("pt-BR", {
  day: "2-digit", month: "short", year: "numeric"
});
const number = (value, digits = 1) => Number.isFinite(value)
  ? value.toLocaleString("pt-BR", { maximumFractionDigits: digits }) : "Sem dado";
const statusLabel = outcome => ({
  completed: "Concluído", partial: "Parcial", missed: "Não realizado"
}[outcome] || "Sem registro");

export function buildEvolutionReportHtml({ data, athleteName }) {
  const { current, weeks, minutes, km, effort } = data;
  const records = data.records || [];
  const noData = value => value === null || value === undefined || !Number.isFinite(value);
  const shown = (value, digits, suffix) => noData(value) ? `0${suffix}` : `${number(value, digits)}${suffix}`;
  const dateRange = `${dateLabel(current.from)} a ${dateLabel(current.to)}`;
  const summary = current.score === null
    ? "Ainda sem dados suficientes para calcular a proporção de conclusões registradas."
    : `${current.completed} de ${current.total} sessões previstas foram registradas como concluídas (${current.score}%).`;
  const rows = records.length ? records.map(record => `<tr>
    <td>${dateLabel(record.workout_date)}</td><td>${escapeHtml(record.title)}</td><td>${statusLabel(record.outcome)}</td>
    <td>${shown(record.minutes, 1, " min")}</td><td>${shown(record.km, 3, " km")}</td>
    <td>${noData(record.effort) ? "0/10" : `${number(record.effort, 1)}/10`}</td>
  </tr>`).join("") : '<tr><td colspan="6">Nenhum treino previsto no período.</td></tr>';
  const weekSummary = weeks.map(week => {
    const label = `${dateLabel(week.from)} a ${dateLabel(week.to)}`;
    if (!week.total) return `${label}: nenhuma sessão prevista`;
    if (week.score === null) return `${label}: 0 de ${week.total} conclusões registradas; ${week.unknown} sem registro.`;
    return `${label}: ${week.completed} de ${week.total} concluídos`;
  });
  const trend = weeks.every(week => week.score === null)
    ? "Ainda sem dados semanais suficientes para descrever a tendência."
    : `Registros semanais: ${weekSummary.join(" · ")}.`;
  const completedSummary = current.score === null
    ? summary
    : `${current.completed} de ${current.total} sessões concluídas (${current.score}%). Também há ${current.partial} parcial(is), ${current.missed} não realizado(s) e ${current.unknown} sem registro.`;
  const measureSummary = `Tempo em ${minutes.count} registro(s), distância em ${km.count} e esforço em ${effort.count}. Medidas sem valor aparecem como 0; a contagem mostra quando não há amostra.`;
  const effortSummary = effort.value === null
    ? "0/10 exibido por falta de amostras; não representa uma média calculada."
    : `Média de ${number(effort.value, 1)}/10 em ${effort.count} registro(s) de esforço autorrelatado.`;
  const score = `${current.score ?? 0}<small>/100</small>`;
  const completedValue = `${current.completed} de ${current.total}`;

  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Relatório de evolução · ${escapeHtml(athleteName)}</title><style>
  @page{size:A4;margin:12mm}*{box-sizing:border-box}body{margin:0;background:#eef3f4;color:#183446;font:11px/1.5 Arial,Helvetica,sans-serif}.toolbar{position:sticky;top:0;display:flex;justify-content:space-between;align-items:center;gap:12px;padding:12px max(16px,calc((100vw - 900px)/2));background:#102b40;color:white}.toolbar a{color:white}.toolbar button{min-height:44px;padding:9px 16px;border:0;border-radius:8px;background:#c9f044;color:#102b40;font:700 14px Arial;cursor:pointer}.toolbar button:focus-visible,.toolbar a:focus-visible{outline:3px solid white;outline-offset:3px}.report{width:min(calc(100% - 24px),850px);margin:22px auto;padding:34px 38px;background:white;box-shadow:0 10px 32px #102b4018}.top{display:flex;justify-content:space-between;align-items:center;padding-bottom:14px;border-bottom:1px solid #dce5e8}.brand{font-weight:800;font-size:19px;color:#102b40}.mark{display:inline-grid;place-items:center;width:29px;height:29px;margin-right:6px;border-radius:8px;background:linear-gradient(145deg,#2c91d5,#31ad8a 62%,#c9f044)}.top small{color:#6b7e88;font-size:9px}.eyebrow{margin:22px 0 3px;color:#237968;font-size:9px;font-weight:800;letter-spacing:1.5px}.title{margin:0;color:#102b40;font-size:26px}.subtitle{margin:5px 0 16px;color:#667b86}.score{display:grid;grid-template-columns:110px 1fr;align-items:center;gap:20px;padding:18px 20px;border-radius:14px;background:#102b40;color:white}.ring{display:grid;place-items:center;width:98px;height:98px;border:9px solid #c9f044;border-left-color:#405c70;border-radius:50%;font-size:24px;font-weight:800;text-align:center}.ring small{font-size:10px}.score h2{margin:0;font-size:18px}.score p{margin:5px 0;color:#d4e1e7}.kicker{color:#c9f044;font-size:9px;letter-spacing:1.2px;font-weight:800}.formula{font-size:9px}.stats{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:12px 0}.stat{min-height:77px;padding:10px;border:1px solid #dce5e8;border-radius:9px}.stat small{display:block;color:#647b86;font-size:9px}.stat b{display:block;margin:4px 0;color:#102b40;font-size:16px}.stat span{font-size:8px;color:#536b76}.section{margin-top:16px}.section h2{margin:0 0 4px;color:#102b40;font-size:15px}.section>p{margin:3px 0 8px;color:#647b86;font-size:9px}.insights{display:grid;grid-template-columns:repeat(2,1fr);gap:8px}.insight{padding:10px 11px;border-left:3px solid #237968;background:#eff6f2;color:#526a70;font-size:9px}.insight b{display:block;margin-bottom:3px;color:#183f36;font-size:10px}.table{width:100%;border-collapse:collapse;font-size:8.5px}.table th{padding:7px 6px;background:#eaf0f2;text-align:left}.table td{padding:7px 6px;border-bottom:1px solid #e8edef;vertical-align:top}.table tr:nth-child(even) td{background:#fafcfc}.note{margin-top:10px;padding:9px 11px;background:#f2f5f6;color:#536b76;font-size:8.5px}.footer{margin-top:10px;padding-top:8px;border-top:1px solid #dce5e8;color:#74858e;font-size:8px}.weekly{margin:0;padding-left:18px}.weekly li{margin:3px 0}
  @media(max-width:600px){.report{width:calc(100% - 12px);margin:7px auto;padding:20px 15px}.toolbar{padding:9px 12px}.stats{grid-template-columns:repeat(2,minmax(0,1fr))}.score{grid-template-columns:78px 1fr;gap:12px;padding:13px}.ring{width:74px;height:74px;font-size:18px;border-width:7px}.title{font-size:22px}.table{font-size:8px;table-layout:fixed;overflow-wrap:anywhere}.table th,.table td{padding:5px 3px}.insights{grid-template-columns:1fr}}
  @media print{body{background:white;font-size:10px}.toolbar{display:none}.report{width:auto;max-width:none;margin:0;padding:0;box-shadow:none}.table tr{break-inside:avoid}.score{print-color-adjust:exact;-webkit-print-color-adjust:exact}.stat,.insight,.note,.table th,.table tr:nth-child(even) td{print-color-adjust:exact;-webkit-print-color-adjust:exact}}
  </style></head><body><header class="toolbar"><a href="/app.html#reports">Voltar à evolução</a><strong>Prévia do relatório</strong><button id="print-report" type="button">Imprimir / salvar como PDF</button></header><main class="report">
  <header class="top"><div class="brand"><span class="mark">V</span>vetra</div><small>RELATÓRIO DE EVOLUÇÃO · DADOS DA CONTA</small></header>
  <p class="eyebrow">MINHA EVOLUÇÃO</p><h1 class="title">Relatório de treinos</h1><p class="subtitle">${escapeHtml(athleteName)} · Período de ${dateRange}</p>
  <section class="score"><div class="ring">${score}</div><div><p class="kicker">INDICADOR PRINCIPAL</p><h2>Consistência de treinos</h2><p>${summary}</p><p class="formula">Fórmula: sessões concluídas ÷ sessões publicadas e vencidas × 100, arredondadas ao inteiro mais próximo. ${current.total} sessão(ões) no cálculo. Parciais, não realizados e sem registro entram no denominador, não no numerador.</p></div></section>
  <section class="stats"><div class="stat"><small>Treinos concluídos</small><b>${completedValue}</b><span>${current.total} sessões consideradas · ${current.partial} parcial(is) · ${current.missed} não realizado(s) · ${current.unknown} sem registro</span></div><div class="stat"><small>Tempo registrado</small><b>${shown(minutes.value,1," min")}</b><span>${minutes.count} registro(s)</span></div><div class="stat"><small>Distância registrada</small><b>${shown(km.value,3," km")}</b><span>${km.count} registro(s)</span></div><div class="stat"><small>Esforço percebido médio</small><b>${effort.value === null ? "0/10" : `${number(effort.value,1)}/10`}</b><span>${effort.count} registro(s)</span></div></section>
  <section class="section"><h2>Insights do período</h2><p>Descrições verificáveis, baseadas nas sessões desta janela.</p><div class="insights"><div class="insight"><b>Conclusões registradas</b>${completedSummary}</div><div class="insight"><b>Tendência semanal</b>${trend}</div><div class="insight"><b>Medidas disponíveis</b>${measureSummary}</div><div class="insight"><b>Esforço percebido</b>${effortSummary}</div></div></section>
  <section class="section"><h2>Registros por treino</h2><p>Medidas sem valor aparecem como zero; a contagem de registros indica quando não há amostra.</p><table class="table"><thead><tr><th>Data</th><th>Treino</th><th>Situação</th><th>Tempo</th><th>Distância</th><th>Esforço</th></tr></thead><tbody>${rows}</tbody></table></section>
  <section class="section"><h2>Consistência por semana</h2><ol class="weekly">${weekSummary.map(week => `<li>${week}</li>`).join("")}</ol><p>O texto semanal é a alternativa legível ao gráfico da tela.</p></section>
  <p class="note"><b>Como interpretar:</b> O zero exibido quando falta uma medida é visual e não representa uma média calculada. “Sem registro” não confirma que o treino não aconteceu. O indicador resume registros no app e não é diagnóstico, avaliação de saúde ou previsão de desempenho. Descansos, cancelamentos e sessões substituídas não entram na base.</p><footer class="footer">Gerado pela Vetra · período de ${dateRange}</footer>
  </main></body></html>`;
}

export function writeEvolutionReport(printWindow, report) {
  printWindow.document.open();
  printWindow.document.write(buildEvolutionReportHtml(report));
  printWindow.document.close();
  printWindow.document.getElementById("print-report").addEventListener("click", () => printWindow.print());
  printWindow.focus();
}
