import Link from "next/link";
import { activeWorkshopFeatures } from "@/lib/workshop-access";
import { workshopFeatureName } from "@/lib/workshop-features";

/** Path of the Billing page inside the account's Clerk <UserProfile />. */
export const MANAGE_MEMBERSHIP_PATH = "/account/profile/billing";

/**
 * The signed-in person's Workshop membership, read from their session token's
 * features. Managing or cancelling it happens in Clerk's own Billing page.
 */
export async function WorkshopMembership() {
  const features = await activeWorkshopFeatures();

  return (
    <section aria-labelledby="workshop-membership">
      <h2 id="workshop-membership">Workshop membership</h2>
      {features.length > 0 ? (
        <>
          <p>
            Your membership is active. It includes{" "}
            {features.map(workshopFeatureName).join(", ")}.
          </p>
          <p><Link href={MANAGE_MEMBERSHIP_PATH}>Manage or cancel your membership</Link></p>
        </>
      ) : (
        <>
          <p>You don’t have a Workshop membership yet.</p>
          <p><Link href="/pricing">See Workshop membership</Link></p>
        </>
      )}
    </section>
  );
}
