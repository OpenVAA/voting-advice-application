import { isAuthRetryableFetchError } from '@supabase/supabase-js';
import { decodeJwtPayload } from '#lib/utils/jwtPayload.ts';
import { createSupabaseJobClient } from './job';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { SupabaseDatabase } from '#lib/api/adapters/supabase/supabaseAdapter.type.ts';

/** An access token the auth service has verified, and a client that acts with it. */
export type VerifiedToken = {
  client: SupabaseClient<SupabaseDatabase>;
  userId: string;
  /** The program the token was issued to, or `null` for a token of the user's own sign-in. */
  clientId: string | null;
};

/**
 * Verify an access token that did not come from the request's cookies.
 *
 * The auth service is asked, rather than the signature checked here, so a token whose session has ended or whose program the user has removed is refused.
 * @param accessToken - The token.
 * @returns The token's user and program with a client that acts as that user, or `undefined` for a token that is not accepted.
 * @throws When the auth service could not be reached, which says nothing about the token.
 */
export async function verifyAccessToken(accessToken: string): Promise<VerifiedToken | undefined> {
  const client = createSupabaseJobClient({ accessToken });
  const { data, error } = await client.auth.getUser(accessToken);
  if (isAuthRetryableFetchError(error)) throw error;
  if (error || !data.user) return undefined;
  const clientId = decodeJwtPayload(accessToken)?.client_id;
  return { client, userId: data.user.id, clientId: typeof clientId === 'string' ? clientId : null };
}
