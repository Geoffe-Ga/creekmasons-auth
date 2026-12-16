export const pilotProducts = {
  macro: { name: "Macro Goblin", scopes: ["nutrition:read", "nutrition:write"], callbackPort: 18461 },
  iron: { name: "Iron Goblin", scopes: ["workouts:read", "workouts:write"], callbackPort: 18462 },
  freedom: { name: "Freedom Goblin", scopes: ["freedom:read", "freedom:write"], callbackPort: 18463 },
  gumption: { name: "Gumption Goblin", scopes: ["gumption:read", "gumption:write"], callbackPort: 18464 },
  habit: { name: "Habit Goblin", scopes: ["habit:read", "habit:write"], callbackPort: 18465 },
  mood: { name: "Mood Goblin", scopes: ["mood:read", "mood:write"], callbackPort: 18466 },
  shoppin: { name: "Shoppin Goblin", scopes: ["shoppin:read", "shoppin:write"], callbackPort: 18467 },
  wavelength: { name: "Wavelength Goblin", scopes: ["wavelength:read"], callbackPort: 18468 },
} as const;

export type PilotProduct = keyof typeof pilotProducts;

export const hostedClaudeClientId = "https://claude.ai/oauth/mcp-oauth-client-metadata";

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
  return { path, recipientKey, issuer, production, resource, clientId, localClientId, serviceKey };
}

// Older installations used a list. Only an unambiguous single subject may manage invites.
export function isInviteOwner(subject: string | null, issuer: string | undefined) {
  const owner = (process.env.PILOT_OWNER_SUBJECT ?? process.env.PILOT_OPERATOR_SUBJECTS)?.trim();
  return !!issuer && issuer === process.env.PILOT_CLERK_ISSUER
    && !!owner && /^user_[a-zA-Z0-9]+$/.test(owner) && subject === owner;
}
