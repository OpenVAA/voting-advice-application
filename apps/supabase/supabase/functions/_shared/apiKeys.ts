/**
 * The one reader of the platform's API keys for the Edge Functions.
 *
 * SHARED. The module lives in `functions/_shared/`, the directory for modules more than one function uses. Each function imports it by relative path (`../_shared/apiKeys.ts`).
 *
 * Each kind of key is read from the platform's JSON dictionary first (`SUPABASE_PUBLISHABLE_KEYS`, `SUPABASE_SECRET_KEYS`) and from the legacy name the platform also injects (`SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`) only when the dictionary gives no key; `apiKeyResolution.ts` holds the rule. The names are the platform's, not the project's. None of them goes through the enforcement helper of `envConfig.ts`: the platform sets them, so the functions' environment template does not list them, and a missing key throws an error of its own naming both variables.
 *
 * The first read of each kind in a worker logs the name of the variable the key came from, and never the key.
 */

import { apiKeyReader, privilegedKeyList } from './apiKeyResolution.ts';

const readKey = apiKeyReader((line) => console.info(line));

/**
 * The project's publishable key, which acts as the `anon` role.
 *
 * @returns The `default` entry of `SUPABASE_PUBLISHABLE_KEYS`, else `SUPABASE_ANON_KEY`
 * @throws {Error} Naming both variables when neither gives a key
 */
export function publishableKey(): string {
  return readKey('publishable', {
    dictionary: Deno.env.get('SUPABASE_PUBLISHABLE_KEYS'),
    legacy: Deno.env.get('SUPABASE_ANON_KEY')
  });
}

/**
 * The project's secret key, which acts as the `service_role` role.
 *
 * @returns The `default` entry of `SUPABASE_SECRET_KEYS`, else `SUPABASE_SERVICE_ROLE_KEY`
 * @throws {Error} Naming both variables when neither gives a key
 */
export function secretKey(): string {
  return readKey('secret', {
    dictionary: Deno.env.get('SUPABASE_SECRET_KEYS'),
    legacy: Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  });
}

/**
 * Every key that acts as the `service_role` role: each value of `SUPABASE_SECRET_KEYS`, else `SUPABASE_SERVICE_ROLE_KEY` alone when the dictionary gives no key.
 *
 * @returns The keys, each once; empty when neither variable gives one
 */
export function privilegedKeys(): Array<string> {
  return privilegedKeyList({
    dictionary: Deno.env.get('SUPABASE_SECRET_KEYS'),
    legacy: Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  });
}
