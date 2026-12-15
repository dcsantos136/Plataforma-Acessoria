import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL(path, import.meta.url), "utf8");

test("tema escuro cobre acesso e os componentes reais dos dois painéis", () => {
  const html = read("../app.html");
  const app = read("../app.js");
  const styles = read("../assets/ritmo-cobalto-app.css");
  const dashboardStyles = read("../styles.css");
  const serviceWorker = read("../sw.js");

  assert.doesNotMatch(html, /id="theme-toggle"/);
  assert.match(html, /data-theme="dark"/);
  assert.match(html, /styles\.css\?v=dark-layout-v1/);
  const themeAsset = html.match(/href="(assets\/ritmo-cobalto-app\.css\?v=[^"]+)"/)?.[1];
  assert.ok(themeAsset);
  assert.ok(serviceWorker.includes(`"/${themeAsset}"`));
  assert.match(html, /id="auth-form"/);
  assert.match(html, /id="forgot-password"/);
  assert.match(html, /data-provider="google"/);
  assert.match(html, /data-provider="apple"/);
  assert.match(app, /api\("\/api\/athlete\/performance"\)/);
  assert.match(html, /coach-day.js/);
  assert.match(app, /function panelCards\(data\)/);
  assert.match(app, /function athleteDarkDashboard\(/);
  assert.match(app, /window.coachDay/);
  assert.match(app, /document\.body\.dataset\.page = which/);
  assert.match(styles, /#auth-view\.central \.auth-shell\s*\{[\s\S]*grid-template-columns:minmax\(0,1fr\) minmax\(420px,1fr\)/);
  assert.match(styles, /athlete-primary-grid/);
  assert.match(styles, /trainer-activity-row/);

  for (const selector of [
    '#auth-view .input',
    '#auth-view .social-button',
    '.panel-heading h1',
    '.panel-stat',
    '.panel-context',
    '.panel-person',
    '.panel-quick-nav',
    '.sidebar',
    '.records-group > header h2',
    '.shortcut-card',
    '.trainer-week-banner',
    '.next-action.feedback-action',
    '.focus-item',
  ]) assert.ok(styles.includes(`html[data-theme="dark"] ${selector}`), `faltou estado escuro para ${selector}`);

  assert.match(dashboardStyles, /\.panel-stat/);
  assert.match(dashboardStyles, /\.next-actions-card/);
  assert.doesNotMatch(app, /Ana Ribeiro|Rafael Costa|André Martins|Luiza Santos|Caio Mendes/);
});
