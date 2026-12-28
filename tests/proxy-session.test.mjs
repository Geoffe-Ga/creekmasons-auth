import assert from "node:assert/strict";
import { createSign, generateKeyPairSync } from "node:crypto";
import http from "node:http";
import { register } from "node:module";
import test, { after, before } from "node:test";

// Which sessions the proxy accepts. This runs the real proxy with Clerk's real
// middleware. The one double is the address Clerk's library fetches the
// instance's public keys from, so a token signed here verifies and no test
// contacts Clerk.

register("./support/bundler-imports.mjs", import.meta.url);

const OWN = "https://auth.example.test";
const WARMLY = "https://warmly.example.test";
const CLERK_HOST = "clerk.example.test";

const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const jwk = { ...publicKey.export({ format: "jwk" }), kid: "ins_test", alg: "RS256", use: "sig" };
const keyServer = http.createServer((request, response) => {
  response.writeHead(200, { "Content-Type": "application/json" });
  response.end(JSON.stringify({ keys: [jwk] }));
});

const realFetch = globalThis.fetch;
const otherHosts = [];
let proxy;
let NextRequest;

before(async () => {
  await new Promise(resolve => keyServer.listen(0, "127.0.0.1", resolve));
  const clerkApi = `http://127.0.0.1:${keyServer.address().port}`;
  // Anything but the key double is recorded and refused, before Clerk's library loads.
  globalThis.fetch = (input, init) => {
    const url = String(input?.url ?? input);
    if (url.startsWith(`${clerkApi}/`)) return realFetch(input, init);
    otherHosts.push(url);
    return Promise.reject(new Error("no network in tests"));
  };
  // A publishable key is the instance's host in base64, and holds nothing secret.
  process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY = `pk_live_${Buffer.from(`${CLERK_HOST}$`).toString("base64")}`;
  // Made up, and joined from parts so that no scanner takes it for a real key.
  process.env.CLERK_SECRET_KEY = ["sk", "live", "x".repeat(32)].join("_");
  process.env.CLERK_API_URL = clerkApi;
  process.env.CLERK_TELEMETRY_DISABLED = "1";
  process.env.NEXT_PUBLIC_CLERK_TELEMETRY_DISABLED = "1";
  delete process.env.WORKSHOP_RETURN_ORIGINS;
  ({ default: proxy } = await import("../proxy.ts"));
  ({ NextRequest } = await import("next/server"));
});

after(() => {
  globalThis.fetch = realFetch;
  keyServer.close();
});

const encode = value => Buffer.from(JSON.stringify(value)).toString("base64url");

/** A session token as Clerk signs one. `azp` is the origin of the page that asked for it. */
function sessionToken({ azp, key = privateKey } = {}) {
  const now = Math.floor(Date.now() / 1000);
  const head = encode({ alg: "RS256", typ: "JWT", kid: jwk.kid, cat: "cl_B7d4PD111AAA" });
  const body = encode({
    iss: `https://${CLERK_HOST}`,
    sub: "user_owner",
    sid: "sess_owner",
    iat: now - 5,
    nbf: now - 5,
    exp: now + 50,
    v: 2,
    sts: "active",
    ...(azp ? { azp } : {}),
  });
  const signature = createSign("RSA-SHA256").update(`${head}.${body}`).sign(key).toString("base64url");
  return `${head}.${body}.${signature}`;
}

// `origin` is what WORKSHOP_ACCOUNT_ORIGIN holds for this request; `null` leaves it unset.
function ask(path, { token, origin = OWN, method = "GET", headers = {} } = {}) {
  if (origin === null) delete process.env.WORKSHOP_ACCOUNT_ORIGIN;
  else process.env.WORKSHOP_ACCOUNT_ORIGIN = origin;
  const sent = { ...headers, ...(token ? { authorization: `Bearer ${token}` } : {}) };
  return proxy(new NextRequest(`${OWN}${path}`, { method, headers: sent }), { waitUntil() {} });
}

// Clerk's middleware lets a request through by rewriting it to its own address,
// with the session it accepted in a request header for the page to read.
const reaches = (response, path) => response.headers.get("x-middleware-rewrite") === `${OWN}${path}`;
const sessionSeen = response => response.headers.get("x-middleware-request-x-clerk-auth-status");

