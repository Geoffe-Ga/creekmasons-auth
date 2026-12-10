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
    [[client], ["configured", "pending"]],
    [[{ ...client, client_id: "other" }], ["pending", "pending"]],
    [[{ ...client, client_id_metadata_document_details: { status: "blocked", metadata_status: "ok" } }], ["pending", "pending"]],
    [[{ ...client, client_id_metadata_document_details: { status: "explicitly_allowed", metadata_status: "error" } }], ["pending", "pending"]],
    [[], ["pending", "pending"]],
    [null, ["unknown", "unknown"]],
  ].entries()) {
    const api = t.mock.method(globalThis, "fetch", async (url, options) => {
      assert.equal(url.origin, "https://api.clerk.com");
      assert.equal(url.searchParams.get("name_query"), hostedClaudeClientId);
      assert.equal(url.searchParams.get("client_id_metadata_document"), "true");
      assert.equal(options.redirect, "error");
      return data ? Response.json({ data }) : new Response(null, { status: 503 });
    });
    const { claudeSetupStatus } = await import(`../lib/claude-setup.ts?fixture=${index}`);
    assert.deepEqual(await Promise.all(["macro", "iron"].map(claudeSetupStatus)), expected);
    assert.equal(api.mock.callCount(), 1);
    api.mock.restore();
  }
});
