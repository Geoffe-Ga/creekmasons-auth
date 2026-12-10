import { localCallbackPorts, pilotProducts, type PilotProduct } from "./pilot-config.ts";

type Connection = { resource: string; clientId: string; localClientId: string };

export function installPrompt(product: PilotProduct, connection: Connection, timeZone: string, claudeConfigured: boolean) {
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

  const setupUrl = new URL(`/connect/claude/${product}`, connection.clientId).href;
  const claude = claudeConfigured
    ? `In hosted Claude (including Duet), guide me to Customize or Settings → Connectors → Add custom connector. Give me the name ${slug} and remote MCP URL ${connection.resource}. Have me select “Use Claude’s published identity” at sign-in, approve with the Creekmasons account that redeemed my invite, then enable the connector in this chat. On a managed workspace an authorized owner may need to add it first. The setup page is ${setupUrl}`
    : `In hosted Claude (including Duet), direct me to ${setupUrl} to check setup. Registration and permissions for this pilot have to be confirmed before I can add the remote connector. If the page shows setup steps, guide me through them. If setup is pending, tell me the pilot administrator needs to finish it.`;

  return `Connect ${name} to my personal agent as ${slug}. My Creekmasons account uses ${timeZone}. Keep my other MCP servers and their settings intact.

Use only the instructions for the host this chat actually runs in.

• ${claude} Wait for me to finish the step in Claude’s interface. Once enabled, list the tools exposed by this connector to verify it. Keep credentials in Claude’s connector settings. Use this hosted path for cloud chats with temporary shells.

• On my own device, for OpenClaw with a personal Gateway on its default loopback port: add this entry under mcp.servers, then run openclaw mcp login ${slug}.
${JSON.stringify({ [slug]: openClaw }, null, 2)}

• On my own device, for agents that can launch persistent local MCP servers (such as Cursor or Codex CLI): use this command and argument array in the host’s user-level stdio MCP configuration for ${slug}. Use the host’s own configuration format.
${JSON.stringify(local, null, 2)}

Let me complete OAuth in my browser with the Creekmasons account that redeemed my invite. Let the selected host manage credentials. Report success only after you can list the connector’s actual tools. If this host has no compatible connector, explain the missing capability.`;
}
