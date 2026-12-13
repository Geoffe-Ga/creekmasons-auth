import { ClerkProvider } from "@clerk/nextjs";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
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
        <p className="path-bar">
          <a href="https://geoffe-gallinger.com/">geoffe-gallinger</a>
          <span aria-hidden="true"> / </span><Link href="/">account</Link>
        </p>
        <nav aria-label="Account navigation">
          <a href="https://geoffe-gallinger.com/workshop/">Workshop</a>
          <Link href="/account">Your account</Link>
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
            appearance={{
              variables: {
                colorPrimary: "var(--accent)",
                colorPrimaryForeground: "var(--surface)",
                colorBackground: "var(--surface)",
                colorForeground: "var(--fg)",
                colorNeutral: "var(--fg)",
                colorMuted: "var(--sunken)",
                colorMutedForeground: "var(--muted)",
                colorInput: "var(--surface)",
                colorInputForeground: "var(--fg)",
                colorBorder: "var(--line)",
                colorRing: "var(--accent)",
                borderRadius: "6px",
                fontFamily: "var(--body)",
                fontFamilyButtons: "var(--mono)",
                fontFamilyMono: "var(--mono)",
              },
              elements: {
                headerTitle: { fontFamily: "var(--display)" },
                cardBox: { border: "1px solid var(--line)", boxShadow: "none", maxWidth: "100%" },
              },
            }}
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
