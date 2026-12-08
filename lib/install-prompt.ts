import { localCallbackPorts, pilotProducts, type PilotProduct } from "./pilot-config.ts";

type Connection = { resource: string; clientId: string; localClientId: string };

export function installPrompt(product: PilotProduct, connection: Connection, timeZone: string) {
  const { name, scopes } = pilotProducts[product];
  const slug = `${product}-goblin`;
  const openClaw = {
    url: connection.resource,
    transport: "streamable-http",
    auth: "oauth",
    oauth: { clientMetadataUrl: connection.clientId, scope: scopes.join(" ") },
  };
  const local = {
    command: "npx",
    args: ["-y", "mcp-remote@0.18.0", connection.resource, String(localCallbackPorts[product]),
      "--host", "127.0.0.1", "--transport", "http-only", "--resource", connection.resource,
      "--client-metadata-url", connection.localClientId,
      "--static-oauth-client-metadata", JSON.stringify({ scope: scopes.join(" ") })],
  };

  return `Connect ${name} to my personal agent as ${slug}. My Creekmasons account uses ${timeZone}. Keep my other MCP servers and their settings intact.

Choose the setup that fits this agent.

• OpenClaw with a personal Gateway on its default loopback port: add this entry under mcp.servers, then run openclaw mcp login ${slug}.
${JSON.stringify({ [slug]: openClaw }, null, 2)}

• Agents that can launch local MCP servers (such as Claude Desktop, Cursor, or Codex CLI): use this command and argument array in the host’s user-level stdio MCP configuration for ${slug}. Use the host’s own configuration format.
${JSON.stringify(local, null, 2)}

Let me complete OAuth in my browser with the Creekmasons account that redeemed my invite. Keep credentials in the connector’s local store. Verify the connection by listing the available tools. If this host cannot use either connection method, tell me which capability is missing.`;
}