test("a session made for this app is let into the account pages", async () => {
  const response = await ask("/account/pilot", { token: sessionToken({ azp: OWN }) });
  assert.ok(reaches(response, "/account/pilot"));
  assert.equal(sessionSeen(response), "signed-in");
});

test("a session made for another Workshop app is refused", async () => {
  const response = await ask("/account/pilot", { token: sessionToken({ azp: WARMLY }) });
  assert.equal(reaches(response, "/account/pilot"), false);
  assert.equal(sessionSeen(response), "signed-out");
  assert.match(response.headers.get("x-clerk-auth-reason"), /token-invalid-authorized-parties/);
});

test("a browser that brings another app's session is sent to sign in", async () => {
  const response = await ask("/account/pilot", {
    token: sessionToken({ azp: WARMLY }),
    headers: { accept: "text/html", "sec-fetch-dest": "document" },
  });
  assert.equal(response.status, 307);
  assert.equal(new URL(response.headers.get("location")).pathname, "/sign-in");
});

test("the same holds for the session cookie a browser sends", async () => {
  // `__client_uat` is when the browser last signed in; Clerk reads the cookie pair together.
  const cookies = token => ({ cookie: `__session=${token}; __client_uat=${Math.floor(Date.now() / 1000) - 60}` });
  const own = await ask("/account/pilot", { headers: cookies(sessionToken({ azp: OWN })) });
  assert.ok(reaches(own, "/account/pilot"));
  assert.equal(sessionSeen(own), "signed-in");
  for (const azp of [WARMLY, undefined]) {
    const other = await ask("/account/pilot", { headers: cookies(sessionToken({ azp })) });
    assert.equal(reaches(other, "/account/pilot"), false, String(azp));
    assert.equal(sessionSeen(other), "signed-out", String(azp));
  }
});

test("a session that names no app is refused", async () => {
  const response = await ask("/account/pilot", { token: sessionToken() });
  assert.equal(reaches(response, "/account/pilot"), false);
  assert.equal(sessionSeen(response), "signed-out");
});

test("another app's session is no session on the public pages either", async () => {
  // A server action can be posted to any page, and reads the session the proxy accepted.
  for (const path of ["/", "/pricing", "/sign-in"]) {
    const other = await ask(path, { token: sessionToken({ azp: WARMLY }), method: "POST" });
    assert.ok(reaches(other, path), path);
    assert.equal(sessionSeen(other), "signed-out", path);
    const own = await ask(path, { token: sessionToken({ azp: OWN }), method: "POST" });
    assert.equal(sessionSeen(own), "signed-in", path);
  }
});

test("a token signed by another key is refused whatever app it names", async () => {
  const stranger = generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey;
  const response = await ask("/account", { token: sessionToken({ azp: OWN, key: stranger }) });
  assert.equal(reaches(response, "/account"), false);
  assert.equal(sessionSeen(response), "signed-out");
});

test("with no account origin set, the account pages are unavailable and no session is accepted", async () => {
  for (const origin of [null, "", "auth.example.test", `${OWN}/account`]) {
    const account = await ask("/account/pilot", { token: sessionToken({ azp: OWN }), origin });
    assert.equal(account.status, 503, String(origin));
    assert.equal(account.headers.get("cache-control"), "no-store");
    assert.equal(reaches(account, "/account/pilot"), false);
    // Signing in is still served, so the other Workshop apps keep working.
    const signIn = await ask("/sign-in", { token: sessionToken({ azp: OWN }), origin });
    assert.ok(reaches(signIn, "/sign-in"), String(origin));
    assert.equal(sessionSeen(signIn), "signed-out", String(origin));
  }
});

test("the note's public key is read without this check", async () => {
  // Adepthood brings no session, so the proxy must not stand in front of the address.
  const { config } = await import("../proxy.ts");
  const { unstable_doesMiddlewareMatch } = await import("next/experimental/testing/server.js");
  const runsFor = path => unstable_doesMiddlewareMatch({ config, nextConfig: {}, url: `${OWN}${path}` });
  assert.equal(runsFor("/.well-known/workshop-assertion-keys.json"), false);
  assert.equal(runsFor("/account/pilot"), true);
});

test("no test contacted any host but the key double", () => {
  assert.deepEqual(otherHosts, []);
});
