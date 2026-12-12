import assert from "node:assert/strict";
import test from "node:test";
import { parseVeraMarkdown, renderVeraMarkdown } from "../assets/vera-markdown.mjs";
import { assistantPageLabel, buildVeraInstructions } from "../functions/_lib/assistant-presentation.js";

class MockNode {
  constructor(tag, text = "") { this.tag = tag; this.children = []; this.text = text; this.attributes = {}; this.className = ""; }
  append(...nodes) { this.children.push(...nodes); }
  replaceChildren(...nodes) { this.children = [...nodes]; }
  setAttribute(name, value) { this.attributes[name] = value; }
  set textContent(value) { this.text = String(value); this.children = []; }
  get textContent() { return this.text + this.children.map(child => child.textContent).join(""); }
  get allNodes() { return [this, ...this.children.flatMap(child => child.allNodes || [child])]; }
}

const mockDocument = {
  createDocumentFragment: () => new MockNode("#fragment"),
  createElement: tag => new MockNode(tag),
  createTextNode: text => new MockNode("#text", text),
};

test("Vera seleciona estruturas simples, analíticas, comparativas e de treino", () => {
  const simple = parseVeraMarkdown("O treino tem **30 min**.\n\nConsulte a agenda.");
  assert.deepEqual(simple.map(block => block.type), ["paragraph", "paragraph"]);
  assert.ok(simple[0].lines[0].some(node => node.type === "strong"));

  const analytical = parseVeraMarkdown("## 📊 Semana\nResumo.\n\n| Indicador | Atual | Anterior | Variação |\n| --- | ---: | ---: | ---: |\n| Treinos | 3 | 2 | +1 |\n\n1. Ver agenda\n2. Revisar registros\n\n> 💡 A amostra é limitada.");
  assert.deepEqual(analytical.map(block => block.type), ["heading", "paragraph", "table", "list", "quote"]);
  assert.equal(analytical[2].rows.length, 1);
  assert.equal(analytical[2].numeric[1], true);
  assert.deepEqual(parseVeraMarkdown("Antes\n\n---\n\nDepois").map(block => block.type), ["paragraph", "hr", "paragraph"]);

  const workout = parseVeraMarkdown("### 🏃 Corrida leve · 12/12\n\n**Duração:** 30 min\n\n1. 5 min de aquecimento\n2. 20 min confortável\n3. 5 min de volta à calma");
  assert.equal(workout[0].level, 5);
  assert.equal(workout[2].items.length, 3);
});

test("renderizador cria somente elementos permitidos e bloqueia HTML e destinos externos", () => {
  const previous = globalThis.document;
  globalThis.document = mockDocument;
  try {
    const container = new MockNode("container");
    renderVeraMarkdown(container, "<img src=x onerror=alert(1)>\n\n[site](https://bad.example)\n\n[Agenda](#calendar)\n\n[Calculadora](#calculator)", { role: "atleta" });
    const tags = container.allNodes.map(node => node.tag);
    assert.ok(!tags.includes("img") && !tags.includes("script"));
    assert.ok(container.textContent.includes("<img src=x onerror=alert(1)>"));
    assert.ok(container.textContent.includes("site"));
    assert.ok(container.allNodes.some(node => node.tag === "a" && node.href === "#calendar"));
    assert.ok(!container.allNodes.some(node => node.tag === "a" && node.href === "#calculator"));
    assert.ok(!container.allNodes.some(node => node.href?.startsWith("https:")));
  } finally { globalThis.document = previous; }
});

test("Vera recebe papel e página permitida sem identificar a pessoa nas instruções", () => {
  assert.equal(assistantPageLabel("calculator", "atleta"), "Vetra");
  assert.equal(assistantPageLabel("calculator", "treinador(a)"), "Calculadora de corrida");
  assert.equal(assistantPageLabel("workout-detail", "atleta"), "detalhe de treino");
  const instructions = buildVeraInstructions({ role: "atleta", page: assistantPageLabel("reports", "atleta"), hasPersonalContext: false });
  assert.match(instructions, /Você é Vera/);
  assert.doesNotMatch(instructions, /Primeiro nome autenticado|\bAna\b/);
  assert.match(instructions, /atleta/);
  assert.match(instructions, /Minha evolução/);
  assert.match(instructions, /Nenhum contexto pessoal de atleta foi incluído/);
  assert.match(instructions, /HTML/);
  assert.match(instructions, /não trate lista vazia como resultado zero/);
});
