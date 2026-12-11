import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL(path, import.meta.url), "utf8");

test("tema escuro cobre acesso e os componentes reais dos dois painéis", () => {
  const html = read("../app.html");
  const app = read("../app.js");
  const styles = read("../assets/ritmo-cobalto-app.css");
  const dashboardStyles = read("../styles.css");

  assert.match(html, /id="theme-toggle"/);
  assert.match(html, /styles\.css\?v=dark-dashboards-v1/);
  assert.match(html, /ritmo-cobalto-app\.css\?v=dark-dashboards-v1/);
  assert.match(html, /id="auth-form"/);
  assert.match(html, /id="forgot-password"/);
  assert.match(html, /data-provider="google"/);
  assert.match(html, /data-provider="apple"/);
  assert.match(app, /api\("\/api\/athlete\/overview"\)/);
  assert.match(app, /api\("\/api\/trainer\/overview"\)/);
  assert.match(app, /function panelCards\(data\)/);

  for (const selector of [
    '#auth-view .input',
    '#auth-view .social-button',
    '.panel-heading h1',
    '.panel-stat',
    '.panel-context',
    '.panel-person',
    '.panel-quick-nav',
    '.trainer-week-banner',
    '.next-action.feedback-action',
    '.focus-item',
  ]) assert.ok(styles.includes(`html[data-theme="dark"] ${selector}`), `faltou estado escuro para ${selector}`);

  assert.match(dashboardStyles, /\.panel-stat/);
  assert.match(dashboardStyles, /\.next-actions-card/);
  assert.doesNotMatch(app, /Ana Ribeiro|Rafael Costa|André Martins|Luiza Santos|Caio Mendes/);
});
