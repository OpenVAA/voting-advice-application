import { constants } from '#lib/utils/constants.ts';
import { isPrivilegedKey } from '#lib/utils/privilegedKey.ts';

/** The remedy the missing-key error ends with: where the variable is set, and where a local stack's value comes from. */
const PUBLISHABLE_KEY_REMEDY =
  'Set PUBLIC_SUPABASE_PUBLISHABLE_KEY in the repo-root `.env`, copied from `.env.example`. ' +
  'For a local stack the value is the PUBLISHABLE_KEY line of `supabase status -o env`.';

/**
 * Resolve the publishable key every Supabase client factory is created with.
 *
 * It throws when a client is created rather than when `constants` is imported, in every mode, so a checkout whose `.env` lacks the variable is told its name instead of the client library's "supabaseKey is required.".
 * @returns The trimmed key.
 * @throws Error naming `PUBLIC_SUPABASE_PUBLISHABLE_KEY` when the key is unset, empty or blank, or when it is a key that bypasses row-level security, which every page would publish. The message holds no value.
 */
export function resolvePublishableKey(): string {
  const key = constants.PUBLIC_SUPABASE_PUBLISHABLE_KEY.trim();
  if (key === '') throw new Error(`PUBLIC_SUPABASE_PUBLISHABLE_KEY is required but not set. ${PUBLISHABLE_KEY_REMEDY}`);
  if (isPrivilegedKey(key))
    throw new Error(
      'PUBLIC_SUPABASE_PUBLISHABLE_KEY holds a key that bypasses row-level security (a secret key or a service-role JWT), ' +
        `and the publishable key is served to every visitor. ${PUBLISHABLE_KEY_REMEDY}`
    );
  return key;
}
