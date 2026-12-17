import assert from "node:assert/strict";
import test from "node:test";
import { installPrompt } from "../lib/install-prompt.ts";
import { isInviteOwner, pilotProducts } from "../lib/pilot-config.ts";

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
  test(`${product} prompt provides the hosted Claude handoff and both local configurations`, () => {
    const resource = `https://example.test/workshop/${product}-goblin/mcp`;
    const issuer = "https://fixture.clerk.accounts.dev";
    const clientId = `https://accounts.example.test/oauth/clients/${product}-openclaw.json`;
    const localClientId = `https://accounts.example.test/oauth/clients/${product}-local.json`;
    const prompt = installPrompt(product, { production: false, issuer, resource, clientId, localClientId }, "Europe/Paris", true, "configured", "configured");
    assert.ok(prompt.indexOf("• In hosted Claude") < prompt.indexOf("• If you are OpenClaw"));
    assert.ok(prompt.includes("Use Claude’s published identity"));
    assert.ok(prompt.includes(`name ${product}-goblin and remote MCP URL ${resource}`));
    const held = installPrompt(product, { production: false, issuer, resource, clientId, localClientId }, "Europe/Paris", false, "configured", "configured");
    assert.ok(held.includes(`https://accounts.example.test/connect/claude/${product}`));
    assert.ok(held.includes("If setup is pending"));
    assert.ok(!held.includes("Add custom connector"));
    if (product === "macro") {
      for (const variant of [prompt, held]) {
        assert.ok(variant.startsWith("First identify the host"));
        const preflight = variant.split("I want to connect")[0];
        assert.ok(preflight.includes("personal ChatGPT Dot, stop here"));
        assert.ok(preflight.includes("This Dot can’t connect directly to Macro Goblin"));
        assert.ok(preflight.includes("OpenClaw with your personal Gateway running, or into Codex CLI"));
        assert.ok(preflight.includes("before starting OAuth"));
        assert.ok(variant.includes("Keep all existing MCP servers and settings intact"));
        assert.ok(variant.includes("Let me complete OAuth in my browser"));
        assert.ok(variant.includes("Keep credentials in the connector’s store"));
        assert.ok(variant.includes("only after listing actual tools from Macro Goblin through this host"));
      }
    }
    assert.ok(prompt.indexOf("This pilot uses Clerk Development") < prompt.indexOf("openclaw gateway status"));
    assert.ok(prompt.includes("127.0.0.1:18789/oauth/mcp/callback"));
    assert.ok(prompt.includes("port 8989"));
    assert.ok(prompt.includes(`openclaw mcp probe ${product}-goblin --json`));

    // A browser on the Gateway's machine comes first. When that fails, the person may
    // sign in on their own device and hand back the address their browser ended on.
    const sameMachine = prompt.indexOf("If I can use a browser on that same machine");
    const ownDevice = prompt.indexOf("open in the browser on my own device");
    const handBack = prompt.indexOf(`openclaw mcp login ${product}-goblin --callback-url`);
    const probe = prompt.indexOf(`openclaw mcp probe ${product}-goblin --json`);
    assert.ok(prompt.indexOf(`Start a fresh openclaw mcp login ${product}-goblin on that machine`) < sameMachine);
    assert.ok(sameMachine < ownDevice && ownDevice < handBack && handBack < probe);
    const fallback = prompt.slice(sameMachine, probe);
    assert.ok(fallback.includes("If that browser does not open, if sign-in fails there, or if OpenClaw runs on a machine I cannot browse from"));
    assert.ok(fallback.includes("only in a direct chat with me"));
    assert.ok(fallback.includes("starts with http://127.0.0.1:18789/oauth/mcp/callback?"));
    assert.ok(fallback.includes("including state and any iss value"));
    assert.ok(fallback.includes("It is the one sign-in detail that may pass through this chat"));
    // What the person pastes goes into a command, so it is checked first and used once.
    assert.ok(fallback.includes("no spaces or quote marks"));
    assert.ok(fallback.includes("Use it once"));
    assert.ok(fallback.includes("never repeat it back, save it or write it to a file or a log"));
    assert.ok(fallback.includes("Never ask me for my password, a code sent to my email, a token or anything else"));
    assert.ok(fallback.includes("start a fresh login instead of trying it again"));
    // The old rule forbade the very thing the fallback needs.
    assert.ok(!prompt.includes("Never ask me for an authorization code or a callback URL in chat"));
    // The offline flow's bare code is still not asked for.
    assert.ok(!prompt.includes("--code"));

    for (const status of ["unknown", "unregistered", "scopes"]) {
      const pending = installPrompt(product, { production: false, issuer, resource, clientId, localClientId }, "UTC", true, status, "configured");
      assert.ok(pending.includes(`/connect/openclaw/${product}`));
      assert.ok(!pending.includes(`openclaw mcp login ${product}-goblin`));
      assert.ok(!pending.includes("--callback-url"));
      assert.ok(!pending.includes(clientId));
    }
    for (const status of ["unregistered", "admission", "metadata", "scopes", "unknown"]) {
      const localHeld = installPrompt(product, { production: false, issuer, resource, clientId, localClientId }, "UTC", true, "configured", status);
      assert.ok(localHeld.includes("confirm local client availability"));
      assert.ok(!localHeld.includes("mcp-remote"));
      assert.ok(!localHeld.includes(localClientId));
      assert.ok(localHeld.includes(`openclaw mcp probe ${product}-goblin --json`));
    }
    const [openClaw, bridge] = [...prompt.matchAll(/^\{[\s\S]*?^\}/gm)].map(m => JSON.parse(m[0]));
    assert.deepEqual(openClaw[`${product}-goblin`], {
      url: resource, transport: "streamable-http", auth: "oauth",
      oauth: { clientMetadataUrl: clientId, scope: scopes.join(" ") },
    });
    const arg = (flag) => bridge.args[bridge.args.indexOf(flag) + 1];
    assert.equal(bridge.command, "npx");
    assert.deepEqual(bridge.args.slice(2, 4), [resource, String(pilotProducts[product].callbackPort)]);
    assert.equal(arg("--client-metadata-url"), localClientId);
    assert.equal(arg("--resource"), resource);
    assert.equal(JSON.parse(arg("--static-oauth-client-metadata")).scope, scopes.join(" "));
    assert.ok(prompt.includes("Europe/Paris"));
  });
}
