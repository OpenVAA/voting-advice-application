/**
 * The one reader of the platform's API keys for the Edge Functions.
 *
 * SHARED. The module lives in `functions/_shared/`, the directory for modules more than one function uses. Each function imports it by relative path (`../_shared/apiKeys.ts`).
 *
 * Each kind of key is read from the entry of the platform's JSON dictionary (`SUPABASE_PUBLISHABLE_KEYS`, `SUPABASE_SECRET_KEYS`) that the project's variable `FUNCTIONS_PUBLISHABLE_KEY_NAME` or `FUNCTIONS_SECRET_KEY_NAME` names, and from the legacy name the platform also injects (`SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`) only when the dictionary holds no key at all. A dictionary that holds keys but none under the configured name throws an error naming the name variable and the entry. `apiKeyResolution.ts` holds the rule. The platform's four names are read without the enforcement helper of `envConfig.ts`: the platform sets them, so the functions' environment template does not list them, and a missing key throws an error of its own naming the variables. The project's two name variables are read through the helper, so the template declares them and a missing one throws `ERR_ENV_UNCONFIGURED` naming it.
 *
 * The first read of each kind from each variable and entry in a worker logs the variable and the entry the key came from, and never the key.
 */

import { apiKeyReader, serviceRoleCandidates } from './apiKeyResolution.ts';
import { requireEnv } from './envConfig.ts';

const readKey = apiKeyReader((line) => console.info(line));

/**
 * The project's publishable key, which acts as the `anon` role.
 *
 * @returns The entry of `SUPABASE_PUBLISHABLE_KEYS` named by `FUNCTIONS_PUBLISHABLE_KEY_NAME`, else `SUPABASE_ANON_KEY` when the dictionary holds no key
 * @throws {Error} `ERR_ENV_UNCONFIGURED` when `FUNCTIONS_PUBLISHABLE_KEY_NAME` is unset; an error naming the variables when the dictionary holds keys but none under that name, or when neither gives a key
 */
export function publishableKey(): string {
  return readKey('publishable', {
    dictionary: Deno.env.get('SUPABASE_PUBLISHABLE_KEYS'),
    legacy: Deno.env.get('SUPABASE_ANON_KEY'),
    entry: requireEnv('FUNCTIONS_PUBLISHABLE_KEY_NAME', Deno.env.get('FUNCTIONS_PUBLISHABLE_KEY_NAME'))
  });
}

/**
 * The project's secret key, which acts as the `service_role` role.
 *
 * @returns The entry of `SUPABASE_SECRET_KEYS` named by `FUNCTIONS_SECRET_KEY_NAME`, else `SUPABASE_SERVICE_ROLE_KEY` when the dictionary holds no key
 * @throws {Error} `ERR_ENV_UNCONFIGURED` when `FUNCTIONS_SECRET_KEY_NAME` is unset; an error naming the variables when the dictionary holds keys but none under that name, or when neither gives a key
 */
export function secretKey(): string {
  return readKey('secret', {
    dictionary: Deno.env.get('SUPABASE_SECRET_KEYS'),
    legacy: Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'),
    entry: requireEnv('FUNCTIONS_SECRET_KEY_NAME', Deno.env.get('FUNCTIONS_SECRET_KEY_NAME'))
  });
}

/**
 * Every service-role key the platform injects, for a function that admits only a caller holding one: the configured secret key and the legacy `SUPABASE_SERVICE_ROLE_KEY` when it is set and different.
 *
 * @returns The keys, the configured secret key first
 * @throws {Error} As {@link secretKey} throws
 */
export function serviceRoleKeys(): Array<string> {
  return serviceRoleCandidates({ secret: secretKey(), legacyServiceRole: Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') });
}
