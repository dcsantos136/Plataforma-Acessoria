import assert from "node:assert/strict";
import test from "node:test";
import { onRequestGet as connectStrava } from "../functions/api/athlete/integrations/strava.js";

const primary = "https://vetrafit.com.br";
const alternate = "https://plataforma-acessoria.pages.dev";

function env() {
  return {
    APP_BASE_URL: primary,
    APP_ALTERNATE_ORIGIN: alternate,
    // Simulate the stale Pages override that previously sent users to pages.dev.
    STRAVA_OAUTH_ORIGIN: alternate,
    STRAVA_CLIENT_ID: "test-client",
    STRAVA_CLIENT_SECRET: "test-secret",
    WEARABLES_ENCRYPTION_KEY: "test-key",
    DB: {
      prepare(sql) {
        return {
          bind() {
            return {
              first: async () => sql.includes("SELECT s.token_hash") ? {
                token_hash: "hash",
                user_id: "athlete-id",
                name: "Atleta",
                email: "athlete@example.invalid",
                role: "atleta",
                gender: null,
              } : null,
              run: async () => ({ meta: { changes: 1 } }),
            };
          },
        };
      },
    },
  };
}

const request = origin => new Request(`${origin}/api/athlete/integrations/strava?connect=1`, {
  headers: { cookie: "__Host-vetra_session=session-token" },
});

test("inicia o OAuth Strava em vetrafit.com.br e ignora override pages.dev", async () => {
  const response = await connectStrava({ request: request(primary), env: env() });
  assert.equal(response.status, 302);

  const authorization = new URL(response.headers.get("location"));
  assert.equal(authorization.origin, "https://www.strava.com");
  assert.equal(authorization.searchParams.get("redirect_uri"), `${primary}/api/athlete/integrations/strava/callback`);
});

test("manda início vindo do pages.dev para o domínio canônico antes do OAuth", async () => {
  const response = await connectStrava({ request: request(alternate), env: env() });
  assert.equal(response.status, 303);

  const destination = new URL(response.headers.get("location"));
  assert.equal(destination.origin, primary);
  assert.equal(destination.searchParams.get("integration"), "connect_on_strava_origin");
});
