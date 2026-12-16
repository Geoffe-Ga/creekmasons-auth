import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";
import { NextResponse, type NextFetchEvent, type NextRequest } from "next/server";
import { accountOrigin, sessionAuthorizedParties } from "./lib/account-origin";
import { hasClerkConfiguration } from "./lib/clerk-config";
import { returnUrlGuard } from "./lib/return-guard";

const isAccountRoute = createRouteMatcher(["/account(.*)"]);
const isClerkRoute = createRouteMatcher(["/account(.*)", "/sign-in(.*)", "/sign-up(.*)"]);

const authenticate = clerkMiddleware(
  async (auth, request) => {
    if (isAccountRoute(request)) {
      await auth.protect();
    }
  },
  // Read on each request: the setting is the running service's, not the build's.
  () => ({
    signInUrl: "/sign-in",
    signUpUrl: "/sign-up",
    // A session counts here only if Clerk made it for a page of this app. Every
    // Workshop app's session token is signed by the same instance, and each app
    // sends its own to its own backend, so without this one of those works here.
    authorizedParties: sessionAuthorizedParties(),
  }),
);

function unavailable(message: string) {
  return new NextResponse(message, {
    status: 503,
    headers: { "Cache-Control": "no-store" },
  });
}

export default function proxy(request: NextRequest, event: NextFetchEvent) {
  const unsafeReturn = returnUrlGuard(request);
  if (unsafeReturn) return unsafeReturn;

  if (hasClerkConfiguration()) {
    // With no origin of its own to check a session against, this app accepts
    // none. Sending someone who is signed in to sign in again would only loop,
    // so the account pages say they are unavailable. Signing in is still served:
    // the other Workshop apps send people here for it.
    if (isAccountRoute(request) && !accountOrigin()) {
      return unavailable("Creekmasons account pages are unavailable.");
    }
    return authenticate(request, event);
  }

  if (isClerkRoute(request)) {
    return unavailable("Creekmasons sign-in is unavailable.");
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/", "/account/:path*", "/sign-in/:path*", "/sign-up/:path*", "/pricing"],
};
