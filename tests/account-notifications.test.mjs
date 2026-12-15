import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { sha256, passwordHash } from "../functions/_lib/auth.js";
import { renderTransactionalEmail } from "../functions/_lib/email-templates.js";
import { onRequestPost as register } from "../functions/api/auth/register.js";
import { onRequestPost as verifyEmail } from "../functions/api/auth/verify-email.js";
import * as resetRequest from "../functions/api/auth/password-reset-request.js";
import * as resetComplete from "../functions/api/auth/password-reset-complete.js";
import { sendPushToUser } from "../functions/_lib/web-push.js";

const root = new URL("../", import.meta.url);
function setupDb() {
  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys=ON");
  db.exec(readFileSync(new URL("api/migrations/0001_create_users.sql", root), "utf8"));
  for (const file of readdirSync(new URL("migrations/", root)).filter(name => name.endsWith(".sql")).sort()) db.exec(readFileSync(new URL("migrations/" + file, root), "utf8"));
  const DB = {
    prepare(sql) { return { bind(...params) { const statement = db.prepare(sql); return { raw: statement, params, first: async () => statement.get(...params), all: async () => ({ results: statement.all(...params) }), run: () => ({ meta: statement.run(...params) }) }; } }; },
    async batch(statements) { db.exec("BEGIN"); try { const results = statements.map(item => ({ meta: item.raw.run(...item.params) })); db.exec("COMMIT"); return results; } catch (error) { db.exec("ROLLBACK"); throw error; } },
  };
  return { db, DB };
}
function request(url, method, body, cookie = "") {
  return new Request("https://vetra.test" + url, { method, headers: { origin: "https://vetra.test", ...(cookie ? { cookie: "__Host-vetra_session=" + cookie } : {}), ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
}
const b64u = bytes => Buffer.from(bytes).toString("base64url");
async function hkdf(ikm, salt, info, length) {
  const key = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, key, length * 8));
}
function join(...items) { return Buffer.concat(items.map(item => Buffer.from(item))); }

function assertEmailAction(mail, { subject, preheader, button, fragment }) {
  assert.equal(mail.subject, subject);
  assert.ok(mail.html.includes(`mso-hide:all;">${preheader}</div>`));
  assert.match(mail.html, /bgcolor="#B7EF49"/);
  assert.match(mail.html, /assets\/icon-192\.png/);
  assert.match(mail.html, /Equipe Vetra/);
  const url = mail.text.split("\n").find(line => line.startsWith("https://"));
  assert.ok(url);
  const links = [...mail.html.matchAll(/href="([^"]+)"[^>]*>([^<]+)<\/a>/g)];
  assert.deepEqual(links.map(([, href, label]) => [href, label]), [[url, button], [url, url]]);
  assert.ok(mail.text.includes(`${button}\n${url}`));
  const action = new URL(url);
  assert.equal(action.pathname, "/app.html");
  assert.ok(action.hash.startsWith(`#${fragment}=`));
  return action.hash.slice(fragment.length + 2);
}

test("cadastro envia a confirmação Azul-noite e o link confirma o endereço", async t => {
  const { db, DB } = setupDb();
  t.after(() => db.close());
  const env = {
    DB, APP_BASE_URL: "https://vetra.test", RESEND_API_KEY: "test-key",
    EMAIL_FROM: "Vetra <convites@vetrafit.com.br>",
  };
  let mail, idempotencyKey;
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, options) => {
    assert.equal(String(url), "https://api.resend.com/emails");
    mail = JSON.parse(options.body);
    idempotencyKey = options.headers["idempotency-key"];
    return Response.json({ id: "activation-test" });
  };
  t.after(() => { globalThis.fetch = originalFetch; });
  const before = Date.now();
  const email = "new@example.test";
  const created = await register({ env, request: request("/api/auth/register", "POST", {
    email, password: "new-password", termsAccepted: true,
  }) });
  assert.equal(created.status, 202);
  assert.equal(mail.from, env.EMAIL_FROM);
  assert.deepEqual(mail.to, [email]);
  const token = assertEmailAction(mail, {
    subject: "Confirme seu e-mail e ative sua conta Vetra",
    preheader: "Falta confirmar seu endereço para ativar sua conta Vetra.",
    button: "Confirmar meu e-mail", fragment: "confirmar-email",
  });
  const { token_hash, expires_at } = db.prepare("SELECT token_hash, expires_at FROM email_verifications").get();
  assert.equal(token_hash, await sha256(token));
  assert.equal(idempotencyKey, "account-activation-" + token_hash);
  assert.ok(Date.parse(expires_at) >= before + 86400000);
  assert.ok(Date.parse(expires_at) <= Date.now() + 86400000);
  assert.match(mail.html, /vence 24 horas/);
  const verify = await verifyEmail({ env, request: request("/api/auth/verify-email", "POST", { token }) });
  assert.equal(verify.status, 200);
  assert.deepEqual(await verify.json(), { profileRequired: true, email });
});

