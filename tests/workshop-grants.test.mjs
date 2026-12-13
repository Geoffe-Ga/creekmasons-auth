import assert from "node:assert/strict";
import test from "node:test";
import {
  EVERY_APP,
  claimGrantsApp,
  grantsFromClaim,
  splitAccess,
} from "../lib/workshop-grants.ts";
import { clerkRedirectAllowlist, normalizeOrigin } from "../lib/return-url.ts";

test("a grant names this app exactly, or every app", () => {
  assert.equal(EVERY_APP, "*");
  for (const workshop of [
    { grants: ["warmly"] },
    { grants: ["other", "warmly"] },
    { grants: ["*"] },
    { grants: ["other", "*"] },
    { grants: ["warmly"], admin: true },
  ]) {
    assert.equal(claimGrantsApp(workshop, "warmly"), true, JSON.stringify(workshop));
  }
});

test("anything else grants nothing", () => {
  for (const workshop of [
    { grants: ["other"] },
    { grants: [] },
    { grants: ["u:warmly"] },
    { grants: ["WARMLY"] },
    { grants: ["warmly_extra"] },
    { grants: [" warmly"] },
    { grants: ["**"] },
    { grants: ["w*"] },
    { grants: "warmly" },
    { grants: "*" },
    { grants: ["warmly", 7] },
    { grants: [["warmly"]] },
    { grants: { warmly: true } },
    { grants: true },
    { grants: null },
    { admin: true },
    { warmly: true },
    ["warmly"],
    "warmly",
    "*",
    true,
    null,
    undefined,
  ]) {
    assert.equal(claimGrantsApp(workshop, "warmly"), false, JSON.stringify(workshop));
    assert.deepEqual(
      grantsFromClaim(workshop).filter((name) => name === "warmly" || name === "*"),
      [],
      JSON.stringify(workshop),
    );
  }
});

test("the grants of a well-formed claim are listed once each", () => {
  assert.deepEqual(grantsFromClaim({ grants: ["warmly", "other", "warmly"] }), ["warmly", "other"]);
  assert.deepEqual(grantsFromClaim({ grants: [] }), []);
});

test("an app someone pays for is not also shown as given", () => {
  const apps = ["warmly", "other"];
  assert.deepEqual(splitAccess(apps, ["warmly"], { grants: ["*"] }), {
    paid: ["warmly"],
    granted: ["other"],
  });
  assert.deepEqual(splitAccess(apps, [], { grants: ["warmly"] }), { paid: [], granted: ["warmly"] });
  assert.deepEqual(splitAccess(apps, ["other"], undefined), { paid: ["other"], granted: [] });
  assert.deepEqual(splitAccess(apps, [], "garbage"), { paid: [], granted: [] });
  // A paid key that is not a Workshop app is not shown.
  assert.deepEqual(splitAccess(apps, ["unknown"], null), { paid: [], granted: [] });
});

test("Clerk's own redirect check is given the same origins, never a pattern", () => {
  const origins = ["https://auth.example.test", "https://warmly.example.test"];
  assert.deepEqual(clerkRedirectAllowlist(origins), origins);
  // An empty list would make Clerk fall back to every subdomain of the root domain.
  const none = clerkRedirectAllowlist([]);
  assert.equal(none.length, 1);
  assert.match(none[0], /^https:\/\/[a-z-]+\.invalid$/);
  // Clerk reads its list as glob patterns, so a configured origin may not hold one.
  assert.equal(normalizeOrigin("https://*.example.test"), undefined);
  assert.equal(normalizeOrigin("https://warmly*.example.test"), undefined);
});
