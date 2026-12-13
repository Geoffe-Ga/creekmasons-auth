import assert from "node:assert/strict";
import test from "node:test";
import {
  WORKSHOP_FEATURES,
  claimGrantsFeature,
  isWorkshopFeature,
  userFeaturesFromClaim,
  workshopFeatureName,
} from "../lib/workshop-features.ts";

test("Warmly is the first Workshop feature and keys are unique", () => {
  assert.equal(WORKSHOP_FEATURES[0].key, "warmly");
  const keys = WORKSHOP_FEATURES.map((feature) => feature.key);
  assert.equal(new Set(keys).size, keys.length);
  for (const key of keys) assert.match(key, /^[a-z0-9_]+$/);
  assert.equal(workshopFeatureName("warmly"), "Warmly");
});

test("feature keys are recognized exactly", () => {
  assert.ok(isWorkshopFeature("warmly"));
  assert.equal(isWorkshopFeature("Warmly"), false);
  assert.equal(isWorkshopFeature("u:warmly"), false);
  assert.equal(isWorkshopFeature(""), false);
});

test("only user-scoped entries of the fea claim count", () => {
  assert.deepEqual(userFeaturesFromClaim("u:warmly, o:reports,uo:shared,ou:both"), ["warmly", "shared", "both"]);
  assert.deepEqual(userFeaturesFromClaim(undefined), []);
  assert.deepEqual(userFeaturesFromClaim(""), []);
  assert.deepEqual(userFeaturesFromClaim(["u:warmly"]), []);
  assert.deepEqual(userFeaturesFromClaim("warmly,:warmly,u:"), []);
});

test("a claim grants Warmly only with an exact user-scoped entry", () => {
  assert.ok(claimGrantsFeature("u:warmly", "warmly"));
  assert.ok(claimGrantsFeature("o:reports,u:warmly", "warmly"));
  assert.equal(claimGrantsFeature("o:warmly", "warmly"), false);
  assert.equal(claimGrantsFeature("u:warmly_beta", "warmly"), false);
  assert.equal(claimGrantsFeature("u:warmlyx,u:xwarmly", "warmly"), false);
  assert.equal(claimGrantsFeature(undefined, "warmly"), false);
});
