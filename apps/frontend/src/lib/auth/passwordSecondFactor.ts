import { decodeJwtPayload } from '#lib/utils/jwtPayload.ts';

/**
 * Whether this session must give the account's second factor before the auth service lets it set a password.
 *
 * The auth service refuses a new password (401, `insufficient_aal`) from a session below `aal2` when the account has a verified factor, whether or not the account must have one. A session a mailed link opened is such a session.
 *
 * @param session - The session, whose access token the server has verified.
 * @param user - The verified user, whose factors the auth service answered.
 * @returns `true` when the account has a verified factor that this session has not given.
 */
export function passwordNeedsSecondFactor({
  session,
  user
}: {
  session: { access_token: string };
  user: { factors?: ReadonlyArray<{ status: string }> } | null;
}): boolean {
  const enrolled = user?.factors?.some(({ status }) => status === 'verified') ?? false;
  return enrolled && decodeJwtPayload(session.access_token)?.aal !== 'aal2';
}
