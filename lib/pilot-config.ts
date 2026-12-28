// `summary` is the line each product uses on geoffe-gallinger.com and in its own
// MCP server. The drawings are public/goblins/<product>.svg and .png.
export const pilotProducts = {
  macro: { name: "Macro Goblin", summary: "Track calories and macros from a photo of a nutrition label or a description of your meal.", scopes: ["nutrition:read", "nutrition:write"], callbackPort: 18461 },
  iron: { name: "Iron Goblin", summary: "Log your lifts and read your training history from your assistant.", scopes: ["workouts:read", "workouts:write"], callbackPort: 18462 },
  freedom: { name: "Freedom Goblin", summary: "A Freedom Log for noting disturbances and working through them at your own pace.", scopes: ["freedom:read", "freedom:write"], callbackPort: 18463 },
  gumption: { name: "Gumption Goblin", summary: 'Practice clear, respectful requests, and hear "no" with grace.', scopes: ["gumption:read", "gumption:write"], callbackPort: 18464 },
  habit: { name: "Habit Goblin", summary: "Keeps track of the habits you've set and which ones are due today.", scopes: ["habit:read", "habit:write"], callbackPort: 18465 },
  mood: { name: "Mood Goblin", summary: "Record emotional check-ins and see them summarized, without interpretation.", scopes: ["mood:read", "mood:write"], callbackPort: 18466 },
  shoppin: { name: "Shoppin' Goblin", summary: "A private wishlist for thinking a purchase over, with no checkout and no pressure.", scopes: ["shoppin:read", "shoppin:write"], callbackPort: 18467 },
  wavelength: { name: "Wavelength Goblin", summary: "The Archetypal Wavelength for your AI assistant, with no watch needed.", scopes: ["wavelength:read"], callbackPort: 18468 },
  // App Goblin's signed-in board. Its public server has no sign-in, so it isn't here.
  drain: { name: "App Goblin", summary: "See how fast your repos' open issues are going down, and which ones wait on you.", scopes: ["drain:read", "drain:write"], callbackPort: 18469 },
} as const;

export type PilotProduct = keyof typeof pilotProducts;

// The drain board's page may also choose which repos are on the board. No assistant is
// ever given that scope, so only the person can put a repo there.
const pages: Partial<Record<PilotProduct, { goblin: string; scopes: readonly string[] }>> = {
  drain: { goblin: "app", scopes: ["drain:repos"] },
};

/** A goblin's name under its icon, where the drawing already says it is a goblin. */
export function goblinShortName(product: PilotProduct) {
  return pilotProducts[product].name.replace(" Goblin", "");
}

/** The account page, opened on one goblin when `goblin` names one. Anything else is left out. */
export function pilotPath(goblin?: unknown) {
  return isPilotProduct(goblin) ? `/account/pilot?goblin=${goblin}` : "/account/pilot";
}

/** The goblin to show: the one asked for, else the first the person has. A newcomer picks one. */
export function chosenPilot<T extends { product: PilotProduct; grant: unknown }>(asked: unknown, pilots: readonly T[]) {
  return pilots.find(({ product }) => product === asked) ?? pilots.find(({ grant }) => grant);
}

// The iPhone app that holds the widgets. Its sign-in page returns to the app's own scheme.
export const widgetsRedirect = "com.creekmasons.goblinwidgets:/oauth/callback";

export const hostedClaudeClientId = "https://claude.ai/oauth/mcp-oauth-client-metadata";

/** The scopes a client that may only look is given: every one that reads. */
export function readScopes(product: PilotProduct): string[] {
  return pilotProducts[product].scopes.filter((scope) => scope.endsWith(":read"));
}

/** True for a product that has no page about it and no public invites: only its owner is offered it. */
export function isOwnersOnly(product: PilotProduct) {
  return product === "drain";
}

/** The scopes the dashboard page is given: the ones that read, and any that only it has. */
export function pageScopes(product: PilotProduct): string[] {
  return [...readScopes(product), ...(pages[product]?.scopes ?? [])];
}

/** Every scope of a product, always in the same order: stored consent counts by position. */
export function allScopes(product: PilotProduct): string[] {
  return [...pilotProducts[product].scopes, ...(pages[product]?.scopes ?? [])];
}

export function isPilotProduct(value: unknown): value is PilotProduct {
  return typeof value === "string" && Object.hasOwn(pilotProducts, value);
}

function isHttpsUrl(value: string, path: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password
      && !url.search && !url.hash && url.pathname === path
      && value === (path === "/" ? url.origin : url.href);
  } catch {
    return false;
  }
}

export function pilotConfig(product: PilotProduct) {
  const {
    NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: publishableKey,
    PILOT_RECIPIENT_KEY: recipientKey,
    PILOT_CLERK_ISSUER: issuer,
    CLERK_SECRET_KEY: clerkSecret,
  } = process.env;
  const environment = process.env.PILOT_CLERK_ENVIRONMENT ?? "development";
  if (environment !== "development" && environment !== "production") return;
  const production = environment === "production";
  // Invites are stored per deployment and can exist before the recipient has an
  // account. A live instance must never implicitly reuse the staging invite DB.
  const path = production ? process.env.PILOT_PRODUCTION_STATE_PATH : process.env.PILOT_STATE_PATH;
  if (production && path === process.env.PILOT_STATE_PATH) return;
  const keyType = production ? "live" : "test";
  const name = product.toUpperCase();
  const resource = process.env[`PILOT_${name}_RESOURCE_URL`];
  const clientId = process.env[`PILOT_${name}_CLIENT_ID`];
  const serviceKey = process.env[`CREEKMASONS_${name}_SERVICE_KEY`];
  if (!path || !recipientKey || recipientKey.length < 32 || !issuer
    || !isHttpsUrl(issuer, "/") || !resource
    || !(isHttpsUrl(resource, `/${product}-goblin`) || isHttpsUrl(resource, `/workshop/${product}-goblin/mcp`))
    || !clientId || !isHttpsUrl(clientId, `/oauth/clients/${product}-openclaw.json`)
    || !serviceKey || serviceKey.length < 32 || recipientKey === serviceKey
    || !clerkSecret?.startsWith(`sk_${keyType}_`)) {
    return;
  }
  const frontend = publishableKey?.startsWith(`pk_${keyType}_`)
    ? Buffer.from(publishableKey.slice(8), "base64").toString("utf8")
    : "";
  const issuerHost = new URL(issuer).host;
  if (frontend !== `${issuerHost}$` || (production && issuerHost.endsWith(".accounts.dev"))) return;
  const localClientId = new URL(`${product}-local.json`, clientId).href;
  // The dashboard page on the Workshop site signs in from the browser, with pageScopes.
  const webClientId = new URL(`${product}-web.json`, clientId).href;
  // The Home Screen widgets, to read only.
  const widgetsClientId = new URL(`${product}-widgets.json`, clientId).href;
  const dashboardUrl = new URL(`/workshop/${pages[product]?.goblin ?? product}-goblin/dashboard/`, resource).href;
  return {
    path, recipientKey, issuer, production, resource, serviceKey,
    clientId, localClientId, webClientId, widgetsClientId, dashboardUrl,
  };
}

// Older installations used a list. Only an unambiguous single subject may manage invites.
export function isInviteOwner(subject: string | null, issuer: string | undefined) {
  const owner = (process.env.PILOT_OWNER_SUBJECT ?? process.env.PILOT_OPERATOR_SUBJECTS)?.trim();
  return !!issuer && issuer === process.env.PILOT_CLERK_ISSUER
    && !!owner && /^user_[a-zA-Z0-9]+$/.test(owner) && subject === owner;
}
