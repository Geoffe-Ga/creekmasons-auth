import assert from "node:assert/strict";
import test from "node:test";
import { pilotConfig } from "../lib/pilot-config.ts";

test("production uses explicit live keys, an exact issuer and isolated invitation state", () => {
  const devHost = "fixture.clerk.accounts.dev";
  const liveHost = "clerk.example.test";
  const pk = (type, host) => `pk_${type}_${Buffer.from(host + "$").toString("base64")}`;
  Object.assign(process.env, {
    PILOT_STATE_PATH: "/tmp/development.sqlite3",
    PILOT_RECIPIENT_KEY: "r".repeat(40),
    PILOT_MACRO_RESOURCE_URL: "https://workshop.example.test/workshop/macro-goblin/mcp",
    PILOT_MACRO_CLIENT_ID: "https://auth.example.test/oauth/clients/macro-openclaw.json",
    CREEKMASONS_MACRO_SERVICE_KEY: "s".repeat(40),
    PILOT_CLERK_ISSUER: `https://${devHost}`,
    NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: pk("test", devHost),
    CLERK_SECRET_KEY: "sk_test_fixture",
  });
  delete process.env.PILOT_CLERK_ENVIRONMENT;
  delete process.env.PILOT_PRODUCTION_STATE_PATH;
  assert.equal(pilotConfig("macro").production, false);
  process.env.PILOT_CLERK_ENVIRONMENT = "production";
  assert.equal(pilotConfig("macro"), undefined);
  process.env.CLERK_SECRET_KEY = "sk_live_fixture";
  process.env.PILOT_CLERK_ISSUER = `https://${liveHost}`;
  process.env.PILOT_PRODUCTION_STATE_PATH = "/tmp/production.sqlite3";
  assert.equal(pilotConfig("macro"), undefined);
  process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY = pk("live", devHost);
  assert.equal(pilotConfig("macro"), undefined);
  process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY = pk("live", liveHost);
  const config = pilotConfig("macro");
  assert.equal(config.production, true);
  assert.equal(config.path, "/tmp/production.sqlite3");
  process.env.PILOT_PRODUCTION_STATE_PATH = process.env.PILOT_STATE_PATH;
  assert.equal(pilotConfig("macro"), undefined);
  delete process.env.PILOT_PRODUCTION_STATE_PATH;
  assert.equal(pilotConfig("macro"), undefined);
  delete process.env.PILOT_CLERK_ENVIRONMENT;
  assert.equal(pilotConfig("macro"), undefined);
});
