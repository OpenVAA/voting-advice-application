import { isPlaceholderAddress } from '#lib/contestant/utils/identityProviderAccount.ts';

/**
 * The address the Help page's support form prefills its reply field with: the signed-in user's own address, read from the verified session, or `null` for a visitor who is not signed in. The placeholder address of an account an identity provider made is answered as `null`, because nobody receives mail at it.
 *
 * The page is outside the Contestant App's protected tree, whose load is the one that reads the user's data, so the page reads the address itself. It returns the address alone and no other part of the session.
 */
export async function load({ locals }) {
  const { user } = await locals.safeGetSession();
  return { replyEmail: user?.email && !isPlaceholderAddress(user.email) ? user.email : null };
}
