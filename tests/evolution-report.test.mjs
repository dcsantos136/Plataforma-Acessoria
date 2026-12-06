import assert from "node:assert/strict";
import test from "node:test";
import { buildEvolutionReportHtml } from "../assets/evolution-report.js";

const base = {
  current: { from:"2026-11-09", to:"2026-12-06", total:4, completed:1, partial:1, missed:1, unknown:1, score:25 },
  weeks: [
    { from:"2026-11-09", to:"2026-11-15", total:1, completed:1, partial:0, missed:0, unknown:0, score:100 },
    { from:"2026-11-16", to:"2026-11-22", total:1, completed:0, partial:1, missed:0, unknown:0, score:0 },
    { from:"2026-11-23", to:"2026-11-29", total:1, completed:0, partial:0, missed:1, unknown:0, score:0 },
    { from:"2026-11-30", to:"2026-12-06", total:1, completed:0, partial:0, missed:0, unknown:1, score:null },
  ],
  minutes:{count:2,value:55}, km:{count:1,value:5.25}, effort:{count:1,value:6},
  records:[
    {workout_date:"2026-11-09",title:"Rodagem leve",outcome:"completed",minutes:35,km:5.25,effort:6},
    {workout_date:"2026-11-16",title:"Técnica",outcome:"partial",minutes:20,km:null,effort:null},
    {workout_date:"2026-11-23",title:"Intervalos",outcome:"missed",minutes:null,km:null,effort:null},
    {workout_date:"2026-11-30",title:"Longo",outcome:null,minutes:null,km:null,effort:null},
  ],
};

test("relatório apresenta os mesmos valores e situações enviados pela API da tela", () => {
  const html = buildEvolutionReportHtml({ data:base, athleteName:"Atleta Exemplo" });
  for (const value of ["Atleta Exemplo", "09 de nov. de 2026", "1 de 4 sessões", "25%", "5,25 km", "Rodagem leve", "Concluído", "Parcial", "Não realizado", "Sem registro", "Tendência semanal", "@media print", "@media(max-width:600px)", "focus-visible", "Imprimir / salvar como PDF"]) {
    assert.ok(html.includes(value), `relatório deve conter ${value}`);
  }
  assert.equal((html.match(/<tr>/g) || []).length, 5);
});

test("relatório mostra zeros para medidas ausentes e identifica a falta de amostra", () => {
  const empty = {
    ...base,
    current:{from:"2026-11-09",to:"2026-12-06",total:0,completed:0,partial:0,missed:0,unknown:0,score:null},
    weeks:base.weeks.map(week=>({...week,total:0,completed:0,partial:0,missed:0,unknown:0,score:null})),
    minutes:{count:0,value:null},km:{count:0,value:null},effort:{count:0,value:null},records:[],
  };
  const html = buildEvolutionReportHtml({ data:empty, athleteName:"Sem amostra" });
  assert.ok(html.includes("Ainda sem dados"));
  assert.ok(html.includes("0 min"));
  assert.ok(html.includes("0 km"));
  assert.ok(html.includes("0/10"));
  assert.ok(html.includes("0<small>/100</small>"));
  assert.ok(html.includes("O zero exibido quando falta uma medida é visual"));
  assert.ok(html.includes("Nenhum treino previsto no período."));
});
