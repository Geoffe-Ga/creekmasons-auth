export const pilotProducts = {
  macro: { name: "Macro Goblin", scopes: ["nutrition:read", "nutrition:write"] },
  iron: { name: "Iron Goblin", scopes: ["workouts:read", "workouts:write"] },
} as const;

export type PilotProduct = keyof typeof pilotProducts;

export const hostedClaudeClientId = "https://claude.ai/oauth/mcp-oauth-client-metadata";

export function isPilotProduct(value: unknown): value is PilotProduct {
  return value === "macro" || value === "iron";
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
    PILOT_STATE_PATH: path,
    PILOT_RECIPIENT_KEY: recipientKey,
    PILOT_CLERK_ISSUER: issuer,
    CLERK_SECRET_KEY: clerkSecret,
  } = process.env;
  const name = product.toUpperCase();
  const resource = process.env[`PILOT_${name}_RESOURCE_URL`];
  const clientId = process.env[`PILOT_${name}_CLIENT_ID`];
  const serviceKey = process.env[`CREEKMASONS_${name}_SERVICE_KEY`];
  if (!path || !recipientKey || recipientKey.length < 32 || !issuer
    || !isHttpsUrl(issuer, "/") || !resource
    || !(isHttpsUrl(resource, `/${product}-goblin`) || isHttpsUrl(resource, `/workshop/${product}-goblin/mcp`))
    || !clientId || !isHttpsUrl(clientId, `/oauth/clients/${product}-openclaw.json`)
    || !serviceKey || serviceKey.length < 32 || recipientKey === serviceKey
    || !clerkSecret?.startsWith("sk_test_")) {
    return;
  }
  const frontend = publishableKey?.startsWith("pk_test_")
    ? Buffer.from(publishableKey.slice(8), "base64").toString("utf8")
    : "";
  if (frontend !== `${new URL(issuer).host}$`) return;
  const localClientId = new URL(`${product}-local.json`, clientId).href;
  return { path, recipientKey, issuer, resource, clientId, localClientId, serviceKey };
}

// Older installations used a list. Only an unambiguous single subject may manage invites.
export function isInviteOwner(subject: string | null, issuer: string | undefined) {
  const owner = (process.env.PILOT_OWNER_SUBJECT ?? process.env.PILOT_OPERATOR_SUBJECTS)?.trim();
  return !!issuer && issuer === process.env.PILOT_CLERK_ISSUER
    && !!owner && /^user_[a-zA-Z0-9]+$/.test(owner) && subject === owner;
}

export const localCallbackPorts = { macro: 18461, iron: 18462 } as const;
