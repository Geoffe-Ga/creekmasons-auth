import assert from "node:assert/strict";
import test from "node:test";
import { installPrompt } from "../lib/install-prompt.ts";
import { isInviteOwner, localCallbackPorts, pilotProducts } from "../lib/pilot-config.ts";

test("invite management requires one exact subject and its Clerk issuer", () => {
  // Node's test runner isolates each test file in its own process.
  const issuer = "https://accounts.example.test";
  process.env.PILOT_CLERK_ISSUER = issuer;
  delete process.env.PILOT_OWNER_SUBJECT;
  process.env.PILOT_OPERATOR_SUBJECTS = "user_owner";
  assert.ok(isInviteOwner("user_owner", issuer));
  process.env.PILOT_OPERATOR_SUBJECTS = "user_old,user_owner";
  assert.equal(isInviteOwner("user_old", issuer), false);
  assert.equal(isInviteOwner("user_owner", issuer), false);
  process.env.PILOT_OWNER_SUBJECT = "user_owner";
  assert.ok(isInviteOwner("user_owner", issuer));
  assert.equal(isInviteOwner("user_old", issuer), false);
  assert.equal(isInviteOwner(null, issuer), false);
  assert.equal(isInviteOwner("user_owner", "https://other.example.test"), false);
  process.env.PILOT_OWNER_SUBJECT = "";
  assert.equal(isInviteOwner("user_owner", issuer), false);
});

for (const [product, { scopes }] of Object.entries(pilotProducts)) {
  test(`${product} prompt contains both complete client configurations`, () => {
    const resource = `https://example.test/workshop/${product}-goblin/mcp`;
    const clientId = `https://accounts.example.test/oauth/clients/${product}-openclaw.json`;
    const localClientId = `https://accounts.example.test/oauth/clients/${product}-local.json`;
    const prompt = installPrompt(product, { resource, clientId, localClientId }, "Europe/Paris");
    const [openClaw, bridge] = [...prompt.matchAll(/^\{[\s\S]*?^\}/gm)].map(m => JSON.parse(m[0]));
    assert.deepEqual(openClaw[`${product}-goblin`], {
      url: resource, transport: "streamable-http", auth: "oauth",
      oauth: { clientMetadataUrl: clientId, scope: scopes.join(" ") },
    });
    const arg = (flag) => bridge.args[bridge.args.indexOf(flag) + 1];
    assert.equal(bridge.command, "npx");
    assert.deepEqual(bridge.args.slice(2, 4), [resource, String(localCallbackPorts[product])]);
    assert.equal(arg("--client-metadata-url"), localClientId);
    assert.equal(arg("--resource"), resource);
    assert.equal(JSON.parse(arg("--static-oauth-client-metadata")).scope, scopes.join(" "));
    assert.ok(prompt.includes("Europe/Paris"));
  });
}
