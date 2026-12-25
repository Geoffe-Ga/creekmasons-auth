import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CopyText } from "@/app/copy-text";
import { GoblinIcon } from "@/app/goblin-icon";
import { connectorSetupStatus } from "@/lib/connector-setup";
import { hostedClaudeClientId, isPilotProduct, pilotConfig, pilotPath, pilotProducts } from "@/lib/pilot-config";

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
  const { name } = pilotProducts[product];
  const status = await connectorSetupStatus(product, hostedClaudeClientId);
  return (
    <article className="pilot connect">
      <h1><GoblinIcon product={product} />{name} in Claude</h1>
      {status === "configured" ? (
        <>
          <p>You need a redeemed invite first. <Link href={pilotPath(product)}>Redeem yours</Link></p>
          <ol className="steps">
            <li>
              <h2>Add a connector</h2>
              <p>In Claude, open Customize or Settings, then Connectors, and choose <strong>Add custom connector</strong>.</p>
            </li>
            <li>
              <h2>Paste these in</h2>
              <CopyText label="Name" value={`${product}-goblin`} />
              <CopyText label="Remote server URL" value={config.resource} />
            </li>
            <li>
              <h2>Sign in</h2>
              <p>Select <strong>Use Claude’s published identity</strong>, then approve with the account that redeemed your invite.</p>
            </li>
            <li>
              <h2>Try it</h2>
              <p>Turn on {name} in a chat and ask Claude to list its tools.</p>
            </li>
          </ol>
          <p className="aside">On a managed workspace, an owner may need to add the connector first.</p>
        </>
      ) : (
        <p className="notice">{status !== "unknown"
          ? `Claude setup isn’t ready for ${name} yet. The pilot administrator needs to finish it in Clerk, so check back later.`
          : "We couldn’t check whether Claude is ready. Try this page again in a minute."}</p>
      )}
      <p><Link href={pilotPath(product)}>Back to your goblins</Link></p>
    </article>
  );
}
