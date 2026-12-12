import { pilotProducts, type PilotProduct } from "./pilot-config.ts";

import type { ConnectorSetupStatus } from "./connector-setup.ts";

type Connection = { production: boolean; issuer: string; resource: string; clientId: string; localClientId: string };

export function installPrompt(product: PilotProduct, connection: Connection, timeZone: string, claudeConfigured: boolean, openClawStatus: ConnectorSetupStatus, localStatus: ConnectorSetupStatus) {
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
    args: ["-y", "mcp-remote@0.18.0", connection.resource, String(pilotProducts[product].callbackPort),
      "--host", "127.0.0.1", "--transport", "http-only", "--resource", connection.resource,
      "--client-metadata-url", connection.localClientId,
      "--static-oauth-client-metadata", JSON.stringify({ scope: scopes.join(" ") })],
  };

  const setupUrl = new URL(`/connect/claude/${product}`, connection.clientId).href;
  const claude = claudeConfigured
    ? `In hosted Claude (including Duet), guide me to Customize or Settings → Connectors → Add custom connector. Give me the name ${slug} and remote MCP URL ${connection.resource}. Have me select “Use Claude’s published identity” at sign-in, approve with the Creekmasons account that redeemed my invite, then enable the connector in this chat. On a managed workspace an authorized owner may need to add it first. The setup page is ${setupUrl}`
    : `In hosted Claude (including Duet), direct me to ${setupUrl} to check setup. Registration and permissions for this pilot have to be confirmed before I can add the remote connector. If the page shows setup steps, guide me through them. If setup is pending, tell me the pilot administrator needs to finish it.`;

  const dot = product === "macro"
    ? `

If this is a personal ChatGPT Dot, stop here. Tell me “This Dot can’t connect directly to Macro Goblin. There is no verified Dot connector for it. Paste this prompt into OpenClaw with your personal Gateway running, or into Codex CLI on your own computer.” Leave all MCP settings intact and end the reply before starting OAuth or suggesting a local install in the Dot.`
    : "";

  const openClawPage = new URL(`/connect/openclaw/${product}`, connection.clientId).href;
  const gateway = openClawStatus === "configured"
    ? `First run openclaw gateway status on the machine that owns this configuration. Continue when the local Gateway is reachable on port 18789 and I can use a browser on that same machine. Reuse the matching entry under mcp.servers or add the following entry if absent.
${JSON.stringify({ [slug]: openClaw }, null, 2)}

Start a fresh openclaw mcp login ${slug} on that machine. Check that the authorization endpoint belongs to ${connection.issuer} and that redirect_uri is http://127.0.0.1:18789/oauth/mcp/callback. If it points to port 8989, the CLI selected its offline callback. Stop this attempt and check the Gateway before starting a new login. Keep the Gateway running while I approve in the browser. Let OpenClaw receive and exchange the callback. Never ask me for an authorization code or a callback URL in chat. Once the Gateway confirms login, run openclaw mcp probe ${slug} --json and list the returned tool names.`
    : `Open the product’s OpenClaw setup page at ${openClawPage}. ${openClawStatus === "unknown" ? "The pilot could not check the client registration." : "The client's registration, metadata, or required permissions still need administrator setup."} Stop before changing configuration or starting OAuth. Resume after the page confirms readiness.`;

  const localSetup = localStatus === "configured"
    ? `If this is a local agent such as Cursor or Codex CLI that can persist a user-level stdio MCP configuration and launch it on my computer, use this command and argument array for ${slug}. Use the host’s own configuration format.
${JSON.stringify(local, null, 2)}`
    : `If this is a local agent such as Cursor or Codex CLI, its OAuth client for ${name} is pending setup. Wait for the pilot administrator to confirm local client availability before editing settings or starting OAuth.`;

  return `First identify the host running this chat and the connector capabilities it actually exposes. Do this before editing settings, running commands or starting OAuth.${dot}

I want to connect ${name} as ${slug}. My Creekmasons account uses ${timeZone}. The configured Creekmasons issuer is ${connection.issuer}. ${connection.production ? "This deployment uses Clerk Production. " : "This pilot uses Clerk Development. If I need Production, stop here before login. "}Choose one applicable path below. If you cannot identify a matching host and capability, stop and tell me what is missing. Keep all existing MCP servers and settings intact. If ${slug} already exists, check its URL and tools before making any changes. Ask me before replacing a conflicting entry.

• ${claude} Wait for me to finish the step in Claude’s interface.

• If you are OpenClaw, follow these instructions. ${gateway}

• ${localSetup}

Let me complete OAuth in my browser with the Creekmasons account that redeemed my invite. Keep credentials in the connector’s store and out of chat. Report success only after listing actual tools from ${name} through this host. Include the tool names you received. If listing fails, report the step reached.`;
}
