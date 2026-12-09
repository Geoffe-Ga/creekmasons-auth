import { UserProfile } from "@clerk/nextjs";
import Link from "next/link";
import { Suspense } from "react";

/**
 * Clerk's account profile, mounted under /account so the proxy requires a session.
 * When Clerk Billing is enabled it includes a Billing page (/account/profile/billing)
 * where people see their Workshop subscription, payment methods and statements, and
 * can switch or cancel their plan.
 */
export default function ProfilePage() {
  return (
    <div className="auth-form">
      <p><Link href="/account">Back to your account</Link></p>
      <Suspense fallback={<p>Loading your profile…</p>}>
        <UserProfile routing="path" path="/account/profile" />
      </Suspense>
    </div>
  );
}
