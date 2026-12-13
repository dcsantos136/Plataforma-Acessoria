import test from "node:test";
import assert from "node:assert/strict";
import { verifyTurnstile } from "../functions/_lib/turnstile.js";
import { onRequestPost } from "../functions/api/auth/login.js";

const request = new Request("https://vetrafit.com.br/api/auth/login", { method: "POST", headers: { origin: "https://vetrafit.com.br", "content-type": "application/json" }, body: JSON.stringify({ email: "a@example.test", password: "irrelevant" }) });
const env = { TURNSTILE_SITE_KEY: "site", TURNSTILE_SECRET_KEY: "secret", DB: { prepare: () => ({ bind: () => ({ first: async () => ({ attempts: 1 }) }) }) } };

test("login com Turnstile ativo recusa token ausente antes de consultar credenciais", async () => {
  const response = await onRequestPost({ request, env });
  assert.equal(response.status, 403);
  assert.match((await response.json()).error, /verificação/);
});

test("Turnstile exige resposta válida para domínio e ação do login", async () => {
  const fetcher = async (_, options) => {
    assert.equal(options.method, "POST");
    assert.equal(options.body.get("secret"), "secret");
    assert.equal(options.body.get("response"), "token");
    return new Response(JSON.stringify({ success: true, hostname: "vetrafit.com.br", action: "login" }));
  };
  assert.equal((await verifyTurnstile(env, "token", request, fetcher)).valid, true);
  const wrongHost = async () => new Response(JSON.stringify({ success: true, hostname: "other.example", action: "login" }));
  assert.equal((await verifyTurnstile(env, "token", request, wrongHost)).valid, false);
  const wrongAction = async () => new Response(JSON.stringify({ success: true, hostname: "vetrafit.com.br", action: "signup" }));
  assert.equal((await verifyTurnstile(env, "token", request, wrongAction)).valid, false);
});
