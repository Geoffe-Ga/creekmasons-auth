import { goblinShortName, pilotPath, type PilotProduct } from "./pilot-config.ts";
import { workshopFeature, type WorkshopFeature } from "./workshop-features.ts";

export type AccountApp = { key: string; name: string; icon: string; href: string };

type Pilot = { product: PilotProduct; config: { dashboardUrl: string }; grant: unknown };

/**
 * Goblins whose service has no dashboard yet. Their icon opens the page that connects
 * them to an assistant. Remove a goblin here when the Workshop site links its dashboard
 * (`waiting` in that repository's workshop-dashboard/site.mjs).
 */
const WITHOUT_DASHBOARD: readonly PilotProduct[] = ["habit"];

/** The apps an account can open, each with its icon: the Workshop's own apps, then its goblins. */
export function accountApps(features: readonly WorkshopFeature[], pilots: readonly Pilot[]): AccountApp[] {
  return [
    ...features.map((feature) => {
      const { key, name, icon, url } = workshopFeature(feature);
      return { key, name, icon, href: url };
    }),
    ...pilots.filter(({ grant }) => grant).map(({ product, config }) => ({
      key: product,
      name: goblinShortName(product),
      icon: `/goblins/${product}.svg`,
      href: WITHOUT_DASHBOARD.includes(product) ? pilotPath(product) : config.dashboardUrl,
    })),
  ];
}
