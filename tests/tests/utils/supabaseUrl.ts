/**
 * The URL of the Supabase stack the suite runs against, read from `SUPABASE_URL` in the process environment the suite runs with. There is no fallback, as there is none in `@openvaa/dev-seed`'s admin client: a request sent to a guessed stack would disagree with the client's.
 *
 * Call it inside a test body, a fixture or a function, never at module load: it throws when the variable is unset, and a throw at module load fails `playwright test --list`.
 *
 * @returns `SUPABASE_URL`, trimmed.
 * @throws Error naming `SUPABASE_URL` when it is unset or blank.
 */
export function supabaseUrl(): string {
  const url = process.env.SUPABASE_URL?.trim();
  if (!url)
    throw new Error(
      'SUPABASE_URL is not set: export it or set it in the repository root .env (the local stack is http://127.0.0.1:54321).'
    );
  return url;
}
