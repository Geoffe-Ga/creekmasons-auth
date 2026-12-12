# Creekmasons Auth

Shared Next.js sign-in and account shell for Creekmasons products. It is the starting point for Iron Goblin, Macro Goblin, Grocery Butler, and future apps.

Clerk authenticates the shared identity. Each product owns its access grants and records. An authenticated browser session alone grants no product access. The downstream product connection, product invites, and product service enforcement need their own integration. Existing product accounts and sign-in flows should be reviewed before any migration.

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

## Verification

```bash
npm run lint
npm run build
```

`GET /healthz` reports whether keys are configured. It checks local configuration. A real sign-in is the end-to-end check of the Clerk instance.

[Clerk Next.js quickstart](https://clerk.com/docs/nextjs/getting-started/quickstart) · [Clerk CLI](https://clerk.com/docs/cli)

## Macro staging

Enable this flow only on the isolated staging auth service using a Clerk Development
instance. Mount a persistent volume and point `PILOT_STATE_PATH` to an absolute path on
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
primary email and confirms their time zone. Keep the invite ID for revocation.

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
`-openclaw.json` and `-local.json` clients and give each its advertised scopes.
Add the same scopes to Claude’s published identity for hosted Claude access.
The scopes are `<product>:read` and `<product>:write`. Wavelength uses
only `wavelength:read`. Each local client metadata document publishes its own
loopback callback. Confirm the connector setup page, then redeem a product invite
and list tools with the intended client.

After creating the eleven custom scope keys in the Development instance’s
**OAuth applications → Scopes** tab, run the following on the staging auth service.
The first command reports admission, scopes and metadata status for all 13
clients. The second applies the required assignments and verifies each result.
Both use the authenticated service environment. Existing scope assignments on
the shared Claude client are preserved.

```sh
node scripts/workshop-clients.mjs
node scripts/workshop-clients.mjs --apply
```

[Clerk custom scopes](https://clerk.com/docs/guides/configure/auth-strategies/oauth/how-clerk-implements-oauth#custom-scopes) · [Clerk Backend API specification](https://github.com/clerk/openapi-specs/blob/main/bapi/2026-08-20.yml)
