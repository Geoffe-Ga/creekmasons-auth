import assert from "node:assert/strict";
import test from "node:test";
import { hostedClaudeClientId } from "../lib/pilot-config.ts";

test("hosted setup requires a healthy, admitted client with this product’s scopes", async (t) => {
  const client = {
    client_id: hostedClaudeClientId,
    scopes: "offline_access nutrition:read nutrition:write workouts:read",
    client_id_metadata_document_details: { status: "explicitly_allowed", metadata_status: "ok" },
  };
  for (const [index, [data, expected]] of [
    [[client], ["configured", "scopes"]],
    [[{ ...client, client_id: "other" }], ["unregistered", "unregistered"]],
    [[{ ...client, client_id_metadata_document_details: { status: "blocked", metadata_status: "ok" } }], ["admission", "admission"]],
    [[{ ...client, client_id_metadata_document_details: { status: "explicitly_allowed", metadata_status: "error" } }], ["metadata", "metadata"]],
    [[], ["unregistered", "unregistered"]],
    [null, ["unknown", "unknown"]],
  ].entries()) {
    const api = t.mock.method(globalThis, "fetch", async (url, options) => {
      assert.equal(url.origin, "https://api.clerk.com");
      if (url.searchParams.get("name_query") === "https://accounts.example.test/oauth/clients/macro-openclaw.json") return Response.json({ data: [] });
      assert.equal(url.searchParams.get("name_query"), hostedClaudeClientId);
      assert.equal(url.searchParams.get("client_id_metadata_document"), "true");
      assert.equal(options.redirect, "error");
      return data ? Response.json({ data }) : new Response(null, { status: 503 });
    });
    const { connectorSetupStatus } = await import(`../lib/connector-setup.ts?fixture=${index}`);
    assert.deepEqual(await Promise.all(["macro", "iron"].map(product => connectorSetupStatus(product, hostedClaudeClientId))), expected);
    assert.equal(api.mock.callCount(), 1);
    assert.equal(await connectorSetupStatus("macro", "https://accounts.example.test/oauth/clients/macro-openclaw.json"), "unregistered");
    assert.equal(api.mock.callCount(), 2);
    api.mock.restore();
  }
});
