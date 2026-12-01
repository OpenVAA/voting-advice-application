import { createClient } from '@supabase/supabase-js';
import { constants } from '#lib/utils/constants.ts';
import { resolvePublishableKey } from './publishableKey';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { SupabaseDatabase } from '#lib/api/adapters/supabase/supabaseAdapter.type.ts';

/**
 * Create a Supabase client that carries no session, on purpose and by name.
 *
 * An anonymous client is correct for a route that must work before anyone has logged in; the danger is reaching one without choosing it. `AdapterSource` has no arm without a client, so running anonymously has to be written at the call site by importing this function, and `grep -rn 'createSupabaseAnonClient'` lists every site that does.
 *
 * Its callers read the project's settings for a visitor who has no session yet: the registration guard of the Contestant App's entry screens, the identity provider's authorize and callback endpoints, and the load of that flow's error screen. None of them may read through a client that might carry someone else's session.
 *
 * `persistSession` and `autoRefreshToken` default to `true`, and in a browser the client would then read an existing session out of storage and stop being anonymous. Both are set to `false` so the client is anonymous wherever it runs.
 * @param options - The request-scoped `fetch`, so the anonymous request still participates in SvelteKit's request lifecycle.
 * @returns A client authenticating with the publishable key and nothing else.
 */
export function createSupabaseAnonClient({ fetch }: { fetch: Fetch }): SupabaseClient<SupabaseDatabase> {
  return createClient<SupabaseDatabase>(constants.PUBLIC_SUPABASE_URL, resolvePublishableKey(), {
    global: { fetch },
    auth: { persistSession: false, autoRefreshToken: false }
  });
}
