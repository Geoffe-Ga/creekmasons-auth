# Production runbook

Where the account app runs, how it is configured, and what is left before it is live. Everything marked with a date was read from Railway or Clerk on that date. Check again before relying on it.

## What runs where

| Thing | Where |
| --- | --- |
| The account app, production | Railway project `creekmasons-auth`, environment `production`, service `creekmasons-auth`. It builds the `main` branch of this repository with Railpack, on Node 24. |
| Its address | `https://auth.geoffe-gallinger.com` |
| Clerk application | "The Creekmasons". One **Production** instance and one **Development** instance. They share no users, keys or settings. |
| Clerk Production: Frontend API and token issuer | `https://clerk.geoffe-gallinger.com` |
| Clerk Production: Account Portal | `https://accounts.geoffe-gallinger.com` |
| The MCP pilot's copy of this app | Railway project `creekmasons-pilot`, environment `staging`. It builds the branch `codex/macro-pilot-staging` and uses the Clerk **Development** instance. See [The pilot](#the-pilot-is-separate). |

There is no deploy workflow in this repository. Railway deploys the service when `main` changes or when one of its variables changes.

## State on 2026-12-13

Read from Railway and Clerk at 03:17 UTC.

Done:

- **Clerk Production DNS.** All of Clerk's records for `geoffe-gallinger.com` verify, and its certificates for `clerk.` and `accounts.` are issued.
- **Clerk Production session token.** Two custom claims: `"email_verified": "{{user.email_verified}}"` and `"workshop": "{{user.public_metadata.workshop}}"`. Token lifetime is 60 seconds.
- **Clerk Production sign-up.** Open to anyone, email required and verified at sign-up, password required with at least 15 characters, email codes on. An account alone opens no app.
- **The address.** Railway shows `auth.geoffe-gallinger.com` as verified, with a valid certificate.
- **Live keys.** The production service holds the Production instance's pair, and `WORKSHOP_RETURN_ORIGINS` is set. Railway deployed it at 02:56 UTC.
- **The owner's account.** It exists on Production, with a verified email address and a password, and holds the grant `["*"]`.

Not done:

