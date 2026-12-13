import { PricingTable } from "@clerk/nextjs";
import { Suspense } from "react";
import { hasClerkConfiguration, isMembershipOpen } from "@/lib/clerk-config";
import { workshopReturnOrigins } from "@/lib/return-guard";
import { safeReturnUrl } from "@/lib/return-url";

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

/**
 * Workshop membership plans, from Clerk Billing. Plans, prices and features are
 * managed in the Clerk Dashboard; nothing about them is hard-coded here.
 *
 * `?redirect_url=` (already filtered by the proxy, and checked again here) is where
 * the checkout's "Continue" button sends the person, for example back to Warmly.
 * Signed-out visitors who pick a plan are sent to sign in by Clerk's component and
 * come back to this page, query included.
 *
 * Until membership is on sale (`WORKSHOP_MEMBERSHIP_OPEN`), the page says so and
 * shows no pricing table: access is then only what the Workshop's owner gives.
 */
export default async function PricingPage({ searchParams }: { searchParams: SearchParams }) {
  // Read the query first: it makes this page render per request, so it reflects the
  // runtime Clerk configuration rather than whatever was present at build time.
  const { redirect_url: requested } = await searchParams;

  if (!hasClerkConfiguration()) {
    return (
      <div className="welcome">
        <div>
          <h1>Workshop membership</h1>
          <p className="notice">Membership is unavailable until this environment is connected to Clerk.</p>
        </div>
      </div>
    );
  }

  const returnUrl = typeof requested === "string"
    ? safeReturnUrl(requested, workshopReturnOrigins())
    : undefined;

  if (!isMembershipOpen()) {
    return (
      <div className="welcome">
        <div>
          <h1>Workshop membership</h1>
          <p>Membership isn’t on sale yet. For now, the Workshop’s apps are open by invitation only.</p>
          <p>If you were invited, there is nothing to buy: sign in, and the app opens once your access has been added.</p>
          {returnUrl && (
            <p><a href={returnUrl}>Go back</a></p>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="welcome">
      <div>
        <h1>Workshop membership</h1>
        <p>One membership opens the paid Workshop apps, starting with Warmly. You can manage or cancel it from your account.</p>
        <Suspense fallback={<p>Loading plans…</p>}>
          <PricingTable newSubscriptionRedirectUrl={returnUrl ?? "/account"} />
        </Suspense>
        {returnUrl && (
          <p><a href={returnUrl}>Go back without subscribing</a></p>
        )}
      </div>
    </div>
  );
}
