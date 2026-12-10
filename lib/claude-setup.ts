import { hostedClaudeClientId, pilotProducts, type PilotProduct } from "./pilot-config.ts";

type Registration = {
  client_id: string;
  client_id_metadata_document_details?: { status: string; metadata_status: string };
  scopes: string;
};

async function readRegistration(): Promise<string[] | null> {
  try {
    const url = new URL("https://api.clerk.com/v1/oauth_applications");
    url.searchParams.set("client_id_metadata_document", "true");
    url.searchParams.set("name_query", hostedClaudeClientId);
    const response = await fetch(url, {
      headers: {
        Authorization: `Bearer ${process.env.CLERK_SECRET_KEY}`,
        "Clerk-API-Version": "2026-08-20",
      },
      cache: "no-store", redirect: "error", signal: AbortSignal.timeout(4000),
    });
    if (!response.ok) return null;
    const { data } = await response.json() as { data: Registration[] };
    const client = data.find(entry => entry.client_id === hostedClaudeClientId);
    const metadata = client?.client_id_metadata_document_details;
    if (!client || metadata?.status !== "explicitly_allowed" || metadata.metadata_status !== "ok") return [];
    return client.scopes.split(/\s+/);
  } catch {
    return null;
  }
}

// Share a bounded lookup across both public setup pages and signed-in account cards.
// Cache only the scope names. The Clerk response and credentials stay on the server.
let cached: { expires: number; result: Promise<string[] | null> } | undefined;

export async function claudeSetupStatus(product: PilotProduct) {
  if (!cached || Date.now() >= cached.expires) {
    cached = { expires: Date.now() + 60_000, result: readRegistration() };
  }
  const scopes = await cached.result;
  if (!scopes) return "unknown";
  return pilotProducts[product].scopes.every(scope => scopes.includes(scope)) ? "configured" : "pending";
}
