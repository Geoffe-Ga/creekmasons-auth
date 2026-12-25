# Granting access without payment

How the Workshop's owner lets an account use the apps without paying: his own account, and beta testers. The decision and its limits are in [ADR 0002](adr/0002-access-the-owner-grants.md).

## What a grant is

A list of apps in the person's Clerk **public metadata**:

```json
{ "workshop": { "grants": ["warmly"] } }
```

| `grants` | Meaning |
| --- | --- |
| `["warmly"]` | Warmly, free |
| `["warmly", "another-app"]` | Those two apps |
| `["*"]` | Every Workshop app, including ones added later. For the owner's own account. |
| `[]`, or no `workshop` at all | Nothing free. The person can still buy a membership. |

The names are the feature keys in `lib/workshop-features.ts`. Spell them exactly: a name that matches no app gives nothing, and nothing warns about it.

The list goes under `grants`. `{ "workshop": ["*"] }`, with the list directly under `workshop`, gives nothing: apps accept one shape only. The first grant on Production was written that way and had to be corrected.

A grant opens what a paid membership opens, and nothing more. It is not an admin role. Nobody can see another person's records in any app, with or without one.

## Before the first grant

All four must be true. The [production runbook](runbooks/production.md) records which are.

1. The Production instance's session token has the custom claim `"workshop": "{{user.public_metadata.workshop}}"`.
2. The app checks grants. An app that checks only the paid feature refuses a granted person. For Warmly that is the change described in its ADR-0021.
3. The account app is live at `https://auth.geoffe-gallinger.com`, so the person can sign up.
4. The person has signed up, with a verified email address. A grant is put on an account that exists.

## Give access

### In the Clerk Dashboard

1. Open the Clerk Dashboard and choose the application, then the **Production** instance. Check the instance twice: Development has its own, separate users.
2. Open **Users** and select the person.
3. Scroll to **User metadata**. Next to **Public**, select **Edit**.
4. Enter the JSON, keeping anything already there:

   ```json
   { "workshop": { "grants": ["warmly"] } }
   ```

5. Save.

Use **Public**. Private metadata never reaches the token. Unsafe metadata can be changed by the person's own browser, and no app reads a grant from it.

### With an agent that has the Clerk tools

Tell the agent who and what, for example: "Grant Warmly to the production account with this email address." The agent looks the person up in the Production instance, then updates their public metadata with:

```json
{ "workshop": { "grants": ["warmly"] } }
```

Each change asks for your approval before it runs. Two things the agent must know:

- A list is replaced whole, never merged. To add an app to someone who already has one, send the full new list.
- Other keys in the metadata are kept.

### With Clerk's Backend API

`PATCH https://api.clerk.com/v1/users/<user id>/metadata` with `{"public_metadata": {"workshop": {"grants": ["warmly"]}}}`, authorized with the instance's secret key. Only on a machine that already holds that key. Never paste the key into a chat, a ticket or a script in a repository.

## The owner's own account

1. Sign up at `https://auth.geoffe-gallinger.com/sign-up` on the Production instance. The Development account does not carry over: the two instances share no users.
2. Grant it `["*"]` by one of the ways above.
3. Wait a minute, then open `/account`. It should show an icon for each app and say they are a gift from the Workshop's owner.

This is an ordinary account with every app open. It cannot see other people's data, and it is not how you manage users: that is the Clerk Dashboard, under your Dashboard sign-in.

## A beta tester

1. Ask them to sign up at `https://auth.geoffe-gallinger.com/sign-up` and tell you the email address they used.
2. Find that account in the Production instance's **Users** and grant the apps they are testing.
3. Tell them to open the app. If they were already signed in, it lets them in within about a minute.

Clerk can also email an invitation that carries the grant, so that it is on the account from the moment they sign up. That works only through the Backend API (`POST /v1/invitations` with `public_metadata`); the Dashboard's Invitations page cannot add metadata. It has not been tried here.

## Take access back

Edit the same field. Remove the app from the list, or set `"grants": []`.

- Apps refuse the person at their next token: within about a minute.
- Their account stays. They can buy a membership like anyone else once it is on sale.
- What an app keeps for them is the app's business. Taking a grant back deletes nothing.

## Check it

- **The account page.** Signed in as that person, `/account` shows the app's icon, which opens it, and says it is "a gift from the Workshop's owner" with nothing to pay.
- **The token.** In the person's browser, the session token's payload has `"workshop": {"grants": [...]}`. Clerk's documentation says a claim whose value is missing comes out as `null`. Apps treat that, and anything else that is not a list of names, as no grant.
- **The app.** It lets them in.

## When membership goes on sale

Grants keep working exactly as before. A person who has both a paid plan and a grant is shown as paying, because that is the one with something to manage.

Clerk Billing has its own way to give a plan free: a complimentary $0 price on a subscription. It needs Billing on and Stripe connected, and taking it away takes effect at the end of the billing period. It can replace grants later, or run beside them. That is a decision for then.

## Who can grant

Anyone who can sign in to the Clerk Dashboard for this application, and anything that holds the Production instance's secret key. Keep both to the owner and this app's server. Every Workshop app trusts this one field.
