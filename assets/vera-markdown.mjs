const INLINE_PATTERN = /(\*\*[^*\n]+\*\*|__[^_\n]+__|\*[^*\n]+\*|_[^_\n]+_|`[^`\n]+`|\[[^\]\n]{1,140}\]\([^\s)]+\))/g;
const NUMERIC_CELL = /^\s*(?:[<>≤≥+-]?\s*)?\d[\d.,:/%\s]*(?:km|m|min|h|s|\/km|%|bpm)?\s*$/i;

function inlineParts(source, allowedRoutes) {
  const nodes = [];
  let cursor = 0;
  for (const match of source.matchAll(INLINE_PATTERN)) {
    const index = match.index ?? 0;
    if (index > cursor) nodes.push({ type: "text", value: source.slice(cursor, index) });
    const token = match[0];
    if (token.startsWith("**") || token.startsWith("__")) {
      nodes.push({ type: "strong", children: inlineParts(token.slice(2, -2), allowedRoutes) });
    } else if (token.startsWith("*") || token.startsWith("_")) {
      nodes.push({ type: "em", children: inlineParts(token.slice(1, -1), allowedRoutes) });
    } else if (token.startsWith("`")) {
      nodes.push({ type: "code", value: token.slice(1, -1) });
    } else {
      const link = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token);
      const route = link?.[2]?.match(/^#([a-z-]+)$/i)?.[1];
      if (link && route && allowedRoutes.has(route)) {
        nodes.push({ type: "link", route, children: inlineParts(link[1], allowedRoutes) });
      } else {
        nodes.push({ type: "text", value: link?.[1] || token });
      }
    }
    cursor = index + token.length;
  }
  if (cursor < source.length) nodes.push({ type: "text", value: source.slice(cursor) });
  return nodes;
}

function splitRow(line) {
  const source = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  return source.split(/(?<!\\)\|/).map(cell => cell.trim().replace(/\\\|/g, "|"));
}

function isTableRule(line) {
  const cells = splitRow(line);
  return cells.length > 0 && cells.every(cell => /^:?-{3,}:?$/.test(cell));
}

function isBlockStart(lines, index) {
  const line = lines[index] || "";
  return /^(#{1,3})\s+/.test(line) || /^\s*(?:[-*+]\s+|\d+[.)]\s+)/.test(line) ||
    /^>\s?/.test(line) || /^\s*(?:-{3,}|\*(?:\s*\*){2,})\s*$/.test(line) ||
    (line.trim().startsWith("|") && isTableRule(lines[index + 1] || ""));
}

export function parseVeraMarkdown(markdown, { role = "atleta" } = {}) {
  const allowedRoutes = new Set(role === "treinador(a)"
    ? ["dashboard", "administration", "athletes", "workouts", "calculator", "calendar", "records", "feedback", "reports", "conversations", "profile", "settings", "notifications"]
    : ["dashboard", "workouts", "running-week", "calendar", "records", "coaches", "conversations", "integrations", "feedback", "reports", "profile", "settings", "notifications"]);
  const lines = String(markdown || "").slice(0, 12000).replace(/\r\n?/g, "\n").split("\n");
  const blocks = [];
  let index = 0;
  while (index < lines.length) {
    const line = lines[index];
    if (!line.trim()) { index += 1; continue; }
    if (/^\s*(?:-{3,}|\*(?:\s*\*){2,})\s*$/.test(line)) { blocks.push({ type: "hr" }); index += 1; continue; }
    const heading = /^(#{1,3})\s+(.+)$/.exec(line);
    if (heading) { blocks.push({ type: "heading", level: heading[1].length + 2, children: inlineParts(heading[2], allowedRoutes) }); index += 1; continue; }
    if (line.trim().startsWith("|") && isTableRule(lines[index + 1] || "")) {
      const head = splitRow(line);
      index += 2;
      const rows = [];
      while (index < lines.length && lines[index].trim().startsWith("|")) { rows.push(splitRow(lines[index])); index += 1; }
      blocks.push({ type: "table", head: head.map(value => inlineParts(value, allowedRoutes)), rows: rows.map(row => row.map(value => inlineParts(value, allowedRoutes))), numeric: head.map((_, column) => rows.length > 0 && rows.every(row => NUMERIC_CELL.test(row[column] || ""))) });
      continue;
    }
    const listMatch = /^\s*(?:([-*+])|(\d+)[.)])\s+(.+)$/.exec(line);
    if (listMatch) {
      const ordered = Boolean(listMatch[2]), items = [];
      while (index < lines.length) {
        const item = /^\s*(?:([-*+])|(\d+)[.)])\s+(.+)$/.exec(lines[index]);
        if (!item || Boolean(item[2]) !== ordered) break;
        items.push(inlineParts(item[3], allowedRoutes)); index += 1;
      }
      blocks.push({ type: "list", ordered, items }); continue;
    }
    if (/^>\s?/.test(line)) {
      const quote = [];
      while (index < lines.length && /^>\s?/.test(lines[index])) { quote.push(lines[index].replace(/^>\s?/, "")); index += 1; }
      blocks.push({ type: "quote", children: inlineParts(quote.join("\n"), allowedRoutes) }); continue;
    }
    const paragraph = [line.trim()]; index += 1;
    while (index < lines.length && lines[index].trim() && !isBlockStart(lines, index)) { paragraph.push(lines[index].trim()); index += 1; }
    blocks.push({ type: "paragraph", lines: paragraph.map(value => inlineParts(value, allowedRoutes)) });
  }
  return blocks;
}

