/**
 * Workshop feature keys: the single list of paid Workshop apps.
 *
 * Each key is a Clerk Billing Feature, created in the Clerk Dashboard with exactly
 * this key and attached to the Workshop plan (or to a per-app plan). When a person's
 * subscription includes it, Clerk puts `u:<key>` in the session token's `fea` claim.
 * Apps check features, never plan names, so plans and prices can change in the
 * Dashboard without code changes here or in any Workshop app.
 *
 * `icon` is the app's own icon, the same drawing as on the Workshop page. `url` is where
 * the app runs. The account page shows them to people who have the app.
 *
 * Pure data and functions only, so `node --test` can load this file.
 */

export const WORKSHOP_FEATURES = [
  { key: "warmly", name: "Warmly", icon: "/apps/warmly.svg", url: "https://warmly.geoffe-gallinger.com" },
] as const;

export type WorkshopFeature = (typeof WORKSHOP_FEATURES)[number]["key"];

/** True when `value` is one of the Workshop feature keys above. */
export function isWorkshopFeature(value: string): value is WorkshopFeature {
  return WORKSHOP_FEATURES.some((feature) => feature.key === value);
}

/** The Workshop app behind a feature key. */
export function workshopFeature(key: WorkshopFeature) {
  return WORKSHOP_FEATURES.find((candidate) => candidate.key === key)!;
}

/** The display name for a Workshop feature key. */
export function workshopFeatureName(key: WorkshopFeature): string {
  return workshopFeature(key).name;
}

/**
 * User-scoped features in a Clerk `fea` claim, such as `"u:warmly,o:reports"`.
 * Mirrors Clerk's own parser: `u` is user scope, and `uo`/`ou` cover both scopes.
 * Organization-only entries (`o:`) and malformed entries are ignored.
 */
export function userFeaturesFromClaim(fea: unknown): string[] {
  if (typeof fea !== "string" || fea.length === 0) return [];
  const features: string[] = [];
  for (const part of fea.split(",")) {
    const entry = part.trim();
    const colon = entry.indexOf(":");
    if (colon <= 0) continue;
    const scope = entry.slice(0, colon);
    const key = entry.slice(colon + 1);
    if (key && (scope === "u" || scope === "uo" || scope === "ou")) features.push(key);
  }
  return features;
}

/**
 * True when a verified session token's `fea` claim grants `feature` to the user.
 * Use only on claims from a token whose signature, issuer and `azp` you checked.
 */
export function claimGrantsFeature(fea: unknown, feature: WorkshopFeature): boolean {
  return userFeaturesFromClaim(fea).includes(feature);
}
