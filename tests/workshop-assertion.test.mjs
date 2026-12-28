import assert from "node:assert/strict";
import { createPrivateKey, createPublicKey, verify } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { register } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { Worker } from "node:worker_threads";

// The real token check with a stand-in for Clerk, which says what each token holds.
register("./support/bundler-imports.mjs", import.meta.url);
register(`data:text/javascript,${encodeURIComponent(`
  const clerk = "data:text/javascript,export const clerkClient = async () => globalThis.fixtureClerk;";
  export const resolve = (specifier, context, next) =>
    specifier === "@clerk/nextjs/server" ? { url: clerk, shortCircuit: true } : next(specifier, context);
`)}`);
const { pilotConfig, pilotProducts } = await import("../lib/pilot-config.ts");
const { issueInvite, redeemInvite, withPilotStore } = await import("../lib/pilot-store.ts");
const { POST } = await import("../app/api/internal/pilot/[product]/authorize/route.ts");
const { GET } = await import("../app/.well-known/workshop-assertion-keys.json/route.ts");

const origin = "https://auth.example.test";
const host = "fixture.clerk.accounts.dev";
const recipientKey = "r".repeat(40);
const directory = mkdtempSync(join(tmpdir(), "creekmasons-assertion-"));
const path = join(directory, "development.sqlite3");
test.after(() => rmSync(directory, { recursive: true, force: true }));
Object.assign(process.env, {
  PILOT_STATE_PATH: path,
  PILOT_RECIPIENT_KEY: recipientKey,
  PILOT_CLERK_ISSUER: `https://${host}`,
  NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: `pk_test_${Buffer.from(`${host}$`).toString("base64")}`,
  CLERK_SECRET_KEY: "sk_test_fixture",
  WORKSHOP_ACCOUNT_ORIGIN: origin,
});
delete process.env.PILOT_CLERK_ENVIRONMENT;
for (const product of Object.keys(pilotProducts)) {
  const name = product.toUpperCase();
  process.env[`PILOT_${name}_RESOURCE_URL`] = `https://workshop.example.test/workshop/${product}-goblin/mcp`;
  process.env[`PILOT_${name}_CLIENT_ID`] = `${origin}/oauth/clients/${product}-openclaw.json`;
  process.env[`CREEKMASONS_${name}_SERVICE_KEY`] = product.padEnd(40, "s");
}

const now = Math.floor(Date.now() / 1000);
const identity = { issuer: `https://${host}`, subject: "user_fixture", verifiedEmail: "tester@example.test" };
const tokens = {};
globalThis.fixtureClerk = { idPOAuthAccessToken: { verify: async (value) => tokens[value] } };
withPilotStore(path, (store) => {
  for (const product of Object.keys(pilotProducts)) {
    const { code } = issueInvite(store, product, identity.verifiedEmail, recipientKey, now - 60);
    assert.equal(redeemInvite(store, product, identity, code, "UTC", recipientKey, now - 60), true);
  }
});

const inStore = (sql, ...values) => withPilotStore(path, (store) => store.prepare(sql).all(...values));
const storedKeys = () => inStore("SELECT private_key FROM assertion_keys").map((row) => row.private_key);

/** Asks as the goblin would and returns the answer's status and its exact text. */
async function ask(product, id, { client = "clientId", scopes = pilotProducts[product].scopes, ...token } = {}) {
  const config = pilotConfig(product);
  tokens[`oat_${id}`] = {
    id, clientId: config[client], scopes, subject: identity.subject, createdAt: now - 1, expiration: now + 60,
    revoked: false, expired: false, aud: [config.resource], ...token,
  };
  const response = await POST(
    new Request(origin, {
      method: "POST",
      headers: { Authorization: `Bearer oat_${id}`, "X-Creekmasons-Service-Key": config.serviceKey },
    }),
    { params: Promise.resolve({ product }) },
  );
  return { status: response.status, text: await response.text() };
}

const part = (value) => JSON.parse(Buffer.from(value, "base64url").toString("utf8"));

