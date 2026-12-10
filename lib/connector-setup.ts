import { pilotProducts, type PilotProduct } from "./pilot-config.ts";

type Registration = {
  client_id: string;
  client_id_metadata_document_details?: { status: string; metadata_status: string };
  scopes: string;
};

type RegistrationResult = string[] | "unregistered" | "admission" | "metadata" | "unknown";

async function readRegistration(clientId: string): Promise<RegistrationResult> {
  try {
    const url = new URL("https://api.clerk.com/v1/oauth_applications");
    url.searchParams.set("client_id_metadata_document", "true");
    url.searchParams.set("name_query", clientId);
    const response = await fetch(url, {
      headers: {
        Authorization: `Bearer ${process.env.CLERK_SECRET_KEY}`,
        "Clerk-API-Version": "2026-08-20",
      },
      cache: "no-store", redirect: "error", signal: AbortSignal.timeout(4000),
    });
    if (!response.ok) return "unknown";
    const { data } = await response.json() as { data: Registration[] };
    const client = data.find(entry => entry.client_id === clientId);
    const metadata = client?.client_id_metadata_document_details;
    if (!client) return "unregistered";
    if (metadata?.status !== "explicitly_allowed") return "admission";
    if (metadata.metadata_status !== "ok") return "metadata";
    return client.scopes.split(/\s+/);
  } catch {
    return "unknown";
  }
}

// Only the server's configured client IDs reach this cache. Keep a one-minute
// result for each registration so one product's scopes cannot stand in for another.
const registrations = new Map<string, { expires: number; result: Promise<RegistrationResult> }>();

export async function connectorSetupStatus(product: PilotProduct, clientId: string) {
  let entry = registrations.get(clientId);
  if (!entry || Date.now() >= entry.expires) {
    entry = { expires: Date.now() + 60_000, result: readRegistration(clientId) };
    registrations.set(clientId, entry);
  }
  const scopes = await entry.result;
  if (typeof scopes === "string") return scopes;
  return pilotProducts[product].scopes.every(scope => scopes.includes(scope)) ? "configured" : "scopes";
}

export type ConnectorSetupStatus = Awaited<ReturnType<typeof connectorSetupStatus>>;
