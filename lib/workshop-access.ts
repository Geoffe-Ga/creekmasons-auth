import { auth } from "@clerk/nextjs/server";
import { WORKSHOP_FEATURES, type WorkshopFeature } from "@/lib/workshop-features";

/**
 * Server-side Workshop access checks for this app, using Clerk's `has()`.
 *
 * Features are checked with an explicit user scope (`u:`), because Workshop
 * membership is a personal subscription. An unscoped check would also accept an
 * Organization feature with the same key.
 */
export async function hasWorkshopFeature(feature: WorkshopFeature): Promise<boolean> {
  const { userId, has } = await auth();
  return Boolean(userId) && has({ feature: `u:${feature}` });
}

/** The Workshop features the signed-in person's subscription currently includes. */
export async function activeWorkshopFeatures(): Promise<WorkshopFeature[]> {
  const { userId, has } = await auth();
  if (!userId) return [];
  return WORKSHOP_FEATURES.map((feature) => feature.key).filter((key) =>
    has({ feature: `u:${key}` }),
  );
}
