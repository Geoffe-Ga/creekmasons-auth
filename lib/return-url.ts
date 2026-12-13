/**
 * Return-URL allowlisting for `/sign-in`, `/sign-up` and `/pricing`.
 *
 * A Workshop app sends people here with `?redirect_url=<where to come back to>`.
 * Clerk follows that value (and four related `*_redirect_url` parameters) after
 * sign-in, sign-up or checkout. To avoid an open redirect, a value is accepted only
 * when it is a path on this app or an absolute URL on an origin listed in
 * `WORKSHOP_RETURN_ORIGINS`. Everything else is dropped, so Clerk falls back to its
 * default destination (`/account`).
 *
 * Pure functions only: no Next.js or Clerk imports, so `node --test` can load this file.
 */

/** Query parameters that Clerk reads as a post-authentication destination. */
export const RETURN_URL_PARAMS = [
  "redirect_url",
  "sign_in_force_redirect_url",
  "sign_in_fallback_redirect_url",
  "sign_up_force_redirect_url",
  "sign_up_fallback_redirect_url",
] as const;

const MAX_RETURN_URL_LENGTH = 2048;
const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);
const PATH_BASE = "https://return-path.invalid";
// The only schemes an allowlisted origin can have (see `normalizeOrigin`).
const WEB_PROTOCOLS = new Set(["https:", "http:"]);
// Control characters and backslashes are never needed in a return URL and are
// how browsers get talked into treating `/\evil.example` as `//evil.example`.
const UNSAFE_CHARACTERS = /[\u0000-\u001f\u007f\\]/;

/**
 * Normalizes one configured origin. Accepts `https://host[:port]` (a trailing slash is
 * tolerated) and plain `http://` only for loopback hosts used in local development.
 * Returns `undefined` for anything else, including values with a path or credentials.
 */
export function normalizeOrigin(value: string): string | undefined {
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    return undefined;
  }
  const secure = url.protocol === "https:";
  const loopback = url.protocol === "http:" && LOOPBACK_HOSTS.has(url.hostname);
  if (!secure && !loopback) return undefined;
  if (url.username || url.password || url.pathname !== "/" || url.search || url.hash) {
    return undefined;
  }
  // Exact hosts only. Clerk reads its own allowlist as glob patterns (see
  // `clerkRedirectAllowlist`), so a `*` here would quietly allow many hosts there.
  if (url.hostname.includes("*")) return undefined;
  return url.origin;
}

/**
 * Parses `WORKSHOP_RETURN_ORIGINS`: origins separated by commas or whitespace.
 * Invalid entries are ignored (fail closed); an empty or missing value allows none.
 */
export function parseReturnOrigins(raw: string | undefined): string[] {
  if (!raw) return [];
  const origins = raw
    .split(/[\s,]+/)
    .filter(Boolean)
    .map(normalizeOrigin)
    .filter((origin): origin is string => origin !== undefined);
  return [...new Set(origins)];
}

/** An origin nothing is ever served from: `.invalid` is reserved (RFC 2606). */
const NO_ORIGIN = "https://no-return.invalid";

/**
 * The list for Clerk's own redirect check (`allowedRedirectOrigins`), which also
 * reads return parameters from the URL fragment, where the proxy never sees them.
 *
 * Clerk always allows the page's own origin. Given no list, or an empty one, it
 * allows every subdomain of the instance's root domain. So an empty allowlist is
 * passed as one origin that can never match.
 */
export function clerkRedirectAllowlist(allowedOrigins: readonly string[]): string[] {
  return allowedOrigins.length > 0 ? [...allowedOrigins] : [NO_ORIGIN];
}

/**
 * Returns a safe form of `value`, or `undefined` when it must not be followed.
 *
 * - A path on this app (`/account?x=1#y`) is returned as that path, normalized.
 * - An absolute `https:` URL (or `http:` on a loopback host) is returned only when
 *   its origin is in `allowedOrigins`.
 * - Protocol-relative URLs, backslashes, control characters, credentials and
 *   other schemes (`javascript:`, `data:`, `blob:`) are rejected.
 *
 * The checks run on the normalized form, because that is what is returned: the
 * parser removes dot segments, so `/.//evil.example` becomes `//evil.example`,
 * which a browser reads as another site. An absolute URL is refused for the same
 * path, whatever its origin.
 */
export function safeReturnUrl(
  value: string | undefined,
  allowedOrigins: readonly string[],
): string | undefined {
  if (!value || value.length > MAX_RETURN_URL_LENGTH || UNSAFE_CHARACTERS.test(value)) {
    return undefined;
  }

  if (value.startsWith("/")) {
    if (value.startsWith("//")) return undefined;
    const url = new URL(value, PATH_BASE);
    if (url.origin !== PATH_BASE || url.pathname.startsWith("//")) return undefined;
    return `${url.pathname}${url.search}${url.hash}`;
  }

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return undefined;
  }
  if (url.username || url.password) return undefined;
  // `blob:https://host/x` reports the origin of the URL inside it.
  if (!WEB_PROTOCOLS.has(url.protocol)) return undefined;
  // A client router that drops the origin of a same-site URL would be left
  // with `//evil.example/x`.
  if (url.pathname.startsWith("//")) return undefined;
  return allowedOrigins.includes(url.origin) ? url.href : undefined;
}

/**
 * Checks every Clerk return parameter in `params`.
 *
 * Returns `null` when the query is already safe. Otherwise returns the replacement
 * query string (without a leading `?`), in which unsafe or repeated return
 * parameters are removed and every other parameter is kept as it was.
 */
export function sanitizeReturnQuery(
  params: URLSearchParams,
  allowedOrigins: readonly string[],
): string | null {
  const next = new URLSearchParams(params);
  let changed = false;

  for (const key of RETURN_URL_PARAMS) {
    const values = params.getAll(key);
    if (values.length === 0) continue;
    const safe = values.length === 1 ? safeReturnUrl(values[0], allowedOrigins) : undefined;
    if (safe === values[0]) continue;
    // `set` keeps the parameter's position; `delete` drops every copy.
    if (safe === undefined) next.delete(key);
    else next.set(key, safe);
    changed = true;
  }

  return changed ? next.toString() : null;
}
