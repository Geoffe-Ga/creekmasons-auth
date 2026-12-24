import { isPilotProduct, pilotConfig, pilotProducts, readScopes, widgetsRedirect } from "@/lib/pilot-config";

export async function GET(_request: Request, context: { params: Promise<{ filename: string }> }) {
  const { filename } = await context.params;
  const match = /^([a-z]+)-(openclaw|local|web|widgets)\.json$/.exec(filename);
  const product = match?.[1];
  if (!isPilotProduct(product)) return new Response(null, { status: 404 });
  const config = pilotConfig(product);
  if (!config) return new Response(null, { status: 404 });
  const { name, scopes, callbackPort } = pilotProducts[product];
  const client = {
    openclaw: {
      id: config.clientId, label: "OpenClaw", scopes,
      redirects: ["http://127.0.0.1:8989/oauth/callback", "http://127.0.0.1:18789/oauth/mcp/callback"],
    },
    local: {
      id: config.localClientId, label: "Local MCP connector", scopes,
      redirects: [`http://127.0.0.1:${callbackPort}/oauth/callback`],
    },
    web: { id: config.webClientId, label: "Dashboard", scopes: readScopes(product), redirects: [config.dashboardUrl] },
    widgets: { id: config.widgetsClientId, label: "iPhone widgets", scopes: [...readScopes(product), "offline_access"], redirects: [widgetsRedirect] },
  }[match?.[2] as "openclaw" | "local" | "web" | "widgets"];
  return Response.json({
    client_id: client.id,
    client_name: `${name} – ${client.label}`,
    // Clerk copies this picture onto its consent screen.
    logo_uri: new URL(`/goblins/${product}.png`, config.clientId).href,
    redirect_uris: client.redirects,
    scope: client.scopes.join(" "),
    // Widgets refresh with nobody there to sign in, so they alone may renew a token.
    // That is also what offline_access above asks for.
    grant_types: match?.[2] === "widgets" ? ["authorization_code", "refresh_token"] : ["authorization_code"],
    response_types: ["code"],
    token_endpoint_auth_method: "none",
  }, { headers: { "Cache-Control": "public, max-age=300" } });
}
