import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { GoblinIcon } from "@/app/goblin-icon";
import { connectorSetupStatus } from "@/lib/connector-setup";
import { isPilotProduct, pilotConfig, pilotProducts } from "@/lib/pilot-config";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ product: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { product } = await params;
  if (!isPilotProduct(product)) return {};
  const { name, summary } = pilotProducts[product];
  return { title: `Connect ${name} to OpenClaw · Creekmasons Account`, description: summary };
}

export default async function OpenClawSetup({ params }: Props) {
  const { product } = await params;
  if (!isPilotProduct(product)) notFound();
  const config = pilotConfig(product);
  if (!config) notFound();
  const { name, summary } = pilotProducts[product];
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
      <h1><GoblinIcon product={product} />Connect {name} to OpenClaw</h1>
      <p>{summary}</p>
      <p>Creekmasons sign-in uses {config.production ? "Clerk Production" : "Clerk Development"} at <code>{config.issuer}</code>.</p>
      {status === "configured" ? (
        <>
          <p>After redeeming your invite, copy the prompt from <Link href="/account/pilot">your pilot account</Link>.</p>
          <ol>
            <li>On the computer running your personal Gateway, run <code>openclaw gateway status</code>. Check that the Gateway is reachable on the default port, 18789.</li>
            <li>With the server entry configured, run <code>openclaw mcp login {product}-goblin</code>. Open the link it prints in a browser on that same computer if you can, and keep the Gateway running until sign-in has finished.</li>
            <li>The browser should return to <code>http://127.0.0.1:18789/oauth/mcp/callback</code>. Port 8989 belongs to the offline CLI flow. If it appears, check the Gateway and start a fresh login.</li>
            <li>If that browser does not open, or sign-in fails there, open the same link in the browser on your own device. After you approve, your browser will fail to load an address that starts with <code>http://127.0.0.1:18789/oauth/mcp/callback?</code>. That is expected. Copy the whole address and give it to OpenClaw: paste it into the direct chat where you asked OpenClaw to connect, or run <code>openclaw mcp login {product}-goblin --callback-url &apos;the address&apos;</code> on the Gateway’s computer. The address works once, for that login only. Give it to nothing but OpenClaw, and never put your password or a code sent to your email in a chat.</li>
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
