import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { GoblinIcon } from "@/app/goblin-icon";
import { connectorSetupStatus } from "@/lib/connector-setup";
import { hostedClaudeClientId, isPilotProduct, pilotConfig, pilotProducts } from "@/lib/pilot-config";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ product: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { product } = await params;
  if (!isPilotProduct(product)) return {};
  const { name, summary } = pilotProducts[product];
  return { title: `Connect ${name} to Claude · Creekmasons Account`, description: summary };
}

export default async function ClaudeSetup({ params }: Props) {
  const { product } = await params;
  if (!isPilotProduct(product)) notFound();
  const config = pilotConfig(product);
  if (!config) notFound();
  const { name, summary } = pilotProducts[product];
  const status = await connectorSetupStatus(product, hostedClaudeClientId);
  return (
    <article className="pilot">
      <h1><GoblinIcon product={product} />Connect {name} to Claude</h1>
      <p>{summary}</p>
      {status === "configured" ? (
        <>
          <p><Link href="/account/pilot">Redeem your {name} invite</Link> before you connect.</p>
          <ol>
            <li>Open Claude’s connectors from Customize or Settings. Choose Add custom connector.
              On a managed workspace, an authorized owner may need to add it first.</li>
            <li>Enter <code>{product}-goblin</code> for the name and <code>{config.resource}</code> for the remote server URL.</li>
            <li>Continue to sign-in, select <strong>Use Claude’s published identity</strong>,
              and approve access with the Creekmasons account that redeemed your invite.</li>
            <li>Enable {name} in your chat and ask Claude to list its available tools.</li>
          </ol>
        </>
      ) : (
        <p className="notice">{status !== "unknown"
          ? `Hosted Claude setup is pending for ${name}. The pilot administrator needs to configure Claude’s access in Clerk. Check here again after setup.`
          : "We couldn’t check Claude’s registration with Clerk. Try this page again in a minute."}</p>
      )}
      <p><Link href="/account/pilot">Back to your Goblin pilots</Link></p>
    </article>
  );
}
