import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CopyText } from "@/app/copy-text";
import { GoblinIcon } from "@/app/goblin-icon";
import { connectorSetupStatus } from "@/lib/connector-setup";
import { isPilotProduct, pilotConfig, pilotPath, pilotProducts } from "@/lib/pilot-config";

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
    <article className="pilot connect">
      <h1><GoblinIcon product={product} />{name} in OpenClaw</h1>
      {status === "configured" ? (
        <>
          <p>The short way: copy your install prompt and paste it into OpenClaw. It walks through the rest with you.</p>
          <p><Link className="button" href={pilotPath(product)}>Get your prompt</Link></p>
          <p className="aside">You need a redeemed invite first. The same page takes your code.</p>
          <details className="more">
            <summary>Sign in by hand</summary>
            <p>Use this once the server entry from the prompt is in place. Run each command on the computer that runs your personal Gateway.</p>
            <ol className="steps">
              <li>
                <h2>Check the Gateway</h2>
                <CopyText label="Command to check the Gateway" value="openclaw gateway status" />
                <p>It should be reachable on port 18789.</p>
              </li>
              <li>
                <h2>Sign in</h2>
                <CopyText label="Command to sign in" value={`openclaw mcp login ${product}-goblin`} />
                <p>Open the link it prints in a browser on that same computer if you can. Keep the Gateway running until sign-in has finished.</p>
              </li>
              <li>
                <h2>Check it worked</h2>
                <CopyText label="Command to list the tools" value={`openclaw mcp probe ${product}-goblin --json`} />
                <p>The response should list {name} tools.</p>
              </li>
            </ol>
          </details>
          <details className="more">
            <summary>If the browser doesn’t open or sign-in fails</summary>
            <ol>
              <li>Open the same link in the browser on your own device and approve.</li>
              <li>Your browser will then fail to load an address that starts with <code>http://127.0.0.1:18789/oauth/mcp/callback?</code>. That is expected. Copy the whole address.</li>
              <li>Paste it into the direct chat where you asked OpenClaw to connect, or run <code>openclaw mcp login {product}-goblin --callback-url &apos;the address&apos;</code> on the Gateway’s computer.</li>
            </ol>
            <p><strong>Give that address to nothing but OpenClaw.</strong> It works once, for that login only. Never put your password or a code sent to your email in a chat.</p>
          </details>
          <details className="more">
            <summary>Addresses to expect</summary>
            <p>Sign-in is at <code>{config.issuer}</code> (Clerk {config.production ? "Production" : "Development"}).</p>
            <p>The browser should return to <code>http://127.0.0.1:18789/oauth/mcp/callback</code>. If you see port 8989 instead, that is the offline flow: check the Gateway and start a fresh login.</p>
          </details>
        </>
      ) : (
        <p className="notice">{pending[status]}</p>
      )}
      <p><Link href={pilotPath(product)}>Back to your goblins</Link></p>
    </article>
  );
}
