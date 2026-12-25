"use server";

import { auth, clerkClient } from "@clerk/nextjs/server";
import { revalidatePath } from "next/cache";
import { isInviteOwner, isPilotProduct, pilotConfig, type PilotProduct } from "@/lib/pilot-config";
import { issueInvite, redeemInvite, revokeInvite, withPilotStore } from "@/lib/pilot-store";

export type Result = { message: string; invite?: { id: string; code: string } };
const unavailable = { message: "The request could not be completed." };
// One answer for every reason, so it never says whether a code exists or who it is for.
const notRedeemed = { message: "That didn’t work. Check the goblin, the code, and that you signed in with the invited email address." };

async function signedInPilot(product: PilotProduct) {
  const config = pilotConfig(product);
  if (!config) return;
  const { userId, sessionClaims } = await auth();
  if (userId && sessionClaims?.iss === config.issuer) return { config, userId, issuer: sessionClaims.iss };
}

export async function redeem(_previous: Result, form: FormData): Promise<Result> {
  const product = form.get("product");
  if (!isPilotProduct(product)) return notRedeemed;
  const session = await signedInPilot(product);
  const code = form.get("code");
  const timeZone = form.get("timeZone");
  if (!session || typeof code !== "string" || !/^[\w-]{43}$/.test(code.trim())
    || typeof timeZone !== "string" || timeZone.length > 128) return notRedeemed;
  const { config, userId } = session;
  try {
    const clerk = await clerkClient();
    const user = await clerk.users.getUser(userId);
    const email = user.primaryEmailAddress;
    if (email?.verification?.status !== "verified") return notRedeemed;
    const redeemed = withPilotStore(config.path, (db) => redeemInvite(db, product, {
      issuer: config.issuer, subject: userId, verifiedEmail: email.emailAddress,
    }, code.trim(), timeZone.trim(), config.recipientKey, Math.floor(Date.now() / 1000)));
    if (!redeemed) return notRedeemed;
  } catch {
    return notRedeemed;
  }
  revalidatePath("/account/pilot");
  return { message: "Pilot access granted. Connect your assistant below." };
}

export async function issue(_previous: Result, form: FormData): Promise<Result> {
  const product = form.get("product");
  if (!isPilotProduct(product)) return unavailable;
  const session = await signedInPilot(product);
  const email = form.get("email");
  if (!session || !isInviteOwner(session.userId, session.issuer) || typeof email !== "string"
    || email.length > 320 || !/^[^\s@]+@[^\s@]+$/.test(email.trim())) return unavailable;
  const { config } = session;
  try {
    const invite = withPilotStore(config.path, (db) => issueInvite(
      db, product, email, config.recipientKey, Math.floor(Date.now() / 1000),
    ));
    return { message: "Invite created. Share the code privately. Keep its ID for revocation.", invite };
  } catch {
    return unavailable;
  }
}

export async function revoke(_previous: Result, form: FormData): Promise<Result> {
  const product = form.get("product");
  if (!isPilotProduct(product)) return unavailable;
  const session = await signedInPilot(product);
  const id = form.get("id");
  if (!session || !isInviteOwner(session.userId, session.issuer) || typeof id !== "string"
    || !/^[a-f0-9-]{36}$/.test(id)) return unavailable;
  try {
    const revoked = withPilotStore(session.config.path, (db) => revokeInvite(db, product, id));
    if (!revoked) return unavailable;
  } catch {
    return unavailable;
  }
  revalidatePath("/account/pilot");
  return { message: "Invite and any associated product access revoked." };
}