/** Reads a note as Adepthood would: with the published key its `kid` names, and nothing else. */
async function read(note) {
  const [header, payload, signature] = note.split(".");
  const { keys } = await (await GET()).json();
  const jwk = keys.find(({ kid }) => kid === part(header).kid);
  assert.ok(jwk, "the note names a published key");
  const raw = Buffer.from(signature, "base64url");
  assert.equal(raw.length, 64, "r and s side by side, not DER");
  const signed = (text) => verify("sha256", Buffer.from(text),
    { key: createPublicKey({ key: jwk, format: "jwk" }), dsaEncoding: "ieee-p1363" }, raw);
  assert.equal(signed(`${header}.${payload}`), true);
  assert.equal(signed(`${header}.${payload}x`), false);
  return { header: part(header), claims: part(payload), kid: jwk.kid };
}

/** Runs `callback` and returns what it wrote to the log. */
async function logged(t, callback) {
  const lines = [];
  const mocks = ["log", "info", "warn", "error"].map((level) =>
    t.mock.method(console, level, (...values) => { lines.push(values); }));
  await callback();
  for (const { mock } of mocks) mock.restore();
  return lines;
}

test("a grant for Habit comes with a one-minute note that names the person to Adepthood", async (t) => {
  let answer;
  const before = Math.floor(Date.now() / 1000);
  assert.deepEqual(await logged(t, async () => { answer = await ask("habit", "habit-chat"); }), []);
  const after = Math.floor(Date.now() / 1000);
  assert.equal(answer.status, 200);
  const { assertion, ...grant } = JSON.parse(answer.text);
  assert.deepEqual(Object.keys(grant), ["account_id", "time_zone", "scopes"]);
  const { header, claims, kid } = await read(assertion);
  assert.deepEqual(header, { alg: "ES256", typ: "workshop-assertion+jwt", kid });
  const { iat, jti, ...named } = claims;
  assert.deepEqual(named, {
    iss: origin,
    aud: "adepthood:habits",
    azp: "habit-goblin",
    idp: `https://${host}`,
    sub: identity.subject,
    scope: "habit:read habit:write",
    exp: iat + 60,
  });
  assert.ok(iat >= before && iat <= after);
  const again = await read(JSON.parse((await ask("habit", "habit-chat")).text).assertion);
  assert.ok(jti && again.claims.jti && again.claims.jti !== jti, "each note has its own id");
  assert.equal(again.kid, kid, "the key is kept");
});

test("the dashboard and the widgets get a note that only reads", async () => {
  for (const client of ["webClientId", "widgetsClientId"]) {
    const { scopes, assertion } = JSON.parse((await ask("habit", client, { client })).text);
    assert.deepEqual(scopes, ["habit:read"]);
    assert.equal((await read(assertion)).claims.scope, "habit:read");
  }
});

test("a note never says more than the grant beside it", async () => {
  // The first connection agreed to reading only, so a later token cannot widen it.
  const asks = { client: "localClientId", scopes: ["habit:read"] };
  await ask("habit", "habit-local", asks);
  const { scopes, assertion } = JSON.parse(
    (await ask("habit", "habit-local", { ...asks, scopes: ["habit:read", "habit:write"] })).text);
  assert.deepEqual(scopes, ["habit:read"]);
  assert.equal((await read(assertion)).claims.scope, "habit:read");
});

test("every other goblin's answer is what it was, to the byte", async () => {
  const [{ id }] = inStore("SELECT id FROM pilot_accounts");
  for (const product of Object.keys(pilotProducts).filter((name) => name !== "habit")) {
    const { scopes } = pilotProducts[product];
    assert.deepEqual(await ask(product, `${product}-chat`), {
      status: 200, text: JSON.stringify({ account_id: id, time_zone: "UTC", scopes }),
    });
  }
});

test("a refusal carries no note", async () => {
  for (const [id, status, token] of [
    ["stranger", 403, { subject: "user_uninvited" }],
    ["unknown-client", 403, { clientId: "https://other.example.test/client.json" }],
    ["no-scope", 403, { scopes: ["mood:read"] }],
    ["revoked", 401, { revoked: true }],
    ["other-audience", 401, { aud: ["https://other.example.test"] }],
  ]) {
    assert.deepEqual(await ask("habit", id, token), { status, text: "{}" }, id);
  }
});

