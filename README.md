# Creekmasons Auth

Shared Next.js sign-in and account shell for Creekmasons products. It is the starting point for Iron Goblin, Macro Goblin, Grocery Butler, and future apps.

Clerk authenticates the shared identity. Each product owns its access grants and records. An authenticated browser session alone grants no product access. The downstream product connection, product invites, and product service enforcement need their own integration. Existing product accounts and sign-in flows should be reviewed before any migration.

## Documents

| Read this | To |
| --- | --- |
| [Putting an app behind the Workshop account](docs/onboarding-an-app.md) | Add an app to the shared sign-in: the token checks, the redirect allowlist and what to ask the owner for |
| [Granting access without payment](docs/granting-access.md) | Make the owner's own account, and let beta testers in |
| [Production runbook](docs/runbooks/production.md) | See where this app runs, how it is configured and what is left before it is live |
| [Moving the Workshop MCP servers to Production sign-in](docs/runbooks/pilot-production.md) | Move the goblins off the staging pilot: each step, the owner's part in the Clerk Dashboard, the checks and how to go back |
| [ADR 0001](docs/adr/0001-workshop-membership-with-clerk-billing.md), [ADR 0002](docs/adr/0002-access-the-owner-grants.md) | Understand why: paid membership (proposed), and access the owner gives (accepted). |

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

You can also put the selected Development instance’s publishable and secret keys in a local copy of `.env.example` named `.env.local`. Keep that file out of Git.

Either way, add `WORKSHOP_ACCOUNT_ORIGIN=http://localhost:3000` to `.env.local`. This app accepts a session only if Clerk made it for a page on that origin, so that a session made for another Workshop app does not work here. Without the setting the account pages answer 503.

After loading the keys, visit `/sign-in` using an existing approved development account and verify that `/account` opens only with an authenticated session.

## Workshop membership

