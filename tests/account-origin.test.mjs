import assert from "node:assert/strict";
import test from "node:test";
import { accountOrigin, sessionAuthorizedParties } from "../lib/account-origin.ts";

// Node's test runner isolates each test file in its own process.
function withOrigin(value, run) {
  if (value === undefined) delete process.env.WORKSHOP_ACCOUNT_ORIGIN;
  else process.env.WORKSHOP_ACCOUNT_ORIGIN = value;
  return run();
}

test("the account origin is one exact origin", () => {
  assert.equal(withOrigin("https://auth.example.test", accountOrigin), "https://auth.example.test");
  assert.equal(withOrigin(" https://Auth.example.test/ ", accountOrigin), "https://auth.example.test");
  assert.equal(withOrigin("https://auth.example.test:8443", accountOrigin), "https://auth.example.test:8443");
  assert.equal(withOrigin("http://localhost:3000", accountOrigin), "http://localhost:3000");
});

test("a value that is not one exact origin is no origin at all", () => {
  for (const bad of [
    undefined,
    "",
    "auth.example.test",
    "http://auth.example.test",
    "https://auth.example.test/account",
    "https://auth.example.test?x=1",
    "https://user:pass@auth.example.test",
    "https://*.example.test",
    "https://auth.example.test,https://warmly.example.test",
    "https://auth.example.test https://warmly.example.test",
  ]) {
    assert.equal(withOrigin(bad, accountOrigin), undefined, String(bad));
  }
});

test("sessions are accepted for the account origin and nothing else", () => {
  assert.deepEqual(withOrigin("https://auth.example.test", sessionAuthorizedParties), ["https://auth.example.test"]);
});

test("with no account origin the list still holds one origin, which no session can match", () => {
  // Clerk reads an empty list as "do not check", so the list is never empty.
  for (const unset of [undefined, "", "not an origin"]) {
    const parties = withOrigin(unset, sessionAuthorizedParties);
    assert.equal(parties.length, 1, String(unset));
    assert.match(parties[0], /^https:\/\/[a-z-]+\.invalid$/);
  }
});
