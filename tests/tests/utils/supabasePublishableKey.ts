/**
 * The publishable key of the Supabase stack the suite runs against, taken from the process environment the suite runs with.
 *
 * Call it inside a test body or a fixture, never at module load: it throws when no key is set, and a throw at module load fails `playwright test --list`, which needs no key.
 *
 * @returns `PUBLIC_SUPABASE_PUBLISHABLE_KEY`, trimmed.
 * @throws Error naming the variable and the names it replaces when it is unset or blank.
 */
export function supabasePublishableKey(): string {
  const key = process.env.PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!key) {
    throw new Error(
      'PUBLIC_SUPABASE_PUBLISHABLE_KEY is not set. A spec that calls the auth service as an unauthenticated caller ' +
        "needs the local stack's publishable key in it. It replaces PUBLIC_SUPABASE_ANON_KEY and SUPABASE_ANON_KEY, " +
        'which are no longer read.'
    );
  }
  return key;
}
