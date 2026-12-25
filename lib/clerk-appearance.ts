/**
 * The Workshop look for Clerk's own components (sign-in, sign-up, profile, pricing).
 *
 * Clerk's components set custom properties of their own on the elements they draw, with
 * plain names such as `--accent`, `--border` and `--bg`. A property of ours with the same
 * name must not be used here: Clerk's button would then declare `--accent: var(--accent)`,
 * which refers to itself, so the button has no color and disappears into its card. Hence `--account-accent`.
 */
export const clerkAppearance = {
  variables: {
    colorPrimary: "var(--account-accent)",
    colorPrimaryForeground: "var(--surface)",
    colorBackground: "var(--surface)",
    colorForeground: "var(--fg)",
    colorNeutral: "var(--fg)",
    colorMuted: "var(--sunken)",
    colorMutedForeground: "var(--muted)",
    colorInput: "var(--surface)",
    colorInputForeground: "var(--fg)",
    colorBorder: "var(--line)",
    colorRing: "var(--account-accent)",
    borderRadius: "6px",
    fontFamily: "var(--body)",
    fontFamilyButtons: "var(--mono)",
    fontFamilyMono: "var(--mono)",
  },
  elements: {
    headerTitle: { fontFamily: "var(--display)" },
    cardBox: { border: "1px solid var(--line)", boxShadow: "none", maxWidth: "100%" },
  },
};
