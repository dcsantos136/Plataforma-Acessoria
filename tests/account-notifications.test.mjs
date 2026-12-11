import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { sha256, passwordHash } from "../functions/_lib/auth.js";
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
  const token = /#redefinir-senha=([A-Za-z0-9_-]+)/.exec(mail.text)?.[1];
  assert.ok(token);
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
  assert.match(html, /id="theme-toggle"/);
  assert.match(html, /runner-loading\.gif/);
  assert.match(html, /runner-loading-static\.png" media="\(prefers-reduced-motion: reduce\)"/);
  assert.match(html, /id="page-transition-loading"/);
  assert.match(html, /id="page-transition-status"[^>]*role="status"/);
  assert.match(app, /password-reset-request/);
  assert.match(app, /pushManager\.subscribe/);
  assert.match(app, /vetra_theme/);
  assert.match(app, /setTimeout\(\(\)=>\{if\(sequence===pageTransitionSequence\)overlay\.hidden=false;\},180\)/);
  assert.match(app, /renderedPageName!==which/);
  assert.match(app, /aria-busy/);
  assert.match(app, /setAttribute\("aria-pressed",String\(dark\)\)/);
  assert.match(css, /@media\(prefers-reduced-motion:reduce\)/);
  assert.ok(readFileSync(new URL("../assets/runner-loading-static.png", import.meta.url)).length > 0);
  assert.match(sw, /addEventListener\("push"/);
  assert.match(sw, /notificationclick/);
  assert.match(sw, /vetra-app-v52/);
  assert.match(sw, /runner-loading-static\.png/);
  assert.doesNotMatch(sw, /comments|feedback text/i);
});
