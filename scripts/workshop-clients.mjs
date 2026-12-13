// Run on the pilot auth service with its existing Development instance key.
import { hostedClaudeClientId, pilotConfig, pilotProducts } from "../lib/pilot-config.ts";

const products = ["freedom", "gumption", "habit", "mood", "shoppin", "wavelength"];

function targets() {
  const clients = new Map();
  const hostedScopes = [];
  for (const product of products) {
    const config = pilotConfig(product);
    if (!config || config.production) throw new Error(`Development pilot configuration required for ${product}`);
    const scopes = pilotProducts[product].scopes;
    clients.set(config.clientId, scopes);
    clients.set(config.localClientId, scopes);
    hostedScopes.push(...scopes);
  }
  clients.set(hostedClaudeClientId, hostedScopes);
  return clients;
}

async function request(path, method = "GET", payload) {
  const response = await fetch(`https://api.clerk.com/v1/oauth_applications${path}`, {
    method, redirect: "error", signal: AbortSignal.timeout(20_000),
    headers: {
      Authorization: `Bearer ${process.env.CLERK_SECRET_KEY}`,
      "Clerk-API-Version": "2026-08-20", "Content-Type": "application/json",
    },
    body: payload && JSON.stringify(payload),
  });
  const body = await response.json();
  if (!response.ok) {
    // Log error codes and scope validation diagnostics, never keys or response objects.
    const errors = (body.errors ?? []).map(error => {
      const code = String(error.code).replace(/[^a-z0-9_]/gi, "");
      const field = error.meta?.param_name;
      return field === "scopes" ? `${code} (scopes)` : code;
    });
    throw new Error(`Clerk HTTP ${response.status} ${errors.join(", ")}`);
  }
  return body;
}

export async function reconcile(clientId, wanted, apply, api = request) {
  const query = new URLSearchParams({ client_id_metadata_document: "true", name_query: clientId });
  async function lookup() {
    const { data } = await api(`?${query}`);
    return data.find(client => client.client_id === clientId);
  }
  const existing = await lookup();
  const existingScopes = (existing?.scopes ?? "").split(/\s+/).filter(Boolean);
  const required = new Set(wanted);
  if (clientId === hostedClaudeClientId) {
    // Claude is shared with the existing pilots. Preserve prior assignments.
    for (const scope of existingScopes) required.add(scope);
  }
  const explicitlyAllowed = existing?.client_id_metadata_document_details?.status === "explicitly_allowed";
  const hasScopes = [...required].every(scope => existingScopes.includes(scope));
  const hasExtra = existingScopes.some(scope => scope !== "offline_access" && !required.has(scope));
  if (explicitlyAllowed && hasScopes && !hasExtra) {
    return existing.client_id_metadata_document_details.metadata_status === "ok" ? "ready" : "metadata pending";
  }
  if (!apply) return explicitlyAllowed ? "scopes pending" : "registration pending";
  const scopes = [...required].join(" ");
  if (explicitlyAllowed) {
    await api(`/${encodeURIComponent(existing.id)}`, "PATCH", { scopes });
  } else {
    await api("", "POST", { client_id_metadata_document_url: clientId, scopes });
  }
  return reconcile(clientId, wanted, false, api);
}

if (import.meta.main) {
  const apply = process.argv.includes("--apply");
  const clients = targets();
  for (const [client, scopes] of clients) {
    try {
      const status = await reconcile(client, scopes, apply);
      console.log(client, status);
      if (status !== "ready") process.exitCode = 1;
    } catch (error) {
      console.error(client, error.message);
      process.exitCode = 1;
    }
  }
}
