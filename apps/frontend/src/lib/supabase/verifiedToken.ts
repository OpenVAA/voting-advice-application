import { isAuthRetryableFetchError } from '@supabase/supabase-js';
import { decodeJwtPayload } from '#lib/utils/jwtPayload.ts';
import { createSupabaseJobClient } from './job';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { SupabaseDatabase } from '#lib/api/adapters/supabase/supabaseAdapter.type.ts';

/**
 * The header in which this server proves to the database that a connected program's request comes through it. `private.admit_program_request` refuses every request of a program without it.
 */
export const PROGRAM_SECRET_HEADER = 'x-openvaa-program-secret';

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
 * @param options.programSecret - The secret the client sends in {@link PROGRAM_SECRET_HEADER} when the token was issued to a program. It is never sent with a token of the user's own sign-in, which needs none.
 * @returns The token's user and program with a client that acts as that user, or `undefined` for a token that is not accepted.
 * @throws When the auth service could not be reached, which says nothing about the token.
 */
export async function verifyAccessToken(
  accessToken: string,
  { programSecret }: { programSecret: string | undefined }
): Promise<VerifiedToken | undefined> {
  const claim = decodeJwtPayload(accessToken)?.client_id;
  const clientId = typeof claim === 'string' ? claim : null;
  const client = createSupabaseJobClient({
    accessToken,
    ...(clientId !== null && programSecret ? { headers: { [PROGRAM_SECRET_HEADER]: programSecret } } : {})
  });
  const { data, error } = await client.auth.getUser(accessToken);
  if (isAuthRetryableFetchError(error)) throw error;
  if (error || !data.user) return undefined;
  return { client, userId: data.user.id, clientId };
}
