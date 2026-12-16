import { normalizeOrigin } from "./return-url.ts";

/** An origin nothing is ever served from: `.invalid` is reserved (RFC 2606). */
const NO_ORIGIN = "https://no-account-origin.invalid";

/**
 * This app's own public origin, from `WORKSHOP_ACCOUNT_ORIGIN`: one exact origin
 * (`https://host[:port]`, or plain `http://` on a loopback host for local development).
 *
 * It is configuration and is never read from the request. Behind the host's proxy
 * the app sees itself as `localhost`, and a request's headers are its sender's to
 * choose. Returns `undefined` when the value is missing or is not one exact origin.
 */
export function accountOrigin(): string | undefined {
  const raw = process.env.WORKSHOP_ACCOUNT_ORIGIN;
  return raw ? normalizeOrigin(raw) : undefined;
}

/**
 * The origins a session token may have been made for, for Clerk's
 * `authorizedParties`: this app's own origin and no other.
 *
 * Every Workshop app signs people in with the same Clerk instance, so a session
 * token made for any of them carries a valid signature. What tells them apart is
 * the `azp` claim, the origin of the page that asked Clerk for the token. Clerk
 * refuses a token whose `azp` is not in this list, and one with no `azp`.
 *
 * Clerk reads an empty list as "do not check". So with no origin configured the
 * list holds one origin that can never match, and no session is accepted.
 */
export function sessionAuthorizedParties(): string[] {
  return [accountOrigin() ?? NO_ORIGIN];
}
