import { NextResponse, type NextRequest } from "next/server";
import {
  clerkRedirectAllowlist,
  normalizeOrigin,
  parseReturnOrigins,
  sanitizeReturnQuery,
} from "@/lib/return-url";

const GUARDED_PATH = /^\/(?:sign-in|sign-up|pricing)(?:\/|$)/;

/**
 * Origins that `/sign-in`, `/sign-up` and `/pricing` may send someone back to:
 * this app's own origin plus `WORKSHOP_RETURN_ORIGINS`.
 */
export function workshopReturnOrigins(selfOrigin?: string): string[] {
  const own = selfOrigin ? normalizeOrigin(selfOrigin) : undefined;
  const configured = parseReturnOrigins(process.env.WORKSHOP_RETURN_ORIGINS);
  return own ? [...new Set([own, ...configured])] : configured;
}

/**
 * The same origins for `<ClerkProvider allowedRedirectOrigins>`, so Clerk's own
 * check agrees with the proxy's. This app's origin is not needed: Clerk always
 * allows the origin of the page it runs on.
 */
export function clerkAllowedRedirectOrigins(): string[] {
  return clerkRedirectAllowlist(workshopReturnOrigins());
}

/**
 * Proxy step: on the guarded routes, redirect to the same URL with any
 * non-allowlisted Clerk return parameter removed. Returns `undefined` when the
 * request is already safe or the route is not guarded.
 */
export function returnUrlGuard(request: NextRequest): NextResponse | undefined {
  const { nextUrl } = request;
  if (!GUARDED_PATH.test(nextUrl.pathname)) return undefined;

  const query = sanitizeReturnQuery(nextUrl.searchParams, workshopReturnOrigins(nextUrl.origin));
  if (query === null) return undefined;

  const safe = nextUrl.clone();
  safe.search = query;
  return NextResponse.redirect(safe, { headers: { "Cache-Control": "no-store" } });
}
