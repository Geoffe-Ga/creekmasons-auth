import Link from "next/link";
import { notFound } from "next/navigation";
import { connectorSetupStatus } from "@/lib/connector-setup";
import { isPilotProduct, pilotConfig, pilotProducts } from "@/lib/pilot-config";

export const dynamic = "force-dynamic";

export default async function OpenClawSetup({ params }: { params: Promise<{ product: string }> }) {
  const { product } = await params;
  if (!isPilotProduct(product)) notFound();
  const config = pilotConfig(product);
  if (!config) notFound();
  const { name } = pilotProducts[product];
  const status = await connectorSetupStatus(product, config.clientId);
  const pending = {
    unregistered: "Clerk has no registration for this OpenClaw client. The pilot administrator needs to pre-register its client metadata URL.",
    admission: "The pilot administrator needs to explicitly allow this OpenClaw client in Clerk.",
    metadata: "Clerk could not validate this OpenClaw client’s metadata. The pilot administrator needs to refresh it in Clerk.",
    scopes: `The pilot administrator needs to assign ${pilotProducts[product].scopes.join(" and ")} to this OpenClaw client in Clerk.`,
    unknown: "We couldn’t check OpenClaw’s registration with Clerk. Try this page again in a minute.",
  };
  return (
    <article className="pilot">
      <h1>Connect {name} to OpenClaw</h1>
      <p>Creekmasons sign-in uses {config.issuer.endsWith(".clerk.accounts.dev") ? "Clerk Development" : "Clerk"} at <code>{config.issuer}</code>.</p>
      {status === "configured" ? (
        <>
          <p>After redeeming your invite, copy the prompt from <Link href="/account/pilot">your pilot account</Link>.</p>
          <ol>
            <li>On the computer running your personal Gateway, run <code>openclaw gateway status</code>. Check that the Gateway is reachable on the default port, 18789.</li>
            <li>With the server entry configured, run <code>openclaw mcp login {product}-goblin</code>. Use a browser on that same computer and keep the Gateway running through approval.</li>
            <li>The browser should return to <code>http://127.0.0.1:18789/oauth/mcp/callback</code>. Port 8989 belongs to the offline CLI flow. If it appears, check the Gateway and start a fresh login. Keep the authorization code and the return URL out of chat.</li>
            <li>Run <code>openclaw mcp probe {product}-goblin --json</code> and confirm that the response lists {name} tools.</li>
          </ol>
        </>
      ) : (
        <p className="notice">{pending[status]}</p>
      )}
      <p><Link href="/account/pilot">Back to your Goblin pilots</Link></p>
    </article>
  );
}