test("renderizador escapa dados dinâmicos sem alterar o destino nem interpolar o nome duas vezes", () => {
  const env = { APP_BASE_URL: "https://vetra.test", APP_ALTERNATE_ORIGIN: "https://preview.vetra.test" };
  const actionUrl = "https://preview.vetra.test/app.html?a=1&b=2#convite=fixture";
  const mail = renderTransactionalEmail(env, "convite", {
    actionUrl, trainerName: "Ana & <Pace>\r\n\"Sul\" {{expires_at}}", expiresAt: "2026-12-19T00:07:00.000Z",
  });
  assert.equal(mail.subject, 'Ana & <Pace> "Sul" {{expires_at}} convidou você para a Vetra');
  assert.match(mail.html, /Ana &amp; &lt;Pace&gt; &quot;Sul&quot; {{expires_at}}/);
  assert.ok(mail.text.includes(actionUrl));
  const encodedUrl = actionUrl.replace("&", "&amp;");
  assert.deepEqual([...mail.html.matchAll(/href="([^"]+)"/g)].map(([, url]) => url), [encodedUrl, encodedUrl]);
  assert.ok(mail.html.includes(`>${encodedUrl}</a>`));
  assert.match(mail.text, /18 de dezembro de 2026.*21:07 GMT-3/);
  for (const actionUrl of ["javascript:alert(1)", "https://outside.test/app.html", "http://vetra.test/app.html"]) {
    assert.throws(() => renderTransactionalEmail(env, "senha", { actionUrl }), /endereço de ação.*inválido/);
  }
});

test("redefinição de senha envia e-mail neutro, consome link e revoga sessões", async t => {
  const { db, DB } = setupDb(); t.after(() => db.close());
  const salt = crypto.getRandomValues(new Uint8Array(16));
  db.prepare("INSERT INTO users(id,name,email,email_normalized,role,password_salt,password_hash,password_algorithm,terms_accepted_at,email_verified_at) VALUES('u1','Atleta Teste','user@example.test','user@example.test','atleta',?,?,?,?,?)")
    .run(Buffer.from(salt).toString("base64"), await passwordHash("old-password", salt), "PBKDF2-SHA256-100000", "yes", new Date().toISOString());
  db.prepare("INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,'2099-01-01')").run(await sha256("active-session"), "u1");
  const env = { DB, APP_BASE_URL: "https://vetra.test", RESEND_API_KEY: "test-key" };
  const originalFetch = globalThis.fetch; let mail;
  globalThis.fetch = async (url, options) => { assert.equal(String(url), "https://api.resend.com/emails"); mail = JSON.parse(options.body); return new Response(JSON.stringify({ id: "mail-test" }), { status: 200, headers: { "content-type": "application/json" } }); };
  t.after(() => { globalThis.fetch = originalFetch; });
  const response = await resetRequest.onRequestPost({ request: request("/api/auth/password-reset-request", "POST", { email: "user@example.test" }), env });
  assert.equal(response.status, 202);
  assert.match((await response.json()).message, /Se o endereço estiver cadastrado/);
  assert.equal(mail.from, "Vetra <noreply@vetrafit.com.br>");
  const token = assertEmailAction(mail, {
    subject: "Redefina sua senha da Vetra",
    preheader: "O link para redefinir sua senha é de uso único e vence em 1 hora.",
    button: "Redefinir minha senha", fragment: "redefinir-senha",
  });
  assert.match(mail.html, /Sua senha atual continua válida/);
  assert.match(mail.text, /Sua senha atual continua válida/);
  const sent = mail;
  const unknown = await resetRequest.onRequestPost({ request: request("/api/auth/password-reset-request", "POST", { email: "unknown@example.test" }), env });
  assert.equal(unknown.status, 202);
  assert.match((await unknown.json()).message, /Se o endereço estiver cadastrado/);
  assert.equal(mail, sent);
  const changed = await resetComplete.onRequestPost({ request: request("/api/auth/password-reset-complete", "POST", { token, password: "new-password" }), env });
  assert.equal(changed.status, 200);
  assert.equal(db.prepare("SELECT COUNT(*) count FROM sessions WHERE user_id='u1'").get().count, 0);
  assert.equal(db.prepare("SELECT COUNT(*) count FROM password_reset_tokens").get().count, 0);
  const reused = await resetComplete.onRequestPost({ request: request("/api/auth/password-reset-complete", "POST", { token, password: "another-password" }), env });
  assert.equal(reused.status, 400);
  await resetRequest.onRequestPost({ request: request("/api/auth/password-reset-request", "POST", { email: "user@example.test" }), env });
  const expiredToken = /#redefinir-senha=([A-Za-z0-9_-]+)/.exec(mail.text)?.[1];
  assert.ok(expiredToken);
  db.prepare("UPDATE password_reset_tokens SET expires_at='2000-01-01T00:00:00.000Z' WHERE token_hash=?").run(await sha256(expiredToken));
  const expired = await resetComplete.onRequestPost({ request: request("/api/auth/password-reset-complete", "POST", { token: expiredToken, password: "newer-password" }), env });
  assert.equal(expired.status, 400);
});

test("push Web Push usa criptografia de payload e chave VAPID e remove assinatura expirada", async t => {
  const vapid = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const vapidJwk = await crypto.subtle.exportKey("jwk", vapid.privateKey);
  const vapidPublic = new Uint8Array(await crypto.subtle.exportKey("raw", vapid.publicKey));
  const receiver = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const receiverPublic = new Uint8Array(await crypto.subtle.exportKey("raw", receiver.publicKey));
  const auth = crypto.getRandomValues(new Uint8Array(16)), row = { endpoint_hash: "endpoint-hash", endpoint: "https://fcm.googleapis.com/send/test", p256dh: b64u(receiverPublic), auth: b64u(auth) };
  const deleted = [];
  const DB = { prepare(sql) { return { bind(...params) { return { all: async () => ({ results: [row] }), run: async () => { deleted.push(params[0]); return { meta: { changes: 1 } }; } }; } }; } };
  const env = { DB, VAPID_PRIVATE_KEY: vapidJwk.d, VAPID_PUBLIC_KEY: b64u(vapidPublic) };
  const originalFetch = globalThis.fetch; let sent;
  globalThis.fetch = async (url, options) => { sent = { url: String(url), options }; return new Response(null, { status: 410 }); };
  t.after(() => { globalThis.fetch = originalFetch; });
  await sendPushToUser(env, "u1", { title: "Novo treino publicado", body: "Abra a Vetra." });
  assert.equal(sent.url, row.endpoint);
  assert.equal(sent.options.headers["content-encoding"], "aes128gcm");
  const jwt = sent.options.headers.authorization.match(/t=([^,]+)/)[1].split(".");
  assert.equal(JSON.parse(Buffer.from(jwt[1], "base64url")).aud, "https://fcm.googleapis.com");
  const signature = Buffer.from(jwt[2], "base64url");
  assert.equal(await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, vapid.publicKey, signature, new TextEncoder().encode(jwt[0] + "." + jwt[1])), true);
  const wire = new Uint8Array(sent.options.body), salt = wire.slice(0, 16), serverKeyLength = wire[20], serverPublic = wire.slice(21, 21 + serverKeyLength), ciphertext = wire.slice(21 + serverKeyLength);
  const senderPublicKey = await crypto.subtle.importKey("raw", serverPublic, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: senderPublicKey }, receiver.privateKey, 256));
  const authInfo = join(new TextEncoder().encode("WebPush: info\0"), receiverPublic, serverPublic);
  const ikm = await hkdf(shared, auth, authInfo, 32);
  const cek = await hkdf(ikm, salt, join(new TextEncoder().encode("Content-Encoding: aes128gcm\0"), serverPublic), 16);
  const nonce = await hkdf(ikm, salt, new TextEncoder().encode("Content-Encoding: nonce\0"), 12);
  const aes = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["decrypt"]);
  const plain = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: nonce, tagLength: 128 }, aes, ciphertext));
  assert.deepEqual(JSON.parse(new TextDecoder().decode(plain.slice(0, -1))), { title: "Novo treino publicado", body: "Abra a Vetra." });
  assert.deepEqual(deleted, ["endpoint-hash"]);
});

