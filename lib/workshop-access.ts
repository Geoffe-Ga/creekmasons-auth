import { auth } from "@clerk/nextjs/server";
import { WORKSHOP_FEATURES, type WorkshopFeature } from "@/lib/workshop-features";
import { claimGrantsApp, splitAccess } from "@/lib/workshop-grants";

/**
 * Server-side Workshop access checks for this app.
 *
 * Paid features are checked with Clerk's `has()` and an explicit user scope
 * (`u:`), because Workshop membership is a personal subscription. An unscoped
 * check would also accept an Organization feature with the same key.
 *
 * Access the owner gave without payment is read from the session token's
 * `workshop` claim (`lib/workshop-grants.ts`, ADR 0002).
 */
export async function hasWorkshopAccess(feature: WorkshopFeature): Promise<boolean> {
  const { userId, has, sessionClaims } = await auth();
  if (!userId) return false;
  return has({ feature: `u:${feature}` }) || claimGrantsApp(sessionClaims?.workshop, feature);
}

/** The Workshop apps the signed-in person pays for, and those the owner gave them. */
export async function workshopAccess(): Promise<{
  paid: WorkshopFeature[];
  granted: WorkshopFeature[];
}> {
  const { userId, has, sessionClaims } = await auth();
  if (!userId) return { paid: [], granted: [] };
  const keys = WORKSHOP_FEATURES.map((feature) => feature.key);
  const paidKeys = keys.filter((key) => has({ feature: `u:${key}` }));
  return splitAccess(keys, paidKeys, sessionClaims?.workshop);
}
