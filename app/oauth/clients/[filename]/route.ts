import { isPilotProduct, localCallbackPorts, pilotConfig, pilotProducts } from "@/lib/pilot-config";

export async function GET(_request: Request, context: { params: Promise<{ filename: string }> }) {
  const { filename } = await context.params;
  const match = /^(macro|iron)-(openclaw|local)\.json$/.exec(filename);
  const product = match?.[1];
  if (!isPilotProduct(product)) return new Response(null, { status: 404 });
  const config = pilotConfig(product);
  if (!config) return new Response(null, { status: 404 });
  const local = match?.[2] === "local";
  return Response.json({
    client_id: local ? config.localClientId : config.clientId,
    client_name: `${pilotProducts[product].name} – ${local ? "Local MCP connector" : "OpenClaw"}`,
    redirect_uris: local
      ? [`http://127.0.0.1:${localCallbackPorts[product]}/oauth/callback`]
      : ["http://127.0.0.1:8989/oauth/callback", "http://127.0.0.1:18789/oauth/mcp/callback"],
    scope: pilotProducts[product].scopes.join(" "),
    grant_types: ["authorization_code"],
    response_types: ["code"],
    token_endpoint_auth_method: "none",
  }, { headers: { "Cache-Control": "public, max-age=300" } });
}
