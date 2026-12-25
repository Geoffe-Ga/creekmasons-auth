import Link from "next/link";
import { workshopFeatureName, type WorkshopFeature } from "@/lib/workshop-features";

/** Path of the Billing page inside the account's Clerk <UserProfile />. */
export const MANAGE_MEMBERSHIP_PATH = "/account/profile/billing";

function names(features: readonly WorkshopFeature[]): string {
  return features.map(workshopFeatureName).join(", ");
}

/**
 * How the signed-in person has their Workshop apps: `paid` ones come with their
 * membership, and `granted` ones the Workshop's owner gave them without payment
 * (ADR 0002). Managing or cancelling a membership happens in Clerk's own Billing
 * page. Access the owner gave has nothing to manage.
 */
export function WorkshopMembership({ paid, granted }: { paid: WorkshopFeature[]; granted: WorkshopFeature[] }) {
  return (
    <section className="account-note" aria-label="Workshop membership">
      {paid.length > 0 && (
        <p>
          Your membership includes {names(paid)}. <Link href={MANAGE_MEMBERSHIP_PATH}>Manage or cancel it</Link>
        </p>
      )}
      {granted.length > 0 && (
        <p>{names(granted)}: a gift from the Workshop’s owner. Nothing to pay.</p>
      )}
      {paid.length === 0 && granted.length === 0 && (
        <p><Link href="/pricing">See Workshop membership</Link></p>
      )}
    </section>
  );
}
