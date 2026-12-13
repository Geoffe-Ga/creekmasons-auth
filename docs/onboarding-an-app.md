# Putting an app behind the Workshop account

This is for a person or an agent adding an app to the shared Creekmasons sign-in. Follow it in order. Warmly is the first app that did, and the examples name its files.

Read [ADR 0001](adr/0001-workshop-membership-with-clerk-billing.md) (paid membership) and [ADR 0002](adr/0002-access-the-owner-grants.md) (access the owner gives) first.

## What an app gets, and what stays its own

The account gives an app three facts about each request, all in one signed token:

- **who** is calling: a Clerk user ID that never changes;
- **that their email address was verified**;
- **whether they may use this app**: they pay for a plan that includes it, or the owner gave it to them.

Everything else is the app's own: its records, its settings, and any invitations or roles inside it. The account knows nothing about what a person keeps in an app, and one app never reads another's data through it.

## The fixed facts

| What | Value |
| --- | --- |
| Account app | `https://auth.geoffe-gallinger.com` |
| Clerk Frontend API, and the token issuer (`iss`) | `https://clerk.geoffe-gallinger.com` |
| Signing keys | `https://clerk.geoffe-gallinger.com/.well-known/jwks.json` |
| Publishable key | The Production instance's `pk_live_…` key. It is public. The owner or the Clerk Dashboard's **API keys** page has it. |
| Token lifetime | 60 seconds |

An app needs **no Clerk secret key**. If a step seems to need one, the step is wrong.

There is also a Development instance, and a staging copy of this app that the MCP pilot uses. A public app never points at either. See the [production runbook](runbooks/production.md).

## Steps

### 1. Pick the app's origin

The app must be served from a subdomain of `geoffe-gallinger.com`, for example `https://warmly.geoffe-gallinger.com`. Clerk keeps the session in a cookie for that domain, and that is what makes one sign-in work in every app. An app on another domain cannot join this way.

Use one exact origin. It is used three times below, and all three must match.

### 2. Pick the feature key

One lowercase word, for example `warmly`. It is the name the plan and the grants use for the app, so it never changes afterwards. It is never `*`.

Add it to `WORKSHOP_FEATURES` in `lib/workshop-features.ts` in this repository, with the name people see. The account page lists what a person has from that list.

### 3. Let this app send people back

Add the app's origin to `WORKSHOP_RETURN_ORIGINS` on this app's host (a comma-separated list of exact origins). Without it, a person who signs in is left on the account page and never returns to the app.

That variable belongs to the account app's production service, so changing it needs the owner's word. The [production runbook](runbooks/production.md) says where it is set.

If the Clerk Dashboard's **Domains → Allowed subdomains** list is on, the app's host must be added there as well. That is a Dashboard step for the owner.

### 4. The browser: sign in and get a token

1. **Send the person here to sign in**, with the page they should return to:

   ```text
   https://auth.geoffe-gallinger.com/sign-in?redirect_url=<the app's own URL, percent-encoded>
   ```

   For someone with no account, use `/sign-up` the same way. For someone who has no access yet, `/pricing` with the same parameter.

2. **Back in the app, ask Clerk's browser SDK for the session token.** Load it with the publishable key and call `session.getToken()`. Warmly loads the SDK only when it is needed (`src/auth/clerk-browser.ts` there).

3. **Send the token to the app's own backend** on each request, as `Authorization: Bearer <token>`. Ask for a new one each time: Clerk's SDK caches it and renews it every minute.

Rules for the browser:

- It decides nothing. It may read the token to show a name. Only the backend's answer says whether the person may come in.
- Never store the token. Clerk keeps its own session.
- A Content Security Policy must allow `connect-src https://clerk.geoffe-gallinger.com`. Nothing else of Clerk's is needed when the SDK is bundled with the app.

### 5. The backend: verify the token

Accept a request only when every check passes. Refuse with `401` otherwise, and never say which check failed.

