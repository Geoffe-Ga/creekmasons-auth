# ADR 0002: Access the owner grants without payment

- Status: Proposed (2026-12-13). It waits on the owner's acceptance.
- Deciders: Geoff Gallinger (owner)
- Related: [ADR 0001](0001-workshop-membership-with-clerk-billing.md) (paid membership), Warmly's ADR-0021 (the same rule, in Warmly's API)

## Context

ADR 0001 gives each Workshop app one question to ask of a session token: does `fea` hold `u:<feature>`? Only a paid plan puts a feature there.

On 2026-12-13 the owner asked for two more things:

- an account of his own that opens every Workshop app without paying himself;
- a way to let beta testers use the apps without paying.

Three facts about the Production instance on that day, read from Clerk:

- Billing is off. There is no plan and no feature, so no account can pass the `fea` check at all.
- Billing in production takes payments only through the owner's own Stripe account. Connecting it is the owner's decision, and it has not been made.
- The instance has no users yet.

So free access cannot wait for Billing, and it must not depend on it.

## Options

### A. A grant in the person's public metadata, copied into the token (chosen)

The owner writes a list of apps in the person's Clerk **public metadata**:

```json
{ "workshop": { "grants": ["warmly"] } }
```

The instance's session token carries it as a custom claim, `"workshop": "{{user.public_metadata.workshop}}"`. Each app accepts a token that has the paid feature **or** a grant that names the app.

- Clerk's documentation says public metadata can be read by the browser and the backend and "can only be set on the backend": through the Backend API with the secret key, or in the Dashboard. A person cannot grant themselves anything.
- Apps keep checking one verified token, offline. There are no new network calls, secrets or tables.
- It works with Billing off.
- The grant is per person and per app. It is given and taken back in one place, for every app.

### B. Clerk Billing's complimentary price

Clerk Billing can give a person a plan at a $0 custom price. The feature then appears in `fea`, and apps need no change.

- It needs Billing on and a plan, and in production that needs the owner's Stripe account.
- It is given by hand, one subscription at a time, in the Dashboard's Billing pages or through the Backend API. Taking it away takes effect at the end of the billing period.
- Clerk marks Billing as experimental and says its pages change often.
- It becomes possible once Billing is on. It cannot be the first tool, because Billing is off.

### C. A list of free accounts in each app's configuration

Each app would hold a list of Clerk user IDs that skip the check.

- Every app keeps its own list. Adding a tester means changing and redeploying each app.
- Nothing shows the person, or the owner, what they were given.

### D. Ask Clerk about the person on every request

Each app's backend would call Clerk's Backend API to read the person's metadata.

- Every app would need the instance's secret key. Today no app but this one holds it.
- It adds a network call and a rate limit to every request, and a way for every app to fail when Clerk is slow.

## Decision

Use **option A**.

- The grant lives at `public_metadata.workshop.grants`: a list of feature keys from `lib/workshop-features.ts`, or `"*"` for every Workshop app, including ones added later. `"*"` is for the owner's own account.
- The Production instance's session token has the custom claim `workshop`, set to `{{user.public_metadata.workshop}}`. (It also has `email_verified`, which Warmly requires.)
- An app accepts a verified token when `fea` holds `u:<feature>` or when `workshop.grants` holds the feature key or `"*"`. The rules for reading the claim are written once, in `lib/workshop-grants.ts`:
  - `workshop` must be an object, `grants` a list and every item a string. Any other shape grants nothing.
  - Names are compared exactly. No patterns, no prefixes, no case folding.
  - A grant only adds. It never takes a paid membership away, and it passes no other check: the signature, issuer, `azp`, expiry and verified email are all still required.
- A feature key is never `*`.
- The account page shows what the owner gave, and says there is nothing to pay.
- Grants are given and removed in the Clerk Dashboard or with Clerk's Backend API. See [Granting access](../granting-access.md).

### What is not built

- **No admin role.** A grant opens exactly what a paid plan opens. It gives no way to see or change another person's account or records, in this app or in any Workshop app.
- **No page for granting.** The Clerk Dashboard already does it, behind the owner's own sign-in. A page here would be a second way to write to the one field every app trusts, and it would need the same care as a payment page. It can be added later if the Dashboard becomes a chore.

## Consequences

- **Every app needs both checks.** An app that checks only `fea` refuses people the owner let in. The onboarding guide makes the grant check part of joining.
- **A change takes about a minute.** A grant, or its removal, reaches an app at the person's next token. The Production instance's tokens live 60 seconds.
- **Who can grant.** Anyone who can sign in to the Clerk Dashboard for this application, and anything that holds the instance's secret key. Today that is the owner, and this app's server. Keep it that way: the key goes nowhere else.
- **The person can read their own grant.** Public metadata is visible to that person's browser. Put nothing there that they should not see.
- **Size.** Clerk recommends keeping custom claims under 1.2 KB, because the token travels in a cookie that browsers cap at 4 KB. A list of a few short names is far below that. Do not grow `workshop` into a general store.
- **Not for sale.** A grant is the owner's gift, by hand, and it lasts until the owner removes it. If free access should ever be automatic or end on its own (a trial, a discount for some months), use Billing's own tools for it once Billing is on.
- **Unverified on a live token.** The claim's shape was taken from Clerk's documentation and checked in code with tokens the tests sign. Nobody has yet read a `workshop` claim from a real Production token. The runbook lists that check.

## References

Read from Clerk's documentation source (`clerk/clerk-docs`, commit `1dac195`, 2026-12-11) on 2026-12-13:

- [User metadata](https://clerk.com/docs/guides/users/extending)
- [Customize your session token](https://clerk.com/docs/guides/sessions/customize-session-tokens)
- [Session tokens](https://clerk.com/docs/guides/sessions/session-tokens)
- [Free and complimentary access](https://clerk.com/docs/guides/billing/free-and-complimentary-access)
- [Custom plans and prices](https://clerk.com/docs/guides/billing/custom-plans)
