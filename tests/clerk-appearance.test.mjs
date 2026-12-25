import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { clerkAppearance } from "../lib/clerk-appearance.ts";

const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
const declarations = (block) =>
  Object.fromEntries([...block.matchAll(/--([\w-]+):\s*([^;]+);/g)].map(([, name, value]) => [name, value]));
const roots = [...css.matchAll(/:root\s*\{([^}]*)\}/g)].map(([, block]) => declarations(block));
assert.equal(roots.length, 2, "globals.css has a light :root and a dark one");
const themes = { light: roots[0], dark: { ...roots[0], ...roots[1] } };

const { variables, elements } = clerkAppearance;

/** Custom properties Clerk's Button, Badge and Spinner set on themselves (@clerk/ui 1.48.0). */
const setByClerk = [
  "accent", "accentHover", "accentContrast", "alpha", "border",
  "bg", "borderColor",
  "speed", "size", "thickness",
];

/**
 * What an element computes for `value`: its own properties first, then the ones it
 * inherits from :root. As in CSS, a property that refers to itself has no value.
 */
function compute(value, own, root, seen = []) {
  const name = /^var\(--([\w-]+)\)$/.exec(value)?.[1];
  if (!name) return value;
  if (Object.hasOwn(own, name)) {
    return seen.includes(name) ? undefined : compute(own[name], own, root, [...seen, name]);
  }
  return Object.hasOwn(root, name) ? compute(root[name], {}, root) : undefined;
}

function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((start) => {
    const channel = parseInt(hex.slice(start, start + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(one, other) {
  const [lighter, darker] = [luminance(one), luminance(other)].sort((a, b) => b - a);
  return (lighter + 0.05) / (darker + 0.05);
}

for (const [theme, root] of Object.entries(themes)) {
  test(`Clerk's main button stands out from its card in the ${theme} theme`, () => {
    // Clerk's solid button paints itself with var(--accent), set on the button itself.
    const button = { accent: variables.colorPrimary, accentContrast: variables.colorPrimaryForeground };
    const fill = compute("var(--accent)", button, root);
    const label = compute("var(--accentContrast)", button, root);
    const card = compute(variables.colorBackground, {}, root);

    assert.ok(fill, "the button has no fill: its color refers to itself");
    assert.ok(contrast(fill, card) >= 3, `button on card: ${contrast(fill, card)}`);
    assert.ok(contrast(label, fill) >= 4.5, `label on button: ${contrast(label, fill)}`);
  });
}

test("no property handed to Clerk is one Clerk sets itself, and each exists", () => {
  const names = [...JSON.stringify({ variables, elements }).matchAll(/var\(--([\w-]+)\)/g)].map(([, name]) => name);
  assert.ok(names.length > 0);
  for (const name of names) {
    assert.ok(!setByClerk.includes(name), `--${name} is also set by Clerk's own components`);
    assert.ok(Object.hasOwn(themes.light, name), `--${name} is not defined in globals.css`);
  }
});
