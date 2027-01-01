import { passwordNeedsSecondFactor } from '#lib/auth/passwordSecondFactor.ts';

/**
 * Whether the settings page must ask for the account's second factor before a new password, as {@link passwordNeedsSecondFactor} answers it. The protected layout's load redirects a request without a session.
 */
export async function load({ locals }) {
  const { session, user } = await locals.safeGetSession();
  return { secondFactorNeeded: session !== null && passwordNeedsSecondFactor({ session, user }) };
}
