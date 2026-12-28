import test from "node:test";
import assert from "node:assert/strict";
import { hostedClaudeClientId } from "../lib/pilot-config.ts";
import { reconcile, targets } from "../scripts/workshop-clients.mjs";

for (const clientId of [hostedClaudeClientId, "https://fixture.test/oauth/clients/habit-local.json"]) {
  test(`CIMD enrollment and rerun for ${clientId}`, async () => {
    const hosted = clientId === hostedClaudeClientId;
    let record = hosted ? {
      id: "application", client_id: clientId, scopes: "workouts:read offline_access",
      client_id_metadata_document_details: { status: "explicitly_allowed", metadata_status: "ok" },
    } : undefined;
    const writes = [];
    async function api(path, method = "GET", payload) {
      if (method === "GET") return { data: record ? [record] : [] };
      writes.push([method, payload]);
      record = {
        id: "application", client_id: clientId, scopes: payload.scopes,
        client_id_metadata_document_details: { status: "explicitly_allowed", metadata_status: "ok" },
      };
    }
    assert.equal(await reconcile(clientId, ["habit:read"], false, api), hosted ? "scopes pending" : "registration pending");
    assert.deepEqual(writes, []);
    assert.equal(await reconcile(clientId, ["habit:read"], true, api), "ready");
    assert.deepEqual(writes, hosted
      ? [["PATCH", { scopes: "habit:read workouts:read offline_access" }]]
      : [["POST", { scopes: "habit:read", client_id_metadata_document_url: clientId }]]);
    assert.equal(await reconcile(clientId, ["habit:read"], true, api), "ready");
    assert.equal(writes.length, 1);
  });
}

const products = ["macro", "iron", "freedom", "gumption", "habit", "mood", "shoppin", "wavelength", "drain"];
const publishableKey = (type, host) => `pk_${type}_${Buffer.from(host + "$").toString("base64")}`;

function configure(live) {
  const host = live ? "clerk.example.test" : "fixture.clerk.accounts.dev";
  for (const name of Object.keys(process.env)) {
    if (/^(PILOT_|CREEKMASONS_)/.test(name)) delete process.env[name];
  }
  Object.assign(process.env, {
    PILOT_STATE_PATH: "/tmp/development.sqlite3",
    PILOT_RECIPIENT_KEY: "r".repeat(40),
    PILOT_CLERK_ISSUER: `https://${host}`,
    NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: publishableKey(live ? "live" : "test", host),
    CLERK_SECRET_KEY: live ? "sk_live_fixture" : "sk_test_fixture",
  });
  if (live) {
    process.env.PILOT_CLERK_ENVIRONMENT = "production";
    process.env.PILOT_PRODUCTION_STATE_PATH = "/tmp/production.sqlite3";
  }
  for (const product of products) {
    const name = product.toUpperCase();
    process.env[`PILOT_${name}_RESOURCE_URL`] = `https://workshop.example.test/workshop/${product}-goblin/mcp`;
    process.env[`PILOT_${name}_CLIENT_ID`] = `https://auth.example.test/oauth/clients/${product}-openclaw.json`;
    process.env[`CREEKMASONS_${name}_SERVICE_KEY`] = product.padEnd(40, "s");
  }
}

test("every product's four clients and Claude are listed with their scopes", () => {
  configure(false);
  const clients = targets();
  assert.equal(clients.size, 37);
  assert.deepEqual(clients.get("https://auth.example.test/oauth/clients/macro-openclaw.json"),
    ["nutrition:read", "nutrition:write"]);
  assert.deepEqual(clients.get("https://auth.example.test/oauth/clients/iron-local.json"),
    ["workouts:read", "workouts:write"]);
  assert.deepEqual(clients.get("https://auth.example.test/oauth/clients/wavelength-local.json"),
    ["wavelength:read"]);
  for (const [client, scopes] of clients) {
    if (client.endsWith("/drain-web.json")) assert.deepEqual(scopes, ["drain:read", "drain:repos"]);
    else if (/-(web|widgets)\.json$/.test(client)) assert.ok(scopes.length === 1 && scopes[0].endsWith(":read"), client);
  }
  for (const name of ["macro-web", "macro-widgets"]) {
    assert.deepEqual(clients.get(`https://auth.example.test/oauth/clients/${name}.json`), ["nutrition:read"]);
  }
  assert.deepEqual([...clients.get(hostedClaudeClientId)].sort(), [
    "drain:read", "drain:write", "freedom:read", "freedom:write", "gumption:read", "gumption:write", "habit:read", "habit:write",
    "mood:read", "mood:write", "nutrition:read", "nutrition:write", "shoppin:read", "shoppin:write",
    "wavelength:read", "workouts:read", "workouts:write",
  ]);
});

test("the Production instance is read or changed only when asked for by name", () => {
  configure(true);
  assert.throws(() => targets(), /--production/);
  assert.equal(targets(true).size, 37);
  configure(false);
  assert.throws(() => targets(true), /Development/);
});

test("a product whose settings are missing stops the run and is named", () => {
  configure(false);
  delete process.env.CREEKMASONS_MOOD_SERVICE_KEY;
  assert.throws(() => targets(), /mood/);
});
