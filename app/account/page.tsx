import { UserButton } from "@clerk/nextjs";
import { auth } from "@clerk/nextjs/server";
import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { accountApps } from "@/lib/account-apps";
import { pilotPath } from "@/lib/pilot-config";
import { loadPilots } from "@/lib/pilot-store";
import { workshopAccess } from "@/lib/workshop-access";
import { WorkshopMembership } from "./membership";

/** Clerk's account menu, with its round picture before the email so that the row starts at the page's edge. */
const pictureFirst = {
  elements: { userButtonBox: { flexDirection: "row-reverse" }, userButtonOuterIdentifier: { fontSize: "1rem" } },
} as const;

async function AccountContent() {
  const { userId, sessionClaims, redirectToSignIn } = await auth();
  if (!userId) {
    return redirectToSignIn({ returnBackUrl: "/account" });
  }

  const access = await workshopAccess();
  const pilots = loadPilots(sessionClaims.iss, userId);
  const apps = accountApps([...access.paid, ...access.granted], pilots);

  return (
    <div className="account">
      <h1>Account</h1>
      <div className="account-who"><UserButton showName appearance={pictureFirst} /></div>
      {apps.length === 0 && (
        <p>No apps yet.{pilots.length > 0 && " If you have an invite code, add it here."}</p>
      )}
      <ul className="apps" aria-label="Apps">
        {apps.map(({ key, name, icon, href }) => (
          <li key={key}>
            <Link href={href}>
              <Image className="app-icon" src={icon} alt="" width={88} height={88} unoptimized />
              {name}
            </Link>
          </li>
        ))}
        {/* Where invite codes are redeemed, and a goblin is connected to an assistant. */}
        {pilots.length > 0 && (
          <li>
            <Link href={pilotPath()}>
              <span className="app-icon add" aria-hidden="true">+</span>
              Add
            </Link>
          </li>
        )}
      </ul>
      <WorkshopMembership {...access} />
    </div>
  );
}

export default function AccountPage() {
  return (
    <Suspense fallback={<p>Checking your session…</p>}>
      <AccountContent />
    </Suspense>
  );
}
