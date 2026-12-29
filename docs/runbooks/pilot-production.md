# Moving the Workshop MCP servers to Production sign-in

The eight Workshop MCP servers (the "goblins": Macro, Iron, Freedom, Gumption, Habit, Mood, Shoppin, Wavelength) were first run as a pilot against the Clerk **Development** instance, behind a staging copy of this app. This runbook moves them to the **Production** instance and to `auth.geoffe-gallinger.com`, and says how to go back.

Read [the production runbook](production.md) first: it says what runs where.

## State on 2026-12-16

**Moved, and not yet tried by a person.** On 2026-12-16 all eight goblins were switched to Production sign-in through `https://auth.geoffe-gallinger.com`. Each answers the machine check in step 5. Nobody has connected a client on Production yet (step 6).

A table like this goes out of date; the checks do not. Every step below ends with a check that needs no account, so run the check before trusting a row.

| Piece | State when this was written | Step |
| --- | --- | --- |
| Pilot code in this repository | Done. On `main` and deployed to the production account service on 2026-12-16. | 1 |
| Storage volume and pilot variables on the production account service | Done on 2026-12-16. One volume at `/data`. All sixteen client documents answer 200. The token check answers 401 to each product's own key with a token that cannot be real, and 404 to another product's key. | 2 |
| Clerk Production: the eight MCP server addresses | Done on 2026-12-16, all eight read back. | 3.1 |
| Clerk Production: the fifteen scopes | Done on 2026-12-16, by the owner. One was first saved as `workouts.write`, with a full stop, which is why Clerk refused Iron's clients and Claude's until he corrected it ([Iron's scope names](#irons-scope-names)). | 3.2 |
| Clerk Production: the seventeen clients | Done on 2026-12-16: the script reported all seventeen `ready`. | 3.3 |
| Clerk Production: registered clients only | The owner's step. Off. | 3.4 |
| Gateway change in the six newer goblins | Done on 2026-12-16. Merged in all six repositories and deployed to each service, by hand and one at a time: a merge does not deploy a goblin (see step 4). | 4 |
| Each goblin's three variables | Done on 2026-12-16, one goblin at a time, Macro and Iron first, each checked before the next. All eight answer 401 to a token that cannot be real, and each one's metadata names `https://clerk.geoffe-gallinger.com` and nothing else. What the variables held before is in [Going back](#going-back). | 5 |
| A person trying it | Not done. | 6 |

## How a request is checked

Knowing the path makes every step below obvious.

1. A client (Claude, OpenClaw, or a local connector) asks a goblin for its tools at `https://geoffe-gallinger.com/workshop/<product>-goblin/mcp`.
2. The goblin answers 401 and points at its metadata, which names the Clerk instance that issues tokens (`CLERK_ISSUER`).
3. The client sends the person to Clerk. They sign in, agree, and the client gets an opaque access token (`oat_…`) whose audience is that goblin's address.
4. The client calls the goblin with the token. **The goblin cannot read the token.** It sends it to this app: `POST /api/internal/pilot/<product>/authorize`, with the product's service key.
5. This app asks Clerk whether the token is real, checks its audience and client, and checks that the person holds an invitation that has not been taken back. It answers with an account ID and the scopes.
6. The goblin runs the tool in that account's own data.

So whichever copy of this app a goblin calls decides which Clerk instance it uses. Moving a goblin is three variables on its service: the issuer it advertises, the address of this app, and the service key they share.

## What has to be true

In this order. Each step can be checked before the next.

### 1. The pilot code is on `main`

It lives only on the staging branch today. Merged, it does nothing until its variables are set: a product whose settings are missing or wrong does not exist (`pilotConfig`, `lib/pilot-config.ts`).

### 2. The production account service has a volume and the pilot variables

Invitations and connections are kept in one SQLite file, so the service needs a volume and exactly one replica. A service with a volume stops for a few seconds on each deploy, because the old copy must let go of the volume first. Sign-in to Workshop apps does not pass through this app, so that gap only affects the account pages and the goblins.

Mount the volume at `/data`. Then set:

| Variable | Value |
| --- | --- |
| `PILOT_CLERK_ENVIRONMENT` | `production` |
| `PILOT_PRODUCTION_STATE_PATH` | `/data/pilot-production.sqlite3` |
| `PILOT_CLERK_ISSUER` | `https://clerk.geoffe-gallinger.com` |
| `PILOT_OWNER_SUBJECT` | The owner's **Production** user ID (`user_…`). Only this account can issue and take back invitations. |
| `PILOT_RECIPIENT_KEY` | A new random secret, at least 32 characters. Never the staging one. |
| `PILOT_<PRODUCT>_RESOURCE_URL` | `https://geoffe-gallinger.com/workshop/<product>-goblin/mcp` |
| `PILOT_<PRODUCT>_CLIENT_ID` | `https://auth.geoffe-gallinger.com/oauth/clients/<product>-openclaw.json` |
| `CREEKMASONS_<PRODUCT>_SERVICE_KEY` | A new random secret for each product, at least 32 characters, different from every other. |

`<PRODUCT>` is the product in capitals: `MACRO`, `IRON`, `FREEDOM`, `GUMPTION`, `HABIT`, `MOOD`, `SHOPPIN`, `WAVELENGTH`. Do not set `PILOT_STATE_PATH` here: production mode refuses to start a product if the two paths are the same, so that a live instance can never open staging's invitations.

Generate each secret where it is used (`openssl rand -hex 32`) and never print or paste one into a chat, an issue or a log. The same service key goes on the matching goblin in step 5. The two services are in different Railway projects, so a variable reference cannot carry it: it is set as a value on both sides.

**Check:** `https://auth.geoffe-gallinger.com/oauth/clients/macro-openclaw.json` answers 200 with a JSON document, and the same for each product. A 404 means that product's settings are wrong.

**Check the volume by itself.** Nothing above proves the file is on the volume. If no volume is mounted at `/data`, the app makes a `/data` folder on the container's own disk and everything works until the next deploy. Then every invitation is gone, and each person is given a new account ID, so their goblin data looks empty. So: read the service's volumes from Railway and see one mounted at `/data` for this service and environment (done on 2026-12-16: one volume, `/data`). The proof no machine can give is in step 6: an invitation that is still there after a redeploy.

### 3. Clerk Production knows the goblins

Four things, and the order matters because Clerk fetches each client document when it is registered.

1. **The eight MCP server addresses.** An agent with the Clerk tools can do this (`configure_mcp_server`, one call per address). The first one also switches on the audience claim and client registration by metadata document, and sets the refresh token grace period to 30 seconds.
2. **The fifteen scopes.** The owner, in the Dashboard. See [the owner's steps](#the-owners-steps-in-the-clerk-dashboard). Spell them exactly: [Iron's scope names](#irons-scope-names) is what a slip costs.
3. **The thirty-three clients.** Each product has four (`-openclaw.json`, `-local.json`, `-web.json` and `-widgets.json` under `/oauth/clients/`; the last two are for the dashboard page and the iPhone widgets, and get only the scope that reads), and Claude has one (`https://claude.ai/oauth/mcp-oauth-client-metadata`), which gets every product's scopes. `scripts/workshop-clients.mjs` registers them and gives each its scopes. Run it **on the production account service**, so that it uses the key the service already holds and nobody handles that key:

   ```sh
   node scripts/workshop-clients.mjs --production          # report only
   node scripts/workshop-clients.mjs --production --apply  # register, then report
   ```

   It prints each client's address and its state: `ready`, `registration pending`, `scopes pending` or `metadata pending`. It prints no key in any normal run. Review found one case where it would: a Clerk secret key with a line break in the middle makes the platform's own error quote it. Such a key cannot sign anyone in either, so run the script only on a service where sign-in works. Without `--production` it refuses to read or change a Production instance.

   There is no shell on the service, so on 2026-12-16 it was run as a one-time pre-deploy command: set the service's pre-deploy command to `node scripts/workshop-clients.mjs --production --apply || true`, redeploy, read the lines it printed in that deployment's log, then set the pre-deploy command back to nothing. The `|| true` matters: the script exits with an error until every client is `ready`, and a failed pre-deploy command stops the deploy. The earlier deployment keeps serving the client documents while it runs, which Clerk needs. Remove the command afterwards whatever happened, or it runs on every deploy. The scopes come first because a client is registered together with its scopes; if Clerk refuses one, the script says so for that client and goes on to the next.

   **Adding the eight dashboard clients** (written 2026-12-23, not yet run). Clerk reads each client's document from the service that is live, so the documents must be live first:

   1. Merge the change that adds `-web.json` and let the account service deploy it.
   2. Check that `https://auth.geoffe-gallinger.com/oauth/clients/macro-web.json` answers 200.
   3. Only then set the pre-deploy command above and redeploy. A run in the same deploy as step 1 finds eight missing documents.
   4. The log should show all twenty-five clients `ready`. Clear the pre-deploy command.

   **Adding the eight widget clients** goes the same way, with `macro-widgets.json` in step 2 and thirty-three clients in step 4. Its redirect address is an app's own scheme, which Clerk's documentation says nothing about, so sign in to one goblin from the app before counting on the rest.

   **Adding App Goblin's drain board** (written 2026-12-28, not yet run). In this order:

   1. The owner adds three scopes on Production: `drain:read`, `drain:write` and `drain:repos`, each with its line from [what people read](../oauth-scope-text.md).
   2. Set `PILOT_DRAIN_RESOURCE_URL`, `PILOT_DRAIN_CLIENT_ID` and `CREEKMASONS_DRAIN_SERVICE_KEY` on this service **before** the merge. The client script stops at the first product without its settings, so from the merge on it needs them. Until they are set, the account page simply doesn't show the board.
   3. Merge, and check that `https://auth.geoffe-gallinger.com/oauth/clients/drain-web.json` answers 200 with `drain:read drain:repos` and the redirect address `/workshop/app-goblin/dashboard/`.
   4. Add the server address in Clerk (`configure_mcp_server`), then run the client script as above. The log should show all thirty-seven clients `ready`.
   5. Only when `drain-web.json` is `ready`, let the owner issue themselves one invitation, redeem it and sign in on the page. The scopes of a page's first sign-in are its limit for as long as the invitation stands, so signing in before step 4 would leave a page that can never add a repo. The board is offered to the owner alone for now.

   The drain service itself runs beside the goblins in `creekmasons-pilot`, so its `CREEKMASONS_PRIVATE_ORIGIN` is `https://auth.geoffe-gallinger.com`, not the staging copy in that project.

   `drain:repos` is the one scope that only a page has: it chooses which repos are on the board. `pageScopes` in `lib/pilot-config.ts` gives it to `drain-web.json` alone, and the token check takes it from every other client, whatever the token says.
4. **Only registered clients are let in.** The owner, in the Dashboard.

Until the last switch is on, a client Clerk has never heard of could still be issued a token. This app would refuse it (it accepts five client IDs for each product, counting Claude's and nothing else), so the switch is a second lock and not the only one.

**Check:** `https://auth.geoffe-gallinger.com/connect/openclaw/<product>` says under "Addresses to expect" that sign-in uses Clerk Production, and shows the connection steps, and `/connect/claude/<product>` shows them too. Either page says in words what is missing when a client is not registered, not allowed, or lacks a scope. Both pages are public and show nothing private.

### 4. The six newer goblins can call an address outside their own Railway project

Macro and Iron already read this app's address from `CREEKMASONS_PRIVATE_ORIGIN`. The other six had one private address written into `gateway.py`. The change makes them read the same variable, call an HTTPS address with the certificate verified, and refuse plain HTTP anywhere but Railway's private network (the token and the service key travel on that connection).

Four of them (Freedom, Gumption, Mood, Shoppin) are built on Node's slim image, which contains no CA certificates. Without `ca-certificates` in the image every HTTPS call fails verification and every request is answered 503, while the health check stays green. The change adds the package. Habit and Wavelength are built on Python's image, which has them.

Merged with the variable unset, a goblin behaves exactly as before.

The change to `gateway.py`, which is the same in all six (Wavelength's copy has type hints):

```python
from urllib.parse import urlsplit

# The account service that checks every token. The token and the service key
# travel on this connection, so plain HTTP is accepted only for a service on
# Railway's private network; any other address must be HTTPS.
ACCOUNT_SERVICE = os.getenv(
    "CREEKMASONS_PRIVATE_ORIGIN", "http://creekmasons-auth.railway.internal:8080"
)
if (
    len(KEY) < 32
    or not re.fullmatch(r"https://[a-zA-Z0-9.-]+", ISSUER)
    or not re.fullmatch(
        r"https://[a-zA-Z0-9.-]+(:[0-9]{1,5})?"
        r"|http://[a-zA-Z0-9-]+\.railway\.internal(:[0-9]{1,5})?",
        ACCOUNT_SERVICE,
    )
):
    raise RuntimeError("Workshop service authentication configuration is missing")
ACCOUNT = urlsplit(ACCOUNT_SERVICE)
ACCOUNT_PORT = ACCOUNT.port  # Reading it here refuses a port that cannot exist.
```

and, in `authorize`, in place of the fixed `http.client.HTTPConnection("creekmasons-auth.railway.internal", 8080, timeout=8)`:

```python
    connect = (
        http.client.HTTPSConnection
        if ACCOUNT.scheme == "https"
        else http.client.HTTPConnection
    )
    client = connect(ACCOUNT.hostname, ACCOUNT_PORT, timeout=8)
```

In the four Node images the `apt-get install` line gains `ca-certificates`. Each repository's `tests/test_workshop_transport.py` gains tests that the default is the private address, that an HTTPS address is called over TLS on the port given, and that any other plain-HTTP address, a path, a query, a user name or an impossible port stops the gateway at start.

How it was checked: each gateway was run against a local TLS server. With a certificate it did not trust, it answered 503 and the server saw no request. With a trusted one, the token and the key arrived at the right path. That the slim Node image holds no CA certificates was checked by running the image. Railway built the four changed Node images on 2026-12-16 and each build log shows `ca-certificates` being installed. No goblin has made a real HTTPS call to this app yet, because the variable is unset: **the 401-or-503 check in step 5 is the first real test of that**.

**Merging does not deploy a goblin.** The services in the `creekmasons-pilot` project have no deployment trigger, so a merge to `main` changes nothing that is running (Macro and Iron are deployed from their `codex/<product>-pilot-staging` branches the same way). Deploy the merged commit yourself, from the service's page in Railway or with the API's `serviceInstanceDeployV2` and the commit's full SHA, one goblin at a time. Then run the check in step 5: with the three variables unchanged it answers 401 and the metadata still names the Development issuer. On 2026-12-16 all six did.

Shoppin's pull request also moved `dependency-cruiser` from 17 to 18. Its dependency audit had begun failing on `main`, on an advisory for a version of `semver` that release 17 pins, and no pull request there could pass until that was fixed.

### 5. Each goblin gets three variables

Set these on the goblin's service in the `creekmasons-pilot` Railway project. One goblin at a time: the others keep working on staging.

**Changing a variable deploys the newest commit on the service's branch**, not the commit the service was running. So before changing one, compare the head of that branch with the running commit, and read what lies between them. On 2026-12-16 seven of the eight were already on their branch's head. Macro was one commit behind `codex/macro-pilot-staging` and moved from `b13e152` to `84ac073`, which adds ingress configuration, notes and tests and changes none of Macro's own code.

| Goblin | Issuer | Address of this app | Service key |
| --- | --- | --- | --- |
| Macro | `CLERK_ISSUER` | `CREEKMASONS_PRIVATE_ORIGIN` | `CREEKMASONS_MACRO_SERVICE_KEY` |
| Iron | `CLERK_ISSUER` | `CREEKMASONS_PRIVATE_ORIGIN` | `CREEKMASONS_IRON_SERVICE_KEY` |
| The other six | `CLERK_ISSUER` | `CREEKMASONS_PRIVATE_ORIGIN` | `WORKSHOP_SERVICE_KEY` |

- Issuer: `https://clerk.geoffe-gallinger.com`
- Address of this app: `https://auth.geoffe-gallinger.com`
- Service key: the value set for that product in step 2.

**Before changing a service, write down what its three variables hold now.** On staging the issuer and the key are references to the staging account service (for example `${{creekmasons-auth.PILOT_CLERK_ISSUER}}`), which are not secrets and are what going back needs.

**Check, with no account needed:** send the goblin a token that cannot be real.

```sh
curl -s -o /dev/null -w '%{http_code}\n' -X POST \
  -H 'Authorization: Bearer oat_not_a_real_token' -H 'Content-Type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}' \
  https://geoffe-gallinger.com/workshop/<product>-goblin/mcp
```

- **401** means the goblin reached this app over HTTPS, the service key matched, and Clerk refused the token. A secret key that Clerk refuses would look the same, so this counts only together with step 3's check: the setup page reads Clerk with the same key, and says "could not check" when that fails.
- **503** means the goblin could not get an answer: wrong address, wrong service key (this app answers 404 to a key it does not know), or no CA certificates in the image.

Then read `https://geoffe-gallinger.com/.well-known/oauth-protected-resource/workshop/<product>-goblin/mcp`: `authorization_servers` must hold `https://clerk.geoffe-gallinger.com` and nothing else.

### 6. A person tries it

No machine can do this part. As the owner, on Production:

1. Open `https://auth.geoffe-gallinger.com/account/pilot`, issue an invitation for a product to your own address, and redeem it.
2. Connect a client (the page gives the settings), sign in when Clerk asks, and agree.
3. List the goblin's tools and call one.

Do **not** finish by taking your own invitation back, unless it is for a product and a client you will never use from that account again: see the first rule below. To see a refusal, take back an invitation issued to a second account kept for testing.

Until someone has done this, say that it has not been done.

#### Two rules of the invitation store to know first

Both are in `lib/pilot-store.ts`, both are held by its tests, and both were in the pilot before the move. They refuse more than a person would expect, and nothing in the app undoes them.

1. **Taking an invitation back locks that client out of that product for that account, for good.** A new invitation to the same person can be redeemed, but the client they used before (hosted Claude, say) is still refused for that product. A client they had not used still works. This covers the dashboard page and the iPhone widgets too, and neither has a second client to turn to. For a lost iPhone, signing out in the app is not possible, so taking the invitation back is what this app offers; it cuts off every client of that product. The reason is that this app cannot cancel a refresh token Clerk has issued, so it stops trusting the client that holds one. The only way back is a different account, or editing the SQLite file by hand, which nothing here does.
2. **An OpenClaw or local connection is accepted with the first access token it presents, and no other.** When that token runs out and the client signs in again, the new token is refused, and a new invitation does not help (rule 1). Hosted Claude is the exception: it renews its own tokens and keeps working, limited to the scopes agreed the first time. The dashboard page and the iPhone widgets are the other exceptions: the page forgets its tokens and signs in again on each visit, the widgets renew theirs, and both only ever get the scope that reads. How long a Clerk access token lasts was not measured when this was written.

Smaller things, also true before the move:

- There is no list of invitations. An invitation's ID is shown once, when it is issued, and is the only way to take it back. Keep it.
- No email is sent. The owner passes the code on. An unredeemed code lasts 24 hours; a redeemed invitation does not expire.
- Hosted Claude keeps the permissions agreed at its first connection. Read-only first means read-only for as long as the invitation stands.
- A client connected before the invitation was redeemed is refused until it gets a new token.
- The time zone belongs to the account, not the product: redeeming any later invitation replaces it.

### 7. The links

Anything that sent people to `creekmasons-auth-staging.up.railway.app/account/pilot` now sends them to `https://auth.geoffe-gallinger.com/account/pilot`. The personal site is one such place.

## The owner's steps in the Clerk Dashboard

Open the Clerk Dashboard, choose the application, then the **Production** instance. Check the instance twice: Development looks the same and already has all of this.

1. **Create the scopes.** Under **OAuth applications → Scopes**, add these fifteen keys, spelled exactly:

   ```text
   nutrition:read   nutrition:write
   workouts:read    workouts:write
   freedom:read     freedom:write
   gumption:read    gumption:write
   habit:read       habit:write
   mood:read        mood:write
   shoppin:read     shoppin:write
   wavelength:read
   ```

   Macro uses the `nutrition` pair and Iron the `workouts` pair, with an s. Wavelength has no write scope. A key cannot be checked from outside the Dashboard, so read each one back after saving it. The description to give each one is in [what people read when they approve a goblin](../oauth-scope-text.md).

2. **Say when that is done**, so the clients can be registered (step 3.3 above). If you would rather do that by hand: **OAuth applications → Add application → Pre-register CIMD client**, once for each of the thirty-three addresses, giving each its product's scopes (the `-web.json` and `-widgets.json` ones only the scope that reads) and Claude's all fifteen, and check that each says its metadata was fetched.

3. **Let in registered clients only.** In the OAuth applications settings, restrict client registration by metadata document to pre-registered clients, and block clients that are allowed implicitly. Development has both on; make Production match. (These are the settings Clerk's tools report as `client_id_metadata_documents_only_allow_pre_registered_clients` and `client_id_metadata_documents_block_implicitly_allowed_clients`. The Dashboard's wording was not visible when this was written.)

Leave dynamic client registration off, and leave Google, Discord and Facebook sign-in off until each has its own credentials.

## Iron's scope names

Iron's scopes are `workouts:read` and `workouts:write`, on both Clerk instances.

**What went wrong on 2026-12-16.** The owner made fifteen scopes by hand on Production, and one was saved as `workouts.write`, with a full stop where the colon belongs. Clerk then accepted every client except Iron's two and Claude's, and said only that their scopes were invalid. He thought he had typed `workout`, without the s, and could not open the Dashboard again that day, so the names were changed here to `workout:read` and `workout:write` and the client script was run again. Clerk refused those as well, and the change was undone within the hour. Iron itself was never changed. When he could read the list he found the full stop, corrected it, and the next run reported all seventeen clients `ready`.

**What cannot be checked from outside.** No tool reads the list of scopes an instance holds. Clerk's public discovery document lists only its built-in scopes. Its sign-in start (`/oauth/authorize`) answers `invalid_scope` for a scope a client may not ask for, and it gave that answer for scopes known to exist as well as for made-up ones, so a refusal there shows nothing. The one test is to register a client that asks for the names: Clerk answers `form_param_value_invalid (scopes)` if it does not hold one of them, and does not say which. So a wrong guess costs a change, a deploy, a run and an undo. Read the list in the Dashboard instead.

**If the names ever do change, they are in two places and both must agree.**

- This app: `pilotProducts.iron.scopes` in `lib/pilot-config.ts`. The client documents, the scopes each client is registered with, the setup pages and the answer a goblin gets all come from there.
- Iron: `WorkoutScope` in `gym_tracker/tracer_auth.py`, on the branch its service deploys, `codex/iron-pilot-staging`, which is not that repository's `main`. Iron reads this app's answer strictly, so an Iron on one pair of names refuses every answer from an account service on the other. The two would have to be deployed in one step, and both Clerk instances would need the new names.

## What happens to people who signed up on staging

- Their Development account is not a Production account. They sign up again on Production.
- Their invitation does not carry over. Invitations are kept per deployment, and production mode will not open staging's file. The owner issues a new one.
- Their client has to connect again, because the goblin now names a different Clerk instance.
- **Their goblin data starts empty.** A goblin files data under the account ID this app gives out, and the production store gives out new ones. Nothing is deleted: the old data stays on the goblin's volume under the old ID, and the staging account service still knows which ID was whose.

On 2026-12-13 the Development instance had one user, the owner.

Carrying one person's data across is possible in principle (give their new Production account the old account ID before they first connect) but nothing does it and it has never been tried. Do not delete the staging account service or its volume while anyone might want their old data: it is the only record of which ID belonged to whom.

## The note Habit Goblin carries to Adepthood

When a token check for `habit` succeeds, the answer also holds `assertion`: a note, signed by this app, that names the person to Adepthood by their Clerk user ID. It lasts one minute and says exactly what the same answer grants. Adepthood checks it and decides for itself what the person has allowed. No other goblin gets one. The code is `lib/workshop-assertion.ts`.

**It needs no new variable.** `iss` is `WORKSHOP_ACCOUNT_ORIGIN` and `idp` is `PILOT_CLERK_ISSUER`. If a note cannot be signed, Habit still gets its grant, its own list keeps working, and the log says "A Habit grant was answered without its Workshop note."

**Where the key lives.** In the pilot store on the volume (`assertion_keys`, one row), made the first time a note or the key address is asked for. Nobody handles it and no variable holds it. Anyone who can read that file can sign notes, so treat a copy of the volume as a secret.

**Check:** `https://auth.geoffe-gallinger.com/.well-known/workshop-assertion-keys.json` answers 200 without sign-in, with one key that has a `kid` and no `d`. A 404 means that Habit's settings are wrong, and a 503 that the store could not be read. It may be cached for five minutes.

**To rotate the key,** delete it, and the next request makes another. Volumes are not mounted while a pre-deploy command runs, so this has to run in the service itself (written 2026-12-28, tried on a local file and not yet on the service):

1. Set the service's start command to the line below and deploy.

   ```sh
   node -e 'new (require("node:sqlite").DatabaseSync)(process.env.PILOT_PRODUCTION_STATE_PATH).exec("DELETE FROM assertion_keys")' && npm start
   ```

2. Check that the key address shows a new `kid`.
3. Put the start command back to what it was and deploy again, or every restart makes a new key.

The old key stops being published at once, but a cached copy can be believed until it runs out. Notes can be refused for the same few minutes, until Adepthood reads the new key. Goblins' own data and connections are not touched.

**If the volume is lost,** so is the key. A new one is made on the next request and Adepthood picks it up from the same address, with nothing to do by hand. The invitations are the real loss (step 2).

## Going back

One goblin at a time, and only its three variables:

1. Put back what they held before step 5. None of these is a secret: each is an address or a reference to the staging account service, which is the service named `creekmasons-auth` in the `creekmasons-pilot` project.

   | Goblin | `CLERK_ISSUER` | `CREEKMASONS_PRIVATE_ORIGIN` | Service key variable |
   | --- | --- | --- | --- |
   | Macro | `https://meet-spaniel-4689.clerk.accounts.dev` | `http://creekmasons-auth.railway.internal:8080` | `CREEKMASONS_MACRO_SERVICE_KEY` = `${{creekmasons-auth.CREEKMASONS_MACRO_SERVICE_KEY}}` |
   | Iron | the same as Macro | the same as Macro | `CREEKMASONS_IRON_SERVICE_KEY` = `${{creekmasons-auth.CREEKMASONS_IRON_SERVICE_KEY}}` |
   | The other six | `${{creekmasons-auth.PILOT_CLERK_ISSUER}}` | not set: remove it | `WORKSHOP_SERVICE_KEY` = `${{creekmasons-auth.CREEKMASONS_<PRODUCT>_SERVICE_KEY}}` |

   These were read from the services on 2026-12-16, before any goblin was moved.
2. The service deploys again and uses staging, with the data and connections it had there.

Nothing else needs undoing for a goblin to work on staging again. The registrations on Clerk Production and the variables on the production account service can stay: they do nothing for a goblin that does not call them.

## Adding another MCP server later

An outline, not a recipe: check each point against the code before relying on it.

1. Add the product to `pilotProducts` in `lib/pilot-config.ts`: its name, its scopes, and a local callback port no other product uses. Nothing else in this app names products.
2. Its address must be `https://geoffe-gallinger.com/workshop/<product>-goblin/mcp`: `pilotConfig` accepts no other shape. The personal site routes that path to the ingress service, which needs to know the product too. Both are outside this repository.
3. The server serves its protected-resource metadata, answers a request with no token with 401 and a `WWW-Authenticate` header, and sends every token to `POST /api/internal/pilot/<product>/authorize` on this app with the `X-Creekmasons-Service-Key` header. Anything but 200 is a refusal. It keeps each account's data under the `account_id` in the answer and allows only the scopes in the answer. The `gateway.py` the six newer goblins share does all of this.
4. Then the same steps as above for one product: its three variables here, its address, scopes and four clients on Clerk (plus its scopes on Claude's client), and its three variables on the server.

## Gaps found in review

An independent review on 2026-12-16 found nothing that blocked putting the pilot on `main`, and six things. The most serious is fixed, and the other five are not.

**Fixed: this app accepted a session token made for any other Workshop app.** `proxy.ts` named no authorized parties, although [the onboarding guide](../onboarding-an-app.md) tells every other app to. With the pilot on, the owner's session token, if it leaked from another app's backend within its 60 seconds, could issue an invitation. The proxy now accepts a session only if Clerk made it for a page on this app's own origin, which it reads from `WORKSHOP_ACCOUNT_ORIGIN` ([the production runbook](production.md#variables-on-the-production-service)). `tests/proxy-session.test.mjs` runs Clerk's own middleware against a session made for this app, for another app and for none. A person still has to sign in after the setting changes, because a wrong value refuses everyone.

Not fixed, most serious first:

1. **Both rules of the invitation store** in step 6, and that the install prompt still offers OpenClaw and local connections, which last for one token.
2. **Nothing limits how often this app asks Clerk.** Each goblin call with the right service key, and each well-formed attempt to redeem a code, is one request to Clerk's Backend API. If Clerk starts refusing for rate, every goblin call fails with 503 while that lasts.
3. **The token check and the three invitation actions have no tests, and the repository has no CI.** The proxy's session check has tests since the fix above; nothing runs them but a person.
4. **Production mode tells the staging file from its own by comparing two strings**, so `/data//x` and `/data/x` count as different. Two other things still hold: accounts are kept per issuer, and an unredeemed staging invitation matches only under staging's recipient key.
5. **The script and the secret key**, as said in step 3.

## What an agent may do here

- Read anything.
- Change a goblin's variables, this service's variables or volume, or anything on Clerk Production **only when the owner has asked for that change**. A volume costs money, however little: that needs its own yes.
- Never see, print, copy or store a Clerk secret key, a service key or the recipient key. Generate keys inside the command that sets them.
- Never change the Development instance or the staging account service: going back depends on them.
- Never say a person tried the sign-in unless a person did.
