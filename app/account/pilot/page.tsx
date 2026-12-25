import { auth } from "@clerk/nextjs/server";
import Link from "next/link";
import { connectorSetupStatus } from "@/lib/connector-setup";
import type { Metadata } from "next";
import { Suspense } from "react";
import { GoblinIcon } from "@/app/goblin-icon";
import { installPrompt } from "@/lib/install-prompt";
import { chosenPilot, hostedClaudeClientId, isInviteOwner, pilotConfig, pilotPath, pilotProducts, type PilotProduct } from "@/lib/pilot-config";
import { loadGrant } from "@/lib/pilot-store";
import { timeZoneGroups } from "@/lib/time-zones";
import { OperatorForms, RedeemForm } from "./forms";
import { InstallPrompt } from "./install";

export const metadata: Metadata = { title: "Your goblins · Creekmasons Account" };

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;
type Config = NonNullable<ReturnType<typeof pilotConfig>>;

/** Where a goblin the person already has can be used. */
async function Connect({ product, config, timeZone }: { product: PilotProduct; config: Config; timeZone: string }) {
  const { name } = pilotProducts[product];
  const [claude, openClaw, local] = await Promise.all([
    connectorSetupStatus(product, hostedClaudeClientId),
    connectorSetupStatus(product, config.clientId),
    connectorSetupStatus(product, config.localClientId),
  ]);
  return (
    <>
      <p>You’re in. Where do you want to use it?</p>
      <div className="actions">
        <Link className="button" href={`/connect/claude/${product}`}>Claude</Link>
        <Link className="button" href={`/connect/openclaw/${product}`}>OpenClaw</Link>
      </div>
      <h3>Another agent</h3>
      <InstallPrompt name={name} prompt={installPrompt(product, config, timeZone, claude === "configured", openClaw, local)} />
      <p className="account-zone">Time zone · {timeZone}</p>
    </>
  );
}

async function Pilot({ searchParams }: { searchParams: SearchParams }) {
  const { goblin } = await searchParams;
  const session = await auth();
  if (!session.userId) return session.redirectToSignIn({ returnBackUrl: pilotPath(goblin) });
  const { userId, sessionClaims } = session;
  const enabled = (Object.keys(pilotProducts) as PilotProduct[]).flatMap((product) => {
    const config = pilotConfig(product);
    if (!config || sessionClaims.iss !== config.issuer) return [];
    return [{ product, config, grant: loadGrant(config.path, product, config.issuer, userId) }];
  });
  if (!enabled.length) return <p>Pilot access is unavailable in this environment.</p>;
  const chosen = chosenPilot(goblin, enabled);

  return (
    <div className="pilot">
      <h1>Your goblins</h1>
      <nav aria-label="Goblins">
        <ul className="goblins">
          {enabled.map(({ product, grant }) => (
            <li key={product}>
              <Link href={pilotPath(product)} scroll={false} aria-current={product === chosen?.product ? "true" : undefined}>
                <GoblinIcon product={product} />
                <span>{pilotProducts[product].name.replace(" Goblin", "")}</span>
                <small>{grant ? "Yours" : "Needs a code"}</small>
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      {chosen ? (
        <section className="sheet" aria-labelledby="chosen-goblin" key={chosen.product}>
          <h2 id="chosen-goblin">{pilotProducts[chosen.product].name}</h2>
          {chosen.grant ? (
            <Connect product={chosen.product} config={chosen.config} timeZone={chosen.grant.time_zone} />
          ) : (
            <>
              <p>{pilotProducts[chosen.product].summary}</p>
              <RedeemForm product={chosen.product} zones={timeZoneGroups()} />
              <p>No code yet? <a href={`https://geoffe-gallinger.com/workshop/${chosen.product}-goblin/#pilot`}>Ask for an invite</a></p>
            </>
          )}
          {isInviteOwner(userId, sessionClaims.iss) && (
            <details className="more">
              <summary>Manage invites</summary>
              <OperatorForms product={chosen.product} />
            </details>
          )}
        </section>
      ) : (
        <p>Pick the goblin on your invite.</p>
      )}
    </div>
  );
}

export default function PilotPage({ searchParams }: { searchParams: SearchParams }) {
  return <Suspense fallback={<p>Checking your session…</p>}><Pilot searchParams={searchParams} /></Suspense>;
}
