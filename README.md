# Creekmasons Auth

Shared Next.js sign-in and account shell for Creekmasons products. It is the starting point for Iron Goblin, Macro Goblin, Grocery Butler, and future apps.

Clerk authenticates the shared identity. Each product owns its access grants and records. An authenticated browser session alone grants no product access. The downstream product connection, product invites, and product service enforcement need their own integration. Existing product accounts and sign-in flows should be reviewed before any migration.

## Documents

| Read this | To |
| --- | --- |
| [Putting an app behind the Workshop account](docs/onboarding-an-app.md) | Add an app to the shared sign-in: the token checks, the redirect allowlist and what to ask the owner for |
| [Granting access without payment](docs/granting-access.md) | Make the owner's own account, and let beta testers in |
| [Production runbook](docs/runbooks/production.md) | See where this app runs, how it is configured and what is left before it is live |
| [ADR 0001](docs/adr/0001-workshop-membership-with-clerk-billing.md), [ADR 0002](docs/adr/0002-access-the-owner-grants.md) | Understand why: paid membership, and access the owner gives. Both are proposed until the owner accepts them. |

## Local development

Use Node.js 24 LTS and npm. From the project root:

```bash
npm ci
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). With no Clerk keys the public page explains that sign-in is unavailable. Sign-in, sign-up, and account routes return HTTP 503.

To enable sign-in, authenticate the Clerk CLI on your host and link the existing Creekmasons development application. Copy the application ID from the Clerk Dashboard when prompted.

```bash
npx -y clerk@latest auth login
read -r -p 'Existing Creekmasons Clerk application ID: ' CREEKMASONS_CLERK_APP_ID
npx -y clerk@latest link --app "${CREEKMASONS_CLERK_APP_ID:?}"
npx -y clerk@latest env pull
npx -y clerk@latest doctor
npm run dev
```

You can also put the selected Development instance’s publishable and secret keys in a local copy of `.env.example` named `.env.local`. Keep that file out of Git. After loading the keys, visit `/sign-in` using an existing approved development account and verify that `/account` opens only with an authenticated session.

## Workshop membership

Paid Workshop apps, starting with Warmly, use one membership sold through [Clerk Billing](https://clerk.com/docs/nextjs/guides/billing/for-b2c). Stripe processes the payments. The reasons and trade-offs are in [ADR 0001](docs/adr/0001-workshop-membership-with-clerk-billing.md).

- `/pricing` shows Clerk's pricing table for user plans once `WORKSHOP_MEMBERSHIP_OPEN=true`. People who are signed out are sent to sign in when they pick a plan, then return to the same page. Until then it says membership is not on sale and that the apps are open by invitation.
- `/account` shows which apps the person pays for and which the Workshop's owner has given them. Its Billing page, `/account/profile/billing` in Clerk's `<UserProfile />`, is where people change payment methods, view statements, switch plans or cancel.
- Apps check **features**, never plan names or prices. The feature keys are listed in `lib/workshop-features.ts`, with `warmly` first. A subscription that includes a feature puts `u:<key>` in the session token's `fea` claim.
- The owner can give a person an app without payment ([ADR 0002](docs/adr/0002-access-the-owner-grants.md)). The grant is in the person's Clerk public metadata and reaches apps as the session token's `workshop` claim. [Granting access](docs/granting-access.md) has the steps.

### Sending people back to a Workshop app

A Workshop app links here with an encoded `redirect_url`:

```text
https://auth.geoffe-gallinger.com/sign-in?redirect_url=https%3A%2F%2Fwarmly.geoffe-gallinger.com%2F
https://auth.geoffe-gallinger.com/pricing?redirect_url=https%3A%2F%2Fwarmly.geoffe-gallinger.com%2F
```

After sign-in, sign-up, or checkout followed by **Continue**, the person lands back at that URL. The proxy checks `redirect_url` and Clerk's other `*_redirect_url` parameters on `/sign-in`, `/sign-up` and `/pricing`. A value is kept only when it is a path on this app, an absolute URL on this app's own origin, or an absolute URL on an origin listed in `WORKSHOP_RETURN_ORIGINS`. Any other value is removed, so the person ends up on `/account`. The rules are in `lib/return-url.ts`, and the tests are in `tests/return-url.test.mjs`.

### How a Workshop app's backend checks access

The full list, with the reasons and what to test, is in [Putting an app behind the Workshop account](docs/onboarding-an-app.md). In short: each request from the app's frontend carries the Clerk session token, from `getToken()`, as `Authorization: Bearer <token>`. The backend accepts the request only when every check below passes:

1. Verify the JWT signature (RS256) against `https://clerk.geoffe-gallinger.com/.well-known/jwks.json`. Cache the keys, and refetch them when you see an unknown `kid`.
2. Check `exp` and `nbf`, allowing a few seconds of clock skew.
3. Require `iss` to equal `https://clerk.geoffe-gallinger.com` exactly.
4. Require `azp` to be in the app's own allowlist, for example `https://warmly.geoffe-gallinger.com`. Reject tokens with no `azp`.
5. Require `v` to be `2`. Then require one of:
   - **a paid plan:** split `fea` on commas and find `u:<feature>`, for example `u:warmly`. `lib/workshop-features.ts` (`claimGrantsFeature`) shows the parsing. Organization-scoped `o:` entries never count.
   - **a grant from the owner:** the `workshop` claim is an object whose `grants` list holds the feature key or `"*"`. Any other shape grants nothing. `lib/workshop-grants.ts` (`claimGrantsApp`) shows the rules.

