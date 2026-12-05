/**
 * The secret key of the Supabase stack the suite runs against, read by `@openvaa/dev-seed`'s `supabaseSecretKey` from the process environment the suite runs with.
 *
 * The `account-access` function keeps a request's completion witness only when the request carries this key as its bearer, so a step that witnesses a request sends it; a spec that reads or removes rows as the service role builds its client with it. Call it inside a test body or a fixture, never at module load: it throws when no key is set, and a throw at module load fails `playwright test --list`, which needs no key.
 */
export { supabaseSecretKey } from '@openvaa/dev-seed';