Paid Workshop apps, starting with Warmly, use one membership sold through [Clerk Billing](https://clerk.com/docs/nextjs/guides/billing/for-b2c). Stripe processes the payments. The reasons and trade-offs are in [ADR 0001](docs/adr/0001-workshop-membership-with-clerk-billing.md).

- `/pricing` shows Clerk's pricing table for user plans once `WORKSHOP_MEMBERSHIP_OPEN=true`. People who are signed out are sent to sign in when they pick a plan, then return to the same page. Until then it says membership is not on sale and that the apps are open by invitation.
- `/account` shows an icon for each app the person has, which opens it: the Workshop apps they pay for or were given, then their goblins (`lib/account-apps.ts`). Its Billing page, `/account/profile/billing` in Clerk's `<UserProfile />`, is where people change payment methods, view statements, switch plans or cancel.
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
    | `WORKSHOP_ACCOUNT_ORIGIN` | `https://auth.geoffe-gallinger.com`: this app's own origin, exactly. Sessions made for any other origin are refused. |
    | `WORKSHOP_MEMBERSHIP_OPEN` | `true` once Billing is on and has a plan. Leave it unset until then. |

12. **Set Warmly's backend:** issuer `https://clerk.geoffe-gallinger.com`, JWKS URL `https://clerk.geoffe-gallinger.com/.well-known/jwks.json`, allowed `azp` `https://warmly.geoffe-gallinger.com`, and required feature `warmly`. Warmly's frontend uses the same Production publishable key.

## Verification

```bash
npm run lint
npm run build
npm test
```

CI runs the same three on every pull request, with a dependency audit, a secret scan and CodeQL code scanning (`.github/workflows/ci.yml`).

`GET /healthz` reports whether keys are configured. It checks local configuration. A real sign-in is the end-to-end check of the Clerk instance.

[Clerk Next.js quickstart](https://clerk.com/docs/nextjs/getting-started/quickstart) · [Clerk CLI](https://clerk.com/docs/cli)

## Macro staging

This section describes the pilot as it was first built, on staging. It also runs on
Production: [docs/runbooks/pilot-production.md](docs/runbooks/pilot-production.md) is the
account of that, and where the two differ the runbook is right. On Production the state
file is `PILOT_PRODUCTION_STATE_PATH`, never `PILOT_STATE_PATH`, and the MCP servers call
this app at its public HTTPS address, not over private networking.

On staging, enable this flow only on the isolated staging auth service using a Clerk
Development instance. Mount a persistent volume and point `PILOT_STATE_PATH` to an absolute path on
it, such as `/data/pilot.sqlite3`. Run a single replica. The existing public sign-in keeps
working when these optional variables are absent.

- `PILOT_CLERK_ISSUER`: Exact Development issuer. The code checks it against the
  publishable key and the signed-in browser session.
- `PILOT_MACRO_RESOURCE_URL`: Approved public HTTPS Macro URL ending in `/macro-goblin`.
- `PILOT_MACRO_CLIENT_ID`: The approved OpenClaw client metadata URL. The local stdio connector uses a sibling product-specific metadata document on the same origin.
- `PILOT_OWNER_SUBJECT`: The single Clerk user ID permitted to manage invites. An existing `PILOT_OPERATOR_SUBJECTS` value works only when it identifies exactly one user and the new setting is absent.
- `PILOT_RECIPIENT_KEY`: A random secret for matching verified invite recipients.
- `CREEKMASONS_MACRO_SERVICE_KEY`: A different random secret shared with the
  private Macro service. Generate each secret independently, for example with
  `openssl rand -hex 32`.

An operator can issue and revoke codes on `/account/pilot`. Deliver each code privately
to the address it was issued to. A signed-in tester redeems it with the same verified
primary email and chooses their time zone from a list, which starts on their
device's own zone. Keep the invite ID for revocation.

This initial staging path uses a fresh opaque Clerk access token with the exact Macro
audience, approved client ID and granted `nutrition:read` / `nutrition:write` scopes.
The private Macro service calls `/api/internal/pilot/macro/authorize` over Railway private
networking for each request. The auth service verifies the token online before checking
its current grant and consent. Revocation blocks subsequent operations and retries.
For local clients the first verified access token is pinned for this invite. The first trial uses
OpenClaw on a single-tester profile and its documented loopback callback. Local token refresh and automatic reconnect are outside this staging slice. A previously connected
client identity remains blocked for an account after revocation, including if an
old refresh grant mints a new token. Repeat the test with a fresh staging account,
or use a separately registered client and a new invite.

Run `npm test` for the disposable invitation and consent rehearsal. Verify a real
assistant's opaque-token audience and scopes on staging before opening the route for
testers. Keep the existing deployment and all production settings separate.

[Clerk token verifier](https://clerk.com/docs/guides/configure/auth-strategies/oauth/verify-oauth-tokens)

For the Iron rehearsal, configure the corresponding `PILOT_IRON_RESOURCE_URL`
and `PILOT_IRON_CLIENT_ID` ending in `/oauth/clients/iron-openclaw.json`. Use a
different `CREEKMASONS_IRON_SERVICE_KEY`, shared only with the private Iron
service. Both invite flows use the same account and store. Grants, connections,
scopes and revocation remain product-specific.

The workshop beta configures the same canonical URL in the product service and
account service for each product. Use
`https://geoffe-gallinger.com/workshop/iron-goblin/mcp` or
`https://geoffe-gallinger.com/workshop/macro-goblin/mcp` as appropriate.
Send testers to the product page or `/account/pilot` before connecting. After redemption, testers can copy or preview a prompt for their agent. It includes a hosted Claude handoff, OpenClaw settings and a pinned mcp-remote stdio configuration for other personal agents. Local connectors use a separate approved OAuth client with a fixed loopback callback (Macro 18461, Iron 18462).

### Hosted Claude pilot

Register each canonical workshop MCP URL in **Clerk Development → MCP servers**. Under **OAuth applications → Scopes**, create the product scopes if missing. In **Applications → Add application → Pre-register CIMD client**, enter `https://claude.ai/oauth/mcp-oauth-client-metadata`. If already registered, edit that client. Assign `nutrition:read`, `nutrition:write`, `workouts:read` and `workouts:write` and check that the metadata fetch succeeded. Each product enforces its own exact audience, grant and scopes. Keep client admission restricted to pre-registered clients.

The setup pages at `/connect/claude/macro` and `/connect/claude/iron` check the explicit client registration and assigned scopes, with a one-minute cache. On a configured product, use Claude’s published identity and enable it in the chat. Verify in the hosted client by listing tools with an invited account. Claude may renew its access token during an active invite. Each token must pass the same identity and audience checks, and a refreshed token can use only permissions that both it and the original connection granted. Revoking the invite blocks subsequent requests and renewed tokens for that product.

[Clerk client admission](https://clerk.com/docs/guides/configure/auth-strategies/oauth/client-id-metadata-documents) · [Claude hosted connector settings](https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp)

### Production sign-in

The pilot defaults to Clerk Development. On the separate production deployment, set `PILOT_CLERK_ENVIRONMENT=production`, the matching live keys, the exact production `PILOT_CLERK_ISSUER`, and `PILOT_PRODUCTION_STATE_PATH` on a fresh persistent volume. Set fresh recipient and private service keys and the production administrator’s Clerk subject. Staging invite codes and Clerk user IDs belong to the development deployment.

Before routing workshop traffic, verify the Clerk domain and TLS, register the two workshop resource URLs and pre-register each product's client metadata URL with its product scopes in the Production instance. Check `/connect/openclaw/macro` and `/connect/openclaw/iron` on the production account host. Set the same production issuer in the corresponding product services. Complete a fresh invite, browser consent and live tool-list test on that deployment.

### Six additional Workshop products

Freedom, Gumption, Habit, Mood, Shoppin and Wavelength use the same invite and
revocation flow in staging. For each lowercase product name, configure
`PILOT_<PRODUCT>_RESOURCE_URL` as
`https://geoffe-gallinger.com/workshop/<product>-goblin/mcp` and
`PILOT_<PRODUCT>_CLIENT_ID` as the auth deployment’s
`/oauth/clients/<product>-openclaw.json` URL. Supply an independent random
32-byte `CREEKMASONS_<PRODUCT>_SERVICE_KEY` to the account and matching product
services via a Railway variable reference.

Register each resource in Clerk Development. Pre-register the product’s
`-openclaw.json`, `-local.json`, `-web.json` and `-widgets.json` clients and give
each its advertised scopes. `-web.json` signs in the dashboard page and
`-widgets.json` the iPhone widgets, and both only read.
Add the same scopes to Claude’s published identity for hosted Claude access.
The scopes are `<product>:read` and `<product>:write`. Wavelength uses
only `wavelength:read`. Each local client metadata document publishes its own
loopback callback. Confirm the connector setup page, then redeem a product invite
and list tools with the intended client.

After creating the custom scope keys in the instance’s
**OAuth applications → Scopes** tab (fifteen across the eight products), run the
following on the account service. The first command reports admission, scopes and
metadata status for all 17 clients: two for each product, and Claude’s. The second
applies the required assignments and verifies each result. Both use the
authenticated service environment. Existing scope assignments on the shared Claude
client are preserved. On a service that uses the Production instance, add
`--production` to both: without it the script refuses to read or change that
instance.

```sh
node scripts/workshop-clients.mjs
node scripts/workshop-clients.mjs --apply
```

[Clerk custom scopes](https://clerk.com/docs/guides/configure/auth-strategies/oauth/how-clerk-implements-oauth#custom-scopes) · [Clerk Backend API specification](https://github.com/clerk/openapi-specs/blob/main/bapi/2026-08-20.yml)
