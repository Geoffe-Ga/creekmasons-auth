import { auth } from "@clerk/nextjs/server";
import Link from "next/link";
import { connectorSetupStatus } from "@/lib/connector-setup";
import type { Metadata } from "next";
import { Suspense } from "react";
import { GoblinIcon } from "@/app/goblin-icon";
import { installPrompt } from "@/lib/install-prompt";
import { hostedClaudeClientId, isInviteOwner, pilotConfig, pilotProducts, type PilotProduct } from "@/lib/pilot-config";
import { loadGrant } from "@/lib/pilot-store";
import { timeZoneGroups } from "@/lib/time-zones";
import { OperatorForms, RedeemForm } from "./forms";
import { InstallPrompt } from "./install";

export const metadata: Metadata = { title: "Your Goblin pilots · Creekmasons Account" };

async function Pilot() {
  const session = await auth();
  if (!session.userId) return session.redirectToSignIn({ returnBackUrl: "/account/pilot" });
  const { userId, sessionClaims } = session;
  const enabled = (Object.keys(pilotProducts) as PilotProduct[]).flatMap((product) => {
    const config = pilotConfig(product);
    return config && sessionClaims.iss === config.issuer ? [{ product, config }] : [];
  });
  if (!enabled.length) return <p>Pilot access is unavailable in this environment.</p>;
  const zones = timeZoneGroups();

  return (
    <div className="pilot">
      <h1>Your Goblin pilots</h1>
      {enabled.map(async ({ product, config }) => {
        const grant = loadGrant(config.path, product, config.issuer, userId);
        const { name, summary } = pilotProducts[product];
        const [claude, openClaw, local] = grant ? await Promise.all([
          connectorSetupStatus(product, hostedClaudeClientId),
          connectorSetupStatus(product, config.clientId),
          connectorSetupStatus(product, config.localClientId),
        ]) : ["unknown", "unknown", "unknown"] as const;
        return (
          <section key={product} className="sheet">
            <h2><GoblinIcon product={product} />{name}</h2>
            <p>{summary}</p>
            {grant ? (
              <>
                <p className="account-zone">Time zone · {grant.time_zone}</p>
                <InstallPrompt name={name} prompt={installPrompt(product, config, grant.time_zone, claude === "configured", openClaw, local)} />
                <p><Link href={`/connect/openclaw/${product}`}>Check OpenClaw setup</Link></p>
                <Link href={`/connect/claude/${product}`}>Set up in hosted Claude</Link>
              </>
            ) : (
              <>
                <p>Enter the invite code sent to your verified email and choose your time zone.</p>
                <RedeemForm product={product} zones={zones} />
              </>
            )}
          </section>
        );
      })}
      {isInviteOwner(userId, sessionClaims.iss) && (
        <details className="sheet invite-admin">
          <summary>Manage pilot invites</summary>
          {enabled.map(({ product }) => <OperatorForms key={product} product={product} />)}
        </details>
      )}
    </div>
  );
}

export default function PilotPage() {
  return <Suspense fallback={<p>Checking your session…</p>}><Pilot /></Suspense>;
}
