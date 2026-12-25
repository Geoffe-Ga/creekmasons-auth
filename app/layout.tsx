import { ClerkProvider } from "@clerk/nextjs";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { clerkAppearance } from "@/lib/clerk-appearance";
import { hasClerkConfiguration } from "@/lib/clerk-config";
import { clerkAllowedRedirectOrigins } from "@/lib/return-guard";
import "@fontsource/courier-prime/latin-400.css";
import "@fontsource/courier-prime/latin-700.css";
import "@fontsource-variable/literata/standard.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "Creekmasons Account",
  description: "Sign in to your Creekmasons account.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  const content = (
    <div className="shell">
      <header className="site-header">
        {/* The account belongs to the Workshop, though it is served from a subdomain of its own. */}
        <nav className="path-bar" aria-label="Breadcrumb">
          <a href="https://geoffe-gallinger.com/">geoffe-gallinger</a>
          <span aria-hidden="true"> / </span><a href="https://geoffe-gallinger.com/workshop/">workshop</a>
          <span aria-hidden="true"> / </span><Link href="/account">account</Link>
        </nav>
      </header>
      <main>{children}</main>
    </div>
  );

  return (
    <html lang="en">
      <body>
        {hasClerkConfiguration() ? (
          <ClerkProvider
            appearance={clerkAppearance}
            signInUrl="/sign-in"
            signUpUrl="/sign-up"
            signInFallbackRedirectUrl="/account"
            signUpFallbackRedirectUrl="/account"
            allowedRedirectOrigins={clerkAllowedRedirectOrigins()}
          >
            {content}
          </ClerkProvider>
        ) : content}
      </body>
    </html>
  );
}
