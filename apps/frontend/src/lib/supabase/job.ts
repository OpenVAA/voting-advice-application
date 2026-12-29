import { createClient } from '@supabase/supabase-js';
import { constants } from '#lib/utils/constants.ts';
import { resolvePublishableKey } from './publishableKey';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { SupabaseDatabase } from '#lib/api/adapters/supabase/supabaseAdapter.type.ts';

/**
 * Create a Supabase client that acts as the user of a given access token, holds no session and takes no part in the request's browser session. Two callers need it: a long-running admin job, which holds its admin's authority for the whole run, and `verifyAccessToken`.
 *
 * A job cannot use the request's client. `createSupabaseServerClient` writes refreshed sessions onto the request's cookie jar, but the admin job features run for minutes and the Command awaits them inline, so:
 *   1. A refreshed session written onto a response that is only sent when the job finishes reaches nobody once the platform gateway has timed the connection out, and the admin's session silently regresses.
 *   2. Once the response has been generated, SvelteKit replaces the jar's setter with one that throws, so a refresh after that point raises inside the client.
 * This client has no cookie adapter and does not refresh its token, so neither can happen.
 *
 * `persistSession` and `autoRefreshToken` default to `true` and are set to `false`, as in `anon.ts`; `job.test.ts` asserts the options passed to the library.
 *
 * The token rides on `global.headers`. The client sets `Authorization` itself only when the headers lack it, so this token is the one every request carries, and row-level security evaluates every read and write as that token's user.
 *
 * `accessToken` is optional because the caller's verified-session lookup may find no session. A missing token throws instead of producing an anonymous client. What a job should do when the admin's session expires mid-run is not decided here.
 * @param options.accessToken - The access token to act with: the initiating admin's, from the request hook's session helper, or a bearer token, which `verifyAccessToken` has the auth service check before it hands the client on.
 * @param options.headers - Further headers for every request the client makes.
 * @returns A client carrying that user's authority and no session state of its own.
 */
export function createSupabaseJobClient({
  accessToken,
  headers
}: {
  accessToken: string | undefined;
  headers?: Readonly<Record<string, string>>;
}): SupabaseClient<SupabaseDatabase> {
  if (!accessToken)
    throw new Error(
      'createSupabaseJobClient: no access token supplied. A job runs as the admin who started it, and an anonymous client is not the fallback for one that named nobody.'
    );

  return createClient<SupabaseDatabase>(constants.PUBLIC_SUPABASE_URL, resolvePublishableKey(), {
    global: { headers: { ...headers, Authorization: `Bearer ${accessToken}` } },
    auth: { persistSession: false, autoRefreshToken: false }
  });
}
