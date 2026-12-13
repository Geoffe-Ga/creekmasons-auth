import assert from "node:assert/strict";
import test from "node:test";
import {
  RETURN_URL_PARAMS,
  normalizeOrigin,
  parseReturnOrigins,
  safeReturnUrl,
  sanitizeReturnQuery,
} from "../lib/return-url.ts";

const warmly = "https://warmly.example.test";
const allowed = [warmly, "https://auth.example.test"];

test("configured origins are normalized and invalid entries fail closed", () => {
  assert.deepEqual(parseReturnOrigins(undefined), []);
  assert.deepEqual(parseReturnOrigins(""), []);
  assert.deepEqual(
    parseReturnOrigins(" https://Warmly.example.test/ , https://auth.example.test:8443\nhttp://localhost:3001 "),
    ["https://warmly.example.test", "https://auth.example.test:8443", "http://localhost:3001"],
  );
  assert.deepEqual(parseReturnOrigins(`${warmly},${warmly}/`), [warmly]);
  for (const bad of [
    "http://warmly.example.test",
    "https://warmly.example.test/app",
    "https://warmly.example.test?x=1",
    "https://user:pass@warmly.example.test",
    "javascript:alert(1)",
    "*.example.test",
    "warmly.example.test",
  ]) {
    assert.equal(normalizeOrigin(bad), undefined, bad);
  }
});

test("paths on this app are kept, including their query and fragment", () => {
  assert.equal(safeReturnUrl("/account", []), "/account");
  assert.equal(safeReturnUrl("/pricing?redirect_url=x#top", []), "/pricing?redirect_url=x#top");
  assert.equal(safeReturnUrl("/a/../account", []), "/account");
});

test("absolute URLs are kept only on allowlisted origins", () => {
  assert.equal(safeReturnUrl(`${warmly}/welcome?from=pricing`, allowed), `${warmly}/welcome?from=pricing`);
  assert.equal(safeReturnUrl("https://WARMLY.example.test", allowed), `${warmly}/`);
  assert.equal(safeReturnUrl(`${warmly}/welcome`, []), undefined);
  assert.equal(safeReturnUrl("https://warmly.example.test.evil.test/", allowed), undefined);
  assert.equal(safeReturnUrl("https://evil.test/?u=https://warmly.example.test", allowed), undefined);
  assert.equal(safeReturnUrl("http://warmly.example.test/", allowed), undefined);
  assert.equal(safeReturnUrl("https://warmly.example.test:444/", allowed), undefined);
});

test("open-redirect tricks are rejected", () => {
  for (const attack of [
    undefined,
    "",
    "//evil.test",
    "//evil.test/account",
    "/\\evil.test",
    "\\\\evil.test",
    "/\tevil",
    "/account\r\nLocation: https://evil.test",
    "javascript:alert(1)",
    "data:text/html,hi",
    "https://user@warmly.example.test/",
    "https://warmly.example.test@evil.test/",
    "evil.test",
    `/${"a".repeat(2048)}`,
  ]) {
    assert.equal(safeReturnUrl(attack, allowed), undefined, String(attack));
  }
});

test("safe queries are left alone", () => {
  assert.equal(sanitizeReturnQuery(new URLSearchParams(""), allowed), null);
  assert.equal(sanitizeReturnQuery(new URLSearchParams("__clerk_db_jwt=abc"), allowed), null);
  const query = new URLSearchParams({ redirect_url: `${warmly}/`, plan: "workshop" });
  assert.equal(sanitizeReturnQuery(query, allowed), null);
});

test("every Clerk return parameter is checked and unsafe ones are removed", () => {
  for (const key of RETURN_URL_PARAMS) {
    const query = new URLSearchParams({ [key]: "https://evil.test/", keep: "1" });
    assert.equal(sanitizeReturnQuery(query, allowed), "keep=1", key);
  }
});

test("repeated return parameters are removed rather than guessed", () => {
  const query = new URLSearchParams();
  query.append("redirect_url", `${warmly}/`);
  query.append("redirect_url", "https://evil.test/");
  assert.equal(sanitizeReturnQuery(query, allowed), "");
});

test("accepted values are rewritten to their normalized form", () => {
  const query = new URLSearchParams({ redirect_url: "/a/../pricing", other: "x" });
  assert.equal(sanitizeReturnQuery(query, []), "redirect_url=%2Fpricing&other=x");
});

test("an absolute URL whose path starts with two slashes is rejected", () => {
  // A router that drops the origin of a same-site URL is left with
  // `//evil.test/x`, which a browser reads as another site.
  for (const attack of [
    `${warmly}//evil.test/x`,
    `${warmly}//evil.test`,
    `${warmly}/.//evil.test/x`,
    `${warmly}/a/..//evil.test`,
    "https://auth.example.test//evil.test/x?y=1#z",
  ]) {
    assert.equal(safeReturnUrl(attack, allowed), undefined, attack);
  }
  assert.equal(safeReturnUrl(`${warmly}/a//b`, allowed), `${warmly}/a//b`);
  assert.equal(safeReturnUrl(`${warmly}/`, allowed), `${warmly}/`);
});

test("a path that normalizes to a protocol-relative URL is rejected", () => {
  for (const attack of [
    "/.//evil.test",
    "/a/..//evil.test",
    "/%2e//evil.test",
    "/%2E/%2e%2E//evil.test/account",
    "/.//evil.test?x=1#y",
  ]) {
    assert.equal(safeReturnUrl(attack, allowed), undefined, attack);
  }
  // A doubled slash after the first segment cannot name another host.
  assert.equal(safeReturnUrl("/account//settings", []), "/account//settings");
  assert.equal(safeReturnUrl("/./account", []), "/account");
});

test("a return parameter that normalizes off this app is removed in one pass", () => {
  const params = new URLSearchParams("redirect_url=%2F.%2F%2Fevil.test&plan=x");
  assert.equal(sanitizeReturnQuery(params, allowed), "plan=x");
});

test("only web URLs are followed, even when they name an allowlisted origin", () => {
  assert.equal(new URL(`blob:${warmly}/x`).origin, warmly);
  for (const attack of [`blob:${warmly}/x`, `blob:${warmly}`]) {
    assert.equal(safeReturnUrl(attack, allowed), undefined, attack);
  }
});
