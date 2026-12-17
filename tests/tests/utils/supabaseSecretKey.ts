/**
 * The secret key of the Supabase stack the suite runs against, taken from the process environment the suite runs with.
 *
 * The `account-access` function keeps a request's completion witness only when the request carries this key as its bearer, so a step that witnesses a request sends it; a spec that reads or removes rows as the service role builds its client with it. Call it inside a test body or a fixture, never at module load: it throws when no key is set, and a throw at module load fails `playwright test --list`, which needs no key.
 *
 * @returns `SUPABASE_SECRET_KEY`, trimmed.
 * @throws Error naming the variable and the name it replaces when it is unset or blank.
 */
export function supabaseSecretKey(): string {
  const key = process.env.SUPABASE_SECRET_KEY?.trim();
  if (!key) {
    throw new Error(
      'SUPABASE_SECRET_KEY is not set. A step that gives a request to the account-access function a completion ' +
        "witness, or reads or removes rows as the service role, needs the local stack's secret key in it. It " +
        'replaces SUPABASE_SERVICE_ROLE_KEY, which is no longer read.'
    );
  }
  return key;
}
