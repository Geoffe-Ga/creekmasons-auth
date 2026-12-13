import Link from "next/link";
import { workshopAccess } from "@/lib/workshop-access";
import { workshopFeatureName, type WorkshopFeature } from "@/lib/workshop-features";

/** Path of the Billing page inside the account's Clerk <UserProfile />. */
export const MANAGE_MEMBERSHIP_PATH = "/account/profile/billing";

function names(features: readonly WorkshopFeature[]): string {
  return features.map(workshopFeatureName).join(", ");
}

/**
 * What the signed-in person can use in the Workshop, read from their session token:
 * the apps their membership includes (its features), and the apps the Workshop's
 * owner gave them without payment (the `workshop` claim, ADR 0002). Managing or
 * cancelling a membership happens in Clerk's own Billing page. Access the owner
 * gave has nothing to manage.
 */
export async function WorkshopMembership() {
  const { paid, granted } = await workshopAccess();

  return (
    <section aria-labelledby="workshop-membership">
      <h2 id="workshop-membership">Workshop membership</h2>
      {paid.length > 0 && (
        <>
          <p>Your membership is active. It includes {names(paid)}.</p>
          <p><Link href={MANAGE_MEMBERSHIP_PATH}>Manage or cancel your membership</Link></p>
        </>
      )}
      {granted.length > 0 && (
        <p>
          The Workshop’s owner has given you access to {names(granted)}. There is nothing to pay.
        </p>
      )}
      {paid.length === 0 && granted.length === 0 && (
        <>
          <p>You don’t have a Workshop membership yet.</p>
          <p><Link href="/pricing">See Workshop membership</Link></p>
        </>
      )}
    </section>
  );
}
