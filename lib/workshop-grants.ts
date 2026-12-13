/**
 * Access the Workshop's owner gives without payment (ADR 0002).
 *
 * The owner writes a list of apps in a person's Clerk **public** metadata:
 *
 *     { "workshop": { "grants": ["warmly"] } }
 *
 * The Clerk instance copies that object into every session token of that person as
 * the custom claim `workshop`. A browser can read public metadata and cannot write
 * it, so the claim says only what the owner set.
 *
 * Every Workshop app reads the claim by the same rules, written here once:
 *
 * - `workshop` must be an object, `grants` a list, and every item a string.
 *   Any other shape grants nothing.
 * - An item is an app's feature key (see `workshop-features.ts`) or `"*"`, which
 *   means every Workshop app. Names are compared exactly.
 * - A grant only adds access. It never takes a paid membership away.
 *
 * Pure functions only, so `node --test` can load this file.
 */

/** A grant of every Workshop app, including ones added later. */
export const EVERY_APP = "*";

/**
 * The names in a `workshop` claim's `grants` list, each once.
 * Use only on claims from a token whose signature, issuer and `azp` you checked.
 */
export function grantsFromClaim(workshop: unknown): string[] {
  if (typeof workshop !== "object" || workshop === null || Array.isArray(workshop)) return [];
  const grants = (workshop as { grants?: unknown }).grants;
  if (!Array.isArray(grants)) return [];
  if (!grants.every((item): item is string => typeof item === "string")) return [];
  return [...new Set(grants)];
}

/** True when a verified token's `workshop` claim gives `app`, by name or with `"*"`. */
export function claimGrantsApp(workshop: unknown, app: string): boolean {
  const grants = grantsFromClaim(workshop);
  return grants.includes(app) || grants.includes(EVERY_APP);
}

/**
 * Sorts the Workshop apps into those the person pays for and those the owner gave.
 * An app that is both is listed as paid, because that is the one with something to
 * manage. `paidKeys` that are not Workshop apps are left out.
 */
export function splitAccess<App extends string>(
  apps: readonly App[],
  paidKeys: readonly string[],
  workshop: unknown,
): { paid: App[]; granted: App[] } {
  const paid = apps.filter((app) => paidKeys.includes(app));
  const granted = apps.filter((app) => !paid.includes(app) && claimGrantsApp(workshop, app));
  return { paid, granted };
}
