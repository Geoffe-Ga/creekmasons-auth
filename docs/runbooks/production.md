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

Done:

- **Clerk Production DNS.** All of Clerk's records for `geoffe-gallinger.com` verify, and its certificates for `clerk.` and `accounts.` are issued.
- **Clerk Production session token.** Two custom claims: `"email_verified": "{{user.email_verified}}"` and `"workshop": "{{user.public_metadata.workshop}}"`. Token lifetime is 60 seconds.
- **Clerk Production sign-up.** Open to anyone, email required and verified at sign-up, password required with at least 15 characters, email codes on. An account alone opens no app.
- **Railway.** The custom domain `auth.geoffe-gallinger.com` is on the production service. `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` holds the Production key and `WORKSHOP_RETURN_ORIGINS` is set. Both were saved without a deploy, so the running build does not have them yet.

Not done:

- **DNS for `auth.geoffe-gallinger.com`.** Railway has not seen its two records yet, so there is no certificate.
- **The live secret key.** `CLERK_SECRET_KEY` on the production service is still the Development instance's (`sk_test_…`), and the running build is still the Development one. Only the owner can paste the Production key. Saving it deploys the service with the matching pair. A deploy before that, for example after a merge to `main`, would pair a Production publishable key with a Development secret key, and sign-in would fail until the secret key is in.
- **Social sign-in.** Google, Discord and Facebook are switched on in Production but have no credentials there. Production does not use Clerk's shared development credentials, so each needs the owner's own OAuth app, or should be switched off until it has one.
- **Paths.** The Production instance has no sign-in or sign-up path set, so Clerk's own redirects go to the Account Portal and not to this app.
- **Billing.** Off in Production: no plan, no feature, no Stripe account. `/pricing` says membership is not on sale while `WORKSHOP_MEMBERSHIP_OPEN` is unset.
- **Users.** Production has none. The owner's Development account does not carry over.
- **This branch's work.** The return-URL allowlist, the membership pages and granted access are in pull requests, not on `main`.

## Variables on the production service

| Variable | Value | Who sets it |
| --- | --- | --- |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | The Production instance's `pk_live_…` key. Public: it is built into the pages. | The owner, or an agent the owner told to |
| `CLERK_SECRET_KEY` | The Production instance's `sk_live_…` key | **The owner only**, pasted into Railway by hand |
| `WORKSHOP_RETURN_ORIGINS` | `https://auth.geoffe-gallinger.com,https://warmly.geoffe-gallinger.com`, plus each app that joins | The owner, or an agent the owner told to |
| `WORKSHOP_MEMBERSHIP_OPEN` | Unset. `true` once Billing is on and has a plan. | The owner |
| `RAILPACK_NODE_VERSION` | `24` | Already set |

Rules:

- The two Clerk keys are a pair from one instance. Change both in one deploy. Railway holds variable changes until you press **Deploy**, so edit both first. A `pk_live_` key with an `sk_test_` key fails every sign-in.
- `NEXT_PUBLIC_*` values are fixed when the app is built. Railway rebuilds on a variable change, so nothing more is needed.
- An agent never sees, copies or types a Clerk secret key. Clerk's tools do not return one, and no agent asks for it in a chat.

## DNS for the account app

Two records in the `geoffe-gallinger.com` zone. The exact values are in Railway: the service's **Settings → Networking** panel, next to the domain.

| Type | Name | Value |
| --- | --- | --- |
| CNAME | `auth` | The `….up.railway.app` target Railway shows |
| TXT | `_railway-verify.auth` | The `railway-verify=…` value Railway shows |

On Cloudflare, set the CNAME to **DNS only**. Railway issues the certificate itself once both records resolve.

## What is left, in order

1. **Add the two DNS records.** Wait until Railway shows the domain as verified and the certificate as issued.
2. **Decide social sign-in.** Either create the OAuth apps and enter their credentials in the Production instance, or switch the three providers off there. Until then their buttons fail.
3. **Paste the secret key.** The owner copies the Production instance's secret key from the Clerk Dashboard's **API keys** page into `CLERK_SECRET_KEY` on the production service in Railway, and deploys. The other variables are already there.
4. **Check** with the list below.
5. **Sign up** as the owner on Production, then grant that account `["*"]`. See [Granting access](../granting-access.md).
6. **Merge** the pull requests that add the return-URL allowlist, the membership pages and granted access, here and in each app. Until Warmly's is merged and deployed, a grant does not open Warmly.
7. **Later, each on the owner's word:** set the Production instance's paths to this app's `/sign-in` and `/sign-up`; turn Billing on, connect Stripe and create the plan; then set `WORKSHOP_MEMBERSHIP_OPEN=true`.

Steps 1 to 4 do not depend on any merge: `main` already has `/sign-in`, `/sign-up`, `/account` and `/healthz`. Do step 3 before step 6, so that no deploy runs with a mismatched pair of keys.

## Checks after a change

By machine:

- `GET https://auth.geoffe-gallinger.com/healthz` answers `200` with `{"status":"ready"}`. It says only that both keys are set, not that they are right.
- `GET /sign-in` answers `200`.
- `GET /sign-in?redirect_url=https://evil.example/` answers with a redirect to `/sign-in` without the parameter (once the allowlist is on `main`).

By a person, in a real browser:

- Sign up with a new email address. The code arrives, and `/account` opens.
- From Warmly, **Continue with your Creekmasons account** leads here and back to Warmly.
- In the session token's payload: `iss` is `https://clerk.geoffe-gallinger.com`, `v` is `2`, `email_verified` is `true`, and `workshop` holds the grant for an account that has one. Nobody has read these from a live Production token yet.
- Try to change your own public metadata from the browser console with Clerk's SDK. It must be refused.

## Going back

To undo the key switch, set both keys back to the previous pair in one deploy. Accounts made on Production stay in Production: nothing is lost, and nothing moves between the instances.

Railway also keeps earlier deployments in the service's **Deployments** list, and can roll back to one.

## The pilot is separate

The MCP pilot (the "goblin" services) signs people in at `creekmasons-auth-staging.up.railway.app`. That is a different Railway project, a different branch of this repository, and the Clerk **Development** instance. It was set up that way on purpose: the branch's README says to enable the pilot only on an isolated staging service with a Development instance.

Nothing in this runbook changes it. Do not point it at Production keys, and do not change the Development instance's settings without asking: the pilot depends on them.

Moving the pilot to Production is its own piece of work, not yet agreed. It needs at least:

- the pilot's branch brought up to date with `main` and reviewed, since it is the only place its code lives;
- its production mode switched on (`PILOT_CLERK_ENVIRONMENT=production`), with a new storage volume, new service keys and a new recipient key, none of them reused from staging;
- the owner's Production user ID as the pilot's owner;
- each product's resource URL, scopes and OAuth clients registered in the Production instance;
- each product service given the Production issuer and a private route to the production account app;
- a new invitation and a new client connection for every person, because staging's invitations, user IDs and consents belong to the Development instance.

## What an agent may do here

- Read anything in Railway and Clerk that its tools allow.
- Change a Railway variable, a domain or a Clerk setting only when the owner asked for that change.
- Never spend money: a Railway plan, Stripe, Clerk Billing or a paid Clerk feature each need the owner's separate yes.
- Never create a Clerk application or instance.
- Never touch the pilot's project or the Development instance without the owner's word.
