import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { chosenPilot, isOwnersOnly, pilotPath, pilotProducts } from "../lib/pilot-config.ts";

test("a link opens the account page on the goblin it names, and on nothing else", () => {
  for (const product of Object.keys(pilotProducts)) {
    assert.equal(pilotPath(product), `/account/pilot?goblin=${product}`);
  }
  for (const other of [undefined, "", "love", "__proto__", "mood&redirect_url=//evil.example", ["mood", "iron"]]) {
    assert.equal(pilotPath(other), "/account/pilot", String(other));
  }
});

test("the page shows the goblin asked for, else the first one the person has, else none", () => {
  const pilots = [
    { product: "macro", grant: undefined },
    { product: "iron", grant: { time_zone: "UTC" } },
    { product: "mood", grant: { time_zone: "UTC" } },
  ];
  assert.equal(chosenPilot("macro", pilots)?.product, "macro");
  assert.equal(chosenPilot(undefined, pilots)?.product, "iron");
  assert.equal(chosenPilot("habit", pilots)?.product, "iron", "a goblin this environment doesn't have");
  assert.equal(chosenPilot(undefined, pilots.slice(0, 1)), undefined);
});

test("only the owner is offered the drain board without an invitation", () => {
  const products = Object.keys(pilotProducts);
  assert.deepEqual(products.filter(isOwnersOnly), ["drain"]);
  // The page keeps a goblin when the person has it, owns it, or anyone may ask for it.
  const page = readFileSync(new URL("../app/account/pilot/page.tsx", import.meta.url), "utf8");
  assert.match(page, /\.filter\(\(\{ product, grant \}\) => grant \|\| owner \|\| !isOwnersOnly\(product\)\)/);
});
