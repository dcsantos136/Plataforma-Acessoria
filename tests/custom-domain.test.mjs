import assert from "node:assert/strict";
import test from "node:test";
import { baseUrl, redirectToApp, sameOrigin } from "../functions/_lib/auth.js";

const primary = "https://vetrafit.com.br";
const alternate = "https://plataforma-acessoria.pages.dev";
const env = { APP_BASE_URL: primary, APP_ALTERNATE_ORIGIN: alternate };
const request = (site, origin) => new Request(site + "/api/auth/login", {
  method: "POST", headers: origin ? { Origin: origin } : {},
});

test("autoriza a origem exata de cada endereço da Vetra e rejeita origens externas", async () => {
  for (const site of [primary, alternate]) {
    assert.equal(await sameOrigin(request(site,site),env), true);
    assert.equal(await sameOrigin(request(site),env), false);
    assert.equal(await sameOrigin(request(site,primary + ".example.test"),env), false);
  }
  assert.equal(await sameOrigin(request(primary,alternate),env),false);
  const outsider = "https://other.example.test";
  assert.equal(await sameOrigin(request(outsider,outsider),env),false);
  assert.equal(await sameOrigin(request(outsider,primary),env),false);
});

test("mantém o host da sessão em redirecionamentos e convites", () => {
  for (const site of [primary, alternate]) {
    assert.equal(baseUrl(request(site),env), site);
    assert.equal(new URL(redirectToApp(request(site),env).headers.get("location")).origin,site);
  }
  assert.equal(baseUrl(request("https://untrusted.example"),env),primary);
});