- **Social sign-in.** Google, Discord and Facebook are switched off in Production, on the owner's word (read back at 03:24 UTC). Production does not use Clerk's shared development credentials, so each needs the owner's own OAuth app and its credentials before it is switched on again.
- **Paths.** The Production instance has no sign-in or sign-up path set, so Clerk's own redirects go to the Account Portal and not to this app. Before pointing them here, add Clerk's own origin (`https://clerk.geoffe-gallinger.com`) to `WORKSHOP_RETURN_ORIGINS`: an OAuth sign-in sends the person to `/sign-in` with a return address on that host, and the allowlist would drop it.
- **Billing.** Off in Production: no plan, no feature, no Stripe account. `/pricing` says membership is not on sale while `WORKSHOP_MEMBERSHIP_OPEN` is unset.
- **The checks a person does.** See [Checks after a change](#checks-after-a-change). Nobody has recorded doing them.

## Variables on the production service

| Variable | Value | Who sets it |
| --- | --- | --- |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | The Production instance's `pk_live_…` key. Public: it is built into the pages. | The owner, or an agent the owner told to |
| `CLERK_SECRET_KEY` | The Production instance's `sk_live_…` key | **The owner only**, pasted into Railway by hand |
| `WORKSHOP_RETURN_ORIGINS` | `https://auth.geoffe-gallinger.com,https://warmly.geoffe-gallinger.com`, plus each app that joins | The owner, or an agent the owner told to |
| `WORKSHOP_ACCOUNT_ORIGIN` | `https://auth.geoffe-gallinger.com` | The owner, or an agent the owner told to |
| `WORKSHOP_MEMBERSHIP_OPEN` | Unset. `true` once Billing is on and has a plan. | The owner |
| `RAILPACK_NODE_VERSION` | `24` | Already set |

Rules:

- The two Clerk keys are a pair from one instance. Change both in one deploy. Railway holds variable changes until you press **Deploy**, so edit both first. A `pk_live_` key with an `sk_test_` key fails every sign-in.
- `NEXT_PUBLIC_*` values are fixed when the app is built. Railway rebuilds on a variable change, so nothing more is needed.
- An agent never sees, copies or types a Clerk secret key. Clerk's tools do not return one, and no agent asks for it in a chat.
- `WORKSHOP_ACCOUNT_ORIGIN` is this app's own public origin and nothing else. Every Workshop app's session token is signed by the same Clerk instance, and each app sends its own to its own backend. This app accepts a session only if Clerk made it for a page on this origin (the token's `azp` claim), so a token from another app does not work here. The app cannot work the origin out for itself: behind Railway's proxy it sees itself as `localhost`.
  - **Set it before the code that reads it is deployed.** Without it, or with a value that is not one exact origin, `/account` answers `503` with "Creekmasons account pages are unavailable." and no session is accepted anywhere. Signing in is still served, so the other apps keep working.
  - **A wrong origin refuses everyone.** A person who is signed in is sent from `/account` to `/sign-in` every time. The answer to `/account` then carries the header `x-clerk-auth-reason: token-invalid-authorized-parties`. Compare the value with the address in the browser, character for character.
- `WORKSHOP_RETURN_ORIGINS` must list this app's own public origin. Behind Railway's proxy the app sees itself as `localhost`, so without the entry its own absolute return addresses are dropped and people land on `/account`. An entry that is not an exact origin is ignored without a warning: check the spelling.

## DNS for the account app

Two records in the `geoffe-gallinger.com` zone. The exact values are in Railway: the service's **Settings → Networking** panel, next to the domain.

| Type | Name | Value |
| --- | --- | --- |
| CNAME | `auth` | The `….up.railway.app` target Railway shows |
| TXT | `_railway-verify.auth` | The `railway-verify=…` value Railway shows |

On Cloudflare, set the CNAME to **DNS only**. Railway issues the certificate itself once both records resolve.

## What is left

1. **Social sign-in, when wanted.** Create the OAuth apps, enter their credentials in the Production instance, then switch each provider on.
2. **Do the checks a person does**, below.
3. **Later, each on the owner's word:** set the Production instance's paths to this app's `/sign-in` and `/sign-up`; turn Billing on, connect Stripe and create the plan; then set `WORKSHOP_MEMBERSHIP_OPEN=true`.

## Setting it up again

If the service ever has to be made again, the order matters:

1. **Add the address** to the service in Railway, then the two DNS records. Wait until Railway shows the domain as verified and the certificate as issued.
2. **Set the public variables**: the publishable key and `WORKSHOP_RETURN_ORIGINS`.
3. **The owner pastes the secret key** from the Clerk Dashboard's **API keys** page into `CLERK_SECRET_KEY`, and deploys. Never deploy with keys from two instances.
4. **Check** with the list below.
5. **The owner signs up** on Production and is granted `["*"]`. See [Granting access](../granting-access.md).

## Checks after a change

By machine:

- `GET https://auth.geoffe-gallinger.com/healthz` answers `200` with `{"status":"ready"}`. It says only that both keys are set, not that they are right.
- `GET /sign-in` answers `200`.
- `GET /account` with no session answers with a redirect to `/sign-in`. A `503` means `WORKSHOP_ACCOUNT_ORIGIN` is missing or is not one exact origin.
- `GET /sign-in?redirect_url=https://evil.example/` answers with a redirect to `/sign-in` without the parameter (once the allowlist is on `main`).

By a person, in a real browser:

- Sign up with a new email address. The code arrives, and `/account` opens.
- From Warmly, **Continue with your Creekmasons account** leads here and back to Warmly.
- Signed in at Warmly, open `https://auth.geoffe-gallinger.com/account` in the same browser. It opens, without asking you to sign in again and without going round in a loop. This is the one path no test covers: Clerk hands the session over to this app itself, and only a real instance can show that the session it hands over names this app.
- In the session token's payload: `iss` is `https://clerk.geoffe-gallinger.com`, `v` is `2`, `email_verified` is `true`, and `workshop` holds the grant for an account that has one. Nobody has read these from a live Production token yet.
- Try to change your own public metadata from the browser console with Clerk's SDK. It must be refused.

## Going back

To undo the key switch, set both keys back to the previous pair in one deploy. Accounts made on Production stay in Production: nothing is lost, and nothing moves between the instances.

Railway also keeps earlier deployments in the service's **Deployments** list, and can roll back to one.

## The pilot is separate

The MCP pilot (the "goblin" services) signs people in at `creekmasons-auth-staging.up.railway.app`. That is a different Railway project, a different branch of this repository, and the Clerk **Development** instance. It was set up that way on purpose: the branch's README says to enable the pilot only on an isolated staging service with a Development instance.

Nothing in this runbook changes it. Do not point it at Production keys, and do not change the Development instance's settings without asking: the pilot depends on them.

Moving the pilot to Production is its own piece of work, with its own runbook: [Moving the Workshop MCP servers to Production sign-in](pilot-production.md). It says what is done and what is not, step by step, and how to go back. Until that runbook says a goblin has moved, it is still on staging.

## What an agent may do here

- Read anything in Railway and Clerk that its tools allow.
- Change a Railway variable, a domain or a Clerk setting only when the owner asked for that change.
- Never spend money: a Railway plan, Stripe, Clerk Billing or a paid Clerk feature each need the owner's separate yes.
- Never create a Clerk application or instance.
- Never touch the pilot's project or the Development instance without the owner's word.