Use `sub` as the person's stable ID. Session tokens are short-lived, so a new subscription, a cancellation or a change to a grant reaches the backend at the next token refresh. A cancelled plan keeps its access until the end of the paid period.

### One-time setup (owner)

The [production runbook](docs/runbooks/production.md) records which of these are done. Do the rest in order. Test everything on the Development instance before any real payment.

1. **Try it in Development.** In the existing Creekmasons Development instance, open **Billing settings** and enable Billing with the **Clerk development gateway**, a shared Stripe test account. Under **Subscription plans → Plans for Users → Add Plan**, create the Workshop plan. You choose its name and price. Make it publicly available, and add a Feature whose key is exactly `warmly`. Set `WORKSHOP_RETURN_ORIGINS=http://localhost:3000` locally, run through checkout on `/pricing` with a Stripe test card, then confirm that `/account` shows Warmly.
2. **Create the Production instance.** In the Clerk Dashboard, open the **Development** instance menu and choose **Create production instance**. Use the domain `geoffe-gallinger.com` and clone the Development settings. SSO connections, integrations and paths are not copied, and neither are users.
3. **Add the DNS records.** The **Domains** page of the Production instance lists the records to add at your DNS host. They are CNAME records, usually `clerk` (the Frontend API, `clerk.geoffe-gallinger.com`), `accounts` (Account Portal), and the email records `clkmail`, `clk._domainkey` and `clk2._domainkey`. Copy the exact names and targets from that page. If you use Cloudflare, set the records to **DNS only**. Running `dig geoffe-gallinger.com +short CAA` must print nothing, or certificate issuance may be blocked. Once the records verify (allow up to 48 hours), choose **Deploy certificates**.
4. **Allow only the Workshop hosts.** On **Domains → Allowed subdomains**, turn on **Enable allowed subdomains** and add `auth.geoffe-gallinger.com` and `warmly.geoffe-gallinger.com`. Add other apps as they join.
5. **Require a verified email at sign-up.** In the Production instance, under **User & authentication → Email**, make sure email is required and that **Verify at sign-up** is on.
6. **Add the session token claims.** On **Sessions → Customize session token**, set the claims to `{"email_verified": "{{user.email_verified}}", "workshop": "{{user.public_metadata.workshop}}"}`. Apps refuse a token without the first, and read grants from the second.
7. **Give social sign-in its own credentials.** A Production instance does not use Clerk's shared development credentials. For each provider that stays on (Google, Discord, Facebook), create the OAuth app and enter its client ID and secret under **SSO connections**. Switch off the ones you do not set up.
8. **Set the sign-in paths.** On **Paths**, point sign-in and sign-up to `https://auth.geoffe-gallinger.com/sign-in` and `https://auth.geoffe-gallinger.com/sign-up`.
9. **Billing in Production.** Enable Billing and recreate the Workshop plan and its `warmly` feature if they did not carry over. Connect your own Stripe account only when you are ready to take real payments. A Stripe account connected to a Development instance can't be used in Production. Clerk charges 0.7% per transaction, on top of Stripe's fees.
10. **Check the token.** Sign in on Production and decode a session token, for example from the browser's `__session` cookie. Confirm that it has `v: 2`, `iss: https://clerk.geoffe-gallinger.com`, `email_verified: true`, and, for a member, `u:warmly` in `fea`, or for a person you gave access, their grant in `workshop`.
11. **Set this app's environment** on its host. `NEXT_PUBLIC_*` values are built into the bundle, so rebuild after changing them.

    | Variable | Value |
    | --- | --- |
    | `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Production publishable key (`pk_live_…`), from **API keys** |
    | `CLERK_SECRET_KEY` | Production secret key (`sk_live_…`). Keep it secret. |
    | `WORKSHOP_RETURN_ORIGINS` | `https://auth.geoffe-gallinger.com,https://warmly.geoffe-gallinger.com` |
    | `WORKSHOP_MEMBERSHIP_OPEN` | `true` once Billing is on and has a plan. Leave it unset until then. |

12. **Set Warmly's backend:** issuer `https://clerk.geoffe-gallinger.com`, JWKS URL `https://clerk.geoffe-gallinger.com/.well-known/jwks.json`, allowed `azp` `https://warmly.geoffe-gallinger.com`, and required feature `warmly`. Warmly's frontend uses the same Production publishable key.

## Verification

```bash
npm run lint
npm run build
npm test
```

`GET /healthz` reports whether keys are configured. It checks local configuration. A real sign-in is the end-to-end check of the Clerk instance.

[Clerk Next.js quickstart](https://clerk.com/docs/nextjs/getting-started/quickstart) · [Clerk CLI](https://clerk.com/docs/cli)
