export function hasClerkConfiguration() {
  return Boolean(
    process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY && process.env.CLERK_SECRET_KEY,
  );
}

/**
 * Whether Workshop membership can be bought here yet: Clerk Billing is on for the
 * instance and has a plan. Set `WORKSHOP_MEMBERSHIP_OPEN=true` once it does. Until
 * then `/pricing` says membership is not on sale, instead of showing a pricing
 * table with nothing in it.
 */
export function isMembershipOpen() {
  return process.env.WORKSHOP_MEMBERSHIP_OPEN === "true";
}
