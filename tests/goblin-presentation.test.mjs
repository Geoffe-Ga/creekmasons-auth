import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { register } from "node:module";
import test from "node:test";

register("./support/bundler-imports.mjs", import.meta.url);
const { allScopes, pilotProducts } = await import("../lib/pilot-config.ts");
const { GET } = await import("../app/oauth/clients/[filename]/route.ts");
const file = (path) => readFileSync(new URL(`../${path}`, import.meta.url));

const host = "fixture.clerk.accounts.dev";
Object.assign(process.env, {
  PILOT_STATE_PATH: "/tmp/development.sqlite3",
  PILOT_RECIPIENT_KEY: "r".repeat(40),
  PILOT_CLERK_ISSUER: `https://${host}`,
  NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: `pk_test_${Buffer.from(`${host}$`).toString("base64")}`,
  CLERK_SECRET_KEY: "sk_test_fixture",
});
delete process.env.PILOT_CLERK_ENVIRONMENT;

for (const [product, { name, summary }] of Object.entries(pilotProducts)) {
  test(`${name} has a drawing, a summary and a picture for Clerk's consent screen`, async () => {
    assert.match(summary, /\.$/);
    assert.ok(file(`public/goblins/${product}.svg`).toString().startsWith("<svg "));
    const png = file(`public/goblins/${product}.png`);
    assert.equal(png.toString("latin1", 1, 4), "PNG");
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [512, 512]);

    const key = product.toUpperCase();
    process.env[`PILOT_${key}_RESOURCE_URL`] = `https://workshop.example.test/workshop/${product}-goblin/mcp`;
    process.env[`PILOT_${key}_CLIENT_ID`] = `https://auth.example.test/oauth/clients/${product}-openclaw.json`;
    process.env[`CREEKMASONS_${key}_SERVICE_KEY`] = product.padEnd(40, "s");
    for (const client of ["openclaw", "local", "web", "widgets"]) {
      const response = await GET(new Request("https://auth.example.test"), {
        params: Promise.resolve({ filename: `${product}-${client}.json` }),
      });
      assert.equal((await response.json()).logo_uri, `https://auth.example.test/goblins/${product}.png`);
    }
  });

  test(`${name}'s permissions each have a description that names it`, () => {
    const text = file("docs/oauth-scope-text.md").toString();
    for (const scope of allScopes(product)) {
      const description = text.split(`### \`${scope}\`\n\n\`\`\`text\n`)[1]?.split("\n```")[0];
      assert.ok(description?.includes(name), scope);
    }
  });
}
