/**
 * The one maker of Supabase clients for the Edge Functions, and the one module that imports `@supabase/supabase-js`.
 *
 * SHARED. The module lives in `functions/_shared/`, the directory for modules more than one function uses. Each function imports it by relative path (`../_shared/clients.ts`).
 *
 * Each client is made against `SUPABASE_URL` with the key `apiKeys.ts` reads, and keeps no session: a worker serves many requests, and no caller's session may outlive the one it came with.
 */

import { createClient } from 'npm:@supabase/supabase-js@2.119.2';
import { publishableKey, secretKey } from './apiKeys.ts';
import type { SupabaseClient, SupabaseClientOptions } from 'npm:@supabase/supabase-js@2.119.2';
import type { AuthServiceAccess } from './deploymentChecks.ts';

export type { SupabaseClient };

const SESSIONLESS = { persistSession: false, autoRefreshToken: false } as const;

/**
 * A client holding the project's secret key, which acts as the `service_role` role.
 *
 * @param options - Client options, such as `global.headers`; the session settings are always off, whatever `auth` the options carry
 * @returns A client keeping no session
 * @throws {Error} When the secret key cannot be read; see `secretKey`
 */
export function secretClient(options: SupabaseClientOptions<'public'> = {}): SupabaseClient {
  return createClient(Deno.env.get('SUPABASE_URL')!, secretKey(), {
    ...options,
    auth: { ...options.auth, ...SESSIONLESS }
  });
}

/**
 * A client holding the project's publishable key, which acts as the `anon` role, or as the caller whose token the options' headers carry.
 *
 * @param options - Client options, such as `global.headers`; the session settings are always off, whatever `auth` the options carry
 * @returns A client keeping no session
 * @throws {Error} When the publishable key cannot be read; see `publishableKey`
 */
export function publishableClient(options: SupabaseClientOptions<'public'> = {}): SupabaseClient {
  return createClient(Deno.env.get('SUPABASE_URL')!, publishableKey(), {
    ...options,
    auth: { ...options.auth, ...SESSIONLESS }
  });
}

/**
 * Where the deployment checks ask the auth service, and the publishable key they ask with.
 *
 * @returns The auth service's base URL and the publishable key
 * @throws {Error} When the publishable key cannot be read; see `publishableKey`
 */
export function authServiceAccess(): AuthServiceAccess {
  return { url: Deno.env.get('SUPABASE_URL')!, apikey: publishableKey() };
}
