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

/**
 * The URL the browser is given for Supabase: `PUBLIC_SUPABASE_URL`, which the dev server hands the browser and the Playwright config loads from the same environment file, else `SUPABASE_URL`.
 *
 * @returns The URL without a trailing slash.
 * @throws When neither is set, since the address of a stored asset cannot be known then.
 */
export function browserSupabaseUrl(): string {
  const url = (process.env.PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL)?.trim();
  if (!url) throw new Error('neither PUBLIC_SUPABASE_URL nor SUPABASE_URL is set');
  return url.replace(/\/+$/, '');
}