test("o app oferece tema, animação, redefinição e gerenciamento de push sem conteúdo sensível", () => {
  const app = readFileSync(new URL("../app.js", import.meta.url), "utf8");
  const html = readFileSync(new URL("../app.html", import.meta.url), "utf8");
  const sw = readFileSync(new URL("../sw.js", import.meta.url), "utf8");
  const css = readFileSync(new URL("../assets/ritmo-cobalto-app.css", import.meta.url), "utf8");
  assert.doesNotMatch(html, /id="theme-toggle"/);
  assert.match(html, /data-theme="dark"/);
  assert.match(html, /runner-loading\.gif/);
  assert.match(html, /runner-loading-static\.png" media="\(prefers-reduced-motion: reduce\)"/);
  assert.match(html, /id="page-transition-loading"/);
  assert.match(html, /id="page-transition-status"[^>]*role="status"/);
  assert.match(app, /password-reset-request/);
  assert.match(app, /pushManager\.subscribe/);
  assert.doesNotMatch(app, /vetra_theme/);
  assert.match(app, /setTimeout\(\(\)=>\{if\(sequence===pageTransitionSequence\)overlay\.hidden=false;\},500\)/);
  assert.match(html, /animation: reveal-loader .* 500ms backwards/);
  assert.match(app, /renderedPageName!==which/);
  assert.match(app, /aria-busy/);
  const discovery=readFileSync(new URL("../assets/discovery.js",import.meta.url),"utf8");
  assert.match(discovery,/Abrir busca/);
  assert.doesNotMatch(discovery,/ask-help|theme-toggle/);
  assert.match(css, /@media\(prefers-reduced-motion:reduce\)/);
  assert.ok(readFileSync(new URL("../assets/runner-loading-static.png", import.meta.url)).length > 0);
  assert.match(sw, /addEventListener\("push"/);
  assert.match(sw, /notificationclick/);
  assert.match(sw, /^const CACHE_NAME = "vetra-app-v\d+";/m);
  assert.match(sw, /runner-loading-static\.png/);
  assert.doesNotMatch(sw, /comments|feedback text/i);
});