test("anyone can read the public half, and only the public half", async () => {
  const response = await GET();
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "public, max-age=300");
  const text = await response.text();
  const { keys, ...rest } = JSON.parse(text);
  assert.deepEqual(rest, {});
  assert.equal(keys.length, 1);
  assert.deepEqual(Object.keys(keys[0]).sort(), ["alg", "crv", "kid", "kty", "use", "x", "y"]);
  assert.deepEqual({ ...keys[0], x: "", y: "", kid: "" },
    { kty: "EC", crv: "P-256", x: "", y: "", kid: "", alg: "ES256", use: "sig" });
  // The private number itself, in each form that it could leave in.
  const [pem] = storedKeys();
  const secret = createPrivateKey(pem).export({ format: "jwk" }).d;
  const body = pem.replace(/-----[^-]+-----|\s/g, "");
  const seen = text + JSON.stringify([...response.headers]) + (await ask("habit", "habit-chat")).text;
  for (const form of [secret, Buffer.from(secret, "base64url").toString("hex"), body, "PRIVATE KEY", '"d"']) {
    assert.equal(seen.includes(form), false);
  }
});

test("without a pilot store there is no key address", async (t) => {
  t.after(() => { process.env.PILOT_STATE_PATH = path; });
  delete process.env.PILOT_STATE_PATH;
  const response = await GET();
  assert.equal(response.status, 404);
  assert.equal(await response.text(), "");
});

test("a store that cannot be read is a 503 that nothing keeps", async (t) => {
  t.after(() => { process.env.PILOT_STATE_PATH = path; });
  process.env.PILOT_STATE_PATH = directory; // A folder, not a database.
  const response = await GET();
  assert.equal(response.status, 503);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.equal(await response.text(), "");
});

test("when signing fails Habit still gets its grant, and the log names nobody", async (t) => {
  const [pem] = storedKeys();
  const setKey = (value) => inStore("UPDATE assertion_keys SET private_key = ?", value);
  t.after(() => {
    setKey(pem);
    process.env.WORKSHOP_ACCOUNT_ORIGIN = origin;
  });
  const { assertion, ...grant } = JSON.parse((await ask("habit", "habit-chat")).text);
  assert.ok(assertion);
  const breaks = {
    "the stored key is damaged": () => setKey("damaged-key-text"),
    "this app does not know its own origin": () => {
      setKey(pem);
      delete process.env.WORKSHOP_ACCOUNT_ORIGIN;
    },
  };
  for (const [reason, damage] of Object.entries(breaks)) {
    damage();
    const lines = await logged(t, async () => {
      assert.deepEqual(await ask("habit", "habit-chat"), { status: 200, text: JSON.stringify(grant) }, reason);
    });
    assert.deepEqual(lines, [["A Habit grant was answered without its Workshop note."]], reason);
  }
});

test("a lost key is replaced by a new one with another name", async () => {
  const first = await read(JSON.parse((await ask("habit", "habit-chat")).text).assertion);
  inStore("DELETE FROM assertion_keys");
  const second = await read(JSON.parse((await ask("habit", "habit-chat")).text).assertion);
  assert.notEqual(second.kid, first.kid);
});

test("first uses at the same moment end with one key", async () => {
  const together = 4;
  for (let round = 0; round < 5; round += 1) {
    const file = join(directory, `race-${round}.sqlite3`);
    const gate = new Int32Array(new SharedArrayBuffer(4));
    const workers = Array.from({ length: together }, () => new Worker(`
      const { parentPort, workerData } = require("node:worker_threads");
      (async () => {
        const { publicAssertionKey } = await import(workerData.assertion);
        const { withPilotStore } = await import(workerData.store);
        parentPort.postMessage(withPilotStore(workerData.file, (db) => {
          // Every connection is open before the first of them looks for a key.
          if (Atomics.add(workerData.gate, 0, 1) + 1 === workerData.together) Atomics.notify(workerData.gate, 0);
          for (let seen; (seen = Atomics.load(workerData.gate, 0)) < workerData.together;) {
            Atomics.wait(workerData.gate, 0, seen, 50);
          }
          return publicAssertionKey(db).kid;
        }));
      })();
    `, {
      eval: true,
      workerData: {
        file, gate, together,
        assertion: new URL("../lib/workshop-assertion.ts", import.meta.url).href,
        store: new URL("../lib/pilot-store.ts", import.meta.url).href,
      },
    }));
    const kids = await Promise.all(workers.map((worker) => new Promise((resolve, reject) => {
      worker.once("message", resolve);
      worker.once("error", reject);
    })));
    assert.equal(new Set(kids).size, 1);
    assert.equal(withPilotStore(file, (store) =>
      store.prepare("SELECT COUNT(*) AS total FROM assertion_keys").get().total), 1);
  }
});
