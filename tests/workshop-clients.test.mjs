import test from "node:test";
import assert from "node:assert/strict";
import { hostedClaudeClientId } from "../lib/pilot-config.ts";
import { reconcile } from "../scripts/workshop-clients.mjs";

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
