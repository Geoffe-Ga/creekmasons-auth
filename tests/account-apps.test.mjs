import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { after } from "node:test";
import { accountApps } from "../lib/account-apps.ts";
import { pilotConfig, pilotProducts } from "../lib/pilot-config.ts";
import { issueInvite, loadPilots, redeemInvite, revokeInvite, withPilotStore } from "../lib/pilot-store.ts";
import { WORKSHOP_FEATURES } from "../lib/workshop-features.ts";

const file = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const products = Object.keys(pilotProducts);
const directory = mkdtempSync(join(tmpdir(), "creekmasons-apps-"));
after(() => rmSync(directory, { recursive: true, force: true }));

const host = "fixture.clerk.accounts.dev";
const issuer = `https://${host}`;
const path = join(directory, "state.sqlite3");
Object.assign(process.env, {
  PILOT_STATE_PATH: path,
  PILOT_RECIPIENT_KEY: "r".repeat(40),
  PILOT_CLERK_ISSUER: issuer,
  NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: `pk_test_${Buffer.from(`${host}$`).toString("base64")}`,
  CLERK_SECRET_KEY: "sk_test_fixture",
});
delete process.env.PILOT_CLERK_ENVIRONMENT;
for (const product of products) {
  const key = product.toUpperCase();
  process.env[`PILOT_${key}_RESOURCE_URL`] = `https://site.example.test/workshop/${product}-goblin/mcp`;
  process.env[`PILOT_${key}_CLIENT_ID`] = `https://auth.example.test/oauth/clients/${product}-openclaw.json`;
  process.env[`CREEKMASONS_${key}_SERVICE_KEY`] = product.padEnd(40, "s");
}

/** Gives `subject` a goblin the way a person gets one: an invite, then its code. */
function give(product, subject) {
  return withPilotStore(path, (db) => {
    const email = `${subject}@example.test`;
    const invite = issueInvite(db, product, email, process.env.PILOT_RECIPIENT_KEY, 1);
    assert.ok(redeemInvite(db, product, { issuer, subject, verifiedEmail: email }, invite.code, "UTC", process.env.PILOT_RECIPIENT_KEY, 2));
    return invite;
  });
}

const goblinsWithDashboards = products.filter((product) => product !== "habit");

test("each goblin's icon opens its dashboard, and Habit, which has none yet, opens its setup page", () => {
  const apps = accountApps([], products.map((product) => ({ product, config: pilotConfig(product), grant: {} })));
  assert.deepEqual(apps.map(({ key }) => key), products);
  for (const product of goblinsWithDashboards) {
    const goblin = product === "drain" ? "app" : product;
    assert.equal(apps.find(({ key }) => key === product).href, `https://site.example.test/workshop/${goblin}-goblin/dashboard/`);
  }
  assert.equal(apps.find(({ key }) => key === "habit").href, "/account/pilot?goblin=habit");
});

test("a Workshop app's icon opens the app, ahead of the goblins", () => {
  const apps = accountApps(["warmly"], [{ product: "mood", config: pilotConfig("mood"), grant: {} }]);
  assert.deepEqual(apps.map(({ name, href }) => [name, href]), [
    ["Warmly", "https://warmly.geoffe-gallinger.com"],
    ["Mood", "https://site.example.test/workshop/mood-goblin/dashboard/"],
  ]);
});

test("an account sees only the apps it has", () => {
  assert.deepEqual(accountApps([], loadPilots(issuer, "nobody")), []);

  give("iron", "someone");
  const mood = give("mood", "someone");
  give("macro", "someone_else");
  const keys = () => accountApps([], loadPilots(issuer, "someone")).map(({ key }) => key);
  assert.deepEqual(keys(), ["iron", "mood"]);

  withPilotStore(path, (db) => revokeInvite(db, "mood", mood.id));
  assert.deepEqual(keys(), ["iron"], "a revoked goblin leaves the page");
});

test("a session from another sign-in service has no goblins to show or add", () => {
  assert.equal(loadPilots(issuer, "someone").length, products.length);
  assert.deepEqual(loadPilots("https://other.example.test", "someone"), []);
  assert.deepEqual(loadPilots(undefined, "someone"), []);
});

test("every app has a picture to show", () => {
  const apps = accountApps(
    WORKSHOP_FEATURES.map(({ key }) => key),
    products.map((product) => ({ product, config: pilotConfig(product), grant: {} })),
  );
  assert.equal(apps.length, WORKSHOP_FEATURES.length + products.length);
  for (const { icon } of apps) assert.ok(file(`public${icon}`).startsWith("<svg "), icon);
});

test("the header places the account under the Workshop, and the page is called Account", () => {
  const trail = file("app/layout.tsx").match(/<nav className="path-bar"[^>]*>([\s\S]*?)<\/nav>/)?.[1] ?? "";
  assert.deepEqual([...trail.matchAll(/href="([^"]+)">([^<]+)</g)].map(([, href, label]) => [label, href]), [
    ["geoffe-gallinger", "https://geoffe-gallinger.com/"],
    ["workshop", "https://geoffe-gallinger.com/workshop/"],
    ["account", "/account"],
  ]);
  assert.match(file("app/account/page.tsx"), /<h1>Account<\/h1>/);
  for (const name of readdirSync(new URL("../app", import.meta.url), { recursive: true })) {
    if (name.endsWith(".tsx")) assert.doesNotMatch(file(`app/${name}`), /Your account/, name);
  }
});
