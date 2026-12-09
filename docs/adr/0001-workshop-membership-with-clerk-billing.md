# ADR 0001: Workshop membership with Clerk Billing

- Status: Proposed (2026-12-09). The plan's shape and prices wait on the owner's decision.
- Deciders: Geoff Gallinger (owner)

## Context

The Workshop on geoffe-gallinger.com is a set of small apps. Warmly is the first to become paid. More will follow. People should sign in once, pay once and get access to every app their membership covers. This account app (`auth.geoffe-gallinger.com`) is already the shared Clerk sign-in for those apps.

Decisions already made (2026-12-09):

- There is one Clerk **Production** instance for geoffe-gallinger.com. Its Frontend API is `https://clerk.geoffe-gallinger.com`.
- This app runs at `https://auth.geoffe-gallinger.com`, and Warmly runs at `https://warmly.geoffe-gallinger.com`.
- Payment is a Stripe-backed subscription.

Each app's backend needs a cheap and reliable way to answer one question: "Has this person paid for this app right now?" It should not need its own Stripe integration or its own billing database.

## Options

### A. Clerk Billing (chosen)

Plans and Features live in the Clerk Dashboard. Stripe processes the payments. Clerk's `<PricingTable />` runs checkout, and the `<UserProfile />` Billing page handles payment methods, statements, plan changes and cancellation. A subscriber's Features appear in the session token's `fea` claim as `u:<feature>`, so any backend that already verifies the Clerk session JWT can check access offline.

- Cost: Clerk charges 0.7% per transaction, the same rate as Stripe Billing. Stripe's own processing fees apply on top and go directly to Stripe.
- Code: a pricing page, a link to Clerk's Billing page and a feature check. There are no webhooks or billing tables.
- Limits, from Clerk's docs:
  - Billing is USD only.
  - It has no tax or VAT handling.
  - Refunds happen in Stripe and are not reflected in Clerk's figures.
  - Clerk is not the merchant of record.
  - Payment methods that need 3-D Secure fail.
  - It is unavailable in some countries.
  - The Billing UI changes often.

### B. Stripe Checkout and a webhook that writes Clerk public metadata

This app would create Stripe Checkout sessions and receive Stripe webhooks. On each subscription change, it would copy the entitlement into the user's Clerk `publicMetadata`. That metadata would reach the token through a custom session claim.

- Cost: Stripe Billing's 0.7% plus processing fees. There is no Clerk fee.
- Pros: full Stripe feature set, including Stripe Tax, the customer portal and coupons. Existing Stripe products can be reused.
- Cons:
  - Someone has to write and maintain the webhook endpoint, signature checks, idempotency, retries and the reconciliation job.
  - A missed webhook leaves access wrong until someone notices.
  - Custom claims count against the session cookie's size budget.
  - This app becomes a payment system.

### C. A Stripe integration in each app

Each Workshop app would run its own checkout and store its own entitlements.

- Cons:
  - Separate subscriptions and receipts for each app.
  - No shared membership.
  - Every app repeats the work and the security review of option B.

## Decision

Use **Clerk Billing (option A)** for user (B2C) plans.

- Create one shared **Workshop** plan whose Features include `warmly`, and later each other paid app. This is the recommended default, pending the owner's word.
- Apps check **Features**, never plan names or prices. `lib/workshop-features.ts` lists the keys. Moving to one plan per app, or adding a cheaper single-app plan, therefore needs only Dashboard changes.
- This app owns three things:
  - the pricing page (`/pricing`),
  - the membership view on `/account`, with Clerk's Billing page at `/account/profile/billing`,
  - return-to-app redirects, allowlisted by `WORKSHOP_RETURN_ORIGINS`.
- Each Workshop app's backend checks access by verifying the Clerk session JWT and requiring `u:<feature>` in `fea` (see the README).

## Consequences

- **No Stripe product sync.** Clerk Billing plans do not sync with existing Stripe products or prices. Anything already set up in Stripe Billing stays separate. Prices are set in the Clerk Dashboard.
- **Separate test and live payment setups.** Development instances use Clerk's shared test gateway, so checkout can be tried without a Stripe account. Production needs the owner's own Stripe account connected in the Clerk Dashboard. A Stripe account connected to a development instance cannot be reused for production.
- **Access lags by up to one token lifetime.** Session tokens are short-lived and refreshed by Clerk's frontend SDK. A new subscription or a cancellation reaches backends at the next token refresh. A cancelled plan stops renewing, and its access continues to the end of the paid period.
- **Token version matters.** The `fea` and `pla` claims exist in session token v2. Backends should require `v` to be 2. A token without `fea` grants no Workshop access.
- **Redirect safety is our responsibility.** On a production instance, Clerk's default redirect allowlist accepts any subdomain of the root domain. This app narrows that to the explicit `WORKSHOP_RETURN_ORIGINS` list, and backends pin `azp` to the same set of origins. The Dashboard's subdomain allowlist should name the same hosts.
- **Coupling to Clerk.** Leaving Clerk would mean moving subscriptions to Stripe Billing (option B). Keeping every check on feature keys keeps that move to one place in each app.
- **Product limits.** If tax or VAT collection, refunds that show in reporting, or non-USD prices become requirements, revisit option B.

## References

- [Clerk Billing for B2C SaaS](https://clerk.com/docs/nextjs/guides/billing/for-b2c)
- [Clerk Billing overview](https://clerk.com/docs/guides/billing/overview)
- [Session tokens](https://clerk.com/docs/guides/sessions/session-tokens)
- [Deploy to production](https://clerk.com/docs/guides/development/deployment/production)
- [Subdomain allowlist](https://clerk.com/docs/guides/dashboard/dns-domains/subdomain-allowlist)
