import assert from "node:assert/strict";
import { register } from "node:module";
import test from "node:test";

register("./support/bundler-imports.mjs", import.meta.url);
const { pageScopes, pilotProducts, pilotConfig, readScopes } = await import("../lib/pilot-config.ts");
const { GET } = await import("../app/oauth/clients/[filename]/route.ts");

const host = "fixture.clerk.accounts.dev";
Object.assign(process.env, {
  PILOT_STATE_PATH: "/tmp/development.sqlite3",
  PILOT_RECIPIENT_KEY: "r".repeat(40),
  PILOT_CLERK_ISSUER: `https://${host}`,
  NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: `pk_test_${Buffer.from(`${host}$`).toString("base64")}`,
  CLERK_SECRET_KEY: "sk_test_fixture",
});
delete process.env.PILOT_CLERK_ENVIRONMENT;
const document = async (filename) =>
  (await GET(new Request("https://auth.example.test"), { params: Promise.resolve({ filename }) })).json();

for (const [product, { name }] of Object.entries(pilotProducts)) {
  test(`${name}'s dashboard signs in as a public client that can only read, or choose its own repos`, async () => {
    const key = product.toUpperCase();
    process.env[`PILOT_${key}_RESOURCE_URL`] = `https://workshop.example.test/workshop/${product}-goblin/mcp`;
    process.env[`PILOT_${key}_CLIENT_ID`] = `https://auth.example.test/oauth/clients/${product}-openclaw.json`;
    process.env[`CREEKMASONS_${key}_SERVICE_KEY`] = product.padEnd(40, "s");
    const web = await document(`${product}-web.json`);
    assert.equal(web.client_id, `https://auth.example.test/oauth/clients/${product}-web.json`);
    assert.equal(web.client_id, pilotConfig(product).webClientId);
    assert.equal(web.client_name, `${name} – Dashboard`);
    const goblin = product === "drain" ? "app" : product;
    assert.deepEqual(web.redirect_uris, [`https://workshop.example.test/workshop/${goblin}-goblin/dashboard/`]);
    assert.equal(web.scope, pageScopes(product).join(" "));
    assert.match(web.scope, product === "drain" ? /^drain:read drain:repos$/ : /^[a-z]+:read$/);
    assert.deepEqual(web.grant_types, ["authorization_code"]);
    assert.equal(web.token_endpoint_auth_method, "none");
  });

  test(`${name}'s iPhone widget can only read, and may renew its token`, async () => {
    const widgets = await document(`${product}-widgets.json`);
    assert.equal(widgets.client_id, `https://auth.example.test/oauth/clients/${product}-widgets.json`);
    assert.equal(widgets.client_id, pilotConfig(product).widgetsClientId);
    assert.equal(widgets.client_name, `${name} – iPhone widgets`);
    assert.deepEqual(widgets.redirect_uris, ["com.creekmasons.goblinwidgets:/oauth/callback"]);
    assert.equal(widgets.scope, [...readScopes(product), "offline_access"].join(" "));
    assert.doesNotMatch(widgets.scope, /:write/);
    assert.deepEqual(widgets.grant_types, ["authorization_code", "refresh_token"]);
    assert.equal(widgets.token_endpoint_auth_method, "none");
  });
}

test("the two older clients keep their addresses and scopes", async () => {
  const openclaw = await document("macro-openclaw.json");
  assert.deepEqual(openclaw.redirect_uris, ["http://127.0.0.1:8989/oauth/callback", "http://127.0.0.1:18789/oauth/mcp/callback"]);
  assert.equal(openclaw.scope, "nutrition:read nutrition:write");
  const local = await document("macro-local.json");
  assert.deepEqual(local.redirect_uris, ["http://127.0.0.1:18461/oauth/callback"]);
  assert.equal(local.client_name, "Macro Goblin – Local MCP connector");
});
