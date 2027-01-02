import { passwordNeedsSecondFactor } from '#lib/auth/passwordSecondFactor.ts';

/**
 * The signed-in administrator's address, and whether the page must ask for the account's second factor before a new password, as {@link passwordNeedsSecondFactor} answers it. The protected layout's load redirects a request without a session. The address is read from the session, because the page is also served to a request that names no project, whose layout reads no user-level data.
 */
export async function load({ locals }) {
  const { session, user } = await locals.safeGetSession();
  return {
    email: user?.email ?? null,
    secondFactorNeeded: session !== null && passwordNeedsSecondFactor({ session, user })
  };
}
