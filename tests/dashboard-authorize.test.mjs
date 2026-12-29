import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { register } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

// The real token check with a stand-in for Clerk, which says what each token holds.
register("./support/bundler-imports.mjs", import.meta.url);
register(`data:text/javascript,${encodeURIComponent(`
  const clerk = "data:text/javascript,export const clerkClient = async () => globalThis.fixtureClerk;";
  export const resolve = (specifier, context, next) =>
    specifier === "@clerk/nextjs/server" ? { url: clerk, shortCircuit: true } : next(specifier, context);
`)}`);
const { allScopes, hostedClaudeClientId, pageScopes, pilotConfig, pilotProducts, readScopes } = await import("../lib/pilot-config.ts");
const { issueInvite, redeemInvite, revokeInvite, withPilotStore } = await import("../lib/pilot-store.ts");
const { POST } = await import("../app/api/internal/pilot/[product]/authorize/route.ts");

const host = "fixture.clerk.accounts.dev";
const key = "r".repeat(40);
const directory = mkdtempSync(join(tmpdir(), "creekmasons-authorize-"));
test.after(() => rmSync(directory, { recursive: true, force: true }));
Object.assign(process.env, {
  PILOT_STATE_PATH: join(directory, "development.sqlite3"),
  PILOT_RECIPIENT_KEY: key,
  PILOT_CLERK_ISSUER: `https://${host}`,
  NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: `pk_test_${Buffer.from(`${host}$`).toString("base64")}`,
  CLERK_SECRET_KEY: "sk_test_fixture",
});
delete process.env.PILOT_CLERK_ENVIRONMENT;
for (const product of Object.keys(pilotProducts)) {
  const name = product.toUpperCase();
  process.env[`PILOT_${name}_RESOURCE_URL`] = `https://workshop.example.test/workshop/${product}-goblin/mcp`;
  process.env[`PILOT_${name}_CLIENT_ID`] = `https://auth.example.test/oauth/clients/${product}-openclaw.json`;
  process.env[`CREEKMASONS_${name}_SERVICE_KEY`] = product.padEnd(40, "s");
}

const now = Math.floor(Date.now() / 1000);
const identity = { issuer: `https://${host}`, subject: "user_fixture", verifiedEmail: "tester@example.test" };
const tokens = {};
globalThis.fixtureClerk = { idPOAuthAccessToken: { verify: async (value) => tokens[value] } };

function invite(product, subject = identity.subject) {
  return withPilotStore(process.env.PILOT_STATE_PATH, (store) => {
    const { id, code } = issueInvite(store, product, identity.verifiedEmail, key, now - 60);
    assert.equal(redeemInvite(store, product, { ...identity, subject }, code, "UTC", key, now - 60), true);
    return id;
  });
}

/** Asks as the goblin would, with a token of these scopes, and returns the status and scopes. */
async function ask(product, id, clientId, scopes, subject = identity.subject) {
  const config = pilotConfig(product);
  tokens[`oat_${id}`] = {
    id, clientId, scopes, subject, createdAt: now - 1, expiration: now + 60,
    revoked: false, expired: false, aud: [config.resource],
  };
  const response = await POST(
    new Request("https://auth.example.test", {
      method: "POST",
      headers: { Authorization: `Bearer oat_${id}`, "X-Creekmasons-Service-Key": config.serviceKey },
    }),
    { params: Promise.resolve({ product }) },
  );
  return [response.status, (await response.json()).scopes];
}

for (const [product, { name, scopes }] of Object.entries(pilotProducts)) {
  test(`${name} hears only what each client may have, whatever the token holds`, async () => {
    invite(product);
    const { clientId, webClientId } = pilotConfig(product);
    const everything = allScopes(product);
    // The very first token claims everything, so nothing earlier has narrowed it.
    assert.deepEqual(await ask(product, `${product}-1`, webClientId, everything), [200, pageScopes(product)]);
    assert.deepEqual(await ask(product, `${product}-2`, webClientId, everything), [200, pageScopes(product)]);
    // A chat that is already connected keeps what it had, before and after a visit.
    assert.deepEqual(await ask(product, `${product}-chat`, clientId, everything), [200, scopes]);
    assert.deepEqual(await ask(product, `${product}-3`, webClientId, everything), [200, pageScopes(product)]);
    assert.deepEqual(await ask(product, `${product}-chat`, clientId, everything), [200, scopes]);
    // The iPhone widgets hear the same as the dashboard, also after they renew.
    const { widgetsClientId } = pilotConfig(product);
    assert.deepEqual(await ask(product, `${product}-widget-1`, widgetsClientId, everything), [200, readScopes(product)]);
    assert.deepEqual(await ask(product, `${product}-widget-2`, widgetsClientId, everything), [200, readScopes(product)]);
    // Only those two may bring a second token.
    assert.deepEqual(await ask(product, `${product}-chat-2`, clientId, scopes), [403, undefined]);
    const writes = scopes.filter((scope) => !readScopes(product).includes(scope));
    if (writes.length) assert.deepEqual(await ask(product, `${product}-4`, webClientId, writes), [403, undefined]);
  });
}

test("no assistant can choose the repos on the drain board, even one that asks for that alone", async () => {
  const { clientId, localClientId, widgetsClientId, webClientId } = pilotConfig("drain");
  for (const [index, client] of [clientId, localClientId, widgetsClientId, hostedClaudeClientId].entries()) {
    const person = `user_chooser${index}`;
    invite("drain", person);
    assert.deepEqual(await ask("drain", `repos-${index}`, client, ["drain:repos"], person), [403, undefined]);
    assert.deepEqual(await ask("drain", `page-${index}`, webClientId, ["drain:repos"], person), [200, ["drain:repos"]]);
  }
});

for (const [reader, product, other] of [["webClientId", "mood", "freedom"], ["widgetsClientId", "habit", "gumption"]]) {
  test(`a ${reader} token is worth nothing to another goblin, another person or a revoked invitation`, async () => {
    const client = pilotConfig(product)[reader];
    const read = readScopes(product);
    assert.deepEqual(await ask(other, `${reader}-crossed`, client, readScopes(other)), [403, undefined]);
    assert.deepEqual(await ask(product, `${reader}-stranger`, client, read, "user_uninvited"), [403, undefined]);
    withPilotStore(process.env.PILOT_STATE_PATH, (store) => {
      const { id } = store.prepare("SELECT id FROM pilot_invites WHERE product = ?").get(product);
      assert.equal(revokeInvite(store, product, id), true);
    });
    assert.deepEqual(await ask(product, `${reader}-revoked`, client, read), [403, undefined]);
    // Inviting the same person again does not let the same client back in (rule 1 in the runbook).
    invite(product);
    assert.deepEqual(await ask(product, `${reader}-again`, client, read), [403, undefined]);
  });
}