function appendInline(parent, nodes) {
  for (const node of nodes) {
    if (node.type === "text" || node.type === "code") {
      const element = node.type === "code" ? document.createElement("code") : document.createTextNode(node.value);
      if (node.type === "code") element.textContent = node.value;
      parent.append(element);
      continue;
    }
    const tag = node.type === "strong" ? "strong" : node.type === "em" ? "em" : "a";
    const element = document.createElement(tag);
    if (node.type === "link") element.href = `#${node.route}`;
    appendInline(element, node.children);
    parent.append(element);
  }
}

export function renderVeraMarkdown(container, markdown, options) {
  const fragment = document.createDocumentFragment();
  const blocks = parseVeraMarkdown(markdown, options);
  for (const block of blocks) {
    if (block.type === "hr") { fragment.append(document.createElement("hr")); continue; }
    if (block.type === "heading") { const node = document.createElement(`h${block.level}`); appendInline(node, block.children); fragment.append(node); continue; }
    if (block.type === "list") {
      const list = document.createElement(block.ordered ? "ol" : "ul");
      for (const item of block.items) { const li = document.createElement("li"); appendInline(li, item); list.append(li); }
      fragment.append(list); continue;
    }
    if (block.type === "table") {
      const wrapper = document.createElement("div"); wrapper.className = "vetra-chat-table-wrap";
      const table = document.createElement("table");
      const thead = document.createElement("thead"), header = document.createElement("tr");
      block.head.forEach((cell, column) => { const th = document.createElement("th"); th.scope = "col"; if (block.numeric[column]) th.className = "is-numeric"; appendInline(th, cell); header.append(th); });
      thead.append(header); table.append(thead);
      const tbody = document.createElement("tbody");
      for (const row of block.rows) { const tr = document.createElement("tr"); row.forEach((cell, column) => { const td = document.createElement("td"); if (block.numeric[column]) td.className = "is-numeric"; appendInline(td, cell); tr.append(td); }); tbody.append(tr); }
      table.append(tbody); wrapper.append(table); fragment.append(wrapper); continue;
    }
    const tag = block.type === "quote" ? "blockquote" : "p";
    const node = document.createElement(tag);
    if (block.type === "quote") appendInline(node, block.children);
    else block.lines.forEach((line, lineIndex) => { if (lineIndex) node.append(document.createElement("br")); appendInline(node, line); });
    fragment.append(node);
  }
  container.replaceChildren(fragment);
}