| Check | Why |
| --- | --- |
| The algorithm is `RS256` or `ES256` | Never `HS256` or `none`. |
| The `kid` names a key the instance publishes, and the signature verifies | Cache the keys. Fetch again on an unknown `kid`, but not more than once every 30 seconds. |
| `iss` equals `https://clerk.geoffe-gallinger.com` exactly | A token from the Development instance, or from anywhere else, is worthless. |
| `exp`, `iat` and `nbf` are present and valid, with a few seconds of leeway | Tokens live 60 seconds. |
| `v` is `2` | The token format that has `fea`. |
| `azp` is the app's own origin, exactly | A token made for another Workshop app must not work here. Refuse a token with no `azp`. |
| `sts` is absent or `active` | A `pending` session has not finished signing in. |
| There is no `act` claim | An `act` claim marks an impersonation token. Decide on purpose whether the app accepts those. Warmly does not. |
| `sub` is a Clerk user ID (`user_…`) | Use it, with `iss`, as the person's ID. Never take an ID from the request. |
| `email_verified` is exactly `true` | A custom claim of this instance. A token without it is refused. |

### 6. The backend: may this person use the app?

After the token is verified, the person may use the app when **either** is true:

1. **They pay.** `fea` is a comma-separated string. It must hold `u:<feature>`, for example `u:warmly`. Entries that start with `o:` are an organization's and never count.
2. **The owner gave it.** The `workshop` claim is an object whose `grants` is a list of strings, and the list holds the app's feature key or `"*"`.

Read the grant strictly:

- `workshop` not an object, `grants` not a list, or any item not a string: no grant at all.
- Compare names exactly. No patterns, prefixes or case folding. `"*"` counts only as a whole item.
- A grant only adds. It never removes paid access, and it passes none of the checks in step 5.
- Read it from the verified token and nowhere else: not a header, a query, a body, a database or a list in configuration.

Refuse a signed-in person who has neither with `403`, and send them to `/pricing?redirect_url=…`.

Reference code:

- TypeScript: `claimGrantsFeature` in `lib/workshop-features.ts` and `claimGrantsApp` in `lib/workshop-grants.ts`, with their tests in `tests/`.
- Python: `warmly/auth/clerk.py` in the Warmly repository, with `tests/auth/test_clerk_verifier.py`.

A grant opens what a paid plan opens. Do not build an admin role on it.

### 7. Test without Clerk

- Sign test tokens with a key pair made in the test, and give the verifier that public key. No test contacts Clerk.
- Cover each row of the table in step 5 with a token that fails only that check.
- For access, test: paid only, granted by name, granted by `"*"`, granted for another app, and every wrong shape of the `workshop` claim (a string, a list, `null`, `grants` as a string, a list with one non-string).
- Test that a grant does not rescue a token that fails another check.

### 8. Go live

Ask the owner for each of these. An agent does none of them alone.

- The app's origin in `WORKSHOP_RETURN_ORIGINS` (step 3).
- The feature key attached to the Workshop plan in Clerk Billing, once Billing is on.
- A grant for the people who should test it. See [Granting access](granting-access.md).

Then a person checks, in a real browser: sign in from the app and land back in it; a person with no access is refused and sent to `/pricing`; a person with a grant gets in within a minute of the grant, and is refused within a minute of its removal.

## What not to do

- Do not create a Clerk application or instance. There is one, and the owner made it.
- Do not put a Clerk secret key, or any other secret, in an app's frontend or its build.
- Do not add a second way to sign in to an app that uses this one.
- Do not call Clerk's Backend API from an app to ask about a person. The token already says it.
- Do not point a public app at the Development instance or the staging service.
- Do not trust `redirect_url` in your own app either. Send people only to places you chose.

## Apps that are not web pages

An MCP server, or any client that signs in with OAuth and not with a browser session, is a different integration: OAuth clients, scopes and consent, registered in Clerk, and an invitation in place of a plan. This guide does not cover it. The eight Workshop MCP servers work that way: see [Moving the Workshop MCP servers to Production sign-in](runbooks/pilot-production.md), which also outlines adding another one.
